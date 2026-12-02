import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import {
  CollegeSettings,
  Department,
  User,
  DailyLog,
  Holiday,
  Announcement,
  NotificationItem,
} from '@/types';
import { StorageService } from '@/services/storageService';
import { getCurrentTimingState, CurrentTimingState } from '@/utils/timings';

interface CollegeContextType {
  settings: CollegeSettings | null;
  departments: Department[];
  users: User[];
  dailyLogs: DailyLog[];
  holidays: Holiday[];
  announcements: Announcement[];
  notifications: NotificationItem[];
  timingState: CurrentTimingState;
  isOnline: boolean;
  pendingSyncCount: number;
  refreshAll: () => Promise<void>;
  updateSettings: (partial: Partial<CollegeSettings>) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
}

const CollegeContext = createContext<CollegeContextType | undefined>(undefined);

export const CollegeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, currentUser } = useAuth();
  const [settings, setSettings] = useState<CollegeSettings | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [timingState, setTimingState] = useState<CurrentTimingState>(() => getCurrentTimingState());
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [pendingSyncCount] = useState<number>(0);

  const loadData = useCallback(async () => {
    try {
      const [s, d, h, a] = await Promise.all([
        StorageService.getCollegeSettings(),
        StorageService.getDepartments(),
        StorageService.getHolidays(),
        StorageService.getAnnouncements(),
      ]);
      setSettings(s);
      setDepartments(d);
      setHolidays(h);
      setAnnouncements(a);

      if (isAuthenticated && currentUser) {
        const [u, l, n] = await Promise.all([
          StorageService.getUsers(),
          StorageService.getDailyLogs(),
          StorageService.getNotifications(currentUser.uid, currentUser.departmentId, currentUser.role),
        ]);
        setUsers(u);
        setDailyLogs(l);
        setNotifications(n);
      } else {
        setUsers([]);
        setDailyLogs([]);
        setNotifications([]);
      }
    } catch (err) {
      console.error('Error loading college data:', err);
    }
  }, [isAuthenticated, currentUser?.uid, currentUser?.departmentId, currentUser?.role]);

  useEffect(() => {
    loadData();

    // Online/offline listeners
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [loadData]);

  // Update shared minute-level timing state only when minute, date, or configured timings change
  // (Prevents full-app 1-second re-renders; live seconds clocks tick locally in Header & Timer)
  useEffect(() => {
    const syncMinuteTiming = () => {
      const next = getCurrentTimingState(settings?.timings);
      setTimingState((prev) => {
        if (
          prev.currentMinutes === next.currentMinutes &&
          prev.dateKey === next.dateKey &&
          prev.status === next.status &&
          prev.statusText === next.statusText &&
          prev.canFinalSubmit === next.canFinalSubmit
        ) {
          return prev;
        }
        return next;
      });
    };

    syncMinuteTiming();
    const timer = setInterval(syncMinuteTiming, 5000);
    return () => clearInterval(timer);
  }, [settings?.timings]);

  const updateSettings = useCallback(async (partial: Partial<CollegeSettings>) => {
    if (!settings) return;
    const updated = await StorageService.updateCollegeSettings(
      partial,
      currentUser?.fullName || currentUser?.uid || 'Principal'
    );
    setSettings(updated);
  }, [settings, currentUser?.fullName, currentUser?.uid]);

  const markNotificationRead = useCallback(async (id: string) => {
    await StorageService.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  }, []);

  const contextValue = useMemo<CollegeContextType>(
    () => ({
      settings,
      departments,
      users,
      dailyLogs,
      holidays,
      announcements,
      notifications,
      timingState,
      isOnline,
      pendingSyncCount,
      refreshAll: loadData,
      updateSettings,
      markNotificationRead,
    }),
    [
      settings,
      departments,
      users,
      dailyLogs,
      holidays,
      announcements,
      notifications,
      timingState,
      isOnline,
      pendingSyncCount,
      loadData,
      updateSettings,
      markNotificationRead,
    ]
  );

  return (
    <CollegeContext.Provider value={contextValue}>
      {children}
    </CollegeContext.Provider>
  );
};

export const useCollege = () => {
  const context = useContext(CollegeContext);
  if (!context) {
    throw new Error('useCollege must be used within a CollegeProvider');
  }
  return context;
};
