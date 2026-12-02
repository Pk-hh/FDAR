import type { User } from '@/types';

export interface CourseOutcome {
  code: string;
  description: string;
}

export interface SyllabusUnit {
  unitNumber: number;
  title: string;
  topicsCount: number;
  coveredCount: number;
  isCompleted?: boolean;
}

export interface SubjectSyllabus {
  id?: string;
  subjectCode: string;
  subjectName: string;
  departmentId: string;
  facultyId?: string;
  facultyName?: string;
  totalUnits: number;
  courseOutcomes: CourseOutcome[];
  units: SyllabusUnit[];
}

// Clean production state: no mock subjects pre-seeded
export const INITIAL_SYLLABUS_DATA: SubjectSyllabus[] = [];

export function makeSyllabusId(subjectName: string, facultyId?: string): string {
  const slug = subjectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return facultyId ? `syl_${facultyId}_${slug}` : `syl_${slug}`;
}

export function generateSubjectCode(subjectName: string): string {
  const words = subjectName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials = words
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 4);
  return initials ? `${initials}101` : 'SUB101';
}

export function isUnitCompleted(unit: SyllabusUnit): boolean {
  return Boolean(unit.isCompleted || (unit.topicsCount > 0 && unit.coveredCount >= unit.topicsCount));
}

export function getCompletedUnitsCount(subject: SubjectSyllabus): number {
  return subject.units.filter((u) => isUnitCompleted(u)).length;
}

export function createDefaultFiveUnitSyllabus(
  subjectName: string,
  departmentId: string,
  facultyId?: string,
  facultyName?: string,
  completedUnitsCount = 0,
  subjectCode?: string
): SubjectSyllabus {
  const cleanName = subjectName.trim();
  const clampedCompleted = Math.max(0, Math.min(5, completedUnitsCount));

  const units: SyllabusUnit[] = [1, 2, 3, 4, 5].map((num) => {
    const done = num <= clampedCompleted;
    return {
      unitNumber: num,
      title: `Unit ${num}: ${cleanName} Module ${num}`,
      topicsCount: 8,
      coveredCount: done ? 8 : 0,
      isCompleted: done,
    };
  });

  return {
    id: makeSyllabusId(cleanName, facultyId),
    subjectCode: subjectCode?.trim() || generateSubjectCode(cleanName),
    subjectName: cleanName,
    departmentId: departmentId || 'dept_cse',
    facultyId,
    facultyName,
    totalUnits: 5,
    courseOutcomes: [
      { code: 'CO1', description: `Understand foundational principles and concepts of ${cleanName}.` },
      { code: 'CO2', description: `Apply core methodologies and analytical techniques in ${cleanName}.` },
      { code: 'CO3', description: `Analyze problem statements and design solutions using ${cleanName}.` },
      { code: 'CO4', description: `Evaluate performance, constraints, and real-world applications of ${cleanName}.` },
      { code: 'CO5', description: `Synthesize advanced topics and industry practices in ${cleanName}.` },
    ],
    units,
  };
}

export function syncSyllabusListForUsers(
  users: User[],
  existingList: SubjectSyllabus[]
): { list: SubjectSyllabus[]; changed: boolean } {
  // Build authoritative map of currently assigned (facultyId, subjectName) pairs
  const validPairKeys = new Set<string>();
  const activeUsers = users.filter((u) => u.isActive && u.role !== 'principal');

  for (const user of activeUsers) {
    for (const subj of user.assignedSubjects || []) {
      const clean = subj.trim().toLowerCase();
      if (clean) {
        validPairKeys.add(`${user.uid}__${clean}`);
      }
    }
  }

  // Retain only syllabus records tied to an active user's currently assigned subjects (drops all mock/orphaned items)
  const next: SubjectSyllabus[] = existingList
    .filter((s) => {
      if (!s.facultyId) return false;
      const key = `${s.facultyId}__${s.subjectName.toLowerCase().trim()}`;
      return validPairKeys.has(key);
    })
    .map((s) => ({
      ...s,
      id: s.id || makeSyllabusId(s.subjectName, s.facultyId),
      units: s.units.map((u) => ({ ...u, isCompleted: isUnitCompleted(u) })),
    }));

  let changed = next.length !== existingList.length;

  for (const user of activeUsers) {
    const subjects = user.assignedSubjects || [];
    for (const subj of subjects) {
      const clean = subj.trim();
      if (!clean) continue;
      const exists = next.some(
        (item) =>
          item.facultyId === user.uid &&
          item.subjectName.toLowerCase().trim() === clean.toLowerCase()
      );
      if (!exists) {
        next.push(
          createDefaultFiveUnitSyllabus(clean, user.departmentId, user.uid, user.fullName, 0)
        );
        changed = true;
      }
    }
  }

  return { list: next, changed };
}
