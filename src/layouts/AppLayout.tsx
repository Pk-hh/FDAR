import React, { useState } from 'react';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { MobileNav } from '@/components/MobileNav';
import { NotificationModal } from '@/components/NotificationModal';
import { MoreMenuModal } from '@/components/MoreMenuModal';
import { PeriodCountdownTimer } from '@/components/PeriodCountdownTimer';

interface AppLayoutProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ currentTab, onSelectTab, children }) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  return (
    <div className="h-screen flex flex-col bg-[#F8FAFC] print:h-auto print:bg-white">
      {/* Sticky Header */}
      <Header
        onOpenNotifications={() => setIsNotificationsOpen(true)}
      />

      {/* Main Container */}
      <div className="flex-1 flex overflow-hidden print:overflow-visible">
        {/* Desktop Sidebar */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={onSelectTab}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        />

        {/* Scrollable Main Content Area */}
        <main className="flex-1 overflow-y-auto pb-20 md:pb-6 print:overflow-visible print:pb-0">
          <div className="max-w-7xl mx-auto p-3 sm:p-5 lg:p-6 space-y-5 print:p-0">
            {/* Live Period Countdown & Chime Bar */}
            <div className="print:hidden">
              <PeriodCountdownTimer />
            </div>
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileNav
        currentTab={currentTab}
        onSelectTab={onSelectTab}
        onOpenMoreMenu={() => setIsMoreMenuOpen(true)}
      />

      {/* Notification Modal */}
      <NotificationModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
      />

      {/* More Options Modal */}
      <MoreMenuModal
        isOpen={isMoreMenuOpen}
        onClose={() => setIsMoreMenuOpen(false)}
        onSelectTab={onSelectTab}
      />
    </div>
  );
};
