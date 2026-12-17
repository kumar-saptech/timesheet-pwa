import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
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

  if (!session || !member) return <Login />;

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