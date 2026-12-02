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

export const INITIAL_SYLLABUS_DATA: SubjectSyllabus[] = [
  {
    id: 'syl_cs301pc',
    subjectCode: 'CS301PC',
    subjectName: 'Database Management Systems',
    departmentId: 'dept_cse',
    totalUnits: 5,
    courseOutcomes: [
      { code: 'CO1', description: 'Understand fundamental concepts of Database Management Systems and Entity-Relationship modeling.' },
      { code: 'CO2', description: 'Formulate relational algebra and SQL queries for data definition and manipulation.' },
      { code: 'CO3', description: 'Design database schema using functional dependencies and normalization techniques (1NF, 2NF, 3NF, BCNF).' },
      { code: 'CO4', description: 'Analyze transaction processing, ACID properties, concurrency control, and recovery methods.' },
      { code: 'CO5', description: 'Evaluate file indexing techniques, B/B+ trees, and query optimization strategies.' },
    ],
    units: [
      { unitNumber: 1, title: 'Introduction to DBMS & ER Modeling', topicsCount: 8, coveredCount: 8, isCompleted: true },
      { unitNumber: 2, title: 'Relational Model & Advanced SQL', topicsCount: 10, coveredCount: 10, isCompleted: true },
      { unitNumber: 3, title: 'Schema Refinement & Normalization (1NF-BCNF)', topicsCount: 9, coveredCount: 7, isCompleted: false },
      { unitNumber: 4, title: 'Transaction Management & Concurrency Control', topicsCount: 8, coveredCount: 3, isCompleted: false },
      { unitNumber: 5, title: 'Indexing, Hashing & Query Optimization', topicsCount: 7, coveredCount: 0, isCompleted: false },
    ],
  },
  {
    id: 'syl_cs302pc',
    subjectCode: 'CS302PC',
    subjectName: 'Operating Systems',
    departmentId: 'dept_cse',
    totalUnits: 5,
    courseOutcomes: [
      { code: 'CO1', description: 'Examine OS structure, system calls, and computer system architecture.' },
      { code: 'CO2', description: 'Evaluate CPU scheduling algorithms, process synchronization, and deadlock prevention.' },
      { code: 'CO3', description: 'Analyze memory management, paging, segmentation, and virtual memory page replacement.' },
      { code: 'CO4', description: 'Understand mass storage structure, disk scheduling, and file system interface.' },
      { code: 'CO5', description: 'Assess OS security, protection mechanisms, and distributed OS principles.' },
    ],
    units: [
      { unitNumber: 1, title: 'OS Architecture & Process Management', topicsCount: 8, coveredCount: 8, isCompleted: true },
      { unitNumber: 2, title: 'CPU Scheduling & Process Synchronization', topicsCount: 10, coveredCount: 8, isCompleted: false },
      { unitNumber: 3, title: 'Deadlocks & Memory Management', topicsCount: 9, coveredCount: 4, isCompleted: false },
      { unitNumber: 4, title: 'Virtual Memory & File Systems', topicsCount: 8, coveredCount: 0, isCompleted: false },
      { unitNumber: 5, title: 'Disk Management, Protection & Security', topicsCount: 7, coveredCount: 0, isCompleted: false },
    ],
  },
  {
    id: 'syl_cs305pc',
    subjectCode: 'CS305PC',
    subjectName: 'Web Development Lab',
    departmentId: 'dept_cse',
    totalUnits: 5,
    courseOutcomes: [
      { code: 'CO1', description: 'Design responsive static user interfaces with HTML5 and modern CSS3.' },
      { code: 'CO2', description: 'Implement dynamic DOM manipulation and asynchronous data fetching with JavaScript.' },
      { code: 'CO3', description: 'Develop single page web applications using React.js and modern state management.' },
      { code: 'CO4', description: 'Integrate cloud authentication and NoSQL cloud databases using Firebase.' },
      { code: 'CO5', description: 'Deploy and evaluate production-ready web apps with PWA offline caching.' },
    ],
    units: [
      { unitNumber: 1, title: 'HTML5, Responsive CSS Grid & Flexbox', topicsCount: 6, coveredCount: 6, isCompleted: true },
      { unitNumber: 2, title: 'Modern JavaScript ES6+ & Fetch API', topicsCount: 6, coveredCount: 6, isCompleted: true },
      { unitNumber: 3, title: 'React Hooks, Props & Component Lifecycle', topicsCount: 8, coveredCount: 6, isCompleted: false },
      { unitNumber: 4, title: 'Firebase Authentication & Cloud Firestore', topicsCount: 6, coveredCount: 3, isCompleted: false },
      { unitNumber: 5, title: 'Full Stack Integration, PWA & Cloud Deployment', topicsCount: 6, coveredCount: 1, isCompleted: false },
    ],
  },
  {
    id: 'syl_ec301pc',
    subjectCode: 'EC301PC',
    subjectName: 'Analog Circuits',
    departmentId: 'dept_ece',
    totalUnits: 5,
    courseOutcomes: [
      { code: 'CO1', description: 'Analyze small-signal low-frequency models of BJT and FET amplifiers.' },
      { code: 'CO2', description: 'Design multistage amplifiers and feedback amplifiers with stability criteria.' },
      { code: 'CO3', description: 'Evaluate operational amplifier circuits, filters, and multivibrators.' },
      { code: 'CO4', description: 'Design tuned amplifiers and voltage regulators.' },
      { code: 'CO5', description: 'Analyze power amplifiers and distortion parameters.' },
    ],
    units: [
      { unitNumber: 1, title: 'Transistor Amplifiers Analysis', topicsCount: 8, coveredCount: 8, isCompleted: true },
      { unitNumber: 2, title: 'Feedback Amplifiers & Oscillators', topicsCount: 8, coveredCount: 7, isCompleted: false },
      { unitNumber: 3, title: 'Operational Amplifiers & Linear Applications', topicsCount: 8, coveredCount: 5, isCompleted: false },
      { unitNumber: 4, title: 'Active Filters & Multivibrators', topicsCount: 7, coveredCount: 2, isCompleted: false },
      { unitNumber: 5, title: 'Large Signal / Power Amplifiers', topicsCount: 6, coveredCount: 0, isCompleted: false },
    ],
  },
];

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
  const template = INITIAL_SYLLABUS_DATA.find(
    (t) =>
      t.subjectName.toLowerCase() === cleanName.toLowerCase() ||
      t.subjectCode.toLowerCase() === cleanName.toLowerCase()
  );

  const baseUnits: SyllabusUnit[] = template
    ? template.units.map((u) => ({ ...u }))
    : [1, 2, 3, 4, 5].map((num) => ({
        unitNumber: num,
        title: `Unit ${num}: ${cleanName} Module ${num}`,
        topicsCount: 8,
        coveredCount: 0,
        isCompleted: false,
      }));

  const clampedCompleted = Math.max(0, Math.min(5, completedUnitsCount));
  const units = baseUnits.map((u) => {
    if (u.unitNumber <= clampedCompleted) {
      return { ...u, coveredCount: u.topicsCount, isCompleted: true };
    }
    if (completedUnitsCount > 0) {
      return { ...u, coveredCount: 0, isCompleted: false };
    }
    return { ...u, isCompleted: isUnitCompleted(u) };
  });

  return {
    id: makeSyllabusId(cleanName, facultyId),
    subjectCode: subjectCode?.trim() || template?.subjectCode || generateSubjectCode(cleanName),
    subjectName: cleanName,
    departmentId: departmentId || template?.departmentId || 'dept_cse',
    facultyId,
    facultyName,
    totalUnits: 5,
    courseOutcomes: template
      ? template.courseOutcomes.map((c) => ({ ...c }))
      : [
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
  const next: SubjectSyllabus[] = existingList.map((s) => ({
    ...s,
    id: s.id || makeSyllabusId(s.subjectName, s.facultyId),
    units: s.units.map((u) => ({ ...u, isCompleted: isUnitCompleted(u) })),
  }));
  let changed = false;

  for (const user of users) {
    if (!user.isActive || user.role === 'principal') continue;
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
