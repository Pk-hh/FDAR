import React, { useEffect } from 'react';
import { LeaveRecord } from '@/types';
import { useCollege } from '@/contexts/CollegeContext';
import {
  X,
  Printer,
  CheckCircle2,
  ShieldCheck,
  Calendar,
  Building,
  User,
  Award,
  FileCheck2,
} from 'lucide-react';
import { CollegeLogo } from './CollegeLogo';

interface LeaveCardModalProps {
  leave: LeaveRecord;
  onClose: () => void;
}

export const LeaveCardModal: React.FC<LeaveCardModalProps> = ({ leave, onClose }) => {
  const { settings, departments, users } = useCollege();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const dept = departments.find((d) => d.id === leave.departmentId);
  const deptName = leave.departmentName || dept?.name || leave.departmentId;
  const principalUser = users.find((u) => u.role === 'principal' && u.isActive);

  // Calculate day/hour duration cleanly
  const start = new Date(`${leave.startDate}T00:00:00`);
  const end = new Date(`${leave.endDate}T00:00:00`);
  const rawDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  const diffDays = Number.isFinite(rawDays) && rawDays >= 1 ? rawDays : 1;
  const durationText = leave.permissionHours
    ? `${leave.permissionHours} Hour${leave.permissionHours > 1 ? 's' : ''} Permission${
        leave.permissionTimeSlot ? ` (${leave.permissionTimeSlot})` : ''
      }`
    : leave.isHalfDay && diffDays === 1
    ? `0.5 Day (${leave.halfDaySession ? leave.halfDaySession.toUpperCase() : 'Half Day'})`
    : `${diffDays} Day${diffDays > 1 ? 's' : ''}`;

  const cardRefNo =
    leave.leaveCardNo ||
    `LC-${new Date().getFullYear()}-${leave.id.replace('leave_', '').slice(-6).toUpperCase()}`;
  const generatedDate = leave.cardGeneratedAt
    ? new Date(leave.cardGeneratedAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

  const hodVerified = Boolean(leave.hodName || leave.hodActionAt || leave.hodStatus === 'recommended');

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static print:overflow-visible"
      onClick={onClose}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #leave-card-printable, #leave-card-printable * {
            visibility: visible;
          }
          #leave-card-printable {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0;
            padding: 20px;
            box-shadow: none !important;
            border: 2px solid #0f172a !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div
        className="relative bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl my-4 sm:my-8 overflow-hidden animate-in zoom-in-95 duration-150 print:max-w-none print:shadow-none print:rounded-none print:border-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar (Hidden in Print) */}
        <div className="no-print bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <span className="font-bold text-sm">Official Leave & OD Sanction Card</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close leave card"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Card Content */}
        <div id="leave-card-printable" className="p-6 sm:p-8 bg-white relative">
          {/* Decorative Corner Watermark */}
          <div className="absolute top-3 right-3 sm:top-5 sm:right-6 pointer-events-none opacity-5 flex flex-col items-center">
            <ShieldCheck className="w-32 h-32 text-slate-900" />
          </div>

          {/* Institutional Header */}
          <div className="text-center pb-5 border-b-2 border-slate-900/80">
            <div className="flex justify-center mb-2">
              <CollegeLogo
                src={settings?.logoUrl}
                alt={settings?.collegeName || 'GIITS'}
                size="lg"
                variant="bare"
                className="w-16 h-16"
              />
            </div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
              {settings?.collegeName || 'Gonna Institute of Information Technology and Sciences'}
            </h1>
            <p className="text-[11px] font-semibold text-slate-600 tracking-wide">
              {settings?.tagline ||
                'Approved by AICTE, Affiliated to JNTUGV | Visakhapatnam, Andhra Pradesh'}
            </p>
            <div className="mt-3 inline-block px-4 py-1 rounded-full bg-slate-900 text-amber-300 text-xs font-black tracking-wider uppercase">
              Faculty Leave & On-Duty Sanction Card
            </div>
          </div>

          {/* Card Metadata Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-4 py-2.5 px-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="block text-[10px] uppercase font-bold text-slate-400">
                Card Reference No.
              </span>
              <span className="font-mono font-bold text-blue-900">{cardRefNo}</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase font-bold text-slate-400">
                Sanctioned Date
              </span>
              <span className="font-semibold text-slate-800">{generatedDate}</span>
            </div>
            <div className="col-span-2 sm:col-span-1 flex items-center sm:justify-end">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>OFFICIALLY SANCTIONED</span>
              </span>
            </div>
          </div>

          {/* Faculty & Leave Particulars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs mt-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
              <div className="flex items-center gap-1.5 text-slate-500 font-bold uppercase text-[10px] pb-1 border-b border-slate-100">
                <User className="w-3.5 h-3.5 text-blue-600" />
                <span>Faculty Details</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Name of Faculty</span>
                <span className="font-bold text-slate-900 text-sm">{leave.facultyName}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 block">Employee ID</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {leave.employeeId || 'FAC-EMP'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Designation</span>
                  <span className="font-semibold text-slate-800">
                    {leave.designation || 'Faculty'}
                  </span>
                </div>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Department</span>
                <span className="font-semibold text-slate-800 flex items-center gap-1">
                  <Building className="w-3 h-3 text-slate-400" />
                  {deptName}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
              <div className="flex items-center gap-1.5 text-slate-500 font-bold uppercase text-[10px] pb-1 border-b border-slate-100">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span>Sanction Particulars</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 block">Leave / Duty Category</span>
                  <span className="font-bold text-blue-700">{leave.leaveType}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Sanctioned Duration</span>
                  <span className="font-bold text-slate-900">{durationText}</span>
                </div>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Effective Date(s)</span>
                <span className="font-semibold text-slate-800 font-mono">
                  {leave.startDate} {leave.startDate !== leave.endDate ? `to ${leave.endDate}` : ''}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Reason / Purpose</span>
                <p className="text-slate-700 italic font-medium">
                  {leave.reason || 'Institutional Sanction'}
                </p>
              </div>
            </div>
          </div>

          {leave.substitutionArrangement && (
            <div className="mt-3 p-3 bg-amber-50/60 rounded-xl border border-amber-200 text-xs text-amber-900">
              <span className="font-bold block text-[10px] uppercase tracking-wide text-amber-800">
                Work Arrangement / Class Substitution Coverage:
              </span>
              <p className="mt-0.5 text-xs text-amber-950 font-medium">
                {leave.substitutionArrangement}
              </p>
            </div>
          )}

          {/* Dual Verification & Approval Stamps */}
          <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/30 text-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-blue-900 font-bold text-[11px] mb-1">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>Stage 1: HOD Recommendation</span>
                </div>
                <div className="text-[11px] font-semibold text-slate-800 mt-1">
                  {hodVerified
                    ? leave.hodName || 'Head of Department'
                    : 'Direct Principal Approval'}
                </div>
                {leave.hodRemarks && (
                  <p className="text-[10px] text-slate-600 mt-1 italic">"{leave.hodRemarks}"</p>
                )}
              </div>
              <div className="mt-3 pt-2 border-t border-blue-100 flex items-center justify-between text-[10px] text-slate-500">
                <span>{hodVerified ? 'Verified & Forwarded' : 'Stage 1 Exempt / Direct'}</span>
                <span className="font-mono">
                  {leave.hodActionAt
                    ? new Date(leave.hodActionAt).toLocaleDateString('en-IN')
                    : hodVerified
                    ? 'Verified'
                    : 'N/A'}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/30 text-xs flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-1 right-2 pointer-events-none opacity-10">
                <FileCheck2 className="w-16 h-16 text-emerald-800" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-emerald-900 font-bold text-[11px] mb-1">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Stage 2: Principal Official Sanction</span>
                </div>
                <div className="text-[11px] font-semibold text-slate-800 mt-1">
                  {leave.principalName ||
                    leave.approvedBy ||
                    principalUser?.fullName ||
                    'Principal'}
                </div>
                {leave.principalRemarks && (
                  <p className="text-[10px] text-slate-600 mt-1 italic">
                    "{leave.principalRemarks}"
                  </p>
                )}
              </div>
              <div className="mt-3 pt-2 border-t border-emerald-100 flex items-center justify-between text-[10px] text-slate-500">
                <span className="font-bold text-emerald-700">Officially Approved</span>
                <span className="font-mono">
                  {leave.principalActionAt
                    ? new Date(leave.principalActionAt).toLocaleDateString('en-IN')
                    : 'Approved'}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Security Note */}
          <div className="mt-6 pt-3 border-t border-slate-100 text-center text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>Faculty Activity & Academic Register Portal</span>
            <span className="font-mono">Verification Hash: {leave.id}</span>
            <span>Valid with Institutional Identity</span>
          </div>
        </div>

        {/* Modal Bottom Actions (Hidden in Print) */}
        <div className="no-print bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Electronically generated institutional leave/OD sanction record.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Card</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
