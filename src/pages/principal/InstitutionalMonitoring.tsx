import React, { useEffect, useMemo, useState } from 'react';
import { useCollege } from '@/contexts/CollegeContext';
import { DailyLog, PeriodEntry, User } from '@/types';
import { getActivityColor } from '@/utils/activities';
import { getAcademicTimings } from '@/utils/collegeData';
import { Layers, Search, X } from 'lucide-react';

interface InstitutionalMonitoringProps {
  onOpenReviewModal: (log: DailyLog) => void;
  initialDepartmentId?: string;
  initialDate?: string;
  initialStatusFilter?: string;
}

function getStatusBadgeMeta(status?: string) {
  switch (status) {
    case 'approved':
      return { cls: 'bg-emerald-100 text-emerald-800', label: 'Approved' };
    case 'submitted':
      return { cls: 'bg-blue-100 text-blue-800', label: 'Submitted' };
    case 'under_review':
      return { cls: 'bg-indigo-100 text-indigo-800', label: 'Under Review' };
    case 'returned_for_correction':
      return { cls: 'bg-rose-100 text-rose-800', label: 'Returned' };
    case 'draft':
      return { cls: 'bg-amber-100 text-amber-800', label: 'Draft' };
    default:
      return { cls: 'bg-slate-100 text-slate-600', label: 'No Entry' };
  }
}

