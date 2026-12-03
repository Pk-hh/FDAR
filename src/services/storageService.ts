import {
  Department,
  User,
  DailyLog,
  TimetableEntry,
  Holiday,
  LeaveRecord,
  AuditLog,
  CollegeSettings,
  Substitution,
} from '@/types';
import {
  INITIAL_COLLEGE_SETTINGS,
  INITIAL_DEPARTMENTS,
  INITIAL_USERS,
  INITIAL_HOLIDAYS,
  INITIAL_TIMETABLES,
  generateInitialDailyLogs,
} from '@/utils/collegeData';
import {
  INITIAL_SYLLABUS_DATA,
  SubjectSyllabus,
  syncSyllabusListForUsers,
  makeSyllabusId,
} from '@/utils/syllabusData';
import { auth, db, isFirebaseConfigured } from '@/firebase/config';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';

const KEYS = {
  SETTINGS: 'giits_settings',
  DEPARTMENTS: 'giits_departments',
  USERS: 'giits_users',
  TIMETABLES: 'giits_timetables',
  DAILY_LOGS: 'giits_daily_logs',
  HOLIDAYS: 'giits_holidays',
  LEAVES: 'giits_leaves',
  SUBSTITUTIONS: 'giits_substitutions',
  SYLLABUS: 'giits_syllabus',
  AUDIT_LOGS: 'giits_audit_logs',
  OFFLINE_QUEUE: 'giits_offline_queue',
};

// Purge any legacy mock cache from browser localStorage on load
const DATA_VERSION = 'giits_prod_v5_6depts';
if (typeof window !== 'undefined') {
  try {
    if (localStorage.getItem('giits_data_version') !== DATA_VERSION) {
      localStorage.removeItem(KEYS.DEPARTMENTS);
      localStorage.removeItem(KEYS.USERS);
      localStorage.removeItem(KEYS.DAILY_LOGS);
      localStorage.removeItem(KEYS.TIMETABLES);
      localStorage.removeItem(KEYS.LEAVES);
      localStorage.removeItem('giits_announcements');
      localStorage.removeItem('giits_notifications');
      localStorage.removeItem('giits_auth_user');
      localStorage.setItem('giits_data_version', DATA_VERSION);
    }
  } catch (e) {
    console.warn('LocalStorage cleanup:', e);
  }
}

// Memory cache & local storage helpers
function loadLocal<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(defaultValue));
      return defaultValue;
    }
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}

function saveLocal<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.error('LocalStorage write error:', e);
  }
}

