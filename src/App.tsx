import React, { useState } from 'react';
import { Clock, LogOut, RefreshCw } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { supabase } from './lib/supabaseClient';
import { Login } from './components/Login';
import { Layout, NavTab } from './components/Layout';
import { WeeklyTimesheet } from './views/WeeklyTimesheet';
import { TicketMaster } from './views/TicketMaster';
import { IncidentReports } from './views/IncidentReports';
import { KpiDashboard } from './views/KpiDashboard';

const AppShell: React.FC = () => {
  const { session, member, loading } = useAuth();
  const now = new Date();
  const [activeTab, setActiveTab] = useState<NavTab>('timesheet');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!session) return <Login />;

  // Block unapproved accounts (is_active = false) or profiles still syncing
  if (!member || !member.is_active) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-8 text-center space-y-4">
          <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <Clock className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Approval Pending</h2>
          <p className="text-sm text-slate-600">
            Your account (<strong>{session.user.email}</strong>) has been created and is waiting
            for your Team Lead to approve access.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F4E78] hover:bg-[#173b5c] text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" /> Check Again
            </button>
            <button
              onClick={() => supabase.auth.signOut()}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      year={year}
      month={month}
      setYear={setYear}
      setMonth={setMonth}
    >
      {activeTab === 'timesheet' && <WeeklyTimesheet year={year} month={month} />}
      {activeTab === 'tickets' && member.role === 'LEAD' && <TicketMaster />}
      {activeTab === 'reports' && member.role === 'LEAD' && <IncidentReports />}
      {activeTab === 'dashboard' && <KpiDashboard year={year} month={month} />}
    </Layout>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}