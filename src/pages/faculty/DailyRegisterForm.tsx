import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { useToast } from '@/components/ToastProvider';
import { StorageService } from '@/services/storageService';
import { DailyLog, PeriodEntry, ActivityType, PeriodCompletionStatus } from '@/types';
import { generateDefaultDailyLog, getAcademicTimings } from '@/utils/collegeData';
import {
  ACADEMIC_ACTIVITIES,
  NON_TEACHING_ACTIVITIES,
  OTHER_STATUSES,
  getActivityCategory,
} from '@/utils/activities';
import {
  Save,
  Send,
  CheckCircle,
  AlertCircle,
  Clock,
  Lock,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  Check,
  Copy,
  ChevronsUpDown,
  CalendarX2,
  Sparkles,
} from 'lucide-react';
import { createSpeechRecognizer, SpeechRecognitionHelper } from '@/utils/speechRecognition';

interface DailyRegisterFormProps {
  onSuccessSubmit?: () => void;
  initialPeriodNumber?: number;
}

type VoiceTarget =
  | { type: 'period'; periodNumber: number; field: 'topicCovered' | 'experimentTitle' | 'outcome' }
  | { type: 'summary' }
  | null;

const STATUS_BADGE_MAP: Record<PeriodCompletionStatus, { label: string; cls: string }> = {
  completed: { label: 'Completed', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  pending: { label: 'Pending', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  in_progress: { label: 'In Progress', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  upcoming: { label: 'Upcoming', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  exempt: { label: 'Exempt', cls: 'bg-purple-100 text-purple-800 border-purple-200' },
};

const SUBJECT_REQUIRED_ACTIVITIES = new Set([
  'Theory Class',
  'Tutorial',
  'Remedial Class',
  'Class Substitution',
]);

export const DailyRegisterForm: React.FC<DailyRegisterFormProps> = ({
  onSuccessSubmit,
  initialPeriodNumber,
}) => {
  const { currentUser } = useAuth();
  const { timingState, settings, holidays, refreshAll } = useCollege();
  const toast = useToast();

  const [activeDate, setActiveDate] = useState<string>(timingState.dateKey);
  const [log, setLog] = useState<DailyLog | null>(null);
  const [isLoadingLog, setIsLoadingLog] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lateReasonModalOpen, setLateReasonModalOpen] = useState(false);
  const [lateReason, setLateReason] = useState('');
  const [expandedPeriods, setExpandedPeriods] = useState<number[]>(() => [
    initialPeriodNumber || timingState.currentPeriod?.periodNumber || 1,
  ]);
  const [voiceTarget, setVoiceTarget] = useState<VoiceTarget>(null);
  const [confirmDateSwitch, setConfirmDateSwitch] = useState<string | null>(null);

  const recognizerRef = useRef<SpeechRecognitionHelper | null>(null);
  const periodRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    if (initialPeriodNumber) {
      setExpandedPeriods((prev) =>
        prev.includes(initialPeriodNumber) ? prev : [...prev, initialPeriodNumber]
      );
      setTimeout(() => {
        periodRefs.current[initialPeriodNumber]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
    }
  }, [initialPeriodNumber]);

  const stopVoiceDictation = useCallback(() => {
    recognizerRef.current?.stop();
    recognizerRef.current = null;
    setVoiceTarget(null);
  }, []);

  // Stop active dictation on unmount or date switch
  useEffect(() => {
    return () => {
      recognizerRef.current?.stop();
    };
  }, [activeDate]);

  // Warn on tab/window unload if unsaved edits exist
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Close late modal on Escape
  useEffect(() => {
    if (!lateReasonModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLateReasonModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lateReasonModalOpen]);

  const toggleVoiceDictation = (target: Exclude<VoiceTarget, null>) => {
    const isSame =
      voiceTarget &&
      voiceTarget.type === target.type &&
      (target.type === 'summary' ||
        (voiceTarget.type === 'period' &&
          voiceTarget.periodNumber === target.periodNumber &&
          voiceTarget.field === target.field));

    if (isSame) {
      stopVoiceDictation();
      return;
    }

    stopVoiceDictation();

    const recognizer = createSpeechRecognizer();
    if (!recognizer.isSupported) {
      toast.warning(
        'Voice dictation requires Chrome, Edge, or Android Web Speech support.',
        'Browser Unsupported'
      );
      return;
    }

    recognizerRef.current = recognizer;
    setVoiceTarget(target);

    recognizer.start(
      (text) => {
        setLog((prev) => {
          if (!prev) return prev;
          if (target.type === 'summary') {
            const cur = prev.dailySummary || '';
            return { ...prev, dailySummary: cur ? `${cur} ${text}` : text };
          }
          const updatedPeriods = prev.periods.map((p) => {
            if (p.periodNumber !== target.periodNumber) return p;
            const cur = (p[target.field] as string) || '';
            return {
              ...p,
              [target.field]: (cur ? `${cur} ${text}` : text).trim(),
              updatedAt: new Date().toISOString(),
            };
          });
          return { ...prev, periods: updatedPeriods };
        });
        setIsDirty(true);
      },
      (err) => {
        if (err !== 'aborted') {
          toast.error(`Voice input error: ${err}`);
        }
        recognizerRef.current = null;
        setVoiceTarget(null);
      },
      () => {
        recognizerRef.current = null;
        setVoiceTarget(null);
      }
    );
  };

  // Load or initialize daily log for the selected date
  useEffect(() => {
    let isMounted = true;
    async function loadLog() {
      if (!currentUser) return;
      setIsLoadingLog(true);
      setErrorMessage(null);
      try {
        const docId = `${currentUser.uid}_${activeDate}`;
        let existing = await StorageService.getDailyLog(docId);
        if (!existing) {
          const timetables = await StorageService.getTimetables(
            currentUser.departmentId,
            currentUser.uid
          );
          existing = generateDefaultDailyLog(currentUser, activeDate, settings?.timings, timetables);
        }
        if (isMounted) {
          setLog(existing);
          setIsDirty(false);
        }
      } catch (err: any) {
        if (isMounted) {
          setErrorMessage('Failed to load activity log: ' + err.message);
        }
      } finally {
        if (isMounted) {
          setIsLoadingLog(false);
        }
      }
    }
    loadLog();
    return () => {
      isMounted = false;
    };
  }, [currentUser?.uid, activeDate, settings?.timings]);

  const isLocked = log?.submissionStatus === 'approved';
  const isSubmittedOrReview =
    log?.submissionStatus === 'submitted' || log?.submissionStatus === 'under_review';
  const isReturned = log?.submissionStatus === 'returned_for_correction';
  const isReadOnly = Boolean(isLocked || isSubmittedOrReview);

  const academicTimings = useMemo(() => getAcademicTimings(settings?.timings), [settings?.timings]);
  const officialEndTime =
    academicTimings[academicTimings.length - 1]?.endTime || '03:55 PM';
  const attendanceThreshold = settings?.attendanceWarningThreshold ?? 75;

  const isSunday = useMemo(() => {
    const d = new Date(`${activeDate}T00:00:00`);
    return d.getDay() === 0;
  }, [activeDate]);

  const activeHoliday = useMemo(
    () => holidays.find((h) => h.date === activeDate),
    [holidays, activeDate]
  );

  // Handle period field changes
  const handlePeriodChange = (periodNum: number, field: keyof PeriodEntry, value: any) => {
    if (!log || isReadOnly) return;

    setLog((prev) => {
      if (!prev) return prev;
      const updatedPeriods = prev.periods.map((p) => {
        if (p.periodNumber !== periodNum) return p;
        const updated = { ...p, [field]: value, updatedAt: new Date().toISOString() };
        if (field === 'actualActivity') {
          if (value === 'Free Period') {
            updated.status = 'completed';
          } else if (
            typeof value === 'string' &&
            (value.includes('Leave') || value === 'On Duty')
          ) {
            updated.status = 'exempt';
          }
          // Clear continuous lab marker if switched away from lab
          if (value !== 'Laboratory Class' && updated.isContinuousLab) {
            updated.isContinuousLab = false;
            updated.continuousPeriodSpan = undefined;
          }
        }
        return updated;
      });
      return { ...prev, periods: updatedPeriods };
    });
    setIsDirty(true);
  };

  // Continuous Lab Support: replicate details to consecutive periods (clamped to P7)
  const handleApplyContinuousLab = (periodNum: number, span: number) => {
    if (!log || isReadOnly) return;
    const currentPeriod = log.periods.find((p) => p.periodNumber === periodNum);
    if (!currentPeriod) return;

    const maxPeriod = Math.min(7, periodNum + span - 1);
    const actualSpan = maxPeriod - periodNum + 1;
    if (actualSpan < 2) {
      toast.warning('Period 7 is the last period of the day and cannot span further.');
      return;
    }

    const nextStatus: PeriodCompletionStatus =
      currentPeriod.status === 'pending' ? 'completed' : currentPeriod.status;

    setLog((prev) => {
      if (!prev) return prev;
      const updated = prev.periods.map((p) => {
        if (p.periodNumber === periodNum) {
          return {
            ...p,
            status: nextStatus,
            isContinuousLab: true,
            continuousPeriodSpan: actualSpan,
            updatedAt: new Date().toISOString(),
          };
        }
        if (p.periodNumber > periodNum && p.periodNumber <= maxPeriod) {
          return {
            ...p,
            actualActivity: 'Laboratory Class',
            labName: currentPeriod.labName,
            experimentNumber: currentPeriod.experimentNumber,
            experimentTitle: currentPeriod.experimentTitle,
            batch: currentPeriod.batch,
            subjectName: currentPeriod.subjectName,
            subjectCode: currentPeriod.subjectCode,
            year: currentPeriod.year,
            semester: currentPeriod.semester,
            section: currentPeriod.section,
            topicCovered: currentPeriod.topicCovered,
            studentsPresent: currentPeriod.studentsPresent,
            totalStudents: currentPeriod.totalStudents,
            status: nextStatus,
            isContinuousLab: true,
            continuousPeriodSpan: actualSpan,
            updatedAt: new Date().toISOString(),
          };
        }
        return p;
      });
      return { ...prev, periods: updated };
    });
    setIsDirty(true);
    toast.success(`Applied Laboratory session across Periods P${periodNum}–P${maxPeriod}.`);
  };

  // Quick bulk actions
  const handleMarkScheduledCompleted = () => {
    if (!log || isReadOnly) return;
    setLog((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        periods: prev.periods.map((p) =>
          p.status === 'pending' ? { ...p, status: 'completed', updatedAt: new Date().toISOString() } : p
        ),
      };
    });
    setIsDirty(true);
    toast.info('Marked all pending periods as Completed. Please verify topics before submitting.');
  };

  const handleApplyFullDayStatus = (activity: 'On Duty' | 'Casual Leave' | 'Medical Leave') => {
    if (!log || isReadOnly) return;
    setLog((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        periods: prev.periods.map((p) => ({
          ...p,
          actualActivity: activity,
          status: 'exempt',
          isContinuousLab: false,
          updatedAt: new Date().toISOString(),
        })),
      };
    });
    setIsDirty(true);
    toast.info(`Applied "${activity}" across all 7 periods.`);
  };

  const handleCopyPreviousDay = async () => {
    if (!currentUser || !log || isReadOnly) return;
    const d = new Date(`${activeDate}T00:00:00`);
    d.setDate(d.getDate() - 1);
    const pad = (n: number) => n.toString().padStart(2, '0');
    const prevDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    const prevLog = await StorageService.getDailyLog(`${currentUser.uid}_${prevDate}`);
    if (!prevLog) {
      toast.warning(`No saved register found for ${prevDate}.`);
      return;
    }

    setLog((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        periods: prev.periods.map((p) => {
          const match = prevLog.periods.find((pp) => pp.periodNumber === p.periodNumber);
          if (!match) return p;
          return {
            ...p,
            actualActivity: match.actualActivity,
            subjectName: match.subjectName,
            subjectCode: match.subjectCode,
            year: match.year,
            section: match.section,
            totalStudents: match.totalStudents,
            labName: match.labName,
            batch: match.batch,
            workTitle: match.workTitle,
            coTarget: match.coTarget,
            status: 'pending',
            updatedAt: new Date().toISOString(),
          };
        }),
      };
    });
    setIsDirty(true);
    toast.success(`Copied activity templates from ${prevDate}. Update topics & attendance.`);
  };

  // Save draft
  const handleSaveDraft = useCallback(async () => {
    if (!log || !currentUser || isReadOnly) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await StorageService.saveDailyLog(log, currentUser.uid);
      setIsDirty(false);
      toast.success('Activity draft saved successfully!');
      await refreshAll();
    } catch (err: any) {
      setErrorMessage('Error saving draft: ' + err.message);
      toast.error('Failed to save draft.');
    } finally {
      setIsSaving(false);
    }
  }, [log, currentUser, isReadOnly, refreshAll, toast]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isReadOnly && !isSaving) {
          handleSaveDraft();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveDraft, isReadOnly, isSaving]);

  // Submit register
  const handleFinalSubmit = async (reason?: string) => {
    if (!log || !currentUser || isReadOnly) return;

    // Comprehensive validation across all 7 periods
    for (const p of log.periods) {
      if (!p.actualActivity || p.status === 'pending' || p.status === 'in_progress') {
        const msg = `Please mark Period ${p.periodNumber} as Completed or Exempt before submitting.`;
        setErrorMessage(msg);
        toast.warning(msg);
        setExpandedPeriods((prev) =>
          prev.includes(p.periodNumber) ? prev : [...prev, p.periodNumber]
        );
        setTimeout(
          () => periodRefs.current[p.periodNumber]?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
          80
        );
        return;
      }

      if (p.status !== 'exempt') {
        if (SUBJECT_REQUIRED_ACTIVITIES.has(p.actualActivity) && !p.topicCovered?.trim()) {
          const msg = `Period ${p.periodNumber}: Please enter the Topic Covered for "${p.actualActivity}".`;
          setErrorMessage(msg);
          toast.warning(msg);
          setExpandedPeriods((prev) =>
            prev.includes(p.periodNumber) ? prev : [...prev, p.periodNumber]
          );
          setTimeout(
            () => periodRefs.current[p.periodNumber]?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
            80
          );
          return;
        }
        if (p.actualActivity === 'Laboratory Class' && !p.experimentTitle?.trim() && !p.topicCovered?.trim()) {
          const msg = `Period ${p.periodNumber}: Please enter the Experiment Title for Laboratory Class.`;
          setErrorMessage(msg);
          toast.warning(msg);
          setExpandedPeriods((prev) =>
            prev.includes(p.periodNumber) ? prev : [...prev, p.periodNumber]
          );
          return;
        }
      }
    }

    const isToday = activeDate === timingState.dateKey;
    const isPastDate = activeDate < timingState.dateKey;
    const needsTimingReason = (isToday && !timingState.canFinalSubmit) || isPastDate;

    if (needsTimingReason && !reason?.trim()) {
      setLateReasonModalOpen(true);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const updatedLog = await StorageService.updateLogStatus(
        log,
        'submit',
        currentUser,
        undefined,
        reason?.trim() || undefined
      );
      setLog(updatedLog);
      setIsDirty(false);
      setLateReason('');
      setLateReasonModalOpen(false);
      toast.success(
        isReturned
          ? 'Register resubmitted to HOD for review!'
          : 'Daily register submitted successfully!'
      );
      await refreshAll();
      onSuccessSubmit?.();
    } catch (err: any) {
      setErrorMessage('Submission failed: ' + err.message);
      toast.error('Submission failed: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDateChangeRequest = (nextDate: string) => {
    if (!nextDate || nextDate === activeDate) return;
    if (isDirty) {
      setConfirmDateSwitch(nextDate);
    } else {
      setActiveDate(nextDate);
    }
  };

  const toggleExpand = (periodNum: number) => {
    setExpandedPeriods((prev) =>
      prev.includes(periodNum) ? prev.filter((n) => n !== periodNum) : [...prev, periodNum]
    );
  };

  const allExpanded = expandedPeriods.length === 7;
  const completedCount =
    log?.periods.filter((p) => p.status === 'completed' || p.status === 'exempt').length ?? 0;

  if (!log && isLoadingLog) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-3">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-slate-500">Loading daily register details...</p>
      </div>
    );
  }

  if (!log) return null;

  return (
    <div className="space-y-4 animate-in fade-in duration-150 pb-20 sm:pb-6">
      {/* Subject & Class Datalists for fast autocomplete */}
      <datalist id="giits-faculty-subjects">
        {(currentUser?.assignedSubjects || []).map((subj) => (
          <option key={subj} value={subj} />
        ))}
      </datalist>
      <datalist id="giits-faculty-classes">
        {(currentUser?.assignedClasses || []).map((cls) => (
          <option key={cls} value={cls} />
        ))}
      </datalist>

      {/* Header & Date Selector */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-xs font-bold text-slate-900">GIITS FDAR Daily Entry</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase border ${
                log.submissionStatus === 'approved'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : log.submissionStatus === 'submitted' || log.submissionStatus === 'under_review'
                  ? 'bg-blue-100 text-blue-800 border-blue-300'
                  : log.submissionStatus === 'returned_for_correction'
                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                  : 'bg-amber-100 text-amber-800 border-amber-300'
              }`}
            >
              {log.submissionStatus.replace(/_/g, ' ')}
            </span>
            {log.revisionNumber > 1 && (
              <span className="text-[10px] text-slate-500 font-semibold">
                (Rev #{log.revisionNumber})
              </span>
            )}
            {isDirty && !isReadOnly && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                Unsaved edits
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {log.facultyName} • {log.departmentName}
          </h2>
          <p className="text-xs text-slate-500">
            Designation: {log.designation} • Employee ID: {log.employeeId} • {log.day}
          </p>
        </div>

        {/* Date Selector */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">
            Register Date:
          </label>
          <input
            type="date"
            value={activeDate}
            max={timingState.dateKey}
            onChange={(e) => handleDateChangeRequest(e.target.value)}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Holiday / Sunday Notice */}
      {(isSunday || activeHoliday) && (
        <div className="bg-purple-50 border border-purple-200 p-3.5 rounded-2xl text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-purple-900">
            <CalendarX2 className="w-4 h-4 text-purple-600 shrink-0" />
            <span>
              <strong>
                {activeHoliday ? `${activeHoliday.title} (${activeHoliday.type.replace(/_/g, ' ')})` : 'Sunday (Weekly Off)'}
              </strong>{' '}
              — Regular teaching periods may be marked Exempt if non-working.
            </span>
          </div>
        </div>
      )}

      {/* Return Remarks Alert */}
      {isReturned && (
        <div className="bg-rose-50 border border-rose-300 p-4 rounded-2xl text-xs space-y-1.5">
          <div className="flex items-center gap-2 text-rose-800 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>HOD Remarks for Correction:</span>
          </div>
          <p className="text-rose-700 pl-6 leading-relaxed font-medium">"{log.returnRemarks}"</p>
          <p className="text-rose-600 pl-6 text-[11px]">
            Please review the requested changes below, update the entries, and click "Resubmit Register".
          </p>
        </div>
      )}

      {/* Submitted / Under Review Lock Banner */}
      {isSubmittedOrReview && (
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-2xl text-xs flex items-center gap-3 text-blue-900">
          <Lock className="w-4 h-4 text-blue-600 shrink-0" />
          <div>
            <span className="font-bold">
              Register {log.submissionStatus === 'under_review' ? 'Under Administrative Review' : 'Submitted to HOD'}.
            </span>
            <p className="text-[11px] text-blue-700 mt-0.5">
              Submitted{' '}
              {log.submittedAt ? `on ${new Date(log.submittedAt).toLocaleString('en-IN')}` : ''}. Editing is locked while awaiting review.
            </p>
          </div>
        </div>
      )}

      {/* Approved Locked Banner */}
      {isLocked && (
        <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-2xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 text-emerald-800">
            <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <span className="font-bold">Register Approved & Locked.</span>
              <p className="text-[11px] text-emerald-700">
                Approved by {log.reviewedByName || 'HOD'} on{' '}
                {log.reviewedAt ? new Date(log.reviewedAt).toLocaleString('en-IN') : ''}. Remarks: "
                {log.approvalRemarks || 'Approved'}"
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error banner */}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Quick Productivity Toolbar */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700">
            Completion: <span className="text-blue-600">{completedCount}/7</span> Periods
          </span>
          <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${(completedCount / 7) * 100}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExpandedPeriods(allExpanded ? [] : [1, 2, 3, 4, 5, 6, 7])}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
            <span>{allExpanded ? 'Collapse All' : 'Expand All'}</span>
          </button>

          {!isReadOnly && (
            <>
              <button
                type="button"
                onClick={handleCopyPreviousDay}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
                title="Copy yesterday's activity structure"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>Copy Yesterday</span>
              </button>

              <button
                type="button"
                onClick={handleMarkScheduledCompleted}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold transition"
                title="Mark all pending periods as completed"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Mark Pending Done</span>
              </button>

              <select
                aria-label="Apply full-day leave or duty"
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    handleApplyFullDayStatus(e.target.value as any);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold"
              >
                <option value="">Full-Day Leave / OD...</option>
                <option value="On Duty">Apply Full-Day On Duty</option>
                <option value="Casual Leave">Apply Full-Day Casual Leave</option>
                <option value="Medical Leave">Apply Full-Day Medical Leave</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* Period Cards Container (dimmed slightly while switching date) */}
      <div className={`space-y-3.5 transition-opacity ${isLoadingLog ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
        {log.periods.map((period) => {
          const isExpanded = expandedPeriods.includes(period.periodNumber);
          const category = getActivityCategory(period.actualActivity as ActivityType);
          const isPeriodCompleted = period.status === 'completed';
          const statusMeta = STATUS_BADGE_MAP[period.status] || STATUS_BADGE_MAP.pending;
          const effectiveTotal = period.totalStudents ?? 60;
          const lowAttendance =
            period.studentsPresent !== undefined &&
            effectiveTotal > 0 &&
            (period.studentsPresent / effectiveTotal) * 100 < attendanceThreshold;
          const coValue =
            period.coTarget ||
            (period.workTitle && /^CO[1-5]$/.test(period.workTitle) ? period.workTitle : 'CO1');

          const isListeningTopic =
            voiceTarget?.type === 'period' &&
            voiceTarget.periodNumber === period.periodNumber &&
            voiceTarget.field === 'topicCovered';
          const isListeningExp =
            voiceTarget?.type === 'period' &&
            voiceTarget.periodNumber === period.periodNumber &&
            voiceTarget.field === 'experimentTitle';
          const isListeningOutcome =
            voiceTarget?.type === 'period' &&
            voiceTarget.periodNumber === period.periodNumber &&
            voiceTarget.field === 'outcome';

          return (
            <div
              key={period.periodNumber}
              ref={(el) => {
                periodRefs.current[period.periodNumber] = el;
              }}
              className={`bg-white rounded-2xl border transition-all ${
                isPeriodCompleted
                  ? 'border-emerald-200 shadow-xs'
                  : period.status === 'exempt'
                  ? 'border-purple-200 shadow-xs'
                  : 'border-slate-200 shadow-xs'
              }`}
            >
              {/* Period Card Header */}
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                onClick={() => toggleExpand(period.periodNumber)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleExpand(period.periodNumber);
                  }
                }}
                className="p-3.5 sm:p-4 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-slate-50/50 rounded-2xl transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      isPeriodCompleted
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : period.status === 'exempt'
                        ? 'bg-purple-600 text-white'
                        : 'bg-slate-800 text-white'
                    }`}
                  >
                    P{period.periodNumber}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        Period {period.periodNumber}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        ({period.startTime} - {period.endTime})
                      </span>
                      {period.isContinuousLab && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">
                          Continuous Lab
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5 truncate">
                      <span className="text-slate-400 shrink-0">Scheduled:</span>
                      <span className="font-medium text-slate-700 truncate">
                        {period.scheduledActivity}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isReadOnly && period.status === 'pending' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePeriodChange(period.periodNumber, 'status', 'completed');
                      }}
                      title="Quick mark as Completed"
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold transition"
                    >
                      <Check className="w-3 h-3" />
                      Done
                    </button>
                  )}

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${statusMeta.cls}`}
                  >
                    {statusMeta.label}
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </div>

              {/* Collapsible Period Form Fields */}
              {isExpanded && (
                <div className="p-4 pt-2 border-t border-slate-100 space-y-4 text-xs">
                  {/* Actual Activity Dropdown */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Actual Activity Conducted <span className="text-rose-500">*</span>
                      </label>
                      <select
                        disabled={isReadOnly}
                        value={period.actualActivity}
                        onChange={(e) =>
                          handlePeriodChange(period.periodNumber, 'actualActivity', e.target.value)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500"
                      >
                        <optgroup label="Academic Activities">
                          {ACADEMIC_ACTIVITIES.map((act) => (
                            <option key={act.type} value={act.type}>
                              {act.label}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Non-Teaching Activities">
                          {NON_TEACHING_ACTIVITIES.map((act) => (
                            <option key={act.type} value={act.type}>
                              {act.label}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Other Statuses">
                          {OTHER_STATUSES.map((act) => (
                            <option key={act.type} value={act.type}>
                              {act.label}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    {/* Completion Status Toggle */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Period Status
                      </label>
                      <select
                        disabled={isReadOnly}
                        value={period.status}
                        onChange={(e) =>
                          handlePeriodChange(period.periodNumber, 'status', e.target.value)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="completed">Completed</option>
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="exempt">Exempt (Leave / Non-Working)</option>
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Fields for Academic Activities (Non-Lab) */}
                  {category === 'academic' && period.actualActivity !== 'Laboratory Class' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-blue-50/40 p-3.5 rounded-xl border border-blue-100">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Subject Name & Code
                        </label>
                        <input
                          disabled={isReadOnly}
                          type="text"
                          list="giits-faculty-subjects"
                          placeholder="e.g. Database Management Systems"
                          value={period.subjectName || ''}
                          onChange={(e) =>
                            handlePeriodChange(period.periodNumber, 'subjectName', e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Year & Section
                        </label>
                        <div className="flex gap-2">
                          <input
                            disabled={isReadOnly}
                            type="text"
                            placeholder="Year (e.g. III)"
                            value={period.year || ''}
                            onChange={(e) =>
                              handlePeriodChange(period.periodNumber, 'year', e.target.value)
                            }
                            className="w-1/2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                          <input
                            disabled={isReadOnly}
                            type="text"
                            list="giits-faculty-classes"
                            placeholder="Sec (e.g. A)"
                            value={period.section || ''}
                            onChange={(e) =>
                              handlePeriodChange(period.periodNumber, 'section', e.target.value)
                            }
                            className="w-1/2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-slate-700">
                            Students Present / Total
                          </label>
                          {lowAttendance && (
                            <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                              &lt; {attendanceThreshold}% Alert
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            disabled={isReadOnly}
                            type="number"
                            min={0}
                            placeholder="Present"
                            value={period.studentsPresent ?? ''}
                            onChange={(e) =>
                              handlePeriodChange(
                                period.periodNumber,
                                'studentsPresent',
                                e.target.value !== '' ? Math.max(0, parseInt(e.target.value, 10)) : undefined
                              )
                            }
                            className="w-1/2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                          <span className="text-slate-400">/</span>
                          <input
                            disabled={isReadOnly}
                            type="number"
                            min={1}
                            placeholder="Total"
                            value={period.totalStudents ?? 60}
                            onChange={(e) =>
                              handlePeriodChange(
                                period.periodNumber,
                                'totalStudents',
                                e.target.value !== '' ? Math.max(1, parseInt(e.target.value, 10)) : undefined
                              )
                            }
                            className="w-1/2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2 lg:col-span-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <label className="text-[11px] font-semibold text-slate-700">
                            Topic Covered in Class{' '}
                            {SUBJECT_REQUIRED_ACTIVITIES.has(period.actualActivity) && (
                              <span className="text-rose-500">*</span>
                            )}
                          </label>
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-400">CO Target:</span>
                              <select
                                disabled={isReadOnly}
                                value={coValue}
                                onChange={(e) =>
                                  handlePeriodChange(period.periodNumber, 'coTarget', e.target.value)
                                }
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700"
                                title="Map to Course Outcome (CO1-CO5) for NAAC documentation"
                              >
                                <option value="CO1">CO1</option>
                                <option value="CO2">CO2</option>
                                <option value="CO3">CO3</option>
                                <option value="CO4">CO4</option>
                                <option value="CO5">CO5</option>
                              </select>
                            </div>

                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleVoiceDictation({
                                    type: 'period',
                                    periodNumber: period.periodNumber,
                                    field: 'topicCovered',
                                  })
                                }
                                className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
                                  isListeningTopic
                                    ? 'bg-rose-600 text-white animate-pulse'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                                title="Dictate topic using Voice-to-Text"
                              >
                                {isListeningTopic ? (
                                  <>
                                    <MicOff className="w-3 h-3" />
                                    <span>Stop Listening</span>
                                  </>
                                ) : (
                                  <>
                                    <Mic className="w-3 h-3 text-blue-600" />
                                    <span>Voice Input</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                        <textarea
                          disabled={isReadOnly}
                          rows={2}
                          placeholder="Specific academic topic taught during this period (or click 'Voice Input' to speak)"
                          value={period.topicCovered || ''}
                          onChange={(e) =>
                            handlePeriodChange(period.periodNumber, 'topicCovered', e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Dynamic Fields for Laboratory Class */}
                  {period.actualActivity === 'Laboratory Class' && (
                    <div className="bg-blue-50/50 p-3.5 rounded-xl border border-blue-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-blue-900 text-[11px]">
                          Laboratory Details & Continuous Session
                        </span>
                        {!isReadOnly && period.periodNumber < 7 && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-slate-500">Continuous Lab:</span>
                            <button
                              type="button"
                              onClick={() => handleApplyContinuousLab(period.periodNumber, 2)}
                              className="px-2 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-blue-800 text-[10px] font-semibold transition"
                            >
                              Span 2 Periods
                            </button>
                            {period.periodNumber <= 5 && (
                              <button
                                type="button"
                                onClick={() => handleApplyContinuousLab(period.periodNumber, 3)}
                                className="px-2 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-blue-800 text-[10px] font-semibold transition"
                              >
                                Span 3 Periods
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Laboratory Name
                          </label>
                          <input
                            disabled={isReadOnly}
                            type="text"
                            placeholder="e.g. Advanced Computing Lab 2"
                            value={period.labName || ''}
                            onChange={(e) =>
                              handlePeriodChange(period.periodNumber, 'labName', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Experiment Number
                          </label>
                          <input
                            disabled={isReadOnly}
                            type="text"
                            placeholder="e.g. Exp 4 / Lab Task 3"
                            value={period.experimentNumber || ''}
                            onChange={(e) =>
                              handlePeriodChange(
                                period.periodNumber,
                                'experimentNumber',
                                e.target.value
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Batch & Section
                          </label>
                          <input
                            disabled={isReadOnly}
                            type="text"
                            placeholder="e.g. Batch B1, Section A"
                            value={period.batch || ''}
                            onChange={(e) =>
                              handlePeriodChange(period.periodNumber, 'batch', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Students Attended
                          </label>
                          <input
                            disabled={isReadOnly}
                            type="number"
                            min={0}
                            placeholder="Present count"
                            value={period.studentsPresent ?? ''}
                            onChange={(e) =>
                              handlePeriodChange(
                                period.periodNumber,
                                'studentsPresent',
                                e.target.value !== '' ? Math.max(0, parseInt(e.target.value, 10)) : undefined
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>

                        <div className="sm:col-span-2 lg:col-span-4">
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-slate-700">
                              Experiment Title & Practical Output <span className="text-rose-500">*</span>
                            </label>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleVoiceDictation({
                                    type: 'period',
                                    periodNumber: period.periodNumber,
                                    field: 'experimentTitle',
                                  })
                                }
                                className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
                                  isListeningExp
                                    ? 'bg-rose-600 text-white animate-pulse'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                              >
                                {isListeningExp ? (
                                  <>
                                    <MicOff className="w-3 h-3" />
                                    <span>Stop</span>
                                  </>
                                ) : (
                                  <>
                                    <Mic className="w-3 h-3 text-blue-600" />
                                    <span>Voice</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          <input
                            disabled={isReadOnly}
                            type="text"
                            placeholder="Detailed title of lab experiment executed"
                            value={period.experimentTitle || ''}
                            onChange={(e) =>
                              handlePeriodChange(
                                period.periodNumber,
                                'experimentTitle',
                                e.target.value
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Dynamic Fields for Non-Teaching Activities */}
                  {category === 'non_teaching' && (
                    <div className="bg-amber-50/50 p-3.5 rounded-xl border border-amber-200 space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Work / Task Title
                          </label>
                          <input
                            disabled={isReadOnly}
                            type="text"
                            placeholder="e.g. NAAC Criterion 2 Data Compilation"
                            value={
                              period.workTitle && !/^CO[1-5]$/.test(period.workTitle)
                                ? period.workTitle
                                : ''
                            }
                            onChange={(e) =>
                              handlePeriodChange(period.periodNumber, 'workTitle', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-slate-700">
                              Task Outcome / Progress Achieved
                            </label>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleVoiceDictation({
                                    type: 'period',
                                    periodNumber: period.periodNumber,
                                    field: 'outcome',
                                  })
                                }
                                className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
                                  isListeningOutcome
                                    ? 'bg-rose-600 text-white animate-pulse'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                              >
                                {isListeningOutcome ? (
                                  <>
                                    <MicOff className="w-3 h-3" />
                                    <span>Stop</span>
                                  </>
                                ) : (
                                  <>
                                    <Mic className="w-3 h-3 text-blue-600" />
                                    <span>Voice</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          <input
                            disabled={isReadOnly}
                            type="text"
                            placeholder="Key deliverable or outcome produced during this period"
                            value={period.outcome || ''}
                            onChange={(e) =>
                              handlePeriodChange(period.periodNumber, 'outcome', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Dynamic Fields for Leave / On-Duty */}
                  {(period.actualActivity.includes('Leave') || period.actualActivity === 'On Duty') && (
                    <div className="bg-rose-50/50 p-3.5 rounded-xl border border-rose-200 grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Leave / OD Reference / Sanction Approval ID
                        </label>
                        <input
                          disabled={isReadOnly}
                          type="text"
                          placeholder="e.g. GIITS-LV-2026-089"
                          value={period.approvalReference || ''}
                          onChange={(e) =>
                            handlePeriodChange(
                              period.periodNumber,
                              'approvalReference',
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Reason & HOD Intimation
                        </label>
                        <input
                          disabled={isReadOnly}
                          type="text"
                          placeholder="Approved leave or institutional duty details"
                          value={period.remarks || ''}
                          onChange={(e) =>
                            handlePeriodChange(period.periodNumber, 'remarks', e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                        />
                      </div>
                    </div>
                  )}

                  {/* General Period Remarks */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Additional Remarks / Notes (Optional)
                    </label>
                    <input
                      disabled={isReadOnly}
                      type="text"
                      placeholder="Any observations, assignments given, student participation, etc."
                      value={period.remarks || ''}
                      onChange={(e) =>
                        handlePeriodChange(period.periodNumber, 'remarks', e.target.value)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Daily Summary & Additional Activities Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-900">
            Daily Summary & Additional Academic Activities
          </h3>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => toggleVoiceDictation({ type: 'summary' })}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                voiceTarget?.type === 'summary'
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {voiceTarget?.type === 'summary' ? (
                <>
                  <MicOff className="w-3.5 h-3.5" />
                  <span>Stop Listening</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-blue-600" />
                  <span>Voice Summary</span>
                </>
              )}
            </button>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Overall Day Summary
          </label>
          <textarea
            disabled={isReadOnly}
            rows={2}
            placeholder="Brief executive summary of today's academic achievements, meetings attended, student mentoring, etc."
            value={log.dailySummary || ''}
            onChange={(e) => {
              setLog({ ...log, dailySummary: e.target.value });
              setIsDirty(true);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Clock className="w-4 h-4 text-blue-500 shrink-0" />
            <span>
              Official submission window: {officialEndTime} onwards •{' '}
              <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 text-[10px] font-mono">
                Ctrl+S
              </kbd>{' '}
              to save draft
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={isSaving}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4 text-slate-500" />
                  <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleFinalSubmit()}
                  disabled={isSubmitting}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md hover:shadow-lg transition disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'Submitting...'
                      : isReturned
                      ? 'Resubmit Register'
                      : 'Final Submit Register'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Quick-Save Bar on Mobile/Desktop while editing */}
      {!isReadOnly && isDirty && (
        <div className="fixed bottom-16 md:bottom-4 right-4 left-4 md:left-auto z-30 flex items-center justify-between gap-3 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700 animate-in slide-in-from-bottom">
          <div className="flex items-center gap-2 text-xs">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="font-semibold">Unsaved changes ({completedCount}/7 ready)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={isSaving}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold border border-slate-600"
            >
              {isSaving ? 'Saving...' : 'Save Draft'}
            </button>
            <button
              type="button"
              onClick={() => handleFinalSubmit()}
              disabled={isSubmitting}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold"
            >
              Submit
            </button>
          </div>
        </div>
      )}

      {/* Unsaved Changes Confirmation Modal on Date Switch */}
      {confirmDateSwitch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setConfirmDateSwitch(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-600">
              <AlertCircle className="w-5 h-5" />
              <h3 className="font-bold text-sm text-slate-900">Unsaved Draft Changes</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              You have unsaved changes on <strong>{activeDate}</strong>. Switching to{' '}
              <strong>{confirmDateSwitch}</strong> without saving will discard those edits.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDateSwitch(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmDateSwitch;
                  setConfirmDateSwitch(null);
                  setIsDirty(false);
                  setActiveDate(target);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Discard & Switch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Late / Early Submission Justification Modal */}
      {lateReasonModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setLateReasonModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-600">
              <AlertCircle className="w-5 h-5" />
              <h3 className="font-bold text-sm text-slate-900">Submission Timing Notice</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Official register submissions occur after {officialEndTime} on the same day. Submitting prior to {officialEndTime} or on a past date requires a valid institutional reason for the audit trail.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason / Justification <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Authorized early institutional duty / Completing overdue register after medical leave."
                value={lateReason}
                onChange={(e) => setLateReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLateReasonModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleFinalSubmit(lateReason)}
                disabled={!lateReason.trim() || isSubmitting}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {isSubmitting ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
