import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { useToast } from '@/components/ToastProvider';
import { StorageService } from '@/services/storageService';
import { Substitution, TimetableEntry } from '@/types';
import { getAcademicTimings } from '@/utils/collegeData';
import { UserCheck, Plus, X, Calendar, AlertCircle } from 'lucide-react';

export const SubstitutionMarketplace: React.FC = () => {
  const { currentUser } = useAuth();
  const { users, settings, timingState, refreshAll } = useCollege();
  const toast = useToast();

  const deptId = currentUser?.departmentId || '';
  const deptFaculty = useMemo(
    () =>
      users.filter(
        (u) => (!deptId || u.departmentId === deptId) && u.role === 'faculty' && u.isActive
      ),
    [users, deptId]
  );

  const academicTimings = useMemo(
    () => getAcademicTimings(settings?.timings),
    [settings?.timings]
  );

  const [substitutions, setSubstitutions] = useState<Substitution[]>([]);
  const [timetables, setTimetables] = useState<TimetableEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(timingState.dateKey);

  const [modalOpen, setModalOpen] = useState(false);
  const [reqPeriod, setReqPeriod] = useState(1);
  const [reqSubject, setReqSubject] = useState('');
  const [reqSection, setReqSection] = useState('A');
  const [reqSubstituteId, setReqSubstituteId] = useState('');
  const [reqReason, setReqReason] = useState('');

  useEffect(() => {
    let mounted = true;
    async function load() {
      setIsLoading(true);
      try {
        const [subs, tts] = await Promise.all([
          StorageService.getSubstitutions(deptId || undefined),
          StorageService.getTimetables(deptId || undefined),
        ]);
        if (mounted) {
          setSubstitutions(subs);
          setTimetables(tts);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [deptId]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const requestDayName = useMemo(() => {
    const d = new Date(`${selectedDate}T00:00:00`);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[d.getDay()] || timingState.dayName;
  }, [selectedDate, timingState.dayName]);

  // Filter faculty who are free during the selected period on that day
  const eligibleSubstitutes = useMemo(() => {
    const busyIds = new Set(
      timetables
        .filter(
          (tt) =>
            tt.day.toLowerCase() === requestDayName.toLowerCase() && tt.periodNumber === reqPeriod
        )
        .map((tt) => tt.facultyId)
    );
    return deptFaculty
      .filter((f) => f.uid !== currentUser?.uid)
      .map((f) => ({
        ...f,
        isBusyInTimetable: busyIds.has(f.uid),
      }))
      .sort((a, b) => Number(a.isBusyInTimetable) - Number(b.isBusyInTimetable));
  }, [deptFaculty, currentUser?.uid, timetables, requestDayName, reqPeriod]);

  useEffect(() => {
    if (modalOpen && eligibleSubstitutes.length > 0 && !reqSubstituteId) {
      const firstFree = eligibleSubstitutes.find((f) => !f.isBusyInTimetable) || eligibleSubstitutes[0];
      setReqSubstituteId(firstFree.uid);
    }
  }, [modalOpen, eligibleSubstitutes, reqSubstituteId]);

  const displayedSubstitutions = useMemo(
    () => substitutions.filter((s) => !selectedDate || s.date === selectedDate),
    [substitutions, selectedDate]
  );

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !reqSubstituteId) {
      toast.warning('Please select a covering faculty member.');
      return;
    }

    const target = deptFaculty.find((f) => f.uid === reqSubstituteId);
    const newSub: Substitution = {
      id: 'sub_' + Date.now(),
      date: selectedDate,
      periodNumber: reqPeriod,
      originalFacultyId: currentUser.uid,
      originalFacultyName: currentUser.fullName,
      substituteFacultyId: reqSubstituteId,
      substituteFacultyName: target?.fullName || 'Faculty Member',
      departmentId: deptId || target?.departmentId || '',
      subjectName: reqSubject.trim(),
      section: reqSection.trim() || 'A',
      status: 'assigned',
      reason: reqReason.trim(),
      createdAt: new Date().toISOString(),
    };

    try {
      await StorageService.saveSubstitution(newSub, currentUser);
      setSubstitutions((prev) => [newSub, ...prev]);
      setModalOpen(false);
      setReqSubject('');
      setReqReason('');
      await refreshAll();
      toast.success(`Substitution assigned to ${newSub.substituteFacultyName} and notified!`);
    } catch (err: any) {
      toast.error('Failed to assign substitution: ' + err.message);
    }
  };

  const handleMarkComplete = async (sub: Substitution) => {
    const updated: Substitution = { ...sub, status: 'completed' };
    await StorageService.saveSubstitution(updated, currentUser || undefined);
    setSubstitutions((prev) => prev.map((s) => (s.id === sub.id ? updated : s)));
    toast.success('Substitution marked as completed.');
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-blue-600" />
            <span>Class Substitution Marketplace & Exchange</span>
          </h2>
          <p className="text-xs text-slate-500">
            Request colleague class coverage during approved leave/on-duty and track substitution completions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700"
          />
          <button
            onClick={() => {
              const firstFree =
                eligibleSubstitutes.find((f) => !f.isBusyInTimetable) || eligibleSubstitutes[0];
              setReqSubstituteId(firstFree?.uid || '');
              setModalOpen(true);
            }}
            className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Request Substitution</span>
          </button>
        </div>
      </div>

      {/* Substitutions Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
            Department Substitutions ({selectedDate || 'All Dates'})
          </h3>
          <span className="text-[11px] text-slate-500">
            {displayedSubstitutions.length} Recorded Allocations
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-slate-400 text-xs">Loading substitution records...</div>
        ) : displayedSubstitutions.length === 0 ? (
          <div className="p-8 text-center text-slate-400 space-y-2">
            <Calendar className="w-8 h-8 mx-auto opacity-50" />
            <p className="text-xs font-medium text-slate-500">
              No substitutions scheduled for {selectedDate || 'this period'}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Period</th>
                  <th className="py-2.5 px-4">Class & Subject</th>
                  <th className="py-2.5 px-4">Absent Faculty</th>
                  <th className="py-2.5 px-4">Covering Faculty</th>
                  <th className="py-2.5 px-4">Reason</th>
                  <th className="py-2.5 px-4 text-right">Status / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedSubstitutions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4 font-bold text-slate-900">Period {sub.periodNumber}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      {sub.subjectName} (Sec {sub.section})
                    </td>
                    <td className="py-3 px-4 text-slate-600">{sub.originalFacultyName}</td>
                    <td className="py-3 px-4 font-semibold text-blue-700">
                      {sub.substituteFacultyName}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{sub.reason || '-'}</td>
                    <td className="py-3 px-4 text-right">
                      {sub.status === 'completed' ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold uppercase text-[10px]">
                          Completed
                        </span>
                      ) : (
                        <button
                          onClick={() => handleMarkComplete(sub)}
                          className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] transition"
                        >
                          Mark Handled
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Request Substitution Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-900">Request Class Coverage</h3>
              <button
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Period Number</label>
                <select
                  value={reqPeriod}
                  onChange={(e) => setReqPeriod(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                >
                  {academicTimings.map((t) => (
                    <option key={t.periodNumber} value={t.periodNumber}>
                      Period {t.periodNumber} ({t.startTime} – {t.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Subject Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Database Management Systems"
                    value={reqSubject}
                    onChange={(e) => setReqSubject(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Section</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. III-A"
                    value={reqSection}
                    onChange={(e) => setReqSection(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Department Faculty Member ({requestDayName} P{reqPeriod})
                </label>
                {eligibleSubstitutes.length === 0 ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>No other active faculty members found in your department.</span>
                  </div>
                ) : (
                  <select
                    value={reqSubstituteId}
                    onChange={(e) => setReqSubstituteId(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  >
                    {eligibleSubstitutes.map((f) => (
                      <option key={f.uid} value={f.uid}>
                        {f.fullName} ({f.employeeId}) •{' '}
                        {f.isBusyInTimetable ? 'Scheduled Class' : 'Free Period'}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason for Leave / OD</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Medical appointment / JNTU Valuation Duty"
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={eligibleSubstitutes.length === 0 || !reqSubstituteId}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  Submit Substitution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
