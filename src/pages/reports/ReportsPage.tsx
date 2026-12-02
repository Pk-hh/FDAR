import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { useToast } from '@/components/ToastProvider';
import { StorageService } from '@/services/storageService';
import { ActivityType, LeaveRecord } from '@/types';
import { getActivityCategory } from '@/utils/activities';
import {
  exportPDFReport,
  exportExcelReport,
  exportDailyLeaveODReportPDF,
  exportDailyLeaveODReportExcel,
  exportStructuredReportPDF,
  exportStructuredReportExcel,
} from '@/utils/reportGenerators';
import { CollegeLogo } from '@/components/CollegeLogo';
import {
  FileSpreadsheet,
  Download,
  Printer,
  Filter,
} from 'lucide-react';

const REPORT_TYPES = [
  { id: 'indiv_daily', name: '1. Individual Faculty Daily Activity Register', landscape: false, mode: 'logs' as const },
  { id: 'dept_daily', name: '2. Department Daily Activity Register', landscape: true, mode: 'logs' as const },
  { id: 'coll_daily', name: '3. Consolidated College Daily Activity Report', landscape: true, mode: 'logs' as const },
  { id: 'weekly_fac', name: '4. Weekly Faculty Activity Report', landscape: true, mode: 'logs' as const },
  { id: 'monthly_fac', name: '5. Monthly Faculty Activity Report', landscape: true, mode: 'logs' as const },
  { id: 'workload', name: '6. Faculty Workload Summary Report', landscape: false, mode: 'structured' as const },
  { id: 'subject_wise', name: '7. Subject-wise Teaching Report', landscape: false, mode: 'structured' as const },
  { id: 'period_wise', name: '8. Period-wise Activity Report', landscape: true, mode: 'logs' as const },
  { id: 'pending_sub', name: '9. Pending Submission Report', landscape: false, mode: 'structured' as const },
  { id: 'leave_od', name: '10. Faculty Leave and On-Duty Report', landscape: false, mode: 'leave_od' as const },
  { id: 'hod_act', name: '11. HOD Activity Report', landscape: true, mode: 'logs' as const },
  { id: 'compliance', name: '12. Department Submission Compliance Report', landscape: false, mode: 'structured' as const },
  { id: 'acad_non_acad', name: '13. Academic vs Non-Academic Activity Report', landscape: false, mode: 'structured' as const },
];

function getStatusBadgeClass(status: string) {
  switch (status) {
    case 'approved':
      return 'bg-emerald-100 text-emerald-800';
    case 'submitted':
    case 'under_review':
      return 'bg-blue-100 text-blue-800';
    case 'returned_for_correction':
      return 'bg-rose-100 text-rose-800';
    default:
      return 'bg-amber-100 text-amber-800';
  }
}

