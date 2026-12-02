import React, { useMemo, useState } from 'react';
import { useCollege } from '@/contexts/CollegeContext';
import { useToast } from '@/components/ToastProvider';
import { DailyLog, ActivityType } from '@/types';
import { getActivityCategory } from '@/utils/activities';
import {
  Building2,
  Users,
  CheckCircle,
  Clock,
  TrendingUp,
  Briefcase,
  ShieldCheck,
  ChevronRight,
  PieChart as PieIcon,
  BarChart3,
  Download,
} from 'lucide-react';
import { StorageService } from '@/services/storageService';
import { exportDailyLeaveODReportPDF } from '@/utils/reportGenerators';
import { CollegeLogo } from '@/components/CollegeLogo';
import type { NavigationOptions } from '@/App';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

interface PrincipalDashboardProps {
  onNavigate: (tab: string, options?: NavigationOptions) => void;
  onOpenReviewModal: (log: DailyLog) => void;
}

export const PrincipalDashboard: React.FC<PrincipalDashboardProps> = ({
  onNavigate,
  onOpenReviewModal,
}) => {
  const { timingState, departments, users, dailyLogs, settings } = useCollege();
  const toast = useToast();

  const [selectedDate, setSelectedDate] = useState<string>(timingState.dateKey);
  const [isDownloadingLeaves, setIsDownloadingLeaves] = useState(false);

  const facultyUsers = useMemo(
    () => users.filter((u) => u.role === 'faculty' && u.isActive),
    [users]
  );
  const hodUsers = useMemo(() => users.filter((u) => u.role === 'hod' && u.isActive), [users]);
  const staffIds = useMemo(
    () => new Set([...facultyUsers, ...hodUsers].map((u) => u.uid)),
    [facultyUsers, hodUsers]
  );
  const hodIds = useMemo(() => new Set(hodUsers.map((h) => h.uid)), [hodUsers]);

  // Filter logs for selected date belonging to active staff
  const dateLogs = useMemo(
    () => dailyLogs.filter((l) => l.date === selectedDate && staffIds.has(l.facultyId)),
    [dailyLogs, selectedDate, staffIds]
  );

  const totalActiveFaculty = facultyUsers.length;
  const totalHods = hodUsers.length;
  const totalStaff = totalActiveFaculty + totalHods;
  const totalDepartments = departments.filter((d) => d.status === 'active').length;

  const submittedCount = dateLogs.filter(
    (l) => l.submissionStatus === 'submitted' || l.submissionStatus === 'under_review'
  ).length;
  const approvedCount = dateLogs.filter((l) => l.submissionStatus === 'approved').length;
  const pendingCount = Math.max(0, totalStaff - (submittedCount + approvedCount));

  const totalCompliance =
    totalStaff > 0
      ? Math.min(100, Math.round(((submittedCount + approvedCount) / totalStaff) * 100))
      : 0;

  // Workload analysis across all academic, non-teaching, and leave/OD categories
  const { teachingPeriodsCount, nonTeachingPeriodsCount, leaveDutyPeriodsCount } = useMemo(() => {
    let teaching = 0;
    let nonTeaching = 0;
    let leaveDuty = 0;

    dateLogs.forEach((log) => {
      log.periods.forEach((p) => {
        if (p.status === 'completed' || p.status === 'exempt') {
          if (p.actualActivity === 'On Duty' || p.actualActivity.includes('Leave')) {
            leaveDuty++;
          } else {
            const cat = getActivityCategory(p.actualActivity as ActivityType);
            if (cat === 'academic') teaching++;
            else if (cat === 'non_teaching') nonTeaching++;
          }
        }
      });
    });

    return {
      teachingPeriodsCount: teaching,
      nonTeachingPeriodsCount: nonTeaching,
      leaveDutyPeriodsCount: leaveDuty,
    };
  }, [dateLogs]);

  // All pending HOD registers across dates requiring Principal approval
  const pendingHodLogs = useMemo(
    () =>
      dailyLogs
        .filter(
          (l) =>
            hodIds.has(l.facultyId) &&
            (l.submissionStatus === 'submitted' || l.submissionStatus === 'under_review')
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [dailyLogs, hodIds]
  );

  // Department-wise breakdown data for charts (faculty + HOD denominator)
  const departmentChartData = useMemo(
    () =>
      departments.map((d) => {
        const deptStaff = users.filter(
          (u) =>
            u.departmentId === d.id &&
            u.isActive &&
            (u.role === 'faculty' || u.role === 'hod')
        );
        const deptStaffIds = new Set(deptStaff.map((u) => u.uid));
        const deptLogs = dateLogs.filter(
          (l) => l.departmentId === d.id && deptStaffIds.has(l.facultyId)
        );
        const submitted = deptLogs.filter(
          (l) =>
            l.submissionStatus === 'submitted' ||
            l.submissionStatus === 'under_review' ||
            l.submissionStatus === 'approved'
        ).length;
        const rate =
          deptStaff.length > 0
            ? Math.min(100, Math.round((submitted / deptStaff.length) * 100))
            : 0;

        return {
          name: d.code,
          fullName: d.name,
          total: deptStaff.length,
          submitted,
          complianceRate: rate,
        };
      }),
    [departments, users, dateLogs]
  );

  // Actual Teaching vs Non-Teaching Pie Data (no fabricated fallback numbers)
  const totalWorkloadRecorded =
    teachingPeriodsCount + nonTeachingPeriodsCount + leaveDutyPeriodsCount;
  const workloadPieData = [
    { name: 'Academic Periods', value: teachingPeriodsCount, color: '#2563EB' },
    { name: 'Non-Teaching / R&D', value: nonTeachingPeriodsCount, color: '#D97706' },
    { name: 'On Duty / Leave', value: leaveDutyPeriodsCount, color: '#9333EA' },
  ].filter((item) => item.value > 0);

  const handleDownloadLeavesPDF = async () => {
    setIsDownloadingLeaves(true);
    try {
      const allLeaves = await StorageService.getLeaveRecords();
      const dayLeaves = allLeaves.filter(
        (l) =>
          l.startDate <= selectedDate &&
          l.endDate >= selectedDate &&
          !l.approvalStatus.startsWith('rejected')
      );
      await exportDailyLeaveODReportPDF(selectedDate, dayLeaves, settings, 'All Departments');
      toast.success(`Leave & OD report downloaded for ${selectedDate}.`);
    } catch (err: any) {
      toast.error('Failed to generate Leave & OD PDF: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsDownloadingLeaves(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Executive Header Banner */}
      <div className="bg-gradient-to-r from-white via-white to-blue-50/60 rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <CollegeLogo
            src={settings?.logoUrl}
            alt={settings?.collegeName || 'GIITS'}
            size="lg"
            variant="badge"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                Principal Executive Console
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Academic Year: {settings?.academicYear}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              {settings?.collegeName || 'Gonna Institute of Information Technology and Sciences'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Centralized Academic Activity Monitoring & Institutional Compliance Dashboard
            </p>
          </div>
        </div>

        {/* Date Selector & Day Leave Download */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">Date:</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="button"
            disabled={isDownloadingLeaves}
            onClick={handleDownloadLeavesPDF}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap disabled:opacity-60"
            title="Download certified PDF of leaves & ODs on this date"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>{isDownloadingLeaves ? 'Generating...' : 'Download Day Leaves & OD'}</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* KPI 1: Departments */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('departments')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('departments')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-blue-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold">Departments</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tabular-nums">{totalDepartments}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">{totalHods} Active HODs</div>
        </div>

        {/* KPI 2: Total Active Faculty */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('faculty_all')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('faculty_all')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-indigo-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold">Total Faculty</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tabular-nums">{totalActiveFaculty}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Across All Branches</div>
        </div>

        {/* KPI 3: Submissions Received */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('monitoring', { date: selectedDate, status: 'submitted' })}
          onKeyDown={(e) =>
            e.key === 'Enter' &&
            onNavigate('monitoring', { date: selectedDate, status: 'submitted' })
          }
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-blue-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold">Registers In</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition">
              <CheckCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-600 tabular-nums">
            {submittedCount + approvedCount}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{approvedCount} Approved</div>
        </div>

        {/* KPI 4: Pending Registers */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('monitoring', { date: selectedDate, status: 'unlogged' })}
          onKeyDown={(e) =>
            e.key === 'Enter' &&
            onNavigate('monitoring', { date: selectedDate, status: 'unlogged' })
          }
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-amber-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold">Pending</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-500 flex items-center justify-center group-hover:scale-105 transition">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-500 tabular-nums">{pendingCount}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            {selectedDate === timingState.dateKey ? 'Unsubmitted today' : `Pending on ${selectedDate}`}
          </div>
        </div>

        {/* KPI 5: Institutional Compliance */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('reports')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('reports')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-emerald-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold">Compliance</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-600 tabular-nums">{totalCompliance}%</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Submission Rate</div>
        </div>

        {/* KPI 6: Academic vs Non-Teaching Workload */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('syllabus')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('syllabus')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-purple-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold">Academic Periods</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-105 transition">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-600 tabular-nums">
            {teachingPeriodsCount}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{nonTeachingPeriodsCount} Non-teaching</div>
        </div>
      </div>

      {/* Pending HOD Registers Requiring Principal Review Banner */}
      {pendingHodLogs.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 p-4 rounded-2xl text-xs space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <ShieldCheck className="w-5 h-5 text-amber-600" />
              <span>
                HOD Activity Registers Awaiting Principal Approval ({pendingHodLogs.length})
              </span>
            </div>
            <span className="text-[11px] text-amber-700 font-semibold">
              Immediate Action Required
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
            {pendingHodLogs.map((log) => (
              <div
                key={log.id}
                className="bg-white p-3 rounded-xl border border-amber-200 shadow-xs flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{log.facultyName}</div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {log.departmentName} • <span className="font-mono">{log.date}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenReviewModal(log)}
                  className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition shrink-0"
                >
                  Review
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Charts Section: Department Compliance & Workload Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Department Compliance Bar Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span>Department-wise Daily Register Compliance</span>
            </h3>
            <span className="text-xs text-slate-500 font-mono">{selectedDate}</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={departmentChartData}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                <Tooltip
                  formatter={(value: any, name: any) => [
                    name === 'complianceRate' ? `${value}% Compliance` : value,
                    name === 'complianceRate' ? 'Rate' : 'Total Staff',
                  ]}
                />
                <Bar
                  dataKey="complianceRate"
                  fill="#2563EB"
                  radius={[6, 6, 0, 0]}
                  name="complianceRate"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Academic vs Non-Teaching Workload Breakdown Pie Chart */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <PieIcon className="w-4 h-4 text-indigo-600" />
              <span>Recorded Workload Distribution</span>
            </h3>
          </div>

          {totalWorkloadRecorded === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200 p-4">
              <PieIcon className="w-8 h-8 mb-2 opacity-40" />
              <p className="text-xs font-medium text-slate-500">
                No completed periods logged for {selectedDate}.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={workloadPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {workloadPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Department Cards Grid with Drill-Down Navigation */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <span>Departmental Academic Status Cards</span>
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('departments')}
            className="text-xs text-blue-600 hover:underline font-semibold"
          >
            Manage Departments
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {departments.map((dept) => {
            const deptStaff = users.filter(
              (u) =>
                u.departmentId === dept.id &&
                u.isActive &&
                (u.role === 'faculty' || u.role === 'hod')
            );
            const deptStaffIds = new Set(deptStaff.map((u) => u.uid));
            const deptLogs = dateLogs.filter(
              (l) => l.departmentId === dept.id && deptStaffIds.has(l.facultyId)
            );
            const submitted = deptLogs.filter(
              (l) =>
                l.submissionStatus === 'submitted' ||
                l.submissionStatus === 'under_review' ||
                l.submissionStatus === 'approved'
            ).length;
            const rate =
              deptStaff.length > 0
                ? Math.min(100, Math.round((submitted / deptStaff.length) * 100))
                : 0;

            return (
              <div
                key={dept.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  onNavigate('monitoring', { departmentId: dept.id, date: selectedDate })
                }
                onKeyDown={(e) =>
                  e.key === 'Enter' &&
                  onNavigate('monitoring', { departmentId: dept.id, date: selectedDate })
                }
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-blue-300 hover:shadow-md transition cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="w-9 h-9 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                    {dept.code}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      rate >= 80
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border-amber-300'
                    }`}
                  >
                    {rate}% Submitted
                  </span>
                </div>

                <h4 className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition truncate">
                  {dept.name}
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  HOD: {dept.hodName || 'Assigned HOD'}
                </p>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>{deptStaff.length} Active Staff</span>
                  <div className="flex items-center gap-1 text-blue-600 font-semibold group-hover:translate-x-1 transition text-[11px]">
                    <span>Drill down</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