function isPlainObject(value: unknown): value is Record<string, any> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function getRecordTimestamp(item: { updatedAt?: string; createdAt?: string }): number {
  const ts = item.updatedAt || item.createdAt;
  if (!ts) return 0;
  const parsed = new Date(ts).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function filterAndSortLeaves(
  records: LeaveRecord[],
  departmentId?: string,
  facultyId?: string
): LeaveRecord[] {
  let list = [...records].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  if (departmentId && departmentId !== 'all') {
    list = list.filter((l) => l.departmentId === departmentId);
  }
  if (facultyId) {
    list = list.filter((l) => l.facultyId === facultyId);
  }
  return list;
}

function mergeLeaveRecordLists(
  localList: LeaveRecord[],
  remoteList: LeaveRecord[]
): { merged: LeaveRecord[]; toSyncToCloud: LeaveRecord[] } {
  const remoteMap = new Map<string, LeaveRecord>();
  for (const item of remoteList) {
    if (item?.id) remoteMap.set(item.id, item);
  }

  const mergedMap = new Map<string, LeaveRecord>();
  for (const item of localList) {
    if (item?.id) mergedMap.set(item.id, item);
  }

  for (const remoteItem of remoteList) {
    if (!remoteItem?.id) continue;
    const localItem = mergedMap.get(remoteItem.id);
    if (!localItem) {
      mergedMap.set(remoteItem.id, remoteItem);
    } else {
      const localTs = getRecordTimestamp(localItem);
      const remoteTs = getRecordTimestamp(remoteItem);
      // Prefer remote on equal timestamps so cloud state is canonical
      mergedMap.set(remoteItem.id, remoteTs >= localTs ? remoteItem : localItem);
    }
  }

  const merged = Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const toSyncToCloud = merged.filter((item) => {
    const remoteItem = remoteMap.get(item.id);
    if (!remoteItem) return true;
    return getRecordTimestamp(item) > getRecordTimestamp(remoteItem);
  });

  return { merged, toSyncToCloud };
}

export class StorageService {
  // --- Settings & Initial Firestore Seeding ---
  static async getCollegeSettings(): Promise<CollegeSettings> {
    const normalizeSettings = (data: Partial<CollegeSettings>): CollegeSettings => ({
      ...INITIAL_COLLEGE_SETTINGS,
      ...data,
      logoUrl: data.logoUrl && data.logoUrl.trim().length > 0 ? data.logoUrl : INITIAL_COLLEGE_SETTINGS.logoUrl,
      collegeName: data.collegeName && data.collegeName.trim().length > 0 ? data.collegeName : INITIAL_COLLEGE_SETTINGS.collegeName,
      collegeCode: data.collegeCode && data.collegeCode.trim().length > 0 ? data.collegeCode : INITIAL_COLLEGE_SETTINGS.collegeCode,
    });

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDoc(doc(db, 'collegeSettings', 'main'));
        if (snap.exists()) {
          return normalizeSettings(snap.data() as Partial<CollegeSettings>);
        } else {
          // Auto-seed initial GIITS institutional data into newly connected Firestore
          this.seedInitialFirestoreData().catch((e) => console.warn('Auto-seed Firestore warning:', e));
        }
      } catch (err: any) {
        if (err?.code !== 'permission-denied') {
          console.warn('Firestore settings fetch fallback to local:', err);
        }
      }
    }
    return normalizeSettings(loadLocal<CollegeSettings>(KEYS.SETTINGS, INITIAL_COLLEGE_SETTINGS));
  }

  static async seedInitialFirestoreData(): Promise<void> {
    if (!isFirebaseConfigured || !db) return;
    try {
      console.log('[Firestore] Initializing clean GIITS collections for project fdar-cb701...');
      // 1. Settings
      await setDoc(doc(db, 'collegeSettings', 'main'), INITIAL_COLLEGE_SETTINGS);
      // 2. Departments
      for (const dept of INITIAL_DEPARTMENTS) {
        await setDoc(doc(db, 'departments', dept.id), dept);
      }
      // 3. Principal User Only
      for (const user of INITIAL_USERS) {
        await setDoc(doc(db, 'users', user.uid), user);
      }
      console.log('[Firestore] Clean GIITS institutional schema ready.');
    } catch (err: any) {
      if (err?.code !== 'permission-denied') {
        console.warn('[Firestore] Could not auto-seed Firestore (check Security Rules or permissions):', err);
      }
    }
  }

  static async updateCollegeSettings(
    settings: Partial<CollegeSettings>,
    updatedBy: string
  ): Promise<CollegeSettings> {
    const current = await this.getCollegeSettings();
    const updated: CollegeSettings = {
      ...current,
      ...settings,
      updatedAt: new Date().toISOString(),
      updatedBy,
    };

    saveLocal(KEYS.SETTINGS, updated);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'collegeSettings', 'main'), {
          ...updated,
          serverTimestamp: serverTimestamp(),
        });
      } catch (err) {
        console.error('Firestore settings update error:', err);
      }
    }

    await this.addAuditLog({
      userId: updatedBy,
      userName: 'Administrator',
      userRole: 'principal',
      action: 'UPDATE_COLLEGE_SETTINGS',
      affectedRecordId: 'main',
      reason: 'Institutional settings revised',
    });

    return updated;
  }

  // --- Departments ---
  static async getDepartments(): Promise<Department[]> {
    let remoteDepts: Department[] = [];
    const localDepts = loadLocal<Department[]>(KEYS.DEPARTMENTS, INITIAL_DEPARTMENTS);

    if (isFirebaseConfigured && db) {
      try {
        const q = query(collection(db, 'departments'));
        const snap = await getDocs(q);
        if (!snap.empty) {
          remoteDepts = snap.docs.map((d) => d.data() as Department);
        }
      } catch (err: any) {
        if (err?.code !== 'permission-denied') {
          console.warn('Firestore departments fetch fallback:', err);
        }
      }
    }

    const VALID_DEPT_CODES = new Set(['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'BS&H', 'MBA']);
    const mergedMap = new Map<string, Department>();

    // Seed defaults first (CSE, ECE, EEE, MECH, CIVIL, BS&H, MBA)
    for (const d of INITIAL_DEPARTMENTS) {
      mergedMap.set(d.code.toUpperCase(), d);
    }

    // Merge existing local and remote if they match valid codes
    for (const d of [...localDepts, ...remoteDepts]) {
      const codeUpper = d.code ? d.code.toUpperCase().replace(/\s+/g, '') : '';
      const isBsh = codeUpper === 'BS&H' || codeUpper === 'BSH' || codeUpper === 'H&S';
      const normalizedCode = isBsh ? 'BS&H' : codeUpper;

      if (VALID_DEPT_CODES.has(normalizedCode)) {
        const existing = mergedMap.get(normalizedCode) || d;
        mergedMap.set(normalizedCode, {
          ...existing,
          ...d,
          code: normalizedCode,
          name: normalizedCode === 'BS&H' ? 'Basic Sciences and Humanities' : (d.name || existing.name),
          id: normalizedCode === 'BS&H' ? 'dept_bsh' : (d.id || existing.id),
        });
      }
    }

    const list = Array.from(mergedMap.values());
    saveLocal(KEYS.DEPARTMENTS, list);
    return list;
  }

  static async saveDepartment(dept: Department, actingUserId: string): Promise<void> {
    const list = await this.getDepartments();
    const existingIdx = list.findIndex((d) => d.id === dept.id);
    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...dept, updatedAt: new Date().toISOString() };
    } else {
      list.push(dept);
    }
    saveLocal(KEYS.DEPARTMENTS, list);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'departments', dept.id), stripUndefined(dept));
      } catch (e) {
        console.error('Firestore save department error:', e);
      }
    }

    await this.addAuditLog({
      userId: actingUserId,
      userName: 'Principal',
      userRole: 'principal',
      action: existingIdx >= 0 ? 'UPDATE_DEPARTMENT' : 'CREATE_DEPARTMENT',
      affectedRecordId: dept.id,
      updatedValue: dept.name,
    });
  }

  // --- Users & Faculty Management ---
  static async getUsers(): Promise<User[]> {
    let remoteUsers: User[] = [];
    const localUsers = loadLocal<User[]>(KEYS.USERS, INITIAL_USERS);

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'users'));
        if (!snap.empty) {
          remoteUsers = snap.docs.map((d) => d.data() as User);
        }
      } catch (e: any) {
        if (e?.code !== 'permission-denied') {
          console.warn('Firestore users fallback:', e);
        }
      }
    }

    // Merge remote and local users deduplicated strictly by email / employeeId / uid
    const mergedMap = new Map<string, User>();
    for (const rawUser of [...localUsers, ...remoteUsers]) {
      // Migrate legacy Principal credentials to principal@giits.in / Principal@6E
      const normalizedEmail = rawUser.email?.toLowerCase().trim();
      const shouldMigratePrincipal =
        rawUser.role === 'principal' &&
        (normalizedEmail === 'pradeep4045t7@gmail.com' ||
          (normalizedEmail === 'principal@giits.in' && rawUser.password === 'Principal@giits'));
      const u: User = shouldMigratePrincipal
        ? {
            ...rawUser,
            email: 'principal@giits.in',
            password: 'Principal@6E',
            initialPassword: 'Principal@6E',
          }
        : rawUser;
      const emailKey = u.email ? u.email.toLowerCase().trim() : '';
      const empKey = u.employeeId ? u.employeeId.trim().toLowerCase() : '';
      const key = emailKey || empKey || u.uid;
      const existing = mergedMap.get(key);
      if (!existing) {
        mergedMap.set(key, u);
      } else {
        const isNewer = u.updatedAt && (!existing.updatedAt || u.updatedAt >= existing.updatedAt);
        const preferred = isNewer ? { ...existing, ...u } : { ...u, ...existing };
        mergedMap.set(key, preferred);
      }
    }

    const cleanUsers = Array.from(mergedMap.values());
    saveLocal(KEYS.USERS, cleanUsers);
    return cleanUsers.length > 0 ? cleanUsers : INITIAL_USERS;
  }

  static async getUser(uid: string): Promise<User | null> {
    const users = await this.getUsers();
    return users.find((u) => u.uid === uid) || null;
  }

  static async getUserByEmail(email: string): Promise<User | null> {
    const clean = email.trim().toLowerCase();
    if (!clean) return null;
    const users = await this.getUsers();
    return users.find((u) => u.email?.trim().toLowerCase() === clean) || null;
  }

  static async saveUser(user: User, actingUserId: string): Promise<void> {
    const list = await this.getUsers();
    const cleanEmail = user.email ? user.email.toLowerCase().trim() : '';
    const cleanEmpId = user.employeeId ? user.employeeId.trim() : '';

    const idx = list.findIndex(
      (u) =>
        u.uid === user.uid ||
        (cleanEmail && u.email && u.email.toLowerCase().trim() === cleanEmail) ||
        (cleanEmpId && u.employeeId && u.employeeId.trim().toLowerCase() === cleanEmpId.toLowerCase())
    );

    const updatedUser: User = {
      ...user,
      email: cleanEmail || user.email,
      employeeId: cleanEmpId || user.employeeId,
      updatedAt: new Date().toISOString(),
    };

    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updatedUser };
    } else {
      list.push(updatedUser);
    }

    // Ensure entire list has zero duplicates
    const deduplicatedMap = new Map<string, User>();
    for (const u of list) {
      const emailKey = u.email ? u.email.toLowerCase().trim() : '';
      const empKey = u.employeeId ? u.employeeId.trim().toLowerCase() : '';
      const key = emailKey || empKey || u.uid;
      deduplicatedMap.set(key, u);
    }
    const cleanList = Array.from(deduplicatedMap.values());
    saveLocal(KEYS.USERS, cleanList);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'users', updatedUser.uid), stripUndefined(updatedUser));
      } catch (e) {
        console.error('Firestore save user error:', e);
      }
    }

    await this.addAuditLog({
      userId: actingUserId,
      userName: 'Administrator',
      userRole: 'hod',
      action: idx >= 0 ? 'UPDATE_FACULTY' : 'CREATE_FACULTY',
      affectedRecordId: updatedUser.uid,
      updatedValue: `${updatedUser.fullName} (${updatedUser.employeeId})`,
    });
  }

  static async toggleUserStatus(uid: string, isActive: boolean, actingUserId: string, reason?: string): Promise<void> {
    const user = await this.getUser(uid);
    if (!user) return;
    user.isActive = isActive;
    user.updatedAt = new Date().toISOString();
    await this.saveUser(user, actingUserId);

    await this.addAuditLog({
      userId: actingUserId,
      userName: 'Administrator',
      userRole: 'hod',
      action: isActive ? 'REACTIVATE_FACULTY' : 'DEACTIVATE_FACULTY',
      affectedRecordId: uid,
      reason: reason || (isActive ? 'Faculty reactivated' : 'Faculty deactivated'),
    });
  }

  private static async deleteFirestoreDocsMatching(
    collectionName: string,
    shouldDelete: (data: Record<string, any>) => boolean
  ): Promise<void> {
    if (!isFirebaseConfigured || !db) return;
    try {
      const snap = await getDocs(collection(db, collectionName));
      const targets = snap.docs.filter((d) => shouldDelete(d.data()));
      await Promise.allSettled(targets.map((d) => deleteDoc(doc(db!, collectionName, d.id))));
    } catch (err) {
      console.warn(`Firestore cleanup skipped for ${collectionName}:`, err);
    }
  }

  static async deleteUserPermanently(
    uid: string,
    actingUserId: string,
    reason?: string
  ): Promise<User | null> {
    const users = await this.getUsers();
    const targetUser = users.find((u) => u.uid === uid);
    if (!targetUser) return null;

    if (targetUser.role === 'principal' || targetUser.uid === actingUserId) {
      throw new Error('Principal or currently signed-in administrator account cannot be permanently deleted.');
    }

    const cleanEmail = targetUser.email?.trim().toLowerCase() || '';
    const cleanEmpId = targetUser.employeeId?.trim().toLowerCase() || '';
    const matchesTargetUser = (u: Partial<User>) =>
      u.uid === uid ||
      (cleanEmail !== '' && (u.email?.trim().toLowerCase() || '') === cleanEmail) ||
      (cleanEmpId !== '' && (u.employeeId?.trim().toLowerCase() || '') === cleanEmpId);

    // 1. Clean local storage collections
    saveLocal(
      KEYS.USERS,
      users.filter((u) => !matchesTargetUser(u))
    );
    saveLocal(
      KEYS.TIMETABLES,
      loadLocal<TimetableEntry[]>(KEYS.TIMETABLES, []).filter((t) => t.facultyId !== uid)
    );
    saveLocal(
      KEYS.DAILY_LOGS,
      loadLocal<DailyLog[]>(KEYS.DAILY_LOGS, []).filter((l) => l.facultyId !== uid)
    );
    saveLocal(
      KEYS.LEAVES,
      loadLocal<LeaveRecord[]>(KEYS.LEAVES, []).filter((l) => l.facultyId !== uid)
    );
    saveLocal(
      KEYS.SUBSTITUTIONS,
      loadLocal<Substitution[]>(KEYS.SUBSTITUTIONS, []).filter(
        (s) => s.originalFacultyId !== uid && s.substituteFacultyId !== uid
      )
    );
    saveLocal(
      KEYS.SYLLABUS,
      loadLocal<SubjectSyllabus[]>(KEYS.SYLLABUS, []).filter((s) => s.facultyId !== uid)
    );

    const localDepts = loadLocal<Department[]>(KEYS.DEPARTMENTS, []);
    const updatedDepts = localDepts.map((d) =>
      d.hodId === uid ? { ...d, hodId: '', hodName: '', updatedAt: new Date().toISOString() } : d
    );
    saveLocal(KEYS.DEPARTMENTS, updatedDepts);

    // 2. Clean Firestore documents
    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'users', uid));
      } catch (err) {
        console.warn('Firestore direct user delete error:', err);
      }

      await Promise.all([
        this.deleteFirestoreDocsMatching('users', (d) => matchesTargetUser(d as Partial<User>)),
        this.deleteFirestoreDocsMatching('timetables', (d) => d.facultyId === uid),
        this.deleteFirestoreDocsMatching('dailyLogs', (d) => d.facultyId === uid),
        this.deleteFirestoreDocsMatching('leaveRecords', (d) => d.facultyId === uid),
        this.deleteFirestoreDocsMatching(
          'substitutions',
          (d) => d.originalFacultyId === uid || d.substituteFacultyId === uid
        ),
        this.deleteFirestoreDocsMatching('syllabus', (d) => d.facultyId === uid),
      ]);

      try {
        const deptSnap = await getDocs(collection(db, 'departments'));
        await Promise.allSettled(
          deptSnap.docs
            .filter((d) => d.data().hodId === uid)
            .map((d) =>
              setDoc(
                doc(db!, 'departments', d.id),
                { hodId: '', hodName: '', updatedAt: new Date().toISOString() },
                { merge: true }
              )
            )
        );
      } catch (err) {
        console.warn('Firestore department HOD unlink warning:', err);
      }
    }

    await this.addAuditLog({
      userId: actingUserId,
      userName: 'Principal / Administrator',
      userRole: 'principal',
      action: 'PERMANENT_DELETE_FACULTY',
      affectedRecordId: uid,
      previousValue: `${targetUser.fullName} (${targetUser.employeeId}, ${targetUser.email})`,
      reason: reason?.trim() || 'Permanently deleted by Principal / Admin',
    });

    return targetUser;
  }

  // --- Daily Logs (Deterministic doc ID: facultyId_YYYY-MM-DD) ---
  static async getDailyLogs(filters?: {
    facultyId?: string;
    departmentId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    submissionStatus?: string;
  }): Promise<DailyLog[]> {
    let remoteLogs: DailyLog[] = [];
    const localLogs = loadLocal<DailyLog[]>(KEYS.DAILY_LOGS, []);

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'dailyLogs'));
        if (!snap.empty) {
          remoteLogs = snap.docs.map((d) => d.data() as DailyLog);
        }
      } catch (e: any) {
        if (e?.code !== 'permission-denied') {
          console.warn('Firestore daily logs fallback:', e);
        }
      }
    }

    // Merge remote and local logs without duplicates (keyed by facultyId + date, or log.id)
    const mergedMap = new Map<string, DailyLog>();
    for (const l of [...localLogs, ...remoteLogs]) {
      const key = l.facultyId && l.date ? `${l.facultyId}_${l.date}` : l.id;
      const existing = mergedMap.get(key);
      if (!existing) {
        mergedMap.set(key, l);
      } else {
        const isNewer = l.updatedAt && (!existing.updatedAt || l.updatedAt >= existing.updatedAt);
        mergedMap.set(key, isNewer ? l : existing);
      }
    }

    let logs = Array.from(mergedMap.values());
    saveLocal(KEYS.DAILY_LOGS, logs);

    // Apply filters
    if (filters) {
      if (filters.facultyId) {
        logs = logs.filter((l) => l.facultyId === filters.facultyId);
      }
      if (filters.departmentId) {
        logs = logs.filter((l) => l.departmentId === filters.departmentId);
      }
      if (filters.date) {
        logs = logs.filter((l) => l.date === filters.date);
      }
      if (filters.startDate) {
        logs = logs.filter((l) => l.date >= filters.startDate!);
      }
      if (filters.endDate) {
        logs = logs.filter((l) => l.date <= filters.endDate!);
      }
      if (filters.submissionStatus) {
        logs = logs.filter((l) => l.submissionStatus === filters.submissionStatus);
      }
    }

    return logs.sort((a, b) => b.date.localeCompare(a.date));
  }

  static async getDailyLog(id: string): Promise<DailyLog | null> {
    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDoc(doc(db, 'dailyLogs', id));
        if (snap.exists()) {
          return snap.data() as DailyLog;
        }
      } catch (e: any) {
        if (e?.code !== 'permission-denied') {
          console.warn('Firestore single log fetch fallback:', e);
        }
      }
    }
    const all = await this.getDailyLogs();
    return all.find((l) => l.id === id || (l.facultyId && l.date && `${l.facultyId}_${l.date}` === id)) || null;
  }

  static async saveDailyLog(log: DailyLog, actingUserId: string): Promise<void> {
    const list = await this.getDailyLogs();
    const updatedLog: DailyLog = {
      ...log,
      id: log.id || `${log.facultyId}_${log.date}`,
      updatedAt: new Date().toISOString(),
    };

    const idx = list.findIndex(
      (l) =>
        l.id === updatedLog.id ||
        (l.facultyId === updatedLog.facultyId && l.date === updatedLog.date)
    );

    if (idx >= 0) {
      list[idx] = updatedLog;
    } else {
      list.push(updatedLog);
    }

    // Deduplicate entire list strictly by facultyId + date
    const deduplicatedMap = new Map<string, DailyLog>();
    for (const item of list) {
      const key = item.facultyId && item.date ? `${item.facultyId}_${item.date}` : item.id;
      deduplicatedMap.set(key, item);
    }
    const cleanList = Array.from(deduplicatedMap.values());
    saveLocal(KEYS.DAILY_LOGS, cleanList);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'dailyLogs', updatedLog.id), stripUndefined(updatedLog));
      } catch (e) {
        console.error('Firestore save log error:', e);
      }
    }
  }

  static async saveAdminEditedLog(log: DailyLog, actor: User, reason: string): Promise<DailyLog> {
    const editedLog: DailyLog = {
      ...log,
      revisionNumber: (log.revisionNumber || 1) + 1,
      updatedAt: new Date().toISOString(),
    };
    await this.saveDailyLog(editedLog, actor.uid);
    await this.addAuditLog({
      userId: actor.uid,
      userName: actor.fullName,
      userRole: actor.role,
      action: 'ADMIN_EDIT_DAILY_REGISTER',
      affectedRecordId: editedLog.id,
      reason: reason || 'Administrative correction during register review',
    });
    return editedLog;
  }

  // Workflow: Approve / Return / Reopen
  static async updateLogStatus(
    logIdOrLog: string | DailyLog,
    action: 'submit' | 'approve' | 'return' | 'reopen',
    actor: User,
    remarks?: string,
    reason?: string
  ): Promise<DailyLog> {
    let log: DailyLog | null = null;
    let logId: string;

    if (typeof logIdOrLog === 'object' && logIdOrLog !== null) {
      log = { ...logIdOrLog };
      logId = log.id;
    } else {
      logId = logIdOrLog;
      log = await this.getDailyLog(logId);
      if (!log) {
        const localLogs = loadLocal<DailyLog[]>(KEYS.DAILY_LOGS, []);
        log = localLogs.find((l) => l.id === logId) || null;
      }
    }

    if (!log) throw new Error('Daily log not found');

    const now = new Date().toISOString();

    if (action === 'submit') {
      log.submissionStatus = 'submitted';
      log.submittedAt = now;
      if (reason) {
        log.isLateSubmission = true;
        log.lateSubmissionReason = reason;
      }
      await this.addAuditLog({
        userId: actor.uid,
        userName: actor.fullName,
        userRole: actor.role,
        action: 'SUBMIT_DAILY_REGISTER',
        affectedRecordId: logId,
        reason: reason || 'Standard daily register submission',
      });
    } else if (action === 'approve') {
      log.submissionStatus = 'approved';
      log.reviewedBy = actor.uid;
      log.reviewedByName = actor.fullName;
      log.reviewedAt = now;
      log.approvalRemarks = remarks || 'Approved as submitted.';
      await this.addAuditLog({
        userId: actor.uid,
        userName: actor.fullName,
        userRole: actor.role,
        action: 'APPROVE_DAILY_REGISTER',
        affectedRecordId: logId,
        reason: remarks,
      });
    } else if (action === 'return') {
      log.submissionStatus = 'returned_for_correction';
      log.reviewedBy = actor.uid;
      log.reviewedByName = actor.fullName;
      log.reviewedAt = now;
      log.returnRemarks = remarks || 'Correction needed.';
      log.revisionNumber = (log.revisionNumber || 1) + 1;
      await this.addAuditLog({
        userId: actor.uid,
        userName: actor.fullName,
        userRole: actor.role,
        action: 'RETURN_DAILY_REGISTER',
        affectedRecordId: logId,
        reason: remarks,
      });
    } else if (action === 'reopen') {
      log.submissionStatus = 'under_review';
      log.reopenedBy = actor.uid;
      log.reopenedAt = now;
      log.reopenReason = reason || 'Reopened for administrative review';
      await this.addAuditLog({
        userId: actor.uid,
        userName: actor.fullName,
        userRole: actor.role,
        action: 'REOPEN_APPROVED_REGISTER',
        affectedRecordId: logId,
        reason,
      });
    }

    await this.saveDailyLog(log, actor.uid);
    return log;
  }

  // --- Timetables ---
  static async getTimetables(departmentId?: string, facultyId?: string): Promise<TimetableEntry[]> {
    let list = loadLocal<TimetableEntry[]>(KEYS.TIMETABLES, INITIAL_TIMETABLES);
    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'timetables'));
        if (!snap.empty) {
          list = snap.docs.map((d) => d.data() as TimetableEntry);
          saveLocal(KEYS.TIMETABLES, list);
        }
      } catch (e) {
        console.warn('Firestore timetables read fallback to local:', e);
      }
    }
    if (departmentId) list = list.filter((t) => t.departmentId === departmentId);
    if (facultyId) list = list.filter((t) => t.facultyId === facultyId);
    return list;
  }

  static async saveTimetableEntry(entry: TimetableEntry, actingUserId: string): Promise<void> {
    const list = loadLocal<TimetableEntry[]>(KEYS.TIMETABLES, INITIAL_TIMETABLES);
    const idx = list.findIndex((t) => t.id === entry.id);
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.push(entry);
    }
    saveLocal(KEYS.TIMETABLES, list);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'timetables', entry.id), stripUndefined(entry));
      } catch (e) {
        console.error('Firestore save timetable error:', e);
      }
    }
  }

  static async deleteTimetableEntry(id: string): Promise<void> {
    let list = loadLocal<TimetableEntry[]>(KEYS.TIMETABLES, INITIAL_TIMETABLES);
    list = list.filter((t) => t.id !== id);
    saveLocal(KEYS.TIMETABLES, list);

    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'timetables', id));
      } catch (e) {
        console.error('Firestore delete timetable error:', e);
      }
    }
  }

  // --- Holidays ---
  static async getHolidays(): Promise<Holiday[]> {
    return loadLocal<Holiday[]>(KEYS.HOLIDAYS, INITIAL_HOLIDAYS);
  }

  static async saveHoliday(h: Holiday, actingUserId: string): Promise<void> {
    const list = await this.getHolidays();
    const idx = list.findIndex((x) => x.id === h.id);
    if (idx >= 0) list[idx] = h;
    else list.push(h);
    saveLocal(KEYS.HOLIDAYS, list);

    await this.addAuditLog({
      userId: actingUserId,
      userName: 'Principal',
      userRole: 'principal',
      action: 'UPDATE_CALENDAR_HOLIDAY',
      affectedRecordId: h.id,
      updatedValue: `${h.title} (${h.date})`,
    });
  }

  // --- Leave Records ---
  static async getLeaveRecords(departmentId?: string, facultyId?: string): Promise<LeaveRecord[]> {
    let list = loadLocal<LeaveRecord[]>(KEYS.LEAVES, []);
    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'leaveRecords'));
        const remote = snap.docs.map((d) => ({ ...(d.data() as LeaveRecord), id: d.id }));
        const { merged, toSyncToCloud } = mergeLeaveRecordLists(list, remote);
        list = merged;
        saveLocal(KEYS.LEAVES, list);

        // Backfill any unsynced or newer local leave/OD records to Firestore
        if (toSyncToCloud.length > 0 && auth?.currentUser) {
          await Promise.allSettled(
            toSyncToCloud.map((rec) =>
              setDoc(doc(db!, 'leaveRecords', rec.id), stripUndefined(rec), { merge: true })
            )
          );
        }
      } catch (e) {
        console.warn('Firestore leaveRecords read fallback to local:', e);
      }
    }
    return filterAndSortLeaves(list, departmentId, facultyId);
  }

  static subscribeLeaveRecords(
    onUpdate: (records: LeaveRecord[]) => void,
    departmentId?: string,
    facultyId?: string
  ): () => void {
    if (!isFirebaseConfigured || !db) {
      return () => {};
    }
    return onSnapshot(
      collection(db, 'leaveRecords'),
      (snap) => {
        const local = loadLocal<LeaveRecord[]>(KEYS.LEAVES, []);
        const remote = snap.docs.map((d) => ({ ...(d.data() as LeaveRecord), id: d.id }));
        const { merged } = mergeLeaveRecordLists(local, remote);
        saveLocal(KEYS.LEAVES, merged);
        onUpdate(filterAndSortLeaves(merged, departmentId, facultyId));
      },
      (err) => {
        console.warn('Firestore leaveRecords realtime subscription error:', err);
      }
    );
  }

  static async saveLeaveRecord(
    record: LeaveRecord,
    actingUserId: string,
    actorName: string = 'User',
    actorRole: string = 'faculty'
  ): Promise<{ synced: boolean; error?: string }> {
    const list = loadLocal<LeaveRecord[]>(KEYS.LEAVES, []);
    const idx = list.findIndex((l) => l.id === record.id);
    const updatedRecord: LeaveRecord = stripUndefined({
      ...record,
      updatedAt: new Date().toISOString(),
    });

    if (idx >= 0) {
      list[idx] = updatedRecord;
    } else {
      list.unshift(updatedRecord);
    }
    saveLocal(KEYS.LEAVES, list);

    let synced = !isFirebaseConfigured || !db;
    let syncError: string | undefined;

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'leaveRecords', updatedRecord.id), updatedRecord, { merge: true });
        synced = true;
      } catch (e: any) {
        synced = false;
        syncError = e?.message || 'Cloud sync failed';
        console.error('Firestore leaveRecords save error:', e);
      }
    }

    const actionType =
      record.approvalStatus === 'approved'
        ? 'SANCTION_LEAVE'
        : record.approvalStatus === 'pending_principal'
        ? 'RECOMMEND_LEAVE'
        : record.approvalStatus.startsWith('rejected')
        ? 'REJECT_LEAVE'
        : 'APPLY_LEAVE';

    await this.addAuditLog({
      userId: actingUserId,
      userName: actorName,
      userRole: (actorRole as any) || 'faculty',
      action: actionType,
      affectedRecordId: record.id,
      updatedValue: `${record.facultyName} - ${record.leaveType} (${record.startDate}) [${record.approvalStatus}]`,
    });

    return { synced, error: syncError };
  }

  // --- Audit Trail ---
  static async getAuditLogs(): Promise<AuditLog[]> {
    return loadLocal<AuditLog[]>(KEYS.AUDIT_LOGS, [
      {
        id: 'aud_init_1',
        userId: 'system',
        userName: 'System Initializer',
        userRole: 'principal',
        action: 'SYSTEM_BOOTSTRAP',
        affectedRecordId: 'giits_root',
        timestamp: new Date().toISOString(),
        reason: 'Initial setup of GIITS Faculty Daily Activity Register',
      },
    ]);
  }

  static async addAuditLog(entry: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
    const list = await this.getAuditLogs();
    const newLog: AuditLog = {
      ...entry,
      id: 'aud_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      timestamp: new Date().toISOString(),
    };
    list.unshift(newLog);
    // Keep max 200 audit logs locally
    if (list.length > 200) list.pop();
    saveLocal(KEYS.AUDIT_LOGS, list);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'auditLogs', newLog.id), stripUndefined(newLog));
      } catch (e) {
        console.error('Firestore audit log write error:', e);
      }
    }
  }

  // --- Substitutions ---
  static async getSubstitutions(departmentId?: string): Promise<Substitution[]> {
    let list = loadLocal<Substitution[]>(KEYS.SUBSTITUTIONS, []);
    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'substitutions'));
        if (!snap.empty) {
          const remote = snap.docs.map((d) => d.data() as Substitution);
          const mergedMap = new Map<string, Substitution>();
          for (const item of list) mergedMap.set(item.id, item);
          for (const item of remote) mergedMap.set(item.id, item);
          list = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          saveLocal(KEYS.SUBSTITUTIONS, list);
        }
      } catch (e) {
        console.warn('Firestore substitutions read fallback to local:', e);
      }
    }
    if (departmentId && departmentId !== 'all') {
      list = list.filter((s) => s.departmentId === departmentId);
    }
    return list;
  }

  static async saveSubstitution(sub: Substitution, actor?: User): Promise<void> {
    const list = loadLocal<Substitution[]>(KEYS.SUBSTITUTIONS, []);
    const idx = list.findIndex((s) => s.id === sub.id);
    if (idx >= 0) list[idx] = sub;
    else list.unshift(sub);
    saveLocal(KEYS.SUBSTITUTIONS, list);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'substitutions', sub.id), stripUndefined(sub), { merge: true });
      } catch (e) {
        console.warn('Firestore substitution save fallback to local:', e);
      }
    }

    if (actor) {
      await this.addAuditLog({
        userId: actor.uid,
        userName: actor.fullName,
        userRole: actor.role,
        action: 'ASSIGN_SUBSTITUTION',
        affectedRecordId: sub.id,
        updatedValue: `P${sub.periodNumber} ${sub.subjectName}: ${sub.originalFacultyName} -> ${sub.substituteFacultyName} (${sub.status})`,
      });
    }
  }

  // --- Syllabus Coverage ---
  static async getSyllabusData(): Promise<SubjectSyllabus[]> {
    let list = loadLocal<SubjectSyllabus[]>(KEYS.SYLLABUS, INITIAL_SYLLABUS_DATA);
    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'syllabus'));
        if (!snap.empty) {
          const remote = snap.docs.map((d) => d.data() as SubjectSyllabus);
          const mergedMap = new Map<string, SubjectSyllabus>();
          for (const item of list) {
            const key = item.id || makeSyllabusId(item.subjectName, item.facultyId);
            mergedMap.set(key, item);
          }
          for (const item of remote) {
            const key = item.id || makeSyllabusId(item.subjectName, item.facultyId);
            mergedMap.set(key, item);
          }
          list = Array.from(mergedMap.values());
          saveLocal(KEYS.SYLLABUS, list);
        }
      } catch (e) {
        console.warn('Firestore syllabus read fallback to local:', e);
      }
    }
    return list;
  }

  static async saveSyllabusData(items: SubjectSyllabus[]): Promise<void> {
    saveLocal(KEYS.SYLLABUS, items);
    if (isFirebaseConfigured && db) {
      try {
        await Promise.all(
          items.map((item) => {
            const docId = item.id || makeSyllabusId(item.subjectName, item.facultyId);
            return setDoc(doc(db!, 'syllabus', docId), { ...item, id: docId }, { merge: true });
          })
        );
      } catch (e) {
        console.warn('Firestore syllabus save fallback to local:', e);
      }
    }
  }

  static async syncSyllabusForUsers(users: User[]): Promise<SubjectSyllabus[]> {
    const current = await this.getSyllabusData();
    const { list, changed } = syncSyllabusListForUsers(users, current);
    if (changed) {
      await this.saveSyllabusData(list);
    }
    return list;
  }

  // Reset to sample initial state
  static resetDemoData(): void {
    localStorage.removeItem(KEYS.SETTINGS);
    localStorage.removeItem(KEYS.DEPARTMENTS);
    localStorage.removeItem(KEYS.USERS);
    localStorage.removeItem(KEYS.TIMETABLES);
    localStorage.removeItem(KEYS.DAILY_LOGS);
    localStorage.removeItem(KEYS.HOLIDAYS);
    localStorage.removeItem(KEYS.LEAVES);
    localStorage.removeItem(KEYS.SUBSTITUTIONS);
    localStorage.removeItem(KEYS.SYLLABUS);
    localStorage.removeItem(KEYS.AUDIT_LOGS);
    localStorage.removeItem('giits_announcements');
    localStorage.removeItem('giits_notifications');
    window.location.reload();
  }
}
