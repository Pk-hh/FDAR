import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCollege } from '@/contexts/CollegeContext';
import { AppLayout } from '@/layouts/AppLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { CollegeLogo } from '@/components/CollegeLogo';
import { DailyLog } from '@/types';

// Lazy-loaded Faculty Pages
const FacultyDashboard = lazy(() =>
  import('@/pages/faculty/FacultyDashboard').then((m) => ({ default: m.FacultyDashboard }))
);
const DailyRegisterForm = lazy(() =>
  import('@/pages/faculty/DailyRegisterForm').then((m) => ({ default: m.DailyRegisterForm }))
);
const FacultyTimetable = lazy(() =>
  import('@/pages/faculty/FacultyTimetable').then((m) => ({ default: m.FacultyTimetable }))
);
const FacultyHistory = lazy(() =>
  import('@/pages/faculty/FacultyHistory').then((m) => ({ default: m.FacultyHistory }))
);
const FacultyProfile = lazy(() =>
  import('@/pages/faculty/FacultyProfile').then((m) => ({ default: m.FacultyProfile }))
);

// Lazy-loaded HOD Pages
const HodDashboard = lazy(() =>
  import('@/pages/hod/HodDashboard').then((m) => ({ default: m.HodDashboard }))
);
const FacultyManagement = lazy(() =>
  import('@/pages/hod/FacultyManagement').then((m) => ({ default: m.FacultyManagement }))
);
const DailyActivityMatrix = lazy(() =>
  import('@/pages/hod/DailyActivityMatrix').then((m) => ({ default: m.DailyActivityMatrix }))
);
const TimetableManagement = lazy(() =>
  import('@/pages/hod/TimetableManagement').then((m) => ({ default: m.TimetableManagement }))
);
const LeaveManagement = lazy(() =>
  import('@/pages/hod/LeaveManagement').then((m) => ({ default: m.LeaveManagement }))
);
const ReviewRegisterModal = lazy(() =>
  import('@/pages/hod/ReviewRegisterModal').then((m) => ({ default: m.ReviewRegisterModal }))
);

// Lazy-loaded Principal Pages
const PrincipalDashboard = lazy(() =>
  import('@/pages/principal/PrincipalDashboard').then((m) => ({ default: m.PrincipalDashboard }))
);
const DepartmentManagement = lazy(() =>
  import('@/pages/principal/DepartmentManagement').then((m) => ({ default: m.DepartmentManagement }))
);
const InstitutionalMonitoring = lazy(() =>
  import('@/pages/principal/InstitutionalMonitoring').then((m) => ({
    default: m.InstitutionalMonitoring,
  }))
);
const CollegeTimingsSettings = lazy(() =>
  import('@/pages/principal/CollegeTimingsSettings').then((m) => ({
    default: m.CollegeTimingsSettings,
  }))
);
const AuditLogViewer = lazy(() =>
  import('@/pages/principal/AuditLogViewer').then((m) => ({ default: m.AuditLogViewer }))
);
const CollegeSettingsPage = lazy(() =>
  import('@/pages/principal/CollegeSettingsPage').then((m) => ({ default: m.CollegeSettingsPage }))
);

