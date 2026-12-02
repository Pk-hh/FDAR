import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { getKolkataTime } from '@/utils/timings';
import {
  Bell,
  Clock,
  Wifi,
  WifiOff,
  LogOut,
  ChevronDown,
  Building,
} from 'lucide-react';

import { CampusPresenceBadge } from './CampusPresenceBadge';
import { CollegeLogo } from './CollegeLogo';

const LiveISTClock: React.FC = () => {
  const [timeStr, setTimeStr] = useState<string>(() =>
    getKolkataTime().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeStr(
        getKolkataTime().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return <span>{timeStr} IST</span>;
};

interface HeaderProps {
  onOpenNotifications: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenNotifications }) => {
  const { currentUser, role, logout } = useAuth();
  const { settings, isOnline, notifications } = useCollege();
  const [profileDropdown, setProfileDropdown] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const roleBadgeColor = {
    principal: 'bg-amber-100 text-amber-800 border-amber-300',
    hod: 'bg-blue-100 text-blue-800 border-blue-300',
    faculty: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  }[role || 'faculty'];

  const roleLabel = {
    principal: 'Principal / Admin',
    hod: `HOD (${currentUser?.departmentName?.split(' ')[0] || 'Dept'})`,
    faculty: 'Faculty Member',
  }[role || 'faculty'];

  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-[#0B1120] via-[#0F172A] to-[#111C33] text-white border-b border-slate-800/90 shadow-md print:hidden">
      {/* Top institutional strip */}
      <div className="px-4 py-1.5 flex items-center justify-between border-b border-slate-800/80 text-xs bg-slate-950/40">
        <div className="flex items-center gap-2 truncate">
          <CollegeLogo
            src={settings?.logoUrl}
            alt={settings?.collegeName || 'GIITS'}
            size="xs"
            variant="circle"
            className="p-0.5"
          />
          <span className="font-semibold tracking-wide truncate text-slate-200">
            {settings?.collegeName || 'Gonna Institute of Information Technology and Sciences'}
          </span>
          <span className="hidden md:inline-block px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/25 text-[10px] font-semibold shrink-0">
            AY: {settings?.academicYear || '2026-2027'} ({settings?.currentSemester || 'EVEN'})
          </span>
        </div>

        {/* Live digital clock & network status */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 text-blue-300 font-mono text-[11px] bg-slate-900/90 px-2.5 py-0.5 rounded-md border border-slate-700/80">
            <Clock className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
            <LiveISTClock />
          </div>

          <div
            className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border ${
              isOnline
                ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800/60'
                : 'bg-rose-950/80 text-rose-400 border-rose-800/60'
            }`}
            title={isOnline ? 'Network Connected' : 'Offline - Drafts saved locally'}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span className="hidden xs:inline font-medium">{isOnline ? 'Online' : 'Offline'}</span>
          </div>
        </div>
      </div>

      {/* Main app bar */}
      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
        {/* Brand & Subtitle */}
        <div className="flex items-center gap-3 min-w-0">
          <CollegeLogo
            src={settings?.logoUrl}
            alt={settings?.collegeName || 'GIITS'}
            size="md"
            variant="badge"
            className="ring-blue-400/30 shadow-md"
          />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold leading-tight flex items-center gap-2 flex-wrap">
              <span className="truncate">Faculty Daily Activity Register</span>
              <span className="text-[10px] px-1.5 py-0.5 bg-blue-500/20 text-blue-300 rounded-md border border-blue-400/30 font-bold tracking-wider">
                {settings?.collegeCode || 'GIITS'} • FDAR
              </span>
            </h1>
            <p className="text-[11px] text-slate-400 hidden xs:block truncate">
              {currentUser?.departmentName || 'Centralized Academic Monitoring System'}
            </p>
          </div>
        </div>

        {/* Action icons & profile */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Institutional Campus Presence Verification */}
          <CampusPresenceBadge />

          {/* Notifications button */}
          <button
            onClick={onOpenNotifications}
            className="relative p-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
            aria-label="View notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[1rem] h-4 px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Profile Dropdown */}
          <div className="relative">
            <button
              onClick={() => setProfileDropdown(!profileDropdown)}
              className="flex items-center gap-2 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 transition text-left cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white border border-blue-400/40 shadow-xs">
                {currentUser?.fullName?.charAt(0) || 'U'}
              </div>
              <div className="hidden md:block">
                <p className="text-xs font-semibold leading-tight">{currentUser?.fullName}</p>
                <span className={`inline-block text-[10px] font-medium px-1.5 py-0 rounded border mt-0.5 ${roleBadgeColor}`}>
                  {roleLabel}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            </button>

            {profileDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setProfileDropdown(false)}
                />
                <div
                  className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-2xl border border-slate-200 py-1.5 z-50 text-slate-800 text-xs animate-in fade-in"
                  onClick={() => setProfileDropdown(false)}
                >
                  <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center gap-2.5">
                    <CollegeLogo
                      src={settings?.logoUrl}
                      alt={settings?.collegeName || 'GIITS'}
                      size="sm"
                      variant="badge"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{currentUser?.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{currentUser?.email}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 font-mono">ID: {currentUser?.employeeId}</p>
                    </div>
                  </div>

                  <div className="py-1">
                    <div className="px-3.5 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                      <Building className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate">{currentUser?.departmentName || 'Administration'}</span>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      onClick={() => logout()}
                      className="w-full text-left px-3.5 py-2 hover:bg-rose-50 text-rose-600 flex items-center gap-2 font-semibold cursor-pointer transition"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
