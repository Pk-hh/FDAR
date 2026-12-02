import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { StorageService } from '@/services/storageService';
import { User, Designation, UserRole } from '@/types';
import {
  SubjectSyllabus,
  createDefaultFiveUnitSyllabus,
  getCompletedUnitsCount,
  isUnitCompleted,
  makeSyllabusId,
} from '@/utils/syllabusData';
import { buildFacultyAccessMessages } from '@/utils/facultyMessaging';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Upload,
  KeyRound,
  CheckCircle,
  XCircle,
  Edit2,
  Trash2,
  X,
  Mail,
  Phone,
  Check,
  AlertCircle,
  FileSpreadsheet,
  Eye,
  EyeOff,
  Copy,
  RefreshCw,
  Lock,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';

const generateInitialPassword = () => {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `Giits@${digits}`;
};

export const FacultyManagement: React.FC = () => {
  const { currentUser } = useAuth();
  const { users, departments, settings, refreshAll } = useCollege();

  const deptId = currentUser?.departmentId || 'dept_cse';
  const isPrincipal = currentUser?.role === 'principal';

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState(isPrincipal ? 'all' : deptId);
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'active' | 'inactive'>('all');

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [inviteModalUser, setInviteModalUser] = useState<User | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvInput, setCsvInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form State
  const initialFormState = {
    employeeId: '',
    fullName: '',
    email: '',
    departmentId: isPrincipal ? 'dept_cse' : deptId,
    role: 'faculty' as UserRole,
    designation: 'Assistant Professor' as Designation,
    qualification: 'M.Tech',
    mobileNumber: '',
    dateOfJoining: new Date().toISOString().split('T')[0],
    employmentStatus: 'Regular' as User['employmentStatus'],
    assignedSubjects: '',
    assignedClasses: '',
    initialPassword: '',
  };

  const [formData, setFormData] = useState(initialFormState);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [modalPassword, setModalPassword] = useState('');
  const [showModalPassword, setShowModalPassword] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [shareChannel, setShareChannel] = useState<'email' | 'whatsapp'>('email');
  const [omitPasswordInEmail, setOmitPasswordInEmail] = useState(false);
  const [deleteTargetUser, setDeleteTargetUser] = useState<User | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [syllabusList, setSyllabusList] = useState<SubjectSyllabus[]>([]);
  const [subjectCompletedUnits, setSubjectCompletedUnits] = useState<Record<string, number>>({});

  useEffect(() => {
    let mounted = true;
    StorageService.getSyllabusData().then((data) => {
      if (mounted) setSyllabusList(data);
    });
    return () => {
      mounted = false;
    };
  }, [users.length]);

  // Filtered users list
  const filteredUsers = users.filter((u) => {
    if (u.role === 'principal') return false;
    if (selectedDept !== 'all' && u.departmentId !== selectedDept) return false;
    if (selectedStatus === 'active' && !u.isActive) return false;
    if (selectedStatus === 'inactive' && u.isActive) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!u.fullName.toLowerCase().includes(q) && !u.employeeId.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormData({
      ...initialFormState,
      initialPassword: generateInitialPassword(),
    });
    setSubjectCompletedUnits({});
    setShowFormPassword(true);
    setAddModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (user: User) => {
    setEditingUser(user);
    setFormData({
      employeeId: user.employeeId,
      fullName: user.fullName,
      email: user.email,
      departmentId: user.departmentId,
      role: user.role,
      designation: user.designation,
      qualification: user.qualification,
      mobileNumber: user.mobileNumber,
      dateOfJoining: user.dateOfJoining,
      employmentStatus: user.employmentStatus,
      assignedSubjects: user.assignedSubjects?.join(', ') || '',
      assignedClasses: user.assignedClasses?.join(', ') || '',
      initialPassword: user.password || user.initialPassword || generateInitialPassword(),
    });
    const map: Record<string, number> = {};
    (user.assignedSubjects || []).forEach((subj) => {
      const match = syllabusList.find(
        (s) =>
          s.facultyId === user.uid &&
          s.subjectName.toLowerCase().trim() === subj.toLowerCase().trim()
      );
      if (match) {
        map[subj] = getCompletedUnitsCount(match);
      }
    });
    setSubjectCompletedUnits(map);
    setShowFormPassword(false);
    setAddModalOpen(true);
  };

  // Open Credentials / Initial Password Modal
  const handleOpenCredentialsModal = (user: User) => {
    setInviteModalUser(user);
    const pass = user.password || user.initialPassword || generateInitialPassword();
    setModalPassword(pass);
    setShowModalPassword(true);
    setShareChannel('email');
    setCopiedKey(null);
  };

  // Update password directly from credentials modal
  const handleUpdatePasswordFromModal = async () => {
    if (!currentUser || !inviteModalUser || !modalPassword.trim()) return;
    setIsUpdatingPassword(true);
    try {
      const passToSave = modalPassword.trim();
      const updatedUser: User = {
        ...inviteModalUser,
        password: passToSave,
        initialPassword: passToSave,
        updatedAt: new Date().toISOString(),
      };
      await StorageService.saveUser(updatedUser, currentUser.uid);
      await refreshAll();
      setInviteModalUser(updatedUser);
      setStatusMessage({
        type: 'success',
        text: `Login password for ${updatedUser.fullName} updated to "${passToSave}" successfully!`,
      });
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      alert('Error updating password: ' + err.message);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // Save or update faculty
  const handleSaveFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    if (!formData.employeeId || !formData.fullName || !formData.email) {
      setStatusMessage({ type: 'error', text: 'Employee ID, Full Name, and Email are required.' });
      return;
    }

    const cleanEmail = formData.email.trim().toLowerCase();
    const cleanEmpId = formData.employeeId.trim().toLowerCase();

    // Prevent duplicate faculty records by email or employee ID
    const duplicateEmail = users.find(
      (u) => (!editingUser || u.uid !== editingUser.uid) && u.email.trim().toLowerCase() === cleanEmail
    );
    if (duplicateEmail) {
      setStatusMessage({
        type: 'error',
        text: `Faculty with email "${formData.email.trim()}" already exists (${duplicateEmail.fullName} - ${duplicateEmail.employeeId}).`,
      });
      return;
    }

    const duplicateEmpId = users.find(
      (u) => (!editingUser || u.uid !== editingUser.uid) && u.employeeId.trim().toLowerCase() === cleanEmpId
    );
    if (duplicateEmpId) {
      setStatusMessage({
        type: 'error',
        text: `Faculty with Employee ID "${formData.employeeId.trim()}" already exists (${duplicateEmpId.fullName}).`,
      });
      return;
    }

    try {
      const dept = departments.find((d) => d.id === formData.departmentId);
      const chosenRole = isPrincipal ? formData.role : (editingUser ? editingUser.role : 'faculty');
      const pass = formData.initialPassword.trim() || (editingUser?.password || generateInitialPassword());

      const userToSave: User = {
        uid: editingUser ? editingUser.uid : 'user_' + Date.now(),
        employeeId: formData.employeeId.trim(),
        fullName: formData.fullName.trim(),
        email: formData.email.trim().toLowerCase(),
        role: chosenRole,
        departmentId: formData.departmentId,
        departmentName: dept?.name || 'Academic Department',
        designation: formData.designation,
        qualification: formData.qualification.trim(),
        mobileNumber: formData.mobileNumber.trim(),
        dateOfJoining: formData.dateOfJoining,
        employmentStatus: formData.employmentStatus,
        assignedSubjects: formData.assignedSubjects.split(',').map((s) => s.trim()).filter(Boolean),
        assignedClasses: formData.assignedClasses.split(',').map((c) => c.trim()).filter(Boolean),
        isActive: editingUser ? editingUser.isActive : true,
        createdAt: editingUser ? editingUser.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        password: pass,
        initialPassword: editingUser?.initialPassword || pass,
      };

      await StorageService.saveUser(userToSave, currentUser.uid);

      // Sync 5-unit syllabus records & completed units for all assigned subjects (and drop removed ones)
      const currentSyllabus = await StorageService.getSyllabusData();
      const assignedLower = new Set(userToSave.assignedSubjects.map((s) => s.toLowerCase().trim()));
      const nextSyllabus = currentSyllabus.filter(
        (s) =>
          Boolean(s.facultyId) &&
          (s.facultyId !== userToSave.uid || assignedLower.has(s.subjectName.toLowerCase().trim()))
      );
      for (const subj of userToSave.assignedSubjects) {
        const completedTarget = subjectCompletedUnits[subj] ?? 0;
        const idx = nextSyllabus.findIndex(
          (s) =>
            s.facultyId === userToSave.uid &&
            s.subjectName.toLowerCase().trim() === subj.toLowerCase().trim()
        );
        if (idx >= 0) {
          const existing = nextSyllabus[idx];
          const updatedUnits = existing.units.map((u) => {
            if (completedTarget === 0 && subjectCompletedUnits[subj] === undefined) {
              return { ...u, isCompleted: isUnitCompleted(u) };
            }
            const shouldComplete = u.unitNumber <= completedTarget;
            return {
              ...u,
              isCompleted: shouldComplete,
              coveredCount: shouldComplete ? u.topicsCount : 0,
            };
          });
          nextSyllabus[idx] = {
            ...existing,
            id: existing.id || makeSyllabusId(subj, userToSave.uid),
            facultyName: userToSave.fullName,
            departmentId: userToSave.departmentId,
            totalUnits: 5,
            units: updatedUnits,
          };
        } else {
          nextSyllabus.push(
            createDefaultFiveUnitSyllabus(
              subj,
              userToSave.departmentId,
              userToSave.uid,
              userToSave.fullName,
              completedTarget
            )
          );
        }
      }
      await StorageService.saveSyllabusData(nextSyllabus);
      setSyllabusList(nextSyllabus);

      // If assigned as HOD by Principal, link to department
      if (chosenRole === 'hod' && dept) {
        await StorageService.saveDepartment(
          { ...dept, hodId: userToSave.uid, hodName: userToSave.fullName },
          currentUser.uid
        );
      }
      await refreshAll();
      setAddModalOpen(false);
      setEditingUser(null);
      setFormData(initialFormState);
      setStatusMessage({
        type: 'success',
        text: `Faculty member ${userToSave.fullName} ${editingUser ? 'updated' : 'registered'} successfully with initial password: "${pass}"`,
      });
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: 'Error saving faculty: ' + err.message });
    }
  };

  // Toggle active/inactive
  const handleToggleActive = async (user: User) => {
    if (!currentUser) return;
    const action = user.isActive ? 'deactivate' : 'reactivate';
    if (!confirm(`Are you sure you want to ${action} ${user.fullName}? Historical activity registers will be preserved.`)) {
      return;
    }
    await StorageService.toggleUserStatus(user.uid, !user.isActive, currentUser.uid);
    await refreshAll();
  };

  // Open Admin-only Permanent Delete Confirmation Modal
  const handleOpenPermanentDelete = (user: User) => {
    if (!isPrincipal) return;
    setDeleteTargetUser(user);
    setDeleteConfirmText('');
    setDeleteReason('');
  };

  // Execute permanent deletion of faculty member & linked records
  const handleConfirmPermanentDelete = async () => {
    if (!currentUser || !isPrincipal || !deleteTargetUser) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;

    setIsDeletingUser(true);
    try {
      const removed = await StorageService.deleteUserPermanently(
        deleteTargetUser.uid,
        currentUser.uid,
        deleteReason
      );
      const latestSyllabus = await StorageService.getSyllabusData();
      setSyllabusList(latestSyllabus);
      await refreshAll();

      if (removed) {
        setStatusMessage({
          type: 'success',
          text: `${removed.fullName} (${removed.employeeId}) and all linked records were permanently deleted.`,
        });
        setTimeout(() => setStatusMessage(null), 5000);
      }
      setDeleteTargetUser(null);
      setDeleteConfirmText('');
      setDeleteReason('');
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to delete faculty record.',
      });
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Bulk CSV Import
  const handleCsvImport = async () => {
    if (!currentUser || !csvInput.trim()) return;
    try {
      const lines = csvInput.trim().split('\n');
      let count = 0;
      for (const line of lines) {
        // Expected format: employeeId,fullName,email,designation,qualification,[initialPassword]
        const parts = line.split(',').map((p) => p.trim());
        if (parts.length >= 3) {
          const empId = parts[0];
          const name = parts[1];
          const email = parts[2];
          const designation = (parts[3] as Designation) || 'Assistant Professor';
          const qualification = parts[4] || 'M.Tech';
          const initialPass = parts[5] || generateInitialPassword();
          const dept = departments.find((d) => d.id === (isPrincipal ? 'dept_cse' : deptId));

          // Check if user already exists to prevent duplicate rows
          const existingUser = users.find(
            (u) =>
              (u.email && u.email.toLowerCase().trim() === email.toLowerCase()) ||
              (u.employeeId && u.employeeId.toLowerCase().trim() === empId.toLowerCase())
          );

          const newUser: User = {
            uid: existingUser ? existingUser.uid : 'user_csv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
            employeeId: empId,
            fullName: name,
            email: email.toLowerCase(),
            role: existingUser ? existingUser.role : 'faculty',
            departmentId: dept?.id || deptId,
            departmentName: dept?.name || 'Department',
            designation,
            qualification,
            mobileNumber: existingUser?.mobileNumber || '',
            dateOfJoining: existingUser?.dateOfJoining || new Date().toISOString().split('T')[0],
            employmentStatus: existingUser?.employmentStatus || 'Regular',
            assignedSubjects: existingUser?.assignedSubjects || [],
            assignedClasses: existingUser?.assignedClasses || [],
            isActive: existingUser ? existingUser.isActive : true,
            createdAt: existingUser?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            password: initialPass,
            initialPassword: initialPass,
          };
          await StorageService.saveUser(newUser, currentUser.uid);
          count++;
        }
      }
      await refreshAll();
      setCsvModalOpen(false);
      setCsvInput('');
      setStatusMessage({ type: 'success', text: `Successfully imported ${count} faculty members via CSV!` });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: any) {
      alert('CSV import error: ' + err.message);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Top Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            <span>Faculty Account Management</span>
          </h2>
          <p className="text-xs text-slate-500">
            Add faculty members, allocate subjects and classes, manage account activation and credentials.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCsvModalOpen(true)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition"
          >
            <Upload className="w-4 h-4 text-slate-500" />
            <span>Bulk CSV Import</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add New Faculty</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-100 border border-emerald-300 text-emerald-800'
              : 'bg-rose-100 border border-rose-300 text-rose-800'
          }`}
        >
          {statusMessage.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search Faculty</label>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 focus-within:ring-2 focus-within:ring-blue-500">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, ID, or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent focus:outline-none"
            />
          </div>
        </div>

        {isPrincipal && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Department</label>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Account Status</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as any)}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Accounts Only</option>
            <option value="inactive">Deactivated Accounts Only</option>
          </select>
        </div>
      </div>

      {/* Faculty Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-3 px-4">Faculty Member</th>
                <th className="py-3 px-4">Designation & Qualification</th>
                <th className="py-3 px-4">Contact Info</th>
                <th className="py-3 px-4">Assigned Subjects</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((user) => (
                <tr key={user.uid} className="hover:bg-slate-50/70 transition">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{user.fullName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">ID: {user.employeeId}</div>
                    <div className="text-[10px] text-slate-400">{user.departmentName}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-800">{user.designation}</div>
                    <div className="text-[11px] text-slate-500">{user.qualification}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      <Mail className="w-3 h-3 text-slate-400" />
                      <span>{user.email}</span>
                    </div>
                    {user.mobileNumber && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{user.mobileNumber}</span>
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="flex flex-wrap gap-1">
                      {(user.assignedSubjects || []).map((s) => {
                        const syl = syllabusList.find(
                          (item) =>
                            item.facultyId === user.uid &&
                            item.subjectName.toLowerCase().trim() === s.toLowerCase().trim()
                        );
                        const doneUnits = syl ? getCompletedUnitsCount(syl) : 0;
                        return (
                          <span
                            key={s}
                            className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-medium border border-blue-100"
                            title={`${doneUnits} of 5 units completed`}
                          >
                            {s} ({doneUnits}/5U)
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                        user.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {user.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                    <button
                      onClick={() => handleOpenCredentialsModal(user)}
                      className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700"
                      title="User Login Credentials & Initial Password"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleOpenEdit(user)}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                      title="Edit Faculty Member"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleToggleActive(user)}
                      className={`p-1.5 rounded-lg ${
                        user.isActive
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-700'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                      }`}
                      title={user.isActive ? 'Deactivate Account' : 'Reactivate Account'}
                    >
                      {user.isActive ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                    </button>
                    {isPrincipal && user.uid !== currentUser?.uid && (
                      <button
                        onClick={() => handleOpenPermanentDelete(user)}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                        title="Permanently Delete Faculty (Admin Only)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Faculty Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <h3 className="font-bold text-sm">
                {editingUser ? 'Edit Faculty Details' : 'Register New Faculty Member'}
              </h3>
              <button
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFaculty} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Employee ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. GIITS-CSE-020"
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Full Name with Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mr. K. Rajesh / Dr. M. Sunita"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Official College Email <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. rajesh.cse@giits.edu.in"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={formData.mobileNumber}
                    onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <select
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value as Designation })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  >
                    <option value="Professor">Professor</option>
                    <option value="Associate Professor">Associate Professor</option>
                    <option value="Assistant Professor">Assistant Professor</option>
                    <option value="Lecturer">Lecturer</option>
                    <option value="Lab Instructor">Lab Instructor</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Qualification</label>
                  <input
                    type="text"
                    placeholder="e.g. M.Tech (CSE), Ph.D."
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    disabled={!isPrincipal}
                    value={formData.departmentId}
                    onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-slate-50"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>

                {isPrincipal && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Account Role <span className="text-amber-600 font-bold">(Admin Assignable)</span>
                    </label>
                    <select
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                      className="w-full px-3 py-1.5 rounded-lg border border-amber-300 text-xs bg-amber-50/60 font-bold text-slate-800"
                    >
                      <option value="faculty">Faculty Member</option>
                      <option value="hod">Head of Department (HOD)</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Joining</label>
                  <input
                    type="date"
                    value={formData.dateOfJoining}
                    onChange={(e) => setFormData({ ...formData, dateOfJoining: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Assigned Subjects (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Operating Systems, Python Programming Lab"
                    value={formData.assignedSubjects}
                    onChange={(e) => setFormData({ ...formData, assignedSubjects: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />

                  {/* 5-Unit Syllabus & Completed Units Configuration */}
                  {formData.assignedSubjects
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean).length > 0 && (
                    <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700">
                          5-Unit Syllabus &amp; Completed Units
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Auto-creates 5 units per subject
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {formData.assignedSubjects
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .map((subj) => (
                            <div
                              key={subj}
                              className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200"
                            >
                              <span className="font-semibold text-slate-800 text-[11px] truncate">
                                {subj} (5 Units)
                              </span>
                              <select
                                aria-label={`Completed units for ${subj}`}
                                value={subjectCompletedUnits[subj] ?? 0}
                                onChange={(e) =>
                                  setSubjectCompletedUnits((prev) => ({
                                    ...prev,
                                    [subj]: Number(e.target.value),
                                  }))
                                }
                                className="px-2 py-1 rounded border border-blue-200 bg-blue-50 text-blue-800 font-bold text-[11px]"
                              >
                                {[0, 1, 2, 3, 4, 5].map((u) => (
                                  <option key={u} value={u}>
                                    {u} / 5 Units Completed
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Assigned Classes (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. II-CSE-A, III-CSE-B"
                    value={formData.assignedClasses}
                    onChange={(e) => setFormData({ ...formData, assignedClasses: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                {/* Initial Login Password Field */}
                <div className="sm:col-span-2 p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-blue-600" />
                      <span>{editingUser ? 'Account Login Password' : 'Initial Login Password'}</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, initialPassword: generateInitialPassword() }))}
                      className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                      title="Generate random password"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Generate Random</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showFormPassword ? 'text' : 'password'}
                        required
                        value={formData.initialPassword}
                        onChange={(e) => setFormData({ ...formData, initialPassword: e.target.value })}
                        placeholder="e.g. Giits@2026"
                        className="w-full px-3 py-2 pr-9 rounded-lg border border-blue-300 bg-white text-xs font-mono font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormPassword(!showFormPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        title={showFormPassword ? 'Hide password' : 'Show password'}
                      >
                        {showFormPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (formData.initialPassword) {
                          copyToClipboard(formData.initialPassword, 'formPass');
                        }
                      }}
                      className="px-3 py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      title="Copy Password"
                    >
                      {copiedKey === 'formPass' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'formPass' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {editingUser
                      ? 'The faculty member logs in with this password. You can update or reassign it anytime.'
                      : 'Provide this initial password to the user. They will use this password and their official email to log in.'}
                  </p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  {editingUser ? 'Save Updates' : 'Create Faculty Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account Access & Login Details Modal */}
      {inviteModalUser && (() => {
        const portalUrl =
          typeof window !== 'undefined' ? window.location.origin : 'https://giitsfdar.vercel.app';
        const accessMessages = buildFacultyAccessMessages({
          faculty: inviteModalUser,
          passcode: modalPassword,
          portalUrl,
          collegeName: settings?.collegeName,
          collegeCode: settings?.collegeCode,
          sender: currentUser,
          omitPasswordInEmail,
        });

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full p-5 space-y-4 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-md">
                    {inviteModalUser.fullName.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{inviteModalUser.fullName}</h3>
                    <p className="text-[11px] text-slate-500">
                      {inviteModalUser.designation} • {inviteModalUser.departmentName || 'Academic Dept'} ({inviteModalUser.employeeId})
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setInviteModalUser(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Login Email & Temporary Passcode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-700">Official Login Email</label>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="font-mono text-xs flex-1 truncate">{inviteModalUser.email}</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(inviteModalUser.email, 'email')}
                      className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'email' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === 'email' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block font-semibold text-slate-700">Temporary Passcode</label>
                    <button
                      type="button"
                      onClick={() => setModalPassword(generateInitialPassword())}
                      className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={showModalPassword ? 'text' : 'password'}
                        value={modalPassword}
                        onChange={(e) => setModalPassword(e.target.value)}
                        placeholder="Enter passcode"
                        className="w-full px-3 py-2 pr-8 rounded-xl border border-slate-300 bg-white font-mono text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowModalPassword(!showModalPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        title={showModalPassword ? 'Hide passcode' : 'Show passcode'}
                      >
                        {showModalPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(modalPassword, 'pass')}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      title="Copy Passcode"
                    >
                      {copiedKey === 'pass' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleUpdatePasswordFromModal}
                      disabled={isUpdatingPassword || !modalPassword.trim()}
                      className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 transition cursor-pointer shrink-0"
                    >
                      {isUpdatingPassword ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Clean Institutional Email / WhatsApp Composer */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">Send Portal Access</span>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShareChannel('email')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                        shareChannel === 'email'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email Draft</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareChannel('whatsapp')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                        shareChannel === 'whatsapp'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp / SMS</span>
                    </button>
                  </div>
                </div>

                {shareChannel === 'email' ? (
                  <div className="space-y-2.5">
                    {/* Subject Line */}
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">Subject:</span>
                      <span className="text-xs font-medium text-slate-800 flex-1 truncate">
                        {accessMessages.emailSubject}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(accessMessages.emailSubject, 'subject')}
                        className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedKey === 'subject' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === 'subject' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    {/* Plain-text Institutional Letter Preview */}
                    <div className="bg-slate-50/70 border border-slate-200 text-slate-800 p-3.5 rounded-xl text-[12px] leading-relaxed whitespace-pre-line select-all max-h-56 overflow-y-auto">
                      {accessMessages.emailBody}
                    </div>

                    {/* Anti-spam split option */}
                    <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={omitPasswordInEmail}
                        onChange={(e) => setOmitPasswordInEmail(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>
                        Keep passcode out of email (recommended if college/Gmail filters flag passwords — share passcode via WhatsApp instead).
                      </span>
                    </label>

                    {/* Email Actions */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <a
                        href={accessMessages.mailtoHref}
                        className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Open Mail App</span>
                      </a>
                      <a
                        href={accessMessages.gmailComposeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open in Gmail</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(accessMessages.emailBody, 'fullMsg')}
                        className="py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        {copiedKey === 'fullMsg' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Email</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="bg-slate-50/70 border border-slate-200 text-slate-800 p-3.5 rounded-xl text-[12px] leading-relaxed whitespace-pre-line select-all">
                      {accessMessages.whatsappMessage}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      {accessMessages.whatsappHref && (
                        <a
                          href={accessMessages.whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Send on WhatsApp ({inviteModalUser.mobileNumber})</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => copyToClipboard(accessMessages.whatsappMessage, 'waMsg')}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                      >
                        {copiedKey === 'waMsg' ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" />
                            <span>Message Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copy Message</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  onClick={() => setInviteModalUser(null)}
                  className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CSV Bulk Import Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 text-blue-600">
              <Upload className="w-5 h-5" />
              <h3 className="font-bold text-sm text-slate-900">Bulk Faculty Import via CSV</h3>
            </div>
            <p className="text-xs text-slate-600">
              Paste CSV records in the format: <br />
              <code className="text-blue-600 bg-blue-50 px-1 py-0.5 rounded font-mono">
                EmployeeID, FullName, Email, Designation, Qualification, [InitialPassword]
              </code>
            </p>

            <textarea
              rows={6}
              value={csvInput}
              onChange={(e) => setCsvInput(e.target.value)}
              placeholder="GIITS-CSE-021, Dr. M. Prasad, prasad.cse@giits.edu.in, Associate Professor, Ph.D., Giits@2026&#10;GIITS-CSE-022, Ms. K. Sravani, sravani.cse@giits.edu.in, Assistant Professor, M.Tech"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">
              Note: If InitialPassword is omitted, a secure random initial password will be automatically assigned.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setCsvModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCsvImport}
                disabled={!csvInput.trim()}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                Import Faculty
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Permanent Delete Confirmation Modal */}
      {isPrincipal && deleteTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-rose-200 max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 text-rose-700">
                <div className="w-9 h-9 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Delete Faculty Permanently</h3>
                  <p className="text-[11px] text-slate-500">
                    {deleteTargetUser.fullName} ({deleteTargetUser.employeeId})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                disabled={isDeletingUser}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1.5">
              <p className="font-bold">This action cannot be undone.</p>
              <p className="text-[11px] leading-relaxed text-rose-800">
                Deleting <strong>{deleteTargetUser.fullName}</strong> ({deleteTargetUser.email}) permanently removes their faculty account, timetable slots, 5-unit syllabus records, daily activity logs, and leave records. Use Deactivate instead if you need to keep historical records.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reason (optional, saved to audit log)
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="e.g. Duplicate entry or resigned prior to joining"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Type <span className="font-mono text-rose-700">DELETE</span> to confirm
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                disabled={isDeletingUser}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPermanentDelete}
                disabled={
                  isDeletingUser || deleteConfirmText.trim().toUpperCase() !== 'DELETE'
                }
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingUser ? 'Deleting...' : 'Delete Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
