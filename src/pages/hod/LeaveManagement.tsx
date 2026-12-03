import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { useToast } from '@/components/ToastProvider';
import { StorageService } from '@/services/storageService';
import { LeaveRecord, LeaveApprovalStatus } from '@/types';
import { formatLeaveSessionLabel } from '@/utils/collegeData';
import { LeaveCardModal } from '@/components/LeaveCardModal';
import {
  CalendarOff,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  X,
  ShieldCheck,
  Award,
  Printer,
  Download,
  Calendar,
  FileSpreadsheet,
  CheckSquare,
} from 'lucide-react';
import { exportDailyLeaveODReportPDF, exportDailyLeaveODReportExcel } from '@/utils/reportGenerators';

export const LeaveManagement: React.FC = () => {
  const { currentUser } = useAuth();
  const { users, departments, settings, timingState, refreshAll } = useCollege();
  const toast = useToast();

  const isPrincipal = currentUser?.role === 'principal';
  const isHod = currentUser?.role === 'hod';
  const isFaculty = currentUser?.role === 'faculty';

  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    isPrincipal ? 'all' : currentUser?.departmentId || departments[0]?.id || 'dept_cse'
  );

  const deptFaculty = useMemo(
    () =>
      users.filter((u) => {
        if (!u.isActive) return false;
        if (selectedDeptId === 'all') return u.role === 'faculty' || u.role === 'hod';
        return u.departmentId === selectedDeptId && (u.role === 'faculty' || u.role === 'hod');
      }),
    [users, selectedDeptId]
  );

  const [leaves, setLeaves] = useState<LeaveRecord[]>([]);
  const [filterTab, setFilterTab] = useState<
    'all' | 'pending_hod' | 'pending_principal' | 'approved' | 'rejected'
  >('all');
  const [filterLeaveType, setFilterLeaveType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkActing, setIsBulkActing] = useState(false);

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
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State for Application
  const [formFacultyId, setFormFacultyId] = useState('');
  const [formType, setFormType] = useState<
    'Casual Leave' | 'Medical Leave' | 'On Duty' | 'Special Leave' | 'Permission'
  >('Casual Leave');
  const [formStartDate, setFormStartDate] = useState(timingState.dateKey);
  const [formEndDate, setFormEndDate] = useState(timingState.dateKey);
  const [formDurationMode, setFormDurationMode] = useState<
    'full_day' | 'half_day' | '1_hour' | '2_hours' | '3_hours'
  >('full_day');
  const [formHalfDaySession, setFormHalfDaySession] = useState<'forenoon' | 'afternoon'>('forenoon');
  const [formPermissionTimeSlot, setFormPermissionTimeSlot] = useState('');
  const [formReason, setFormReason] = useState('');
  const [formSubstitution, setFormSubstitution] = useState('');

  // Daily Leaves & OD Report State for Principal / HOD
  const [reportDate, setReportDate] = useState<string>(timingState.dateKey);
  const [isExportingReport, setIsExportingReport] = useState<boolean>(false);
  const [dayPreviewOpen, setDayPreviewOpen] = useState<boolean>(false);

  // Keep formFacultyId valid whenever deptFaculty changes
  useEffect(() => {
    if (isFaculty && currentUser) {
      setFormFacultyId(currentUser.uid);
    } else if (deptFaculty.length > 0 && !deptFaculty.some((f) => f.uid === formFacultyId)) {
      setFormFacultyId(deptFaculty[0].uid);
    }
  }, [isFaculty, currentUser?.uid, deptFaculty, formFacultyId]);

  // Keep end date >= start date and restrict half-day / hourly permissions to single-day
  useEffect(() => {
    if (formDurationMode.endsWith('hour') || formDurationMode.endsWith('hours')) {
      if (formEndDate !== formStartDate) setFormEndDate(formStartDate);
      return;
    }
    if (formEndDate < formStartDate) {
      setFormEndDate(formStartDate);
    }
    if (formStartDate !== formEndDate && formDurationMode === 'half_day') {
      setFormDurationMode('full_day');
    }
  }, [formStartDate, formEndDate, formDurationMode]);

  // Escape key closes open modals
  useEffect(() => {
    if (!applyModalOpen && !actionModal.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setApplyModalOpen(false);
        setActionModal({ open: false, type: 'hod_recommend', leave: null });
        setActionRemarks('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [applyModalOpen, actionModal.open]);

  // Filter active (non-rejected) leaves that cover the selected report date
  const dayLeaves = useMemo(
    () =>
      leaves.filter(
        (l) =>
          l.startDate <= reportDate &&
          l.endDate >= reportDate &&
          !l.approvalStatus.startsWith('rejected')
      ),
    [leaves, reportDate]
  );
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
      toast.success(`Leave & OD PDF downloaded for ${reportDate}.`);
    } catch (e: any) {
      toast.error('Failed to generate PDF: ' + e.message);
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
      toast.success(`Leave & OD Excel exported for ${reportDate}.`);
    } catch (e: any) {
      toast.error('Failed to generate Excel: ' + e.message);
    } finally {
      setIsExportingReport(false);
    }
  };

  const scopeDeptId = isFaculty
    ? undefined
    : isHod
    ? currentUser?.departmentId
    : selectedDeptId === 'all'
    ? undefined
    : selectedDeptId;
  const scopeFacultyId = isFaculty ? currentUser?.uid : undefined;

  const loadLeaves = useCallback(async () => {
    if (!currentUser) return;
    const all = await StorageService.getLeaveRecords(scopeDeptId, scopeFacultyId);
    setLeaves(all);
  }, [currentUser, scopeDeptId, scopeFacultyId]);

  useEffect(() => {
    if (!currentUser) return;
    loadLeaves();
    const unsubscribe = StorageService.subscribeLeaveRecords(
      (records) => setLeaves(records),
      scopeDeptId,
      scopeFacultyId
    );
    const handleSyncTrigger = () => {
      loadLeaves();
    };
    window.addEventListener('focus', handleSyncTrigger);
    window.addEventListener('online', handleSyncTrigger);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleSyncTrigger);
      window.removeEventListener('online', handleSyncTrigger);
    };
  }, [currentUser?.uid, scopeDeptId, scopeFacultyId, loadLeaves]);

  // Clear bulk selection on filter changes
  useEffect(() => {
    setSelectedIds([]);
  }, [filterTab, filterLeaveType, searchQuery, selectedDeptId]);

  const makeCardNo = (idSuffix: string) =>
    `LC-${new Date().getFullYear()}-${idSuffix.toUpperCase()}`;

  // Handle Apply Leave / OD
  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || isSubmitting) return;

    if (formEndDate < formStartDate) {
      toast.warning('End Date cannot be earlier than Start Date.');
      return;
    }

    const applicantId = isFaculty ? currentUser.uid : formFacultyId;
    const applicant = users.find((u) => u.uid === applicantId) || (isFaculty ? currentUser : null);
    if (!applicant) {
      toast.warning('Please select a valid faculty member.');
      return;
    }

    const dept = departments.find((d) => d.id === applicant.departmentId);

    // Initial status:
    // Faculty self-applying -> 'pending_hod'
    // HOD recording/forwarding -> 'pending_principal' (auto-records HOD endorsement)
    // Principal recording -> 'approved' directly
    let initialStatus: LeaveApprovalStatus = 'pending_hod';
    if (isHod) {
      initialStatus = 'pending_principal';
    } else if (isPrincipal) {
      initialStatus = 'approved';
    }

    const uniqueId = `leave_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const cardNo =
      initialStatus === 'approved' ? makeCardNo(uniqueId.slice(-6)) : undefined;
    const now = new Date().toISOString();

    const permissionHoursValue: 1 | 2 | 3 | undefined =
      formDurationMode === '1_hour'
        ? 1
        : formDurationMode === '2_hours'
        ? 2
        : formDurationMode === '3_hours'
        ? 3
        : undefined;
    const isSingleDay = formStartDate === formEndDate || Boolean(permissionHoursValue);
    const effectiveEndDate = permissionHoursValue ? formStartDate : formEndDate;

    const record: LeaveRecord = {
      id: uniqueId,
      facultyId: applicant.uid,
      facultyName: applicant.fullName,
      employeeId: applicant.employeeId,
      designation: applicant.designation,
      departmentId: applicant.departmentId,
      departmentName: dept?.name || applicant.departmentName || applicant.departmentId,
      startDate: formStartDate,
      endDate: effectiveEndDate,
      leaveType: formType,
      isHalfDay: isSingleDay && formDurationMode === 'half_day',
      halfDaySession:
        isSingleDay && formDurationMode === 'half_day' ? formHalfDaySession : undefined,
      permissionHours: permissionHoursValue,
      permissionTimeSlot: permissionHoursValue ? formPermissionTimeSlot.trim() || undefined : undefined,
      reason: formReason.trim(),
      substitutionArrangement: formSubstitution.trim() || undefined,
      approvalStatus: initialStatus,
      hodId: isHod ? currentUser.uid : undefined,
      hodName: isHod ? currentUser.fullName : undefined,
      hodStatus: isHod ? 'recommended' : undefined,
      hodRemarks: isHod ? 'Recorded & forwarded by HOD.' : undefined,
      hodActionAt: isHod ? now : undefined,
      approvedBy: initialStatus === 'approved' ? currentUser.fullName : undefined,
      principalId: initialStatus === 'approved' ? currentUser.uid : undefined,
      principalName: initialStatus === 'approved' ? currentUser.fullName : undefined,
      principalStatus: initialStatus === 'approved' ? 'approved' : undefined,
      principalActionAt: initialStatus === 'approved' ? now : undefined,
      leaveCardNo: cardNo,
      cardGeneratedAt: initialStatus === 'approved' ? now : undefined,
      createdAt: now,
    };

    setIsSubmitting(true);
    try {
      const saveResult = await StorageService.saveLeaveRecord(
        record,
        currentUser.uid,
        currentUser.fullName,
        currentUser.role
      );
      setApplyModalOpen(false);
      setFormReason('');
      setFormSubstitution('');
      setFormDurationMode('full_day');
      setFormPermissionTimeSlot('');
      await loadLeaves();
      await refreshAll();
      if (!saveResult.synced) {
        toast.warning(
          `Saved on this device, but cloud sync failed (${saveResult.error || 'check connection or sign in again'}).`
        );
      } else {
        toast.success(
          initialStatus === 'approved'
            ? 'Leave sanctioned and Leave Card issued!'
            : initialStatus === 'pending_principal'
            ? 'Leave forwarded to Principal for sanction.'
            : 'Leave application submitted for HOD review.'
        );
      }
    } catch (err: any) {
      toast.error('Failed to save leave record: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle HOD & Principal Actions
  const handleConfirmAction = async () => {
    if (!actionModal.leave || !currentUser || isSubmitting) return;
    const isReject = actionModal.type.includes('reject');
    if (isReject && !actionRemarks.trim()) {
      toast.warning('Please enter a mandatory reason for rejecting this request.');
      return;
    }

    const target = actionModal.leave;
    const now = new Date().toISOString();
    let updated: LeaveRecord = { ...target };

    if (actionModal.type === 'hod_recommend') {
      updated = {
        ...updated,
        approvalStatus: 'pending_principal',
        hodId: currentUser.uid,
        hodName: currentUser.fullName,
        hodStatus: 'recommended',
        hodRemarks: actionRemarks.trim() || 'Recommended & forwarded to Principal.',
        hodActionAt: now,
      };
    } else if (actionModal.type === 'hod_reject') {
      updated = {
        ...updated,
        approvalStatus: 'rejected_by_hod',
        hodId: currentUser.uid,
        hodName: currentUser.fullName,
        hodStatus: 'rejected',
        hodRemarks: actionRemarks.trim(),
        hodActionAt: now,
      };
    } else if (actionModal.type === 'principal_approve') {
      const cardNo = makeCardNo(target.id.slice(-6));
      updated = {
        ...updated,
        approvalStatus: 'approved',
        principalId: currentUser.uid,
        principalName: currentUser.fullName,
        principalStatus: 'approved',
        principalRemarks: actionRemarks.trim() || 'Sanctioned & approved.',
        principalActionAt: now,
        approvedBy: currentUser.fullName,
        approvalRemarks: actionRemarks.trim() || 'Sanctioned & approved.',
        leaveCardNo: cardNo,
        cardGeneratedAt: now,
      };
    } else if (actionModal.type === 'principal_reject') {
      updated = {
        ...updated,
        approvalStatus: 'rejected_by_principal',
        principalId: currentUser.uid,
        principalName: currentUser.fullName,
        principalStatus: 'rejected',
        principalRemarks: actionRemarks.trim(),
        principalActionAt: now,
      };
    }

    setIsSubmitting(true);
    try {
      const saveResult = await StorageService.saveLeaveRecord(
        updated,
        currentUser.uid,
        currentUser.fullName,
        currentUser.role
      );
      setActionModal({ open: false, type: 'hod_recommend', leave: null });
      setActionRemarks('');
      await loadLeaves();
      await refreshAll();
      if (!saveResult.synced) {
        toast.warning(
          `Updated on this device, but cloud sync failed (${saveResult.error || 'check connection or sign in again'}).`
        );
      } else {
        toast.success(
          actionModal.type === 'principal_approve'
            ? `Sanctioned ${updated.facultyName}'s ${updated.leaveType}.`
            : actionModal.type === 'hod_recommend'
            ? `Forwarded ${updated.facultyName}'s request to Principal.`
            : 'Leave request rejected.'
        );
      }
    } catch (err: any) {
      toast.error('Action failed: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtering records
  const filteredLeaves = useMemo(
    () =>
      leaves.filter((l) => {
        if (filterTab === 'pending_hod') {
          if (l.approvalStatus !== 'pending_hod' && l.approvalStatus !== 'pending') return false;
        } else if (filterTab === 'pending_principal') {
          if (l.approvalStatus !== 'pending_principal') return false;
        } else if (filterTab === 'approved') {
          if (l.approvalStatus !== 'approved') return false;
        } else if (filterTab === 'rejected') {
          if (!l.approvalStatus.startsWith('rejected')) return false;
        }

        if (filterLeaveType !== 'all' && l.leaveType !== filterLeaveType) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = l.facultyName.toLowerCase().includes(q);
          const matchType = l.leaveType.toLowerCase().includes(q);
          const matchReason = (l.reason || '').toLowerCase().includes(q);
          const matchEmp = (l.employeeId || '').toLowerCase().includes(q);
          if (!matchName && !matchType && !matchReason && !matchEmp) return false;
        }

        return true;
      }),
    [leaves, filterTab, filterLeaveType, searchQuery]
  );

  const actionableIds = useMemo(
    () =>
      filteredLeaves
        .filter((l) =>
          isHod
            ? l.approvalStatus === 'pending_hod' || l.approvalStatus === 'pending'
            : isPrincipal
            ? l.approvalStatus === 'pending_principal'
            : false
        )
        .map((l) => l.id),
    [filteredLeaves, isHod, isPrincipal]
  );

  const handleBulkAction = async () => {
    if (!currentUser || selectedIds.length === 0 || isBulkActing) return;
    setIsBulkActing(true);
    try {
      const now = new Date().toISOString();
      let failedSyncCount = 0;
      let lastSyncError: string | undefined;
      for (const id of selectedIds) {
        const target = leaves.find((l) => l.id === id);
        if (!target) continue;
        const updated: LeaveRecord = isHod
          ? {
              ...target,
              approvalStatus: 'pending_principal',
              hodId: currentUser.uid,
              hodName: currentUser.fullName,
              hodStatus: 'recommended',
              hodRemarks: 'Bulk recommended & forwarded by HOD.',
              hodActionAt: now,
            }
          : {
              ...target,
              approvalStatus: 'approved',
              principalId: currentUser.uid,
              principalName: currentUser.fullName,
              principalStatus: 'approved',
              principalRemarks: 'Bulk sanctioned by Principal.',
              principalActionAt: now,
              approvedBy: currentUser.fullName,
              approvalRemarks: 'Bulk sanctioned by Principal.',
              leaveCardNo: makeCardNo(target.id.slice(-6)),
              cardGeneratedAt: now,
            };
        const res = await StorageService.saveLeaveRecord(
          updated,
          currentUser.uid,
          currentUser.fullName,
          currentUser.role
        );
        if (!res.synced) {
          failedSyncCount++;
          lastSyncError = res.error;
        }
      }
      const cnt = selectedIds.length;
      setSelectedIds([]);
      await loadLeaves();
      await refreshAll();
      if (failedSyncCount > 0) {
        toast.warning(
          `Updated ${cnt} record(s) locally, but ${failedSyncCount} failed to sync to cloud (${lastSyncError || 'check connection or sign in again'}).`
        );
      } else {
        toast.success(
          isHod
            ? `Forwarded ${cnt} leave request(s) to Principal.`
            : `Sanctioned ${cnt} leave request(s) and issued Leave Cards.`
        );
      }
    } catch (err: any) {
      toast.error('Bulk action failed: ' + err.message);
    } finally {
      setIsBulkActing(false);
    }
  };

  // Counts for tabs
  const countPendingHod = leaves.filter(
    (l) => l.approvalStatus === 'pending_hod' || l.approvalStatus === 'pending'
  ).length;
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
              ? 'Review faculty leave & OD requests, verify class substitutions, and forward to Principal for final sanction.'
              : 'Apply for Casual Leave, Medical Leave, or On-Duty. Track HOD & Principal sign-offs and download your official Leave Card.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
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

          {selectedIds.length > 0 && (isHod || isPrincipal) && (
            <button
              type="button"
              disabled={isBulkActing}
              onClick={handleBulkAction}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition disabled:opacity-50"
            >
              <CheckSquare className="w-4 h-4" />
              <span>
                {isBulkActing
                  ? 'Processing...'
                  : isHod
                  ? `Forward (${selectedIds.length})`
                  : `Sanction (${selectedIds.length})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (isFaculty && currentUser) {
                setFormFacultyId(currentUser.uid);
              } else if (deptFaculty.length > 0) {
                setFormFacultyId(deptFaculty[0].uid);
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
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 flex-wrap">
                  <span>
                    {isPrincipal
                      ? 'Principal: Daily Leaves & On-Duty (OD) Consolidated Report'
                      : 'Department Daily Leaves & OD Report'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    Day Export
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select any date to inspect active leaves/ODs (excluding rejected) and download certified PDF or Excel reports.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
              <Calendar className="w-4 h-4 text-blue-600 ml-1.5" />
              <span className="text-xs font-semibold text-slate-600">Select Day:</span>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Day Statistics Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">
                Active Absences on Date
              </span>
              <div className="text-xl font-black text-slate-900 mt-0.5">{dayLeaves.length}</div>
              <span className="text-[10px] text-slate-400 font-medium">
                {new Date(reportDate + 'T00:00:00').toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200">
              <span className="text-[10px] text-blue-700 uppercase font-bold block">
                Casual / Medical Leaves
              </span>
              <div className="text-xl font-black text-blue-700 mt-0.5">{dayCasualOrMedical}</div>
              <span className="text-[10px] text-blue-600 font-medium">CL, ML &amp; Special</span>
            </div>

            <div className="p-3 rounded-xl bg-purple-50/60 border border-purple-200">
              <span className="text-[10px] text-purple-700 uppercase font-bold block">
                On-Duty (OD)
              </span>
              <div className="text-xl font-black text-purple-700 mt-0.5">{dayOD}</div>
              <span className="text-[10px] text-purple-600 font-medium">
                Official &amp; Valuation Duty
              </span>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
              <span className="text-[10px] text-emerald-700 uppercase font-bold block">
                Officially Sanctioned
              </span>
              <div className="text-xl font-black text-emerald-700 mt-0.5">
                {daySanctioned} / {dayLeaves.length}
              </div>
              <span className="text-[10px] text-emerald-600 font-medium">
                Approved with Leave Cards
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDayPreviewOpen(!dayPreviewOpen)}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>
                {dayPreviewOpen ? 'Hide' : 'Inspect'} Faculty List for {reportDate} ({dayLeaves.length})
              </span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadDayPDF}
                disabled={isExportingReport}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>{isExportingReport ? 'Generating...' : 'Download Day Report (PDF)'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadDayExcel}
                disabled={isExportingReport}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isExportingReport ? 'Generating...' : 'Export to Excel (XLSX)'}</span>
              </button>
            </div>
          </div>

          {dayPreviewOpen && (
            <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 overflow-x-auto text-xs animate-in fade-in duration-150">
              <div className="font-bold text-slate-800 mb-2">
                Faculty Members on Leave / OD on {reportDate}:
              </div>
              {dayLeaves.length === 0 ? (
                <div className="text-slate-400 text-center py-4">
                  No active leaves or On-Duty recorded for {reportDate}.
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
                          {l.facultyName}{' '}
                          <span className="font-mono font-normal text-slate-500 text-[10px]">
                            ({l.employeeId || 'ID'})
                          </span>
                        </td>
                        <td className="py-1.5 px-2">{l.departmentName || l.departmentId}</td>
                        <td className="py-1.5 px-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              l.leaveType === 'On Duty'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {l.leaveType}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-[11px]">
                          {formatLeaveSessionLabel(l)}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700 italic max-w-xs truncate">
                          {l.reason}
                        </td>
                        <td className="py-1.5 px-2 text-slate-600">
                          {l.substitutionArrangement || (
                            <span className="text-slate-400 italic">Not specified</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              l.approvalStatus === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {l.approvalStatus === 'approved'
                              ? 'SANCTIONED'
                              : l.approvalStatus.replace(/_/g, ' ').toUpperCase()}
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
          <span>Official Dual Approval &amp; Leave Card Generation Pipeline</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-slate-600 text-[11px]">
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px]">
              1
            </span>
            <div>
              <span className="font-bold block text-slate-800">Faculty Applies</span>
              <span className="text-[10px] text-slate-500">Leave / OD Submitted</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-700 font-bold flex items-center justify-center text-[10px]">
              2
            </span>
            <div>
              <span className="font-bold block text-slate-800">HOD Approval</span>
              <span className="text-[10px] text-slate-500">Recommends &amp; Forwards</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-[10px]">
              3
            </span>
            <div>
              <span className="font-bold block text-slate-800">Principal Sanction</span>
              <span className="text-[10px] text-slate-500">Final Executive Approval</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-[10px]">
              4
            </span>
            <div>
              <span className="font-bold block text-emerald-800">Leave Card Issued</span>
              <span className="text-[10px] text-slate-500">Digitally Verified Pass</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs, Type Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 rounded-lg transition ${
              filterTab === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({leaves.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('pending_hod')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
              filterTab === 'pending_hod'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-amber-700 hover:bg-amber-100/50'
            }`}
          >
            <span>Awaiting HOD</span>
            {countPendingHod > 0 && (
              <span
                className={`px-1.5 rounded-full text-[10px] font-bold ${
                  filterTab === 'pending_hod'
                    ? 'bg-white text-amber-600'
                    : 'bg-amber-200 text-amber-900'
                }`}
              >
                {countPendingHod}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('pending_principal')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
              filterTab === 'pending_principal'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-blue-700 hover:bg-blue-100/50'
            }`}
          >
            <span>Awaiting Principal</span>
            {countPendingPrincipal > 0 && (
              <span
                className={`px-1.5 rounded-full text-[10px] font-bold ${
                  filterTab === 'pending_principal'
                    ? 'bg-white text-blue-700'
                    : 'bg-blue-200 text-blue-900'
                }`}
              >
                {countPendingPrincipal}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('approved')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
              filterTab === 'approved'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-700 hover:bg-emerald-100/50'
            }`}
          >
            <span>Sanctioned</span>
            {countApproved > 0 && (
              <span
                className={`px-1.5 rounded-full text-[10px] font-bold ${
                  filterTab === 'approved'
                    ? 'bg-white text-emerald-700'
                    : 'bg-emerald-200 text-emerald-900'
                }`}
              >
                {countApproved}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('rejected')}
            className={`px-3 py-1.5 rounded-lg transition ${
              filterTab === 'rejected'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-rose-700 hover:bg-rose-100/50'
            }`}
          >
            Rejected ({countRejected})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <select
            aria-label="Filter by leave type"
            value={filterLeaveType}
            onChange={(e) => setFilterLeaveType(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="all">All Types</option>
            <option value="Casual Leave">Casual Leave</option>
            <option value="Medical Leave">Medical Leave</option>
            <option value="On Duty">On Duty (OD)</option>
            <option value="Permission">Permission (1–3 Hrs)</option>
            <option value="Special Leave">Special Leave</option>
          </select>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              placeholder="Search faculty, reason..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Desktop Table & Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredLeaves.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            <CalendarOff className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <span>No leave or on-duty records match the selected filter.</span>
          </div>
        ) : (
          <>
            {/* Mobile Cards View */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredLeaves.map((rec) => {
                const isPendingHod =
                  rec.approvalStatus === 'pending_hod' || rec.approvalStatus === 'pending';
                const isPendingPrincipal = rec.approvalStatus === 'pending_principal';
                const isApproved = rec.approvalStatus === 'approved';
                const isRejected = rec.approvalStatus.startsWith('rejected');
                const canBulkSelect =
                  (isHod && isPendingHod) || (isPrincipal && isPendingPrincipal);

                return (
                  <div key={rec.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        {canBulkSelect && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(rec.id)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(rec.id)
                                  ? prev.filter((i) => i !== rec.id)
                                  : [...prev, rec.id]
                              )
                            }
                            className="mt-1 rounded border-slate-300 text-blue-600"
                          />
                        )}
                        <div>
                          <div className="font-bold text-slate-900">{rec.facultyName}</div>
                          <div className="text-[10px] text-slate-500">
                            {rec.departmentName || rec.departmentId} •{' '}
                            <span className="font-mono">
                              {rec.startDate}
                              {rec.startDate !== rec.endDate ? ` → ${rec.endDate}` : ''}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-lg font-bold text-[10px] shrink-0 ${
                          rec.leaveType === 'On Duty'
                            ? 'bg-purple-100 text-purple-800'
                            : rec.leaveType === 'Permission'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {rec.leaveType}
                      </span>
                    </div>

                    <div className="text-[11px] font-semibold text-slate-600">
                      Duration: {formatLeaveSessionLabel(rec)}
                    </div>
                    <p className="text-slate-700">{rec.reason}</p>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isApproved
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : isRejected
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : isPendingPrincipal
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {isApproved
                          ? 'Sanctioned'
                          : isRejected
                          ? 'Rejected'
                          : isPendingPrincipal
                          ? 'Awaiting Principal'
                          : 'Awaiting HOD'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {isHod && isPendingHod && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({ open: true, type: 'hod_recommend', leave: rec })
                              }
                              className="px-2.5 py-1 bg-blue-600 text-white rounded-lg font-bold text-[11px]"
                            >
                              Forward
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({ open: true, type: 'hod_reject', leave: rec })
                              }
                              className="px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold text-[11px]"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {isPrincipal && isPendingPrincipal && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  open: true,
                                  type: 'principal_approve',
                                  leave: rec,
                                })
                              }
                              className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold text-[11px]"
                            >
                              Sanction
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  open: true,
                                  type: 'principal_reject',
                                  leave: rec,
                                })
                              }
                              className="px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold text-[11px]"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {isApproved && (
                          <button
                            type="button"
                            onClick={() => setSelectedLeaveForCard(rec)}
                            className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg font-bold text-[11px] flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Card</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    {(isHod || isPrincipal) && (
                      <th className="py-3 px-3 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all actionable leaves"
                          disabled={actionableIds.length === 0}
                          checked={
                            actionableIds.length > 0 &&
                            actionableIds.every((id) => selectedIds.includes(id))
                          }
                          onChange={() =>
                            setSelectedIds((prev) =>
                              actionableIds.every((id) => prev.includes(id)) ? [] : actionableIds
                            )
                          }
                          className="rounded border-slate-300 text-blue-600 disabled:opacity-40"
                        />
                      </th>
                    )}
                    <th className="py-3 px-4">Faculty Member</th>
                    <th className="py-3 px-4">Leave / OD Type</th>
                    <th className="py-3 px-4">Date Range</th>
                    <th className="py-3 px-4">Reason &amp; Substitution</th>
                    <th className="py-3 px-4">Approval Status</th>
                    <th className="py-3 px-4 text-right">Actions / Card</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLeaves.map((rec) => {
                    const isPendingHod =
                      rec.approvalStatus === 'pending_hod' || rec.approvalStatus === 'pending';
                    const isPendingPrincipal = rec.approvalStatus === 'pending_principal';
                    const isApproved = rec.approvalStatus === 'approved';
                    const isRejected = rec.approvalStatus.startsWith('rejected');
                    const canBulkSelect =
                      (isHod && isPendingHod) || (isPrincipal && isPendingPrincipal);

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 transition">
                        {(isHod || isPrincipal) && (
                          <td className="py-3.5 px-3">
                            {canBulkSelect && (
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(rec.id)}
                                onChange={() =>
                                  setSelectedIds((prev) =>
                                    prev.includes(rec.id)
                                      ? prev.filter((i) => i !== rec.id)
                                      : [...prev, rec.id]
                                  )
                                }
                                className="rounded border-slate-300 text-blue-600 cursor-pointer"
                              />
                            )}
                          </td>
                        )}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{rec.facultyName}</div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono">{rec.employeeId || 'ID'}</span>
                            <span>•</span>
                            <span>{rec.departmentName || rec.departmentId}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-lg font-bold text-[11px] ${
                              rec.leaveType === 'On Duty'
                                ? 'bg-purple-100 text-purple-800'
                                : rec.leaveType === 'Medical Leave'
                                ? 'bg-amber-100 text-amber-800'
                                : rec.leaveType === 'Permission'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {rec.leaveType}
                          </span>
                          {(rec.isHalfDay || rec.permissionHours) && (
                            <span className="block text-[10px] text-slate-500 mt-0.5 font-medium">
                              {formatLeaveSessionLabel(rec)}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-700">
                          <div>
                            {rec.startDate}{' '}
                            {rec.startDate !== rec.endDate ? `to ${rec.endDate}` : ''}
                          </div>
                          <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                            Applied: {new Date(rec.createdAt).toLocaleDateString('en-IN')}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="text-slate-800 font-medium truncate" title={rec.reason}>
                            {rec.reason || 'Institutional permission'}
                          </div>
                          {rec.substitutionArrangement && (
                            <div
                              className="text-[10px] text-amber-700 truncate mt-0.5"
                              title={rec.substitutionArrangement}
                            >
                              Sub: {rec.substitutionArrangement}
                            </div>
                          )}
                          {rec.hodRemarks && (
                            <div
                              className="text-[10px] text-blue-700 italic truncate mt-0.5"
                              title={rec.hodRemarks}
                            >
                              HOD: {rec.hodRemarks}
                            </div>
                          )}
                          {rec.principalRemarks && (
                            <div
                              className="text-[10px] text-emerald-700 italic truncate mt-0.5"
                              title={rec.principalRemarks}
                            >
                              Principal: {rec.principalRemarks}
                            </div>
                          )}
                        </td>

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
                              <span>
                                {rec.approvalStatus === 'rejected_by_hod'
                                  ? 'Rejected by HOD'
                                  : 'Rejected by Principal'}
                              </span>
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isHod && isPendingHod && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({ open: true, type: 'hod_recommend', leave: rec })
                                  }
                                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[11px] transition cursor-pointer"
                                >
                                  Approve &amp; Forward
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({ open: true, type: 'hod_reject', leave: rec })
                                  }
                                  className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold text-[11px] transition cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}

                            {isPrincipal && isPendingPrincipal && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      open: true,
                                      type: 'principal_approve',
                                      leave: rec,
                                    })
                                  }
                                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-xs transition cursor-pointer"
                                >
                                  <Award className="w-3.5 h-3.5" />
                                  <span>Sanction &amp; Card</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      open: true,
                                      type: 'principal_reject',
                                      leave: rec,
                                    })
                                  }
                                  className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold text-[11px] transition cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}

                            {isApproved && (
                              <button
                                type="button"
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
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Apply / Record Leave Modal */}
      {applyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setApplyModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CalendarOff className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  {isFaculty ? 'Apply for Leave / On-Duty (OD)' : 'Record Leave / On-Duty Sanction'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-3.5 text-xs">
              {!isFaculty && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Select Faculty / HOD Member
                  </label>
                  <select
                    required
                    value={formFacultyId}
                    onChange={(e) => setFormFacultyId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
                  >
                    {deptFaculty.map((f) => (
                      <option key={f.uid} value={f.uid}>
                        {f.fullName} ({f.employeeId}) - {f.designation}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Leave / Permission / Duty Category
                </label>
                <select
                  value={formType}
                  onChange={(e) => {
                    const nextType = e.target.value as any;
                    setFormType(nextType);
                    if (nextType === 'Permission' && (formDurationMode === 'full_day' || formDurationMode === 'half_day')) {
                      setFormDurationMode('1_hour');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Casual Leave">Casual Leave (CL)</option>
                  <option value="Medical Leave">Medical Leave (ML)</option>
                  <option value="On Duty">On Duty (OD) - Institutional / University Duty</option>
                  <option value="Permission">Permission (1 Hr / 2 Hr / 3 Hr)</option>
                  <option value="Special Leave">Special Casual Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {formDurationMode.endsWith('hour') || formDurationMode.endsWith('hours')
                      ? 'Permission Date'
                      : 'From Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">To Date</label>
                  <input
                    type="date"
                    required
                    min={formStartDate}
                    disabled={
                      formDurationMode.endsWith('hour') || formDurationMode.endsWith('hours')
                    }
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
              </div>

              {/* Duration / Permission Hours Option */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <label className="block font-semibold text-slate-700">
                  Duration / Permission Hours
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {[
                    { id: 'full_day', label: 'Full Day' },
                    { id: 'half_day', label: 'Half Day', disabled: formStartDate !== formEndDate },
                    { id: '1_hour', label: '1 Hr Permission' },
                    { id: '2_hours', label: '2 Hrs Permission' },
                    { id: '3_hours', label: '3 Hrs Permission' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => setFormDurationMode(opt.id as any)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer disabled:opacity-40 ${
                        formDurationMode === opt.id
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {formDurationMode === 'half_day' && formStartDate === formEndDate && (
                  <div className="flex items-center gap-4 pt-1">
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

                {(formDurationMode === '1_hour' ||
                  formDurationMode === '2_hours' ||
                  formDurationMode === '3_hours') && (
                  <div className="pt-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Permission Time Window (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 09:30 AM - 11:30 AM or 02:00 PM - 04:00 PM"
                      value={formPermissionTimeSlot}
                      onChange={(e) => setFormPermissionTimeSlot(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                )}
              </div>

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
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Class Substitution / Alternate Arrangement (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Period 2 covered by Prof. Ramesh, Period 4 by Dr. Priya"
                  value={formSubstitution}
                  onChange={(e) => setFormSubstitution(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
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
                  disabled={isSubmitting || (!isFaculty && !formFacultyId)}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer transition shadow-xs disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Submitting...'
                    : isFaculty
                    ? 'Submit for HOD Approval'
                    : isHod
                    ? 'Forward to Principal'
                    : 'Sanction Leave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Action Modal (HOD Recommend / Reject & Principal Sanction / Reject) */}
      {actionModal.open && actionModal.leave && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => {
            setActionModal({ open: false, type: 'hod_recommend', leave: null });
            setActionRemarks('');
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                {actionModal.type === 'hod_recommend' && (
                  <ShieldCheck className="w-5 h-5 text-blue-600" />
                )}
                {actionModal.type === 'principal_approve' && (
                  <Award className="w-5 h-5 text-emerald-600" />
                )}
                {(actionModal.type === 'hod_reject' ||
                  actionModal.type === 'principal_reject') && (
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
                type="button"
                onClick={() => {
                  setActionModal({ open: false, type: 'hod_recommend', leave: null });
                  setActionRemarks('');
                }}
                aria-label="Close modal"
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
                <span className="text-slate-500">
                  {' '}
                  ({actionModal.leave.startDate} to {actionModal.leave.endDate})
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-600">Reason: </span>
                <span className="italic text-slate-700">{actionModal.leave.reason}</span>
              </div>
              {actionModal.leave.substitutionArrangement && (
                <div>
                  <span className="font-semibold text-slate-600">Substitution: </span>
                  <span className="text-amber-800">
                    {actionModal.leave.substitutionArrangement}
                  </span>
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
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setActionModal({ open: false, type: 'hod_recommend', leave: null });
                  setActionRemarks('');
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  isSubmitting ||
                  (actionModal.type.includes('reject') && !actionRemarks.trim())
                }
                onClick={handleConfirmAction}
                className={`px-4 py-2 rounded-xl font-bold text-xs text-white cursor-pointer transition shadow-xs disabled:opacity-50 ${
                  actionModal.type === 'principal_approve'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : actionModal.type === 'hod_recommend'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isSubmitting
                  ? 'Processing...'
                  : actionModal.type === 'principal_approve'
                  ? 'Confirm Sanction & Issue Card'
                  : actionModal.type === 'hod_recommend'
                  ? 'Confirm & Forward to Principal'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Leave Card Print Modal */}
      {selectedLeaveForCard && (
        <LeaveCardModal
          leave={selectedLeaveForCard}
          onClose={() => setSelectedLeaveForCard(null)}
        />
      )}
    </div>
  );
};
