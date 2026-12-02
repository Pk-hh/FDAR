import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { StorageService } from '@/services/storageService';
import { INITIAL_SYLLABUS_DATA, SubjectSyllabus } from '@/utils/syllabusData';
import {
  BookOpen,
  Award,
  Layers,
  ChevronDown,
  ChevronUp,
  Plus,
  Minus,
} from 'lucide-react';

export const SyllabusCoveragePage: React.FC = () => {
  const { currentUser, role } = useAuth();
  const { departments, dailyLogs } = useCollege();
  const [syllabusList, setSyllabusList] = useState<SubjectSyllabus[]>(INITIAL_SYLLABUS_DATA);
  const [expandedSubject, setExpandedSubject] = useState<string>(
    INITIAL_SYLLABUS_DATA[0]?.subjectCode || ''
  );
  const [selectedDept, setSelectedDept] = useState<string>(
    role === 'principal' ? 'all' : currentUser?.departmentId || 'all'
  );

  useEffect(() => {
    let mounted = true;
    StorageService.getSyllabusData().then((data) => {
      if (mounted && data.length > 0) {
        setSyllabusList(data);
        setExpandedSubject(data[0].subjectCode);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const isFaculty = role === 'faculty';
  const isPrincipal = role === 'principal';

  // Filter subjects cleanly without `|| true` short-circuit
  const filtered = useMemo(() => {
    return syllabusList.filter((s) => {
      if (selectedDept !== 'all' && s.departmentId !== selectedDept) return false;
      if (isFaculty) {
        const assigned = currentUser?.assignedSubjects || [];
        if (assigned.length > 0) {
          return assigned.some(
            (sub) =>
              sub.toLowerCase().includes(s.subjectName.toLowerCase()) ||
              s.subjectName.toLowerCase().includes(sub.toLowerCase()) ||
              sub.toLowerCase().includes(s.subjectCode.toLowerCase())
          );
        }
        return !currentUser?.departmentId || s.departmentId === currentUser.departmentId;
      }
      return true;
    });
  }, [syllabusList, selectedDept, isFaculty, currentUser?.assignedSubjects, currentUser?.departmentId]);

  // Count how many DailyLog periods reference each CO (CO1-CO5)
  const coCountsBySubject = useMemo(() => {
    const map = new Map<string, Record<string, number>>();
    dailyLogs.forEach((log) => {
      log.periods.forEach((p) => {
        const subjKey = (p.subjectName || p.subjectCode || '').toLowerCase();
        const co = p.coTarget || (p.workTitle && /^CO[1-5]$/.test(p.workTitle) ? p.workTitle : '');
        if (!subjKey || !co) return;
        const entry = map.get(subjKey) || {};
        entry[co] = (entry[co] || 0) + 1;
        map.set(subjKey, entry);
      });
    });
    return map;
  }, [dailyLogs]);

  const handleAdjustUnitCount = async (
    subjectCode: string,
    unitNumber: number,
    delta: number
  ) => {
    const next = syllabusList.map((subj) => {
      if (subj.subjectCode !== subjectCode) return subj;
      return {
        ...subj,
        units: subj.units.map((u) => {
          if (u.unitNumber !== unitNumber) return u;
          const clamped = Math.max(0, Math.min(u.topicsCount, u.coveredCount + delta));
          return { ...u, coveredCount: clamped };
        }),
      };
    });
    setSyllabusList(next);
    await StorageService.saveSyllabusData(next);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            <span>Syllabus &amp; Course Outcome (CO) Coverage Tracker</span>
          </h2>
          <p className="text-xs text-slate-500">
            Track unit-wise completion, live Daily Register CO attainment counts, and NAAC/NBA course file progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPrincipal && (
            <select
              aria-label="Filter syllabus by department"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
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
          <span className="px-3 py-1 rounded-xl bg-blue-50 text-blue-800 font-bold text-xs border border-blue-200">
            NAAC Criterion 2 Compliant
          </span>
        </div>
      </div>

      {/* Syllabus Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-2 text-slate-400">
          <BookOpen className="w-8 h-8 mx-auto opacity-50" />
          <p className="text-xs font-medium text-slate-600">
            No syllabus templates found for your current subject or department filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((subject) => {
            const isExpanded = expandedSubject === subject.subjectCode;
            const totalTopics = subject.units.reduce((acc, u) => acc + u.topicsCount, 0);
            const totalCovered = subject.units.reduce((acc, u) => acc + u.coveredCount, 0);
            const percent = totalTopics > 0 ? Math.round((totalCovered / totalTopics) * 100) : 0;

            // Match CO log counts by subject name or code
            const loggedCoMap: Record<string, number> = {};
            coCountsBySubject.forEach((counts, key) => {
              if (
                key.includes(subject.subjectName.toLowerCase()) ||
                key.includes(subject.subjectCode.toLowerCase())
              ) {
                Object.entries(counts).forEach(([co, cnt]) => {
                  loggedCoMap[co] = (loggedCoMap[co] || 0) + cnt;
                });
              }
            });

            return (
              <div
                key={subject.subjectCode}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedSubject(isExpanded ? '' : subject.subjectCode)}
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
                    </div>
                    <p className="text-xs text-slate-500">
                      {subject.totalUnits} Units Total • {totalCovered} of {totalTopics} Topics Covered
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="font-bold text-sm text-slate-900">{percent}%</div>
                      <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all"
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
                    {/* Course Outcomes (CO1 to CO5) */}
                    <div className="pt-4">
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

                    {/* Units Progress Bars with Interactive Adjustment */}
                    <div>
                      <h4 className="font-bold text-xs mb-2 flex items-center gap-1.5 uppercase tracking-wider text-slate-500">
                        <Layers className="w-4 h-4 text-blue-500" />
                        <span>Unit-wise Coverage Analysis</span>
                      </h4>

                      <div className="space-y-2.5">
                        {subject.units.map((unit) => {
                          const unitPercent =
                            unit.topicsCount > 0
                              ? Math.round((unit.coveredCount / unit.topicsCount) * 100)
                              : 0;
                          return (
                            <div
                              key={unit.unitNumber}
                              className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-slate-800">
                                  Unit {unit.unitNumber}: {unit.title}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    aria-label={`Decrease covered topics for Unit ${unit.unitNumber}`}
                                    disabled={unit.coveredCount <= 0}
                                    onClick={() =>
                                      handleAdjustUnitCount(
                                        subject.subjectCode,
                                        unit.unitNumber,
                                        -1
                                      )
                                    }
                                    className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="font-mono font-semibold text-slate-600 min-w-[115px] text-center">
                                    {unit.coveredCount}/{unit.topicsCount} Topics ({unitPercent}%)
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Increase covered topics for Unit ${unit.unitNumber}`}
                                    disabled={unit.coveredCount >= unit.topicsCount}
                                    onClick={() =>
                                      handleAdjustUnitCount(
                                        subject.subjectCode,
                                        unit.unitNumber,
                                        1
                                      )
                                    }
                                    className="p-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 disabled:opacity-40"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    unitPercent === 100 ? 'bg-emerald-500' : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${unitPercent}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