export const InstitutionalMonitoring: React.FC<InstitutionalMonitoringProps> = ({
  onOpenReviewModal,
  initialDepartmentId,
  initialDate,
  initialStatusFilter,
}) => {
  const { timingState, departments, users, dailyLogs, settings } = useCollege();

  const [selectedDate, setSelectedDate] = useState<string>(initialDate || timingState.dateKey);
  const [selectedDept, setSelectedDept] = useState<string>(initialDepartmentId || 'all');
  const [selectedRole, setSelectedRole] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>(initialStatusFilter || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCell, setSelectedCell] = useState<{
    staff: User;
    period: PeriodEntry;
  } | null>(null);

  useEffect(() => {
    if (initialDepartmentId) setSelectedDept(initialDepartmentId);
  }, [initialDepartmentId]);

  useEffect(() => {
    if (initialDate) setSelectedDate(initialDate);
  }, [initialDate]);

  useEffect(() => {
    if (initialStatusFilter) setSelectedStatus(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    if (!selectedCell) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCell(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCell]);

  const academicTimings = useMemo(() => getAcademicTimings(settings?.timings), [settings?.timings]);

  // Active faculty & HODs
  const staffList = useMemo(
    () => users.filter((u) => (u.role === 'faculty' || u.role === 'hod') && u.isActive),
    [users]
  );

  const logsByStaffId = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const l of dailyLogs) {
      if (l.date === selectedDate) map.set(l.facultyId, l);
    }
    return map;
  }, [dailyLogs, selectedDate]);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staffList.filter((u) => {
      if (selectedDept !== 'all' && u.departmentId !== selectedDept) return false;
      if (selectedRole !== 'all' && u.role !== selectedRole) return false;
      if (q) {
        if (!u.fullName.toLowerCase().includes(q) && !u.employeeId.toLowerCase().includes(q)) {
          return false;
        }
      }
      if (selectedStatus !== 'all') {
        const log = logsByStaffId.get(u.uid);
        if (selectedStatus === 'unlogged') {
          if (log) return false;
        } else if (log?.submissionStatus !== selectedStatus) {
          return false;
        }
      }
      return true;
    });
  }, [staffList, selectedDept, selectedRole, searchQuery, selectedStatus, logsByStaffId]);

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header and Filter Bar */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-600" />
              <span>College-Wide Academic Monitoring Matrix</span>
            </h2>
            <p className="text-xs text-slate-500">
              Showing {filteredStaff.length} of {staffList.length} active faculty &amp; HODs across all 7 periods.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Select Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Department</label>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            >
              <option value="all">All Academic Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Role Scope</label>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            >
              <option value="all">Faculty &amp; HODs</option>
              <option value="faculty">Faculty Only</option>
              <option value="hod">HODs Only</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Submission Status
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="submitted">Submitted</option>
              <option value="under_review">Under Review</option>
              <option value="returned_for_correction">Returned for Correction</option>
              <option value="draft">Draft in Progress</option>
              <option value="unlogged">No Entry Yet</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search Staff</label>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Name or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* College-Wide Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white font-semibold border-b border-slate-800">
                <th className="py-3 px-3 min-w-[180px]">Staff Member</th>
                <th className="py-3 px-3">Dept</th>
                {academicTimings.map((t) => (
                  <th key={t.periodNumber} className="py-3 px-2 text-center min-w-[100px]">
                    <div>Period {t.periodNumber}</div>
                    <div className="text-[10px] text-slate-400 font-mono font-normal">
                      {t.startTime.replace(/\s*(AM|PM)/i, '')}
                    </div>
                  </th>
                ))}
                <th className="py-3 px-3 text-right">Status</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400 text-xs">
                    No staff records match the selected date, department, or status filters.
                  </td>
                </tr>
              ) : (
                filteredStaff.map((u) => {
                  const log = logsByStaffId.get(u.uid);
                  const badge = getStatusBadgeMeta(log?.submissionStatus);
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{u.fullName}</span>
                          {u.role === 'hod' && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold uppercase">
                              HOD
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">{u.employeeId}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-700">
                          {departments.find((d) => d.id === u.departmentId)?.code || 'DEPT'}
                        </span>
                      </td>

                      {academicTimings.map((t) => {
                        const period = log?.periods.find((p) => p.periodNumber === t.periodNumber);
                        const act = period?.actualActivity || 'No Entry';
                        const color = getActivityColor(period ? act : 'Pending');
                        return (
                          <td key={t.periodNumber} className="py-2 px-1 text-center">
                            <button
                              type="button"
                              disabled={!period}
                              onClick={() => period && setSelectedCell({ staff: u, period })}
                              className={`w-full py-1 px-1.5 rounded-md text-[10px] font-medium truncate border transition ${
                                period ? 'cursor-pointer hover:opacity-85' : 'opacity-65 cursor-default'
                              } ${color.bg} ${color.text} ${color.border}`}
                              title={period?.topicCovered || act}
                            >
                              {act}
                            </button>
                          </td>
                        );
                      })}

                      <td className="py-3 px-3 text-right">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded uppercase ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right">
                        {log ? (
                          <button
                            type="button"
                            onClick={() => onOpenReviewModal(log)}
                            className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px]"
                          >
                            View Log
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[10px]">Unlogged</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Period Cell Detail Modal */}
      {selectedCell && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setSelectedCell(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">
                  Period {selectedCell.period.periodNumber} Details
                </h3>
                <p className="text-[11px] text-slate-400">
                  {selectedCell.staff.fullName} • {selectedCell.period.startTime} -{' '}
                  {selectedCell.period.endTime}
                </p>
              </div>
              <button
                onClick={() => setSelectedCell(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                    Scheduled
                  </span>
                  <span className="font-bold text-slate-800">
                    {selectedCell.period.scheduledActivity || 'Free Period'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                    Actual Activity
                  </span>
                  <span className="font-bold text-blue-600">
                    {selectedCell.period.actualActivity}
                  </span>
                </div>
              </div>
              {selectedCell.period.topicCovered && (
                <div>
                  <span className="text-slate-500 font-semibold block mb-0.5">Topic Covered:</span>
                  <p className="text-slate-800 bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                    {selectedCell.period.topicCovered}
                  </p>
                </div>
              )}
              {selectedCell.period.studentsPresent !== undefined && (
                <div>
                  <span className="text-slate-500 font-semibold">Attendance: </span>
                  <span className="font-bold text-slate-900">
                    {selectedCell.period.studentsPresent} /{' '}
                    {selectedCell.period.totalStudents ?? 60}
                  </span>
                </div>
              )}
              {selectedCell.period.remarks && (
                <div>
                  <span className="text-slate-500 font-semibold block mb-0.5">Remarks:</span>
                  <p className="text-slate-700 italic">{selectedCell.period.remarks}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
