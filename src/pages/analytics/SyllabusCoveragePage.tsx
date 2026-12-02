import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { useToast } from '@/components/ToastProvider';
import { StorageService } from '@/services/storageService';
import {
  INITIAL_SYLLABUS_DATA,
  SubjectSyllabus,
  createDefaultFiveUnitSyllabus,
  getCompletedUnitsCount,
  isUnitCompleted,
  makeSyllabusId,
} from '@/utils/syllabusData';
import {
  BookOpen,
  Award,
  Layers,
  ChevronDown,
  ChevronUp,
  Plus,
  Minus,
  CheckCircle2,
  X,
  User as UserIcon,
} from 'lucide-react';

export const SyllabusCoveragePage: React.FC = () => {
  const { currentUser, role } = useAuth();
  const { departments, users, dailyLogs } = useCollege();
  const toast = useToast();

  const [syllabusList, setSyllabusList] = useState<SubjectSyllabus[]>(INITIAL_SYLLABUS_DATA);
  const [expandedSubject, setExpandedSubject] = useState<string>('');
  const [selectedDept, setSelectedDept] = useState<string>(
    role === 'principal' ? 'all' : currentUser?.departmentId || 'all'
  );
  const [selectedFacultyId, setSelectedFacultyId] = useState<string>(
    role === 'faculty' ? currentUser?.uid || 'all' : 'all'
  );

  // Add Subject Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newFacultyId, setNewFacultyId] = useState(currentUser?.uid || '');
  const [newCompletedUnits, setNewCompletedUnits] = useState(0);

  const isFaculty = role === 'faculty';
  const isPrincipal = role === 'principal';

  // Auto-sync 5-unit syllabi for all faculty assignedSubjects on mount / user changes
  useEffect(() => {
    let mounted = true;
    async function loadAndSync() {
      const synced =
        users.length > 0
          ? await StorageService.syncSyllabusForUsers(users)
          : await StorageService.getSyllabusData();
      if (mounted && synced.length > 0) {
        setSyllabusList(synced);
        setExpandedSubject((prev) => prev || synced[0].id || synced[0].subjectCode);
      }
    }
    loadAndSync();
    return () => {
      mounted = false;
    };
  }, [users]);

  useEffect(() => {
    if (isFaculty && currentUser?.uid) {
      setSelectedFacultyId(currentUser.uid);
      setNewFacultyId(currentUser.uid);
    }
  }, [isFaculty, currentUser?.uid]);

  const facultyOptions = useMemo(
    () =>
      users.filter(
        (u) =>
          u.isActive &&
          u.role !== 'principal' &&
          (selectedDept === 'all' || u.departmentId === selectedDept)
      ),
    [users, selectedDept]
  );

  const filtered = useMemo(() => {
    return syllabusList.filter((s) => {
      if (selectedDept !== 'all' && s.departmentId !== selectedDept) return false;
      if (selectedFacultyId !== 'all') {
        if (s.facultyId) {
          if (s.facultyId !== selectedFacultyId) return false;
        } else {
          // Template subjects without facultyId only show when viewing "All" or if matching assigned subject
          const assigned = currentUser?.assignedSubjects || [];
          if (isFaculty && assigned.length > 0) {
            return assigned.some(
              (sub) =>
                sub.toLowerCase().includes(s.subjectName.toLowerCase()) ||
                s.subjectName.toLowerCase().includes(sub.toLowerCase())
            );
          }
          if (isFaculty) return false;
        }
      }
      return true;
    });
  }, [syllabusList, selectedDept, selectedFacultyId, isFaculty, currentUser?.assignedSubjects]);

  // Summary metrics across filtered subjects
  const summaryStats = useMemo(() => {
    const totalSubjects = filtered.length;
    const totalUnits = filtered.reduce((acc, s) => acc + s.units.length, 0);
    const completedUnits = filtered.reduce((acc, s) => acc + getCompletedUnitsCount(s), 0);
    const completionPct = totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0;
    return { totalSubjects, totalUnits, completedUnits, completionPct };
  }, [filtered]);

  // Count DailyLog CO references
  const coCountsBySubject = useMemo(() => {
    const map = new Map<string, Record<string, number>>();
    dailyLogs.forEach((log) => {
      log.periods.forEach((p) => {
        const subjKey = (p.subjectName || p.subjectCode || '').toLowerCase();
        const co =
          p.coTarget || (p.workTitle && /^CO[1-5]$/.test(p.workTitle) ? p.workTitle : '');
        if (!subjKey || !co) return;
        const entry = map.get(subjKey) || {};
        entry[co] = (entry[co] || 0) + 1;
        map.set(subjKey, entry);
      });
    });
    return map;
  }, [dailyLogs]);

  const persistSyllabus = async (next: SubjectSyllabus[]) => {
    setSyllabusList(next);
    await StorageService.saveSyllabusData(next);
  };

  const getItemKey = (s: SubjectSyllabus) => s.id || makeSyllabusId(s.subjectName, s.facultyId);

  const handleToggleUnitCompleted = async (subjectKey: string, unitNumber: number) => {
    const next = syllabusList.map((subj) => {
      if (getItemKey(subj) !== subjectKey) return subj;
      return {
        ...subj,
        units: subj.units.map((u) => {
          if (u.unitNumber !== unitNumber) return u;
          const nextDone = !isUnitCompleted(u);
          return {
            ...u,
            isCompleted: nextDone,
            coveredCount: nextDone ? u.topicsCount : 0,
          };
        }),
      };
    });
    await persistSyllabus(next);
  };

  const handleAdjustUnitCount = async (
    subjectKey: string,
    unitNumber: number,
    delta: number
  ) => {
    const next = syllabusList.map((subj) => {
      if (getItemKey(subj) !== subjectKey) return subj;
      return {
        ...subj,
        units: subj.units.map((u) => {
          if (u.unitNumber !== unitNumber) return u;
          const clamped = Math.max(0, Math.min(u.topicsCount, u.coveredCount + delta));
          return {
            ...u,
            coveredCount: clamped,
            isCompleted: clamped >= u.topicsCount && u.topicsCount > 0,
          };
        }),
      };
    });
    await persistSyllabus(next);
  };

  const handleUnitTitleChange = async (
    subjectKey: string,
    unitNumber: number,
    newTitle: string
  ) => {
    const next = syllabusList.map((subj) => {
      if (getItemKey(subj) !== subjectKey) return subj;
      return {
        ...subj,
        units: subj.units.map((u) =>
          u.unitNumber === unitNumber ? { ...u, title: newTitle } : u
        ),
      };
    });
    await persistSyllabus(next);
  };

  const handleAddSubjectSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSubjectName.trim();
    if (!cleanName) return;

    const assignedUser = users.find((u) => u.uid === newFacultyId) || currentUser;
    const deptId = assignedUser?.departmentId || (selectedDept !== 'all' ? selectedDept : 'dept_cse');
    const facId = assignedUser?.role !== 'principal' ? assignedUser?.uid : undefined;
    const facName = assignedUser?.role !== 'principal' ? assignedUser?.fullName : undefined;

    const newEntry = createDefaultFiveUnitSyllabus(
      cleanName,
      deptId,
      facId,
      facName,
      newCompletedUnits,
      newSubjectCode
    );

    const newKey = getItemKey(newEntry);
    const exists = syllabusList.some((s) => getItemKey(s) === newKey);
    if (exists) {
      toast.warning(`"${cleanName}" already has a 5-unit syllabus for this faculty member.`);
      return;
    }

    // Also add to user's assignedSubjects if not present
    if (assignedUser && assignedUser.role !== 'principal') {
      const hasSubj = (assignedUser.assignedSubjects || []).some(
        (sub) => sub.toLowerCase() === cleanName.toLowerCase()
      );
      if (!hasSubj) {
        await StorageService.saveUser(
          {
            ...assignedUser,
            assignedSubjects: [...(assignedUser.assignedSubjects || []), cleanName],
          },
          currentUser?.uid || assignedUser.uid
        );
      }
    }

    const next = [newEntry, ...syllabusList];
    await persistSyllabus(next);
    setExpandedSubject(newKey);
    setAddModalOpen(false);
    setNewSubjectName('');
    setNewSubjectCode('');
    setNewCompletedUnits(0);
    toast.success(`Added 5-unit syllabus for "${cleanName}" (${newCompletedUnits}/5 units completed).`);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            <span>5-Unit Syllabus &amp; Course Outcome (CO) Coverage</span>
          </h2>
          <p className="text-xs text-slate-500">
            Every assigned faculty subject includes 5 units. Mark completed units and track topic progress for NAAC &amp; NBA course files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPrincipal && (
            <select
              aria-label="Filter syllabus by department"
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setSelectedFacultyId('all');
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          )}

          {!isFaculty && (
            <select
              aria-label="Filter syllabus by faculty"
              value={selectedFacultyId}
              onChange={(e) => setSelectedFacultyId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <option value="all">All Faculty Members</option>
              {facultyOptions.map((f) => (
                <option key={f.uid} value={f.uid}>
                  {f.fullName} ({f.employeeId})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Subject (5 Units)</span>
          </button>
        </div>
      </div>

      {/* 5-Unit Completion Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Assigned Subjects
          </span>
          <div className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">
            {summaryStats.totalSubjects}
          </div>
          <span className="text-[10px] text-slate-500">5 Units per subject</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Total Syllabus Units
          </span>
          <div className="text-2xl font-black text-blue-600 mt-0.5 tabular-nums">
            {summaryStats.totalUnits}
          </div>
          <span className="text-[10px] text-slate-500">Units 1 to 5</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-emerald-700 block">
            Completed Units
          </span>
          <div className="text-2xl font-black text-emerald-600 mt-0.5 tabular-nums">
            {summaryStats.completedUnits}
          </div>
          <span className="text-[10px] text-emerald-600">
            Out of {summaryStats.totalUnits} units
          </span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-indigo-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-indigo-700 block">
            Unit Completion Rate
          </span>
          <div className="text-2xl font-black text-indigo-600 mt-0.5 tabular-nums">
            {summaryStats.completionPct}%
          </div>
          <span className="text-[10px] text-indigo-500">NAAC Criterion 2</span>
        </div>
      </div>

      {/* Syllabus Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-2 text-slate-400">
          <BookOpen className="w-8 h-8 mx-auto opacity-50" />
          <p className="text-xs font-medium text-slate-600">
            No subjects found for the selected filter. Assign subjects in Faculty Management or click "Add Subject (5 Units)".
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((subject) => {
            const key = getItemKey(subject);
            const isExpanded = expandedSubject === key;
            const totalTopics = subject.units.reduce((acc, u) => acc + u.topicsCount, 0);
            const totalCovered = subject.units.reduce((acc, u) => acc + u.coveredCount, 0);
            const completedUnitsCount = getCompletedUnitsCount(subject);
            const percent = totalTopics > 0 ? Math.round((totalCovered / totalTopics) * 100) : 0;

            const loggedCoMap: Record<string, number> = {};
            coCountsBySubject.forEach((counts, subjKey) => {
              if (
                subjKey.includes(subject.subjectName.toLowerCase()) ||
                subjKey.includes(subject.subjectCode.toLowerCase())
              ) {
                Object.entries(counts).forEach(([co, cnt]) => {
                  loggedCoMap[co] = (loggedCoMap[co] || 0) + cnt;
                });
              }
            });

            return (
              <div
                key={key}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedSubject(isExpanded ? '' : key)}
                  className="w-full text-left p-5 flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/60 transition"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                        {subject.subjectCode}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900 truncate">
                        {subject.subjectName}
                      </h3>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          completedUnitsCount === 5
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {completedUnitsCount} / {subject.units.length} Units Completed
                      </span>
                      {subject.facultyName && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          <UserIcon className="w-3 h-3 text-slate-500" />
                          {subject.facultyName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {subject.units.length} Units Total • {totalCovered} of {totalTopics} Topics Covered
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="font-bold text-sm text-slate-900">{percent}%</div>
                      <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full transition-all ${
                            percent === 100 ? 'bg-emerald-500' : 'bg-blue-600'
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="p-5 pt-0 border-t border-slate-100 space-y-4 text-xs">
                    {/* Units Progress & Completion Toggle */}
                    <div className="pt-4">
                      <h4 className="font-bold text-xs mb-2.5 flex items-center gap-1.5 uppercase tracking-wider text-slate-500">
                        <Layers className="w-4 h-4 text-blue-500" />
                        <span>5-Unit Syllabus &amp; Completed Units Tracker</span>
                      </h4>

                      <div className="space-y-2.5">
                        {subject.units.map((unit) => {
                          const done = isUnitCompleted(unit);
                          const unitPercent =
                            unit.topicsCount > 0
                              ? Math.round((unit.coveredCount / unit.topicsCount) * 100)
                              : 0;
                          return (
                            <div
                              key={unit.unitNumber}
                              className={`p-3 rounded-xl border space-y-2 transition ${
                                done
                                  ? 'border-emerald-200 bg-emerald-50/30'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                                  <span
                                    className={`px-2 py-0.5 rounded font-bold text-[10px] shrink-0 ${
                                      done
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-200 text-slate-700'
                                    }`}
                                  >
                                    UNIT {unit.unitNumber}
                                  </span>
                                  <input
                                    type="text"
                                    aria-label={`Unit ${unit.unitNumber} title`}
                                    value={unit.title}
                                    onChange={(e) =>
                                      handleUnitTitleChange(key, unit.unitNumber, e.target.value)
                                    }
                                    className="w-full font-bold text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 py-0.5 text-xs"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      aria-label={`Decrease covered topics for Unit ${unit.unitNumber}`}
                                      disabled={unit.coveredCount <= 0}
                                      onClick={() =>
                                        handleAdjustUnitCount(key, unit.unitNumber, -1)
                                      }
                                      className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="font-mono font-semibold text-slate-600 min-w-[100px] text-center">
                                      {unit.coveredCount}/{unit.topicsCount} ({unitPercent}%)
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Increase covered topics for Unit ${unit.unitNumber}`}
                                      disabled={unit.coveredCount >= unit.topicsCount}
                                      onClick={() =>
                                        handleAdjustUnitCount(key, unit.unitNumber, 1)
                                      }
                                      className="p-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 disabled:opacity-40"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleUnitCompleted(key, unit.unitNumber)}
                                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 transition cursor-pointer ${
                                      done
                                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                        : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700 border border-slate-200'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{done ? 'Completed' : 'Mark Complete'}</span>
                                  </button>
                                </div>
                              </div>

                              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    done ? 'bg-emerald-500' : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${unitPercent}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Course Outcomes (CO1 to CO5) */}
                    <div>
                      <h4 className="font-bold text-xs mb-2 flex items-center gap-1.5 uppercase tracking-wider text-slate-500">
                        <Award className="w-4 h-4 text-amber-500" />
                        <span>Course Outcomes (CO) &amp; Logged FDAR Sessions</span>
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {subject.courseOutcomes.map((co) => (
                          <div
                            key={co.code}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-blue-600 text-xs">{co.code}</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                                {loggedCoMap[co.code] || 0} logged period(s)
                              </span>
                            </div>
                            <p className="text-slate-600 leading-relaxed text-[11px]">
                              {co.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Subject (5 Units) Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-900">
                Add Subject with 5-Unit Syllabus
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubjectSyllabus} className="space-y-3 text-xs">
              {!isFaculty && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Assign to Faculty Member
                  </label>
                  <select
                    value={newFacultyId}
                    onChange={(e) => setNewFacultyId(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  >
                    {facultyOptions.map((f) => (
                      <option key={f.uid} value={f.uid}>
                        {f.fullName} ({f.employeeId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Subject Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Compiler Design"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Subject Code (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. CS501PC"
                    value={newSubjectCode}
                    onChange={(e) => setNewSubjectCode(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Completed Units (of 5)
                  </label>
                  <select
                    value={newCompletedUnits}
                    onChange={(e) => setNewCompletedUnits(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-blue-700"
                  >
                    {[0, 1, 2, 3, 4, 5].map((u) => (
                      <option key={u} value={u}>
                        {u} / 5 Units Completed
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  Create 5-Unit Syllabus
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
