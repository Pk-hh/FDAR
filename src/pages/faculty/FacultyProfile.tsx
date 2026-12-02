import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { useToast } from '@/components/ToastProvider';
import { CollegeLogo } from '@/components/CollegeLogo';
import {
  Phone,
  Mail,
  Award,
  Calendar,
  Save,
  CheckCircle,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';

export const FacultyProfile: React.FC = () => {
  const { currentUser, updateProfile, changePassword } = useAuth();
  const { settings } = useCollege();
  const toast = useToast();
  const [mobileNumber, setMobileNumber] = useState(currentUser?.mobileNumber || '');
  const [qualification, setQualification] = useState(currentUser?.qualification || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  // Sync local fields when active user changes
  useEffect(() => {
    setMobileNumber(currentUser?.mobileNumber || '');
    setQualification(currentUser?.qualification || '');
  }, [currentUser?.uid, currentUser?.mobileNumber, currentUser?.qualification]);

  // Password Change State
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);
  const [isUpdatingPass, setIsUpdatingPass] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      await updateProfile({ mobileNumber: mobileNumber.trim(), qualification: qualification.trim() });
      setIsSaved(true);
      toast.success('Profile details updated successfully!');
      setTimeout(() => setIsSaved(false), 2500);
    } catch (err: any) {
      toast.error('Failed to update profile: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(null);

    if (!newPassword) {
      setPassError('Please enter a new password.');
      return;
    }
    if (newPassword.length < 6) {
      setPassError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('New password and confirm password do not match.');
      return;
    }

    setIsUpdatingPass(true);
    const res = await changePassword(newPassword);
    setIsUpdatingPass(false);

    if (res.success) {
      setPassSuccess('Your password has been updated successfully!');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPassSuccess(null), 4000);
    } else {
      setPassError(res.error || 'Failed to update password.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-slate-900 to-blue-900 text-white flex items-center justify-center font-bold text-2xl shadow-md border-2 border-blue-500 shrink-0">
              {currentUser?.fullName.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900 truncate">{currentUser?.fullName}</h2>
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                  {currentUser?.role}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {currentUser?.designation} • {currentUser?.departmentName}
              </p>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Employee ID: {currentUser?.employeeId}
              </p>
            </div>
          </div>
          <div className="hidden sm:flex flex-col items-center gap-1 shrink-0">
            <CollegeLogo
              src={settings?.logoUrl}
              alt={settings?.collegeName || 'GIITS'}
              size="lg"
              variant="badge"
            />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {settings?.collegeCode || 'GIITS'}
            </span>
          </div>
        </div>

        {isSaved && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs flex items-center gap-2 animate-in fade-in">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>Profile details updated successfully!</span>
          </div>
        )}

        {/* Profile Details Form */}
        <form onSubmit={handleSave} className="mt-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-500 font-semibold mb-1">Email Address (Read-only)</label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                <Mail className="w-4 h-4 text-slate-400" />
                <span>{currentUser?.email}</span>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Mobile Contact Number</label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus-within:ring-2 focus-within:ring-blue-500">
                <Phone className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full bg-transparent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Academic Qualification</label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus-within:ring-2 focus-within:ring-blue-500">
                <Award className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="e.g. M.Tech, Ph.D."
                  className="w-full bg-transparent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-500 font-semibold mb-1">Date of Joining (Read-only)</label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>{currentUser?.dateOfJoining || 'Not recorded'}</span>
              </div>
            </div>
          </div>

          {/* Assigned Subjects & Classes Info */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h3 className="font-bold text-slate-800 text-xs">Official Departmental Allocations</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-1">Assigned Subjects:</span>
                <div className="flex flex-wrap gap-1.5">
                  {currentUser?.assignedSubjects && currentUser.assignedSubjects.length > 0 ? (
                    currentUser.assignedSubjects.map((s) => (
                      <span key={s} className="px-2.5 py-1 rounded-md bg-blue-100 text-blue-800 font-medium text-[11px]">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">No subjects assigned yet</span>
                  )}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-1">Assigned Classes & Sections:</span>
                <div className="flex flex-wrap gap-1.5">
                  {currentUser?.assignedClasses && currentUser.assignedClasses.length > 0 ? (
                    currentUser.assignedClasses.map((c) => (
                      <span key={c} className="px-2.5 py-1 rounded-md bg-indigo-100 text-indigo-800 font-medium text-[11px]">
                        {c}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">No classes assigned yet</span>
                  )}
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 italic">
              Note: Institutional role, department assignments, and class allocations can only be modified by your Head of Department or Principal.
            </p>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Account Security & Password Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900">Account Security & Password</h3>
            <p className="text-xs text-slate-500">
              Manage your login credentials. You can change the initial password provided by the administrator.
            </p>
          </div>
        </div>

        {passSuccess && (
          <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs flex items-center gap-2 animate-in fade-in">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{passSuccess}</span>
          </div>
        )}

        {passError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{passError}</span>
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">New Password</label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus-within:ring-2 focus-within:ring-blue-500 relative">
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full bg-transparent focus:outline-none pr-7"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Confirm New Password</label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus-within:ring-2 focus-within:ring-blue-500">
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full bg-transparent focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isUpdatingPass}
              className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{isUpdatingPass ? 'Updating...' : 'Update Password'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
