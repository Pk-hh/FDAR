import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { StorageService } from '@/services/storageService';
import { LeaveRecord, LeaveApprovalStatus } from '@/types';
import { LeaveCardModal } from '@/components/LeaveCardModal';
import {
  CalendarOff,
  UserCheck,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  Filter,
  Search,
  X,
  AlertCircle,
  ShieldCheck,
  Award,
  Printer,
  ChevronRight,
  ArrowRight,
  FileCheck2,
  Download,
  Calendar,
  FileSpreadsheet,
} from 'lucide-react';
import { exportDailyLeaveODReportPDF, exportDailyLeaveODReportExcel } from '@/utils/reportGenerators';

export const LeaveManagement: React.FC = () => {
  const { currentUser } = useAuth();
  const { users, departments, settings, refreshAll } = useCollege();

  const isPrincipal = currentUser?.role === 'principal';
  const isHod = currentUser?.role === 'hod';
  const isFaculty = currentUser?.role === 'faculty';

  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    isPrincipal ? 'all' : currentUser?.departmentId || departments[0]?.id || 'dept_cse'
  );

  const deptFaculty = users.filter((u) => {
    if (selectedDeptId === 'all') return u.role === 'faculty' || u.role === 'hod';
    return u.departmentId === selectedDeptId && (u.role === 'faculty' || u.role === 'hod');
  });

  const [leaves, setLeaves] = useState<LeaveRecord[]>([]);
  const [filterTab, setFilterTab] = useState<'all' | 'pending_hod' | 'pending_principal' | 'approved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals State
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [selectedLeaveForCard, setSelectedLeaveForCard] = useState<LeaveRecord | null>(null);

  // Approval/Rejection action state
  const [actionModal, setActionModal] = useState<{
    open: boolean;
    type: 'hod_recommend' | 'hod_reject' | 'principal_approve' | 'principal_reject';
    leave: LeaveRecord | null;
  }>({ open: false, type: 'hod_recommend', leave: null });
  const [actionRemarks, setActionRemarks] = useState('');

  // Form State for Application
  const [formFacultyId, setFormFacultyId] = useState(currentUser?.uid || deptFaculty[0]?.uid || '');
  const [formType, setFormType] = useState<'Casual Leave' | 'Medical Leave' | 'On Duty' | 'Special Leave'>('Casual Leave');
  const [formStartDate, setFormStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [formEndDate, setFormEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [formIsHalfDay, setFormIsHalfDay] = useState(false);
  const [formHalfDaySession, setFormHalfDaySession] = useState<'forenoon' | 'afternoon'>('forenoon');
  const [formReason, setFormReason] = useState('');
  const [formSubstitution, setFormSubstitution] = useState('');

  // Daily Leaves & OD Report State for Principal / HOD
  const [reportDate, setReportDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isExportingReport, setIsExportingReport] = useState<boolean>(false);
  const [dayPreviewOpen, setDayPreviewOpen] = useState<boolean>(false);

  // Filter leaves that cover the selected report date
  const dayLeaves = leaves.filter((l) => l.startDate <= reportDate && l.endDate >= reportDate);
  const dayCasualOrMedical = dayLeaves.filter((l) => l.leaveType !== 'On Duty').length;
  const dayOD = dayLeaves.filter((l) => l.leaveType === 'On Duty').length;
  const daySanctioned = dayLeaves.filter((l) => l.approvalStatus === 'approved').length;

  const handleDownloadDayPDF = async () => {
    setIsExportingReport(true);
    try {
      const deptName =
        selectedDeptId === 'all'
          ? 'All Departments'
          : departments.find((d) => d.id === selectedDeptId)?.name;
      await exportDailyLeaveODReportPDF(reportDate, dayLeaves, settings, deptName);
    } catch (e: any) {
      alert('Failed to generate PDF: ' + e.message);
    } finally {
      setIsExportingReport(false);
    }
  };

  const handleDownloadDayExcel = async () => {
    setIsExportingReport(true);
    try {
      const deptName =
        selectedDeptId === 'all'
          ? 'All Departments'
          : departments.find((d) => d.id === selectedDeptId)?.name;
      await exportDailyLeaveODReportExcel(reportDate, dayLeaves, settings, deptName);
    } catch (e: any) {
      alert('Failed to generate Excel: ' + e.message);
    } finally {
      setIsExportingReport(false);
    }
  };

  const loadLeaves = async () => {
    if (isFaculty && currentUser) {
      const all = await StorageService.getLeaveRecords(currentUser.departmentId, currentUser.uid);
      setLeaves(all);
    } else if (isHod && currentUser) {
      const all = await StorageService.getLeaveRecords(currentUser.departmentId);
      setLeaves(all);
    } else if (isPrincipal) {
      const dept = selectedDeptId === 'all' ? undefined : selectedDeptId;
      const all = await StorageService.getLeaveRecords(dept);
      setLeaves(all);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, [selectedDeptId, currentUser, isPrincipal, isHod, isFaculty]);

  // Handle Apply Leave / OD
  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    const applicantId = isFaculty ? currentUser.uid : formFacultyId || currentUser.uid;
    const applicant = users.find((u) => u.uid === applicantId) || currentUser;
    const dept = departments.find((d) => d.id === applicant.departmentId);

    // Initial status:
    // Faculty applying -> 'pending_hod' (awaits HOD recommendation)
    // HOD applying -> 'pending_principal' (awaits Principal sanction directly)
    // Principal applying -> 'approved' directly
    let initialStatus: LeaveApprovalStatus = 'pending_hod';
    if (applicant.role === 'hod' || isHod && applicantId === currentUser.uid) {
      initialStatus = 'pending_principal';
    } else if (isPrincipal) {
      initialStatus = 'approved';
    }

    const cardNo =
      initialStatus === 'approved'
        ? `LC-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`
        : undefined;

    const record: LeaveRecord = {
      id: 'leave_' + Date.now(),
      facultyId: applicant.uid,
      facultyName: applicant.fullName,
      employeeId: applicant.employeeId,
      designation: applicant.designation,
      departmentId: applicant.departmentId,
      departmentName: dept?.name || applicant.departmentId,
      startDate: formStartDate,
      endDate: formEndDate,
      leaveType: formType,
      isHalfDay: formIsHalfDay,
      halfDaySession: formIsHalfDay ? formHalfDaySession : undefined,
      reason: formReason,
      substitutionArrangement: formSubstitution.trim() || undefined,
      approvalStatus: initialStatus,
      approvedBy: initialStatus === 'approved' ? currentUser.fullName : undefined,
      principalName: initialStatus === 'approved' ? currentUser.fullName : undefined,
      principalActionAt: initialStatus === 'approved' ? new Date().toISOString() : undefined,
      leaveCardNo: cardNo,
      cardGeneratedAt: initialStatus === 'approved' ? new Date().toISOString() : undefined,
      createdAt: new Date().toISOString(),
    };

    await StorageService.saveLeaveRecord(record, currentUser.uid, currentUser.fullName, currentUser.role);
    setApplyModalOpen(false);
    setFormReason('');
    setFormSubstitution('');
    await loadLeaves();
    await refreshAll();
  };

  // Handle HOD & Principal Actions
  const handleConfirmAction = async () => {
    if (!actionModal.leave || !currentUser) return;
    const target = actionModal.leave;
    const now = new Date().toISOString();

    let updated: LeaveRecord = { ...target };

    if (actionModal.type === 'hod_recommend') {
      // HOD Approves and forwards to Principal
      updated = {
        ...updated,
        approvalStatus: 'pending_principal',
        hodId: currentUser.uid,
        hodName: currentUser.fullName,
        hodStatus: 'recommended',
        hodRemarks: actionRemarks || 'Recommended & forwarded to Principal.',
        hodActionAt: now,
      };
    } else if (actionModal.type === 'hod_reject') {
      // HOD Rejects
      updated = {
        ...updated,
        approvalStatus: 'rejected_by_hod',
        hodId: currentUser.uid,
        hodName: currentUser.fullName,
        hodStatus: 'rejected',
        hodRemarks: actionRemarks || 'Rejected by HOD.',
        hodActionAt: now,
      };
    } else if (actionModal.type === 'principal_approve') {
      // Principal sanctions and generates Leave Card
      const cardNo = `LC-${new Date().getFullYear()}-${target.id.replace('leave_', '').slice(-6).toUpperCase()}`;
      updated = {
        ...updated,
        approvalStatus: 'approved',
        principalId: currentUser.uid,
        principalName: currentUser.fullName,
        principalStatus: 'approved',
        principalRemarks: actionRemarks || 'Sanctioned & approved.',
        principalActionAt: now,
        approvedBy: currentUser.fullName,
        approvalRemarks: actionRemarks,
        leaveCardNo: cardNo,
        cardGeneratedAt: now,
      };
    } else if (actionModal.type === 'principal_reject') {
      // Principal Rejects
      updated = {
        ...updated,
        approvalStatus: 'rejected_by_principal',
        principalId: currentUser.uid,
        principalName: currentUser.fullName,
        principalStatus: 'rejected',
        principalRemarks: actionRemarks || 'Rejected by Principal.',
        principalActionAt: now,
      };
    }

    await StorageService.saveLeaveRecord(updated, currentUser.uid, currentUser.fullName, currentUser.role);
    setActionModal({ open: false, type: 'hod_recommend', leave: null });
    setActionRemarks('');
    await loadLeaves();
    await refreshAll();

    // If principal just approved, optionally open the Leave Card immediately
    if (actionModal.type === 'principal_approve') {
      setSelectedLeaveForCard(updated);
    }
  };

  // Filtering records
  const filteredLeaves = leaves.filter((l) => {
    // Status filter
    if (filterTab === 'pending_hod') {
      if (l.approvalStatus !== 'pending_hod' && l.approvalStatus !== 'pending') return false;
    } else if (filterTab === 'pending_principal') {
      if (l.approvalStatus !== 'pending_principal') return false;
    } else if (filterTab === 'approved') {
      if (l.approvalStatus !== 'approved') return false;
    } else if (filterTab === 'rejected') {
      if (!l.approvalStatus.startsWith('rejected')) return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = l.facultyName.toLowerCase().includes(q);
      const matchType = l.leaveType.toLowerCase().includes(q);
      const matchReason = (l.reason || '').toLowerCase().includes(q);
      const matchEmp = (l.employeeId || '').toLowerCase().includes(q);
      if (!matchName && !matchType && !matchReason && !matchEmp) return false;
    }

    return true;
  });

  // Counts for tabs
  const countPendingHod = leaves.filter((l) => l.approvalStatus === 'pending_hod' || l.approvalStatus === 'pending').length;
  const countPendingPrincipal = leaves.filter((l) => l.approvalStatus === 'pending_principal').length;
  const countApproved = leaves.filter((l) => l.approvalStatus === 'approved').length;
  const countRejected = leaves.filter((l) => l.approvalStatus.startsWith('rejected')).length;

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <CalendarOff className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              {isPrincipal
                ? 'Institutional Leave & On-Duty Sanctions'
                : isHod
                ? 'Department Leave & OD Approvals'
                : 'My Leave & On-Duty Applications'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isPrincipal
              ? 'Sanction HOD-recommended leaves, authorize On-Duty (OD) allocations, and issue certified Leave Cards.'
              : isHod
              ? 'Review faculty leave & OD requests, verify syllabi and class substitutions, and forward to Principal for final sanction.'
              : 'Apply for Casual Leave, Medical Leave, or On-Duty. Track HOD & Principal sign-offs and download your official Leave Card.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Department Selector for Principal */}
          {isPrincipal && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600">Dept:</span>
              <select
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value)}
                className="text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800"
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

          {/* Apply Leave Button */}
          <button
            onClick={() => {
              if (isFaculty && currentUser) {
                setFormFacultyId(currentUser.uid);
              }
              setApplyModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isFaculty ? 'Apply Leave / OD' : 'Apply / Record Leave'}</span>
          </button>
        </div>
      </div>

      {/* Daily Leaves & On-Duty (OD) Day Report & Download Card for Principal & HOD */}
      {(isPrincipal || isHod) && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <span>{isPrincipal ? 'Principal: Daily Leaves & On-Duty (OD) Consolidated Report' : 'Department Daily Leaves & OD Report'}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Day Export</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select any particular date to inspect total faculty absences across departments and download certified PDF or Excel reports.
                </p>
              </div>
            </div>

            {/* Date Selector */}
            <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
              <Calendar className="w-4 h-4 text-blue-600 ml-1.5" />
              <span className="text-xs font-semibold text-slate-600">Select Day:</span>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Day Statistics Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Absences on Date</span>
              <div className="text-xl font-black text-slate-900 mt-0.5">{dayLeaves.length}</div>
              <span className="text-[10px] text-slate-400 font-medium">
                {new Date(reportDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200">
              <span className="text-[10px] text-blue-700 uppercase font-bold block">Casual / Medical Leaves</span>
              <div className="text-xl font-black text-blue-700 mt-0.5">{dayCasualOrMedical}</div>
              <span className="text-[10px] text-blue-600 font-medium">CL, ML & Special</span>
            </div>

            <div className="p-3 rounded-xl bg-purple-50/60 border border-purple-200">
              <span className="text-[10px] text-purple-700 uppercase font-bold block">On-Duty (OD)</span>
              <div className="text-xl font-black text-purple-700 mt-0.5">{dayOD}</div>
              <span className="text-[10px] text-purple-600 font-medium">Official & Valuation Duty</span>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
              <span className="text-[10px] text-emerald-700 uppercase font-bold block">Officially Sanctioned</span>
              <div className="text-xl font-black text-emerald-700 mt-0.5">{daySanctioned} / {dayLeaves.length}</div>
              <span className="text-[10px] text-emerald-600 font-medium">Approved with Leave Cards</span>
            </div>
          </div>

          {/* Action Download Buttons & Preview Toggle */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              onClick={() => setDayPreviewOpen(!dayPreviewOpen)}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>{dayPreviewOpen ? 'Hide' : 'Inspect'} Faculty List for {reportDate} ({dayLeaves.length})</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadDayPDF}
                disabled={isExportingReport}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>{isExportingReport ? 'Generating...' : 'Download Day Report (PDF)'}</span>
              </button>

              <button
                onClick={handleDownloadDayExcel}
                disabled={isExportingReport}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isExportingReport ? 'Generating...' : 'Export to Excel (XLSX)'}</span>
              </button>
            </div>
          </div>

          {/* Expandable Preview Table */}
          {dayPreviewOpen && (
            <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 overflow-x-auto text-xs animate-in fade-in duration-150">
              <div className="font-bold text-slate-800 mb-2">
                Faculty Members on Leave / OD on {reportDate}:
              </div>
              {dayLeaves.length === 0 ? (
                <div className="text-slate-400 text-center py-4">
                  No leaves or On-Duty recorded for {reportDate}.
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-slate-500 font-semibold border-b border-slate-200 pb-1">
                      <th className="py-1 px-2">#</th>
                      <th className="py-1 px-2">Faculty</th>
                      <th className="py-1 px-2">Dept</th>
                      <th className="py-1 px-2">Type</th>
                      <th className="py-1 px-2">Session</th>
                      <th className="py-1 px-2">Reason / OD Details</th>
                      <th className="py-1 px-2">Substitution</th>
                      <th className="py-1 px-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {dayLeaves.map((l, idx) => (
                      <tr key={l.id} className="hover:bg-slate-100/60">
                        <td className="py-1.5 px-2 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-bold text-slate-900">
                          {l.facultyName} <span className="font-mono font-normal text-slate-500 text-[10px]">({l.employeeId || 'ID'})</span>
                        </td>
                        <td className="py-1.5 px-2">{l.departmentName || l.departmentId}</td>
                        <td className="py-1.5 px-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            l.leaveType === 'On Duty' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                          }`}>
                            {l.leaveType}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-[11px]">
                          {l.isHalfDay ? `Half Day (${l.halfDaySession?.toUpperCase() || 'FN'})` : 'Full Day'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700 italic max-w-xs truncate">{l.reason}</td>
                        <td className="py-1.5 px-2 text-amber-800">{l.substitutionArrangement || 'Arranged'}</td>
                        <td className="py-1.5 px-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            l.approvalStatus === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : l.approvalStatus.startsWith('rejected')
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {l.approvalStatus === 'approved' ? 'SANCTIONED' : l.approvalStatus.toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {/* Multi-Stage Approval Workflow Summary Banner */}
      <div className="bg-gradient-to-r from-blue-50 via-slate-50 to-indigo-50 border border-blue-200/60 rounded-2xl p-4 text-xs">
        <div className="font-bold text-slate-800 mb-2 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>Official Dual Approval & Leave Card Generation Pipeline</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-slate-600 text-[11px]">
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px]">1</span>
            <div>
              <span className="font-bold block text-slate-800">Faculty Applies</span>
              <span className="text-[10px] text-slate-500">Leave / OD Submitted</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-700 font-bold flex items-center justify-center text-[10px]">2</span>
            <div>
              <span className="font-bold block text-slate-800">HOD Approval</span>
              <span className="text-[10px] text-slate-500">Recommends & Forwards</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-[10px]">3</span>
            <div>
              <span className="font-bold block text-slate-800">Principal Sanction</span>
              <span className="text-[10px] text-slate-500">Final Executive Approval</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-[10px]">4</span>
            <div>
              <span className="font-bold block text-emerald-800">Leave Card Issued</span>
              <span className="text-[10px] text-slate-500">Digitally Verified Pass</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs and Search Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
          <button
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 rounded-lg transition ${
              filterTab === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Requests ({leaves.length})
          </button>
          <button
            onClick={() => setFilterTab('pending_hod')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
              filterTab === 'pending_hod' ? 'bg-amber-500 text-white shadow-xs' : 'text-amber-700 hover:bg-amber-100/50'
            }`}
          >
            <span>Awaiting HOD</span>
            {countPendingHod > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${filterTab === 'pending_hod' ? 'bg-white text-amber-600' : 'bg-amber-200 text-amber-900'}`}>
                {countPendingHod}
              </span>
            )}
          </button>
          <button
            onClick={() => setFilterTab('pending_principal')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
              filterTab === 'pending_principal' ? 'bg-blue-600 text-white shadow-xs' : 'text-blue-700 hover:bg-blue-100/50'
            }`}
          >
            <span>Awaiting Principal</span>
            {countPendingPrincipal > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${filterTab === 'pending_principal' ? 'bg-white text-blue-700' : 'bg-blue-200 text-blue-900'}`}>
                {countPendingPrincipal}
              </span>
            )}
          </button>
          <button
            onClick={() => setFilterTab('approved')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
              filterTab === 'approved' ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-700 hover:bg-emerald-100/50'
            }`}
          >
            <span>Sanctioned / Card Ready</span>
            {countApproved > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${filterTab === 'approved' ? 'bg-white text-emerald-700' : 'bg-emerald-200 text-emerald-900'}`}>
                {countApproved}
              </span>
            )}
          </button>
          <button
            onClick={() => setFilterTab('rejected')}
            className={`px-3 py-1.5 rounded-lg transition ${
              filterTab === 'rejected' ? 'bg-rose-600 text-white shadow-xs' : 'text-rose-700 hover:bg-rose-100/50'
            }`}
          >
            Rejected ({countRejected})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search faculty, leave type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Leave Records List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-3 px-4">Faculty Member</th>
                <th className="py-3 px-4">Leave / OD Type</th>
                <th className="py-3 px-4">Date Range</th>
                <th className="py-3 px-4">Reason & Substitution</th>
                <th className="py-3 px-4">Approval Status</th>
                <th className="py-3 px-4 text-right">Actions / Card</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeaves.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <CalendarOff className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <span>No leave or on-duty records match the selected filter.</span>
                  </td>
                </tr>
              ) : (
                filteredLeaves.map((rec) => {
                  const isPendingHod = rec.approvalStatus === 'pending_hod' || rec.approvalStatus === 'pending';
                  const isPendingPrincipal = rec.approvalStatus === 'pending_principal';
                  const isApproved = rec.approvalStatus === 'approved';
                  const isRejected = rec.approvalStatus.startsWith('rejected');

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition">
                      {/* Faculty Info */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{rec.facultyName}</div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono">{rec.employeeId || 'ID'}</span>
                          <span>•</span>
                          <span>{rec.departmentName || rec.departmentId}</span>
                        </div>
                      </td>

                      {/* Leave Type */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-lg font-bold text-[11px] ${
                            rec.leaveType === 'On Duty'
                              ? 'bg-purple-100 text-purple-800'
                              : rec.leaveType === 'Medical Leave'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {rec.leaveType}
                        </span>
                        {rec.isHalfDay && (
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            Half Day ({rec.halfDaySession?.toUpperCase() || 'FN'})
                          </span>
                        )}
                      </td>

                      {/* Date Range */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-700">
                        <div>
                          {rec.startDate} {rec.startDate !== rec.endDate ? `to ${rec.endDate}` : ''}
                        </div>
                        <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                          Applied: {new Date(rec.createdAt).toLocaleDateString('en-IN')}
                        </div>
                      </td>

                      {/* Reason & Substitution */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="text-slate-800 font-medium truncate" title={rec.reason}>
                          {rec.reason || 'Institutional permission'}
                        </div>
                        {rec.substitutionArrangement && (
                          <div className="text-[10px] text-amber-700 truncate mt-0.5" title={rec.substitutionArrangement}>
                            Sub: {rec.substitutionArrangement}
                          </div>
                        )}
                        {/* HOD Remarks if forwarded */}
                        {rec.hodRemarks && (
                          <div className="text-[10px] text-blue-700 italic truncate mt-0.5" title={rec.hodRemarks}>
                            HOD: {rec.hodRemarks}
                          </div>
                        )}
                        {/* Principal Remarks if sanctioned */}
                        {rec.principalRemarks && (
                          <div className="text-[10px] text-emerald-700 italic truncate mt-0.5" title={rec.principalRemarks}>
                            Principal: {rec.principalRemarks}
                          </div>
                        )}
                      </td>

                      {/* Status Badges */}
                      <td className="py-3.5 px-4">
                        {isPendingHod && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-bold border border-amber-200 text-[10px]">
                            <Clock className="w-3 h-3 text-amber-500" />
                            <span>1. Awaiting HOD</span>
                          </span>
                        )}

                        {isPendingPrincipal && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-200 text-[10px]">
                            <Clock className="w-3 h-3 text-blue-500" />
                            <span>2. Awaiting Principal</span>
                          </span>
                        )}

                        {isApproved && (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 text-[10px]">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Sanctioned</span>
                            </span>
                            {rec.leaveCardNo && (
                              <div className="text-[10px] font-mono text-emerald-800 mt-0.5">
                                {rec.leaveCardNo}
                              </div>
                            )}
                          </div>
                        )}

                        {isRejected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-bold border border-rose-200 text-[10px]">
                            <XCircle className="w-3 h-3 text-rose-600" />
                            <span>{rec.approvalStatus === 'rejected_by_hod' ? 'Rejected by HOD' : 'Rejected by Principal'}</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* HOD Actions */}
                          {isHod && isPendingHod && (
                            <>
                              <button
                                onClick={() => setActionModal({ open: true, type: 'hod_recommend', leave: rec })}
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[11px] transition cursor-pointer"
                              >
                                Approve & Forward
                              </button>
                              <button
                                onClick={() => setActionModal({ open: true, type: 'hod_reject', leave: rec })}
                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold text-[11px] transition cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {/* Principal Actions */}
                          {isPrincipal && isPendingPrincipal && (
                            <>
                              <button
                                onClick={() => setActionModal({ open: true, type: 'principal_approve', leave: rec })}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-xs transition cursor-pointer"
                              >
                                <Award className="w-3.5 h-3.5" />
                                <span>Sanction & Card</span>
                              </button>
                              <button
                                onClick={() => setActionModal({ open: true, type: 'principal_reject', leave: rec })}
                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold text-[11px] transition cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {/* Leave Card Button (Available for all approved leaves) */}
                          {isApproved && (
                            <button
                              onClick={() => setSelectedLeaveForCard(rec)}
                              className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shadow-2xs"
                            >
                              <Printer className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Leave Card</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Apply / Record Leave Modal */}
      {applyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CalendarOff className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  {isFaculty ? 'Apply for Leave / On-Duty (OD)' : 'Record Leave / On-Duty Sanction'}
                </h3>
              </div>
              <button
                onClick={() => setApplyModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-3.5 text-xs">
              {/* Faculty Selection (Visible to HOD/Principal) */}
              {!isFaculty && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Faculty Member</label>
                  <select
                    value={formFacultyId}
                    onChange={(e) => setFormFacultyId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    {deptFaculty.map((f) => (
                      <option key={f.uid} value={f.uid}>
                        {f.fullName} ({f.employeeId}) - {f.designation}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Leave Type */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Leave / Duty Category</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="Casual Leave">Casual Leave (CL)</option>
                  <option value="Medical Leave">Medical Leave (ML)</option>
                  <option value="On Duty">On Duty (OD) - Institutional / University Duty</option>
                  <option value="Special Leave">Special Casual Leave</option>
                </select>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">From Date</label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">To Date</label>
                  <input
                    type="date"
                    required
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Half Day Option */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="halfday"
                    checked={formIsHalfDay}
                    onChange={(e) => setFormIsHalfDay(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <label htmlFor="halfday" className="font-semibold text-slate-700 cursor-pointer">
                    Apply for Half-day session only
                  </label>
                </div>

                {formIsHalfDay && (
                  <div className="flex items-center gap-4 pl-6">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="session"
                        checked={formHalfDaySession === 'forenoon'}
                        onChange={() => setFormHalfDaySession('forenoon')}
                        className="text-blue-600 focus:ring-blue-500"
                      />
                      <span>Forenoon (Periods 1 - 4)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="session"
                        checked={formHalfDaySession === 'afternoon'}
                        onChange={() => setFormHalfDaySession('afternoon')}
                        className="text-blue-600 focus:ring-blue-500"
                      />
                      <span>Afternoon (Periods 5 - 7)</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Reason */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reason for Leave / Duty Particulars <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="State reason or official duty (e.g. Attending JNTUK Valuation duty / Family function)"
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Substitution / Work Arrangement */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Class Substitution / Alternate Arrangement (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Period 2 covered by Prof. Ramesh, Period 4 by Dr. Priya"
                  value={formSubstitution}
                  onChange={(e) => setFormSubstitution(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setApplyModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer transition shadow-xs"
                >
                  {isFaculty ? 'Submit for HOD Approval' : isHod ? 'Forward to Principal' : 'Sanction Leave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Action Modal (HOD Recommend / Reject & Principal Sanction / Reject) */}
      {actionModal.open && actionModal.leave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                {actionModal.type === 'hod_recommend' && <ShieldCheck className="w-5 h-5 text-blue-600" />}
                {actionModal.type === 'principal_approve' && <Award className="w-5 h-5 text-emerald-600" />}
                {(actionModal.type === 'hod_reject' || actionModal.type === 'principal_reject') && (
                  <XCircle className="w-5 h-5 text-rose-600" />
                )}
                <span>
                  {actionModal.type === 'hod_recommend'
                    ? 'HOD: Recommend & Forward to Principal'
                    : actionModal.type === 'principal_approve'
                    ? 'Principal: Sanction & Issue Leave Card'
                    : 'Reject Leave Application'}
                </span>
              </h3>
              <button
                onClick={() => setActionModal({ open: false, type: 'hod_recommend', leave: null })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl text-xs space-y-1">
              <div>
                <span className="font-semibold text-slate-600">Faculty: </span>
                <span className="font-bold text-slate-900">{actionModal.leave.facultyName}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-600">Leave Type: </span>
                <span className="font-bold text-blue-700">{actionModal.leave.leaveType}</span>
                <span className="text-slate-500"> ({actionModal.leave.startDate} to {actionModal.leave.endDate})</span>
              </div>
              <div>
                <span className="font-semibold text-slate-600">Reason: </span>
                <span className="italic text-slate-700">{actionModal.leave.reason}</span>
              </div>
              {actionModal.leave.substitutionArrangement && (
                <div>
                  <span className="font-semibold text-slate-600">Substitution: </span>
                  <span className="text-amber-800">{actionModal.leave.substitutionArrangement}</span>
                </div>
              )}
              {actionModal.leave.hodRemarks && (
                <div className="pt-1 text-blue-800">
                  <span className="font-semibold">HOD Remarks: </span>
                  <span className="italic">{actionModal.leave.hodRemarks}</span>
                </div>
              )}
            </div>

            <div className="text-xs space-y-1">
              <label className="block font-semibold text-slate-700">
                {actionModal.type === 'hod_recommend'
                  ? 'HOD Recommendation Remarks (Optional)'
                  : actionModal.type === 'principal_approve'
                  ? 'Principal Sanction Remarks (Optional)'
                  : 'Reason for Rejection (Required)'}
              </label>
              <textarea
                rows={2}
                required={actionModal.type.includes('reject')}
                placeholder={
                  actionModal.type === 'hod_recommend'
                    ? 'e.g. Syllabi verified, classes substituted, recommended.'
                    : actionModal.type === 'principal_approve'
                    ? 'e.g. Sanctioned as per institutional rules.'
                    : 'Provide justification for rejection'
                }
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActionModal({ open: false, type: 'hod_recommend', leave: null })}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                className={`px-4 py-2 rounded-xl font-bold text-xs text-white cursor-pointer transition shadow-xs ${
                  actionModal.type === 'principal_approve'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : actionModal.type === 'hod_recommend'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionModal.type === 'principal_approve'
                  ? 'Confirm Sanction & Issue Card'
                  : actionModal.type === 'hod_recommend'
                  ? 'Confirm & Forward to Principal'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Leave Card Modal */}
      {selectedLeaveForCard && (
        <LeaveCardModal
          leave={selectedLeaveForCard}
          onClose={() => setSelectedLeaveForCard(null)}
        />
      )}
    </div>
  );
};
