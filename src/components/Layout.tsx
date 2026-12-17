import React from 'react';
import { CalendarDays, Ticket as TicketIcon, FileBarChart2, BarChart3, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MONTH_NAMES } from '../utils/dateUtils';

export type NavTab = 'timesheet' | 'tickets' | 'reports' | 'dashboard';

interface LayoutProps {
  activeTab: NavTab;
  setActiveTab: (t: NavTab) => void;
  year: number;
  month: number;
  setYear: (y: number) => void;
  setMonth: (m: number) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  setActiveTab,
  year,
  month,
  setYear,
  setMonth,
  children,
}) => {
  const { member, signOut } = useAuth();
  const isLead = member?.role === 'LEAD';

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; leadOnly?: boolean }[] = [
    { id: 'timesheet', label: 'Timesheet', icon: <CalendarDays className="h-5 w-5" /> },
    { id: 'tickets', label: 'Ticket Master', icon: <TicketIcon className="h-5 w-5" />, leadOnly: true },
    { id: 'reports', label: 'Incidents', icon: <FileBarChart2 className="h-5 w-5" />, leadOnly: true },
    { id: 'dashboard', label: 'KPIs', icon: <BarChart3 className="h-5 w-5" /> },
  ];

  const visibleNav = navItems.filter((item) => !item.leadOnly || isLead);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 bg-[#1F4E78] text-white shrink-0">
        <div className="p-5 border-b border-white/10">
          <h1 className="font-bold text-lg tracking-tight">Timesheet PWA</h1>
          <p className="text-xs text-blue-200 mt-0.5">
            {member?.name} • <span className="uppercase font-semibold">{member?.role}</span>
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {visibleNav.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === item.id
                  ? 'bg-white text-[#1F4E78] shadow-sm'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            onClick={signOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-blue-100 hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Top Bar with Month/Year Selector */}
        <header className="bg-white border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <span className="md:hidden font-bold text-[#1F4E78]">Timesheet</span>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-medium bg-white"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-medium bg-white"
            >
              {[year - 1, year, year + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="hidden sm:inline">Sun–Thu • 8 hrs/day</span>
            <button
              onClick={signOut}
              className="md:hidden p-1.5 text-slate-500 hover:text-slate-900"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex justify-around py-2 z-30">
        {visibleNav.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${
              activeTab === item.id ? 'text-[#1F4E78]' : 'text-slate-500'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
};