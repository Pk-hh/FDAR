import React, { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { CollegeLogo } from './CollegeLogo';
import {
  X,
  Clock,
  FileSpreadsheet,
  Settings,
  Bell,
  ShieldAlert,
  ClipboardList,
  UserCheck,
  Users,
  Calendar,
  CalendarOff,
  LogOut,
  Award,
  BookOpen,
} from 'lucide-react';

interface MoreMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tab: string) => void;
}

export const MoreMenuModal: React.FC<MoreMenuModalProps> = ({
  isOpen,
  onClose,
  onSelectTab,
}) => {
  const { role, logout } = useAuth();
  const { settings } = useCollege();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelect = (tab: string) => {
    onSelectTab(tab);
    onClose();
  };

  const getMoreItems = () => {
    switch (role) {
      case 'principal':
        return [
          { id: 'faculty_all', label: 'All Faculty Directory', icon: Users },
          { id: 'timetables', label: 'Timetable & Allocations', icon: Calendar },
          { id: 'leaves', label: 'Leave & OD Sanctions', icon: CalendarOff },
          { id: 'syllabus', label: 'Syllabus & NAAC CO Tracker', icon: Award },
          { id: 'timings', label: 'College Timings & Calendar', icon: Clock },
          { id: 'announcements', label: 'College Announcements', icon: Bell },
          { id: 'audit', label: 'Audit Trail Logs', icon: ShieldAlert },
          { id: 'settings', label: 'Institution Settings & Branding', icon: Settings },
        ];
      case 'hod':
        return [
          { id: 'matrix', label: 'Daily Activity Matrix', icon: ClipboardList },
          { id: 'my_register', label: 'My Daily Activity Register', icon: BookOpen },
          { id: 'substitutions', label: 'Substitution Exchange', icon: UserCheck },
          { id: 'syllabus', label: 'Syllabus & CO Coverage', icon: Award },
          { id: 'timetables', label: 'Faculty Timetable & Allocations', icon: Calendar },
          { id: 'leaves', label: 'Department Leave & OD Records', icon: CalendarOff },
          { id: 'announcements', label: 'Department Announcements', icon: Bell },
        ];
      case 'faculty':
      default:
        return [
          { id: 'leaves', label: 'Leave & OD / Leave Card', icon: CalendarOff },
          { id: 'substitutions', label: 'Substitution Requests', icon: UserCheck },
          { id: 'syllabus', label: 'Syllabus & Course Outcomes', icon: Award },
          { id: 'reports', label: 'Download My Activity Reports', icon: FileSpreadsheet },
          { id: 'announcements', label: 'Announcements', icon: Bell },
          { id: 'profile', label: 'My Profile & Password', icon: Users },
        ];
    }
  };

  const items = getMoreItems();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm overflow-hidden animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CollegeLogo
              src={settings?.logoUrl}
              alt={settings?.collegeCode || 'GIITS'}
              size="sm"
              variant="badge"
            />
            <div>
              <h2 className="font-bold text-sm leading-tight">More Options</h2>
              <p className="text-[10px] text-slate-400">{settings?.collegeCode || 'GIITS'} Navigation</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 divide-y divide-slate-100 text-xs max-h-[75vh] overflow-y-auto">
          <div className="py-1">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelect(item.id)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 text-slate-700 hover:text-blue-600 font-medium transition"
                >
                  <Icon className="w-4 h-4 text-slate-400" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="py-2 space-y-1">
            <button
              onClick={() => {
                onClose();
                logout();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-rose-50 text-rose-600 font-medium transition cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-500" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