export const ReportsPage: React.FC = () => {
  const { currentUser, role } = useAuth();
  const { departments, users, dailyLogs, settings, timingState } = useCollege();
  const toast = useToast();

  const isPrincipal = role === 'principal';
  const isHod = role === 'hod';
  const userDeptId = currentUser?.departmentId || 'dept_cse';

  const [selectedReportId, setSelectedReportId] = useState('indiv_daily');
  const [selectedDept, setSelectedDept] = useState(isPrincipal ? 'all' : userDeptId);
  const [selectedFaculty, setSelectedFaculty] = useState(
    role === 'faculty' ? currentUser?.uid || 'all' : 'all'
  );
  const [startDate, setStartDate] = useState(timingState.dateKey);
  const [endDate, setEndDate] = useState(timingState.dateKey);
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [leavesList, setLeavesList] = useState<LeaveRecord[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  // Sync role/user scoping when user switches
  useEffect(() => {
    if (role === 'principal') {
      setSelectedDept('all');
      setSelectedFaculty('all');
    } else if (role === 'hod') {
      setSelectedDept(currentUser?.departmentId || 'dept_cse');
      setSelectedFaculty('all');
    } else if (role === 'faculty' && currentUser?.uid) {
      setSelectedDept(currentUser.departmentId || 'dept_cse');
      setSelectedFaculty(currentUser.uid);
    }
  }, [role, currentUser?.uid, currentUser?.departmentId]);

  useEffect(() => {
    if (endDate < startDate) {
      setEndDate(startDate);
    }
  }, [startDate, endDate]);

  // Load Leave/OD records when Leave & OD report is active
  useEffect(() => {
    let mounted = true;
    async function fetchLeaves() {
      if (selectedReportId !== 'leave_od') return;
      const recs = await StorageService.getLeaveRecords(
        selectedDept === 'all' ? undefined : selectedDept,
        selectedFaculty === 'all' ? undefined : selectedFaculty
      );
      if (mounted) {
        setLeavesList(recs.filter((l) => l.startDate <= endDate && l.endDate >= startDate));
      }
    }
    fetchLeaves();
    return () => {
      mounted = false;
    };
  }, [selectedReportId, selectedDept, selectedFaculty, startDate, endDate]);

  const selectedReport = REPORT_TYPES.find((r) => r.id === selectedReportId) || REPORT_TYPES[0];
  const hodUids = useMemo(() => new Set(users.filter((u) => u.role === 'hod').map((u) => u.uid)), [users]);

  // Filter logs for report
  const filteredLogs = useMemo(
    () =>
      dailyLogs.filter((log) => {
        if (selectedDept !== 'all' && log.departmentId !== selectedDept) return false;
        if (selectedFaculty !== 'all' && log.facultyId !== selectedFaculty) return false;
        if (log.date < startDate || log.date > endDate) return false;
        if (selectedStatus !== 'all' && log.submissionStatus !== selectedStatus) return false;
        if (selectedReportId === 'hod_act' && !hodUids.has(log.facultyId)) return false;
        return true;
      }),
    [dailyLogs, selectedDept, selectedFaculty, startDate, endDate, selectedStatus, selectedReportId, hodUids]
  );

  // Build aggregated table dataset for structured reports
  const structuredData = useMemo<{ headers: string[]; rows: (string | number)[][] }>(() => {
    if (selectedReportId === 'workload') {
      const map = new Map<
        string,
        {
          name: string;
          dept: string;
          academic: number;
          lab: number;
          nonTeaching: number;
          leaveOd: number;
          presentSum: number;
          totalSum: number;
        }
      >();

      filteredLogs.forEach((log) => {
        const cur = map.get(log.facultyId) || {
          name: log.facultyName,
          dept: log.departmentName?.split(' ')[0] || log.departmentId || '-',
          academic: 0,
          lab: 0,
          nonTeaching: 0,
          leaveOd: 0,
          presentSum: 0,
          totalSum: 0,
        };
        log.periods.forEach((p) => {
          if (p.actualActivity === 'Laboratory Class') cur.lab++;
          else if (p.actualActivity === 'On Duty' || p.actualActivity.includes('Leave')) cur.leaveOd++;
          else if (getActivityCategory(p.actualActivity as ActivityType) === 'academic') cur.academic++;
          else if (getActivityCategory(p.actualActivity as ActivityType) === 'non_teaching') cur.nonTeaching++;

          if (p.studentsPresent !== undefined) {
            cur.presentSum += p.studentsPresent;
            cur.totalSum += p.totalStudents ?? 60;
          }
        });
        map.set(log.facultyId, cur);
      });

      return {
        headers: ['Faculty Member', 'Dept', 'Theory/Acad', 'Lab', 'Non-Teaching', 'Leave/OD', 'Avg Attendance'],
        rows: Array.from(map.values()).map((v) => [
          v.name,
          v.dept,
          v.academic,
          v.lab,
          v.nonTeaching,
          v.leaveOd,
          v.totalSum > 0 ? `${Math.round((v.presentSum / v.totalSum) * 100)}%` : '-',
        ]),
      };
    }

    if (selectedReportId === 'subject_wise') {
      const map = new Map<
        string,
        { subject: string; faculty: string; classes: number; avgAttendance: string; presentSum: number; totalSum: number; lastTopic: string }
      >();
      filteredLogs.forEach((log) => {
        log.periods.forEach((p) => {
          if (!p.subjectName && !p.subjectCode) return;
          const key = `${p.subjectName || p.subjectCode}__${log.facultyId}`;
          const cur = map.get(key) || {
            subject: p.subjectCode ? `${p.subjectName} (${p.subjectCode})` : p.subjectName || '-',
            faculty: log.facultyName,
            classes: 0,
            avgAttendance: '-',
            presentSum: 0,
            totalSum: 0,
            lastTopic: '-',
          };
          cur.classes++;
          if (p.topicCovered || p.experimentTitle) {
            cur.lastTopic = p.topicCovered || p.experimentTitle || cur.lastTopic;
          }
          if (p.studentsPresent !== undefined) {
            cur.presentSum += p.studentsPresent;
            cur.totalSum += p.totalStudents ?? 60;
          }
          cur.avgAttendance =
            cur.totalSum > 0 ? `${Math.round((cur.presentSum / cur.totalSum) * 100)}%` : '-';
          map.set(key, cur);
        });
      });

      return {
        headers: ['Subject', 'Faculty Member', 'Periods Taught', 'Avg Attendance', 'Latest Topic Covered'],
        rows: Array.from(map.values()).map((v) => [
          v.subject,
          v.faculty,
          v.classes,
          v.avgAttendance,
          v.lastTopic,
        ]),
      };
    }

    if (selectedReportId === 'pending_sub') {
      const targetUsers = users.filter(
        (u) =>
          u.isActive &&
          (u.role === 'faculty' || u.role === 'hod') &&
          (selectedDept === 'all' || u.departmentId === selectedDept) &&
          (selectedFaculty === 'all' || u.uid === selectedFaculty)
      );

      const rows: (string | number)[][] = [];
      targetUsers.forEach((u) => {
        const log = filteredLogs.find((l) => l.facultyId === u.uid && l.date === endDate);
        if (!log || log.submissionStatus === 'draft' || log.submissionStatus === 'returned_for_correction') {
          rows.push([
            endDate,
            u.employeeId,
            u.fullName,
            departments.find((d) => d.id === u.departmentId)?.code || '-',
            u.role.toUpperCase(),
            log ? log.submissionStatus.replace(/_/g, ' ').toUpperCase() : 'NO ENTRY',
          ]);
        }
      });

      return {
        headers: ['Target Date', 'Employee ID', 'Staff Name', 'Dept', 'Role', 'Current Status'],
        rows,
      };
    }

    if (selectedReportId === 'compliance') {
      const scopedDepts = departments.filter((d) => selectedDept === 'all' || d.id === selectedDept);
      return {
        headers: ['Department', 'Active Staff', 'Submitted/Approved', 'Pending', 'Compliance %'],
        rows: scopedDepts.map((d) => {
          const staff = users.filter(
            (u) => u.departmentId === d.id && u.isActive && (u.role === 'faculty' || u.role === 'hod')
          );
          const staffIds = new Set(staff.map((u) => u.uid));
          const deptLogs = filteredLogs.filter((l) => l.departmentId === d.id && staffIds.has(l.facultyId));
          const submittedStaff = new Set(
            deptLogs
              .filter(
                (l) =>
                  l.submissionStatus === 'submitted' ||
                  l.submissionStatus === 'under_review' ||
                  l.submissionStatus === 'approved'
              )
              .map((l) => l.facultyId)
          ).size;
          const pending = Math.max(0, staff.length - submittedStaff);
          const rate = staff.length > 0 ? Math.min(100, Math.round((submittedStaff / staff.length) * 100)) : 0;
          return [`${d.name} (${d.code})`, staff.length, submittedStaff, pending, `${rate}%`];
        }),
      };
    }

    if (selectedReportId === 'acad_non_acad') {
      const deptMap = new Map<string, { dept: string; academic: number; nonTeaching: number; free: number; leaveOd: number }>();
      filteredLogs.forEach((log) => {
        const key = log.departmentId || 'other';
        const cur = deptMap.get(key) || {
          dept: log.departmentName || key,
          academic: 0,
          nonTeaching: 0,
          free: 0,
          leaveOd: 0,
        };
        log.periods.forEach((p) => {
          if (p.actualActivity === 'Free Period') cur.free++;
          else if (p.actualActivity === 'On Duty' || p.actualActivity.includes('Leave')) cur.leaveOd++;
          else if (getActivityCategory(p.actualActivity as ActivityType) === 'academic') cur.academic++;
          else cur.nonTeaching++;
        });
        deptMap.set(key, cur);
      });

      return {
        headers: ['Department', 'Academic Periods', 'Non-Teaching / R&D', 'Free Periods', 'Leave / OD'],
        rows: Array.from(deptMap.values()).map((v) => [
          v.dept,
          v.academic,
          v.nonTeaching,
          v.free,
          v.leaveOd,
        ]),
      };
    }

    return { headers: [], rows: [] };
  }, [selectedReportId, filteredLogs, users, departments, selectedDept, selectedFaculty, endDate]);

  const dateRangeLabel = startDate === endDate ? startDate : `${startDate} to ${endDate}`;

  const handleExportPDF = async () => {
    if (!settings) {
      toast.warning('Institutional settings are still loading.');
      return;
    }
    setIsExporting(true);
    try {
      const deptName =
        selectedDept === 'all'
          ? 'All Departments'
          : departments.find((d) => d.id === selectedDept)?.name;
      const facName =
        selectedFaculty === 'all'
          ? undefined
          : users.find((u) => u.uid === selectedFaculty)?.fullName;
      const principalName = users.find((u) => u.role === 'principal' && u.isActive)?.fullName;

      if (selectedReport.mode === 'leave_od') {
        await exportDailyLeaveODReportPDF(dateRangeLabel, leavesList, settings, deptName, principalName);
      } else if (selectedReport.mode === 'structured') {
        await exportStructuredReportPDF(
          selectedReport.name,
          structuredData.headers,
          structuredData.rows,
          settings,
          deptName,
          dateRangeLabel,
          selectedReport.landscape
        );
      } else {
        await exportPDFReport(
          selectedReport.name,
          filteredLogs,
          settings,
          deptName,
          facName,
          selectedReport.landscape
        );
      }
      toast.success('Official PDF report generated!');
    } catch (err: any) {
      toast.error('PDF generation error: ' + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportExcel = async () => {
    if (!settings) {
      toast.warning('Institutional settings are still loading.');
      return;
    }
    setIsExporting(true);
    try {
      const deptName =
        selectedDept === 'all'
          ? 'All Departments'
          : departments.find((d) => d.id === selectedDept)?.name;

      if (selectedReport.mode === 'leave_od') {
        await exportDailyLeaveODReportExcel(dateRangeLabel, leavesList, settings, deptName);
      } else if (selectedReport.mode === 'structured') {
        await exportStructuredReportExcel(
          selectedReport.name,
          structuredData.headers,
          structuredData.rows,
          settings
        );
      } else {
        await exportExcelReport(selectedReport.name, filteredLogs, settings);
      }
      toast.success('Excel (.xlsx) report exported!');
    } catch (err: any) {
      toast.error('Excel generation error: ' + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const recordCount =
    selectedReport.mode === 'leave_od'
      ? leavesList.length
      : selectedReport.mode === 'structured'
      ? structuredData.rows.length
      : filteredLogs.length;

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-blue-600" />
            <span>Academic Reports &amp; Certified Documentation Generator</span>
          </h2>
          <p className="text-xs text-slate-500">
            Generate, preview, and download all 13 official {settings?.collegeCode || 'GIITS'} reports in PDF and Excel formats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting}
            className="px-3.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'Exporting...' : 'Excel (.xlsx)'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            disabled={isExporting}
            className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'Generating...' : 'Official PDF (A4)'}</span>
          </button>
        </div>
      </div>

      {/* Filter and Selection Panel */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4 text-xs print:hidden">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Filter className="w-4 h-4 text-blue-600" />
          <span>Report Selection &amp; Filtering Criteria</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1">
              Select Official Report Type
            </label>
            <select
              value={selectedReportId}
              onChange={(e) => setSelectedReportId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
            >
              {REPORT_TYPES.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">End Date</label>
            <input
              type="date"
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Submission Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="approved">Approved Only</option>
              <option value="submitted">Submitted Only</option>
              <option value="under_review">Under Review</option>
              <option value="returned_for_correction">Returned for Correction</option>
              <option value="draft">Draft Only</option>
            </select>
          </div>

          {isPrincipal && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={selectedDept}
                onChange={(e) => {
                  setSelectedDept(e.target.value);
                  setSelectedFaculty('all');
                }}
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

          {!isPrincipal && isHod && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <input
                type="text"
                disabled
                value={departments.find((d) => d.id === userDeptId)?.name || 'Department'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-600"
              />
            </div>
          )}

          {role !== 'faculty' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Faculty / HOD Member</label>
              <select
                value={selectedFaculty}
                onChange={(e) => setSelectedFaculty(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
              >
                <option value="all">All Staff Members</option>
                {users
                  .filter(
                    (u) =>
                      (u.role === 'faculty' || u.role === 'hod') &&
                      (selectedDept === 'all' || u.departmentId === selectedDept)
                  )
                  .map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.fullName} ({u.employeeId})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* On-Screen Document Preview */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4 print:border-none print:shadow-none print:p-0">
        {/* Institutional Paper Header in Preview */}
        <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row items-center justify-center gap-4 text-center sm:text-left">
          <CollegeLogo
            src={settings?.logoUrl}
            alt={settings?.collegeName || 'GIITS'}
            size="lg"
            variant="bare"
            className="w-16 h-16"
          />
          <div className="space-y-1 text-center flex-1">
            <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              {(settings?.collegeName || 'Gonna Institute of Information Technology and Sciences').toUpperCase()}
            </h1>
            <p className="text-[11px] text-slate-500 font-medium">{settings?.tagline}</p>
            <div className="inline-block mt-1.5 px-3 py-0.5 rounded bg-blue-50 text-blue-800 font-bold text-xs uppercase border border-blue-200">
              {selectedReport.name}
            </div>
            <div className="text-[10px] text-slate-400 mt-1">
              Academic Year: {settings?.academicYear} • Range: {dateRangeLabel}
            </div>
          </div>
        </div>

        {/* Preview Records Count */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <span>{recordCount} record(s) compiled</span>
          <span className="font-mono text-[11px]">
            Orientation: {selectedReport.landscape ? 'Landscape' : 'Portrait'}
          </span>
        </div>

        {/* Dynamic Preview Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          {selectedReport.mode === 'leave_od' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Dates</th>
                  <th className="py-2.5 px-3">Faculty</th>
                  <th className="py-2.5 px-3">Dept</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Reason</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leavesList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No leave or on-duty records found in this date range.
                    </td>
                  </tr>
                ) : (
                  leavesList.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {l.startDate === l.endDate ? l.startDate : `${l.startDate} → ${l.endDate}`}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{l.facultyName}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {(l.departmentName || l.departmentId || '-').split(' ')[0]}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-blue-700">{l.leaveType}</td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">{l.reason}</td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded uppercase ${getStatusBadgeClass(
                            l.approvalStatus
                          )}`}
                        >
                          {l.approvalStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : selectedReport.mode === 'structured' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white font-semibold">
                <tr>
                  {structuredData.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {structuredData.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(1, structuredData.headers.length)}
                      className="py-8 text-center text-slate-400"
                    >
                      No summary records found for the selected criteria and date range.
                    </td>
                  </tr>
                ) : (
                  structuredData.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/70">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`py-2.5 px-3 ${
                            cIdx === 0 ? 'font-bold text-slate-900' : 'text-slate-700'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Faculty Name</th>
                  <th className="py-2.5 px-3">Dept</th>
                  <th className="py-2.5 px-2 text-center">P1</th>
                  <th className="py-2.5 px-2 text-center">P2</th>
                  <th className="py-2.5 px-2 text-center">P3</th>
                  <th className="py-2.5 px-2 text-center">P4</th>
                  <th className="py-2.5 px-2 text-center">P5</th>
                  <th className="py-2.5 px-2 text-center">P6</th>
                  <th className="py-2.5 px-2 text-center">P7</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-400">
                      No registers found for the selected criteria and date range.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {log.date}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{log.facultyName}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {(log.departmentName || log.departmentId || '-').split(' ')[0]}
                      </td>
                      {log.periods.map((p) => (
                        <td
                          key={p.periodNumber}
                          className="py-2 px-1 text-center text-[10px]"
                          title={p.topicCovered || p.actualActivity}
                        >
                          <span className="truncate max-w-[90px] inline-block text-slate-700 font-medium">
                            {p.actualActivity}
                          </span>
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded uppercase ${getStatusBadgeClass(
                            log.submissionStatus
                          )}`}
                        >
                          {log.submissionStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Physical Countersignature block in preview */}
        <div className="pt-8 border-t border-slate-200 grid grid-cols-3 gap-6 text-center text-slate-500 text-[11px]">
          <div className="pt-4 border-t border-slate-300">
            <span>Signature of Faculty Member</span>
          </div>
          <div className="pt-4 border-t border-slate-300">
            <span>Head of the Department (HOD)</span>
          </div>
          <div className="pt-4 border-t border-slate-300">
            <span>Principal / Academic Director</span>
          </div>
        </div>
      </div>
    </div>
  );
};