// Lazy-loaded Shared Pages
const ReportsPage = lazy(() =>
  import('@/pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const AnnouncementsPage = lazy(() =>
  import('@/pages/announcements/AnnouncementsPage').then((m) => ({ default: m.AnnouncementsPage }))
);
const SyllabusCoveragePage = lazy(() =>
  import('@/pages/analytics/SyllabusCoveragePage').then((m) => ({
    default: m.SyllabusCoveragePage,
  }))
);
const SubstitutionMarketplace = lazy(() =>
  import('@/pages/faculty/SubstitutionMarketplace').then((m) => ({
    default: m.SubstitutionMarketplace,
  }))
);

export interface NavigationOptions {
  departmentId?: string;
  date?: string;
  status?: string;
  periodNumber?: number;
}

const PageLoader: React.FC = () => (
  <div className="flex flex-col items-center justify-center py-20 text-slate-500 gap-3">
    <div className="w-7 h-7 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
    <span className="text-xs font-semibold tracking-wide">Loading workspace view...</span>
  </div>
);

export const App: React.FC = () => {
  const { currentUser, role, isAuthenticated, isLoading } = useAuth();
  const { settings } = useCollege();
  const [currentTab, setCurrentTab] = useState<string>('home');
  const [navOptions, setNavOptions] = useState<NavigationOptions>({});
  const [selectedReviewLog, setSelectedReviewLog] = useState<DailyLog | null>(null);

  useEffect(() => {
    setCurrentTab('home');
    setNavOptions({});
    setSelectedReviewLog(null);
  }, [currentUser?.uid, role]);

  const navigate = (tab: string, options?: NavigationOptions) => {
    setNavOptions(options || {});
    setCurrentTab(tab);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex flex-col items-center justify-center text-white space-y-5 p-6">
        <div className="relative">
          <div className="absolute -inset-3 rounded-3xl bg-blue-500/20 blur-xl animate-pulse" />
          <CollegeLogo
            src={settings?.logoUrl}
            alt={settings?.collegeName || 'GIITS'}
            size="xl"
            variant="badge"
            className="relative rounded-2xl p-2 shadow-2xl"
          />
        </div>
        <div className="text-center space-y-1">
          <h2 className="text-sm font-black tracking-wider uppercase text-white">
            {settings?.collegeCode || 'GIITS'} • Faculty Daily Activity Register
          </h2>
          <p className="text-xs text-slate-400 font-medium">
            Initializing Academic Monitoring System...
          </p>
        </div>
        <div className="w-7 h-7 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <LoginPage />;
  }

  const renderContent = () => {
    if (role === 'principal') {
      switch (currentTab) {
        case 'home':
          return (
            <PrincipalDashboard
              onNavigate={navigate}
              onOpenReviewModal={(log) => setSelectedReviewLog(log)}
            />
          );
        case 'departments':
          return <DepartmentManagement />;
        case 'monitoring':
          return (
            <InstitutionalMonitoring
              initialDepartmentId={navOptions.departmentId}
              initialDate={navOptions.date}
              initialStatusFilter={navOptions.status}
              onOpenReviewModal={(log) => setSelectedReviewLog(log)}
            />
          );
        case 'faculty_all':
          return <FacultyManagement />;
        case 'timetables':
          return <TimetableManagement />;
        case 'leaves':
          return <LeaveManagement />;
        case 'syllabus':
          return <SyllabusCoveragePage />;
        case 'timings':
          return <CollegeTimingsSettings />;
        case 'reports':
          return <ReportsPage />;
        case 'announcements':
          return <AnnouncementsPage />;
        case 'audit':
          return <AuditLogViewer />;
        case 'settings':
          return <CollegeSettingsPage />;
        default:
          return (
            <PrincipalDashboard
              onNavigate={navigate}
              onOpenReviewModal={(log) => setSelectedReviewLog(log)}
            />
          );
      }
    }

    if (role === 'hod') {
      switch (currentTab) {
        case 'home':
          return (
            <HodDashboard
              onNavigate={navigate}
              onOpenReviewModal={(log) => setSelectedReviewLog(log)}
            />
          );
        case 'faculty':
          return <FacultyManagement />;
        case 'matrix':
        case 'review':
          return (
            <DailyActivityMatrix
              initialStatusFilter={navOptions.status || (currentTab === 'review' ? 'submitted' : 'all')}
              initialDate={navOptions.date}
              onOpenReviewModal={(log) => setSelectedReviewLog(log)}
            />
          );
        case 'my_register':
          return <DailyRegisterForm initialPeriodNumber={navOptions.periodNumber} />;
        case 'timetables':
          return <TimetableManagement />;
        case 'substitutions':
          return <SubstitutionMarketplace />;
        case 'syllabus':
          return <SyllabusCoveragePage />;
        case 'leaves':
          return <LeaveManagement />;
        case 'reports':
          return <ReportsPage />;
        case 'announcements':
          return <AnnouncementsPage />;
        default:
          return (
            <HodDashboard
              onNavigate={navigate}
              onOpenReviewModal={(log) => setSelectedReviewLog(log)}
            />
          );
      }
    }

    // Faculty Member Role
    switch (currentTab) {
      case 'home':
        return <FacultyDashboard onNavigate={navigate} />;
      case 'daily_log':
        return (
          <DailyRegisterForm
            initialPeriodNumber={navOptions.periodNumber}
            onSuccessSubmit={() => navigate('home')}
          />
        );
      case 'timetable':
        return <FacultyTimetable />;
      case 'substitutions':
        return <SubstitutionMarketplace />;
      case 'leaves':
        return <LeaveManagement />;
      case 'syllabus':
        return <SyllabusCoveragePage />;
      case 'history':
        return <FacultyHistory />;
      case 'reports':
        return <ReportsPage />;
      case 'announcements':
        return <AnnouncementsPage />;
      case 'profile':
        return <FacultyProfile />;
      default:
        return <FacultyDashboard onNavigate={navigate} />;
    }
  };

  return (
    <AppLayout currentTab={currentTab} onSelectTab={(tab) => navigate(tab)}>
      <Suspense fallback={<PageLoader />}>{renderContent()}</Suspense>

      {selectedReviewLog && (
        <Suspense fallback={null}>
          <ReviewRegisterModal
            log={selectedReviewLog}
            onClose={() => setSelectedReviewLog(null)}
            onLogUpdated={(updated) => setSelectedReviewLog(updated)}
            onSuccess={() => setSelectedReviewLog(null)}
          />
        </Suspense>
      )}
    </AppLayout>
  );
};
export default App;
