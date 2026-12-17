import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip,
  ReferenceLine, PieChart, Pie, Cell, Legend,
} from 'recharts';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Member, Ticket, TimeLog } from '../types/database';
import { getDaysInMonth, getMonthlyEstimatedHours, getWorkingDaysInMonth, isWeekOff } from '../utils/dateUtils';

const COLORS = ['#1F4E78', '#2F75B5', '#0D9488', '#D97706', '#7C3AED', '#E11D48'];

interface Props {
  year: number;
  month: number;
}

export const KpiDashboard: React.FC<Props> = ({ year, month }) => {
  const { member } = useAuth();
  const isLead = member?.role === 'LEAD';
  const [viewMode, setViewMode] = useState<'EMPLOYEE' | 'TEAM'>(isLead ? 'TEAM' : 'EMPLOYEE');

  const [members, setMembers] = useState<Member[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [logs, setLogs] = useState<TimeLog[]>([]);

  const daysInMonth = getDaysInMonth(year, month);
  const workingDays = getWorkingDaysInMonth(year, month);
  const estHoursPerMember = getMonthlyEstimatedHours(year, month);
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const monthEnd = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  useEffect(() => {
    Promise.all([
      supabase.from('members').select('*').eq('is_active', true).order('tab_order'),
      supabase.from('ticket_master').select('*'),
      supabase.from('time_logs').select('*').gte('work_date', monthStart).lte('work_date', monthEnd),
    ]).then(([m, t, l]) => {
      setMembers((m.data as Member[]) ?? []);
      setTickets((t.data as Ticket[]) ?? []);
      setLogs((l.data as TimeLog[]) ?? []);
    });
  }, [monthStart, monthEnd]);

  const ticketMap = useMemo(() => new Map(tickets.map((t) => [t.id, t])), [tickets]);

  // --- EMPLOYEE METRICS ---
  const myLogs = useMemo(() => logs.filter((l) => l.member_id === member?.id), [logs, member]);
  const myLogged = myLogs.reduce((s, l) => s + Number(l.hours), 0);
  const myUtil = estHoursPerMember ? (myLogged / estHoursPerMember) * 100 : 0;
  const myActiveTickets = new Set(myLogs.filter((l) => Number(l.hours) > 0).map((l) => l.ticket_id)).size;
  const myDaysLogged = new Set(myLogs.filter((l) => Number(l.hours) > 0).map((l) => l.work_date)).size;
  const myAvgPerDay = myDaysLogged ? myLogged / myDaysLogged : 0;

  const dailyChartData = useMemo(() => {
    const arr = [];
    for (let d = 1; d <= daysInMonth; d++) {
      if (isWeekOff(year, month, d)) continue;
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hrs = myLogs.filter((l) => l.work_date === dateStr).reduce((s, l) => s + Number(l.hours), 0);
      arr.push({ day: String(d).padStart(2, '0'), hours: hrs });
    }
    return arr;
  }, [myLogs, daysInMonth, year, month]);

  const effortByClient = useMemo(() => {
    const src = viewMode === 'TEAM' ? logs : myLogs;
    const map = new Map<string, number>();
    src.forEach((l) => {
      const t = ticketMap.get(l.ticket_id);
      if (!t) return;
      const key = `${t.client} (${t.module})`;
      map.set(key, (map.get(key) ?? 0) + Number(l.hours));
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Number(value.toFixed(1)) }));
  }, [viewMode, logs, myLogs, ticketMap]);

  // --- TEAM METRICS ---
  const teamCapacity = members.length * estHoursPerMember;
  const teamTotal = logs.reduce((s, l) => s + Number(l.hours), 0);
  const teamUtil = teamCapacity ? (teamTotal / teamCapacity) * 100 : 0;
  const openIncidents = tickets.filter((t) => t.status !== 'Closed').length;
  const closedIncidents = tickets.filter((t) => t.status === 'Closed').length;
  const submittedMembers = new Set(logs.filter((l) => Number(l.hours) > 0).map((l) => l.member_id)).size;
  const compliancePct = members.length ? (submittedMembers / members.length) * 100 : 0;

  const memberUtilData = useMemo(
    () =>
      members.map((m) => {
        const hrs = logs.filter((l) => l.member_id === m.id).reduce((s, l) => s + Number(l.hours), 0);
        return {
          name: m.name.split(' ')[0],
          hours: Number(hrs.toFixed(1)),
          util: estHoursPerMember ? Math.round((hrs / estHoursPerMember) * 100) : 0,
        };
      }),
    [members, logs, estHoursPerMember]
  );

  const statusBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    tickets.forEach((t) => map.set(t.status, (map.get(t.status) ?? 0) + 1));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [tickets]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900">KPI Dashboard</h2>
        {isLead && (
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-medium">
            <button
              onClick={() => setViewMode('EMPLOYEE')}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${
                viewMode === 'EMPLOYEE' ? 'bg-[#1F4E78] text-white' : 'text-slate-600'
              }`}
            >
              My View
            </button>
            <button
              onClick={() => setViewMode('TEAM')}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${
                viewMode === 'TEAM' ? 'bg-[#1F4E78] text-white' : 'text-slate-600'
              }`}
            >
              Team View
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      {viewMode === 'EMPLOYEE' ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="Logged vs. Estimated" value={`${myLogged.toFixed(1)} / ${estHoursPerMember}h`} sub={`${workingDays} working days`} />
          <KpiCard title="Utilization %" value={`${myUtil.toFixed(1)}%`} sub="Target: 100%" />
          <KpiCard title="Active Tickets" value={String(myActiveTickets)} sub="Logged this month" />
          <KpiCard title="Avg. Hrs / Logged Day" value={`${myAvgPerDay.toFixed(1)}h`} sub="Target: 8.0h/day" />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="Team Total vs. Capacity" value={`${teamTotal.toFixed(1)} / ${teamCapacity}h`} sub={`${members.length} active members`} />
          <KpiCard title="Team Utilization %" value={`${teamUtil.toFixed(1)}%`} sub="Month-to-date" />
          <KpiCard title="Open vs. Closed" value={`${openIncidents} / ${closedIncidents}`} sub="Master ticket pool" />
          <KpiCard title="Submission Compliance" value={`${compliancePct.toFixed(0)}%`} sub={`${submittedMembers} of ${members.length} logged`} />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm h-80 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">
            {viewMode === 'EMPLOYEE' ? 'Daily Hours vs. 8-Hr Target' : 'Member-Wise Logged Hours'}
          </h3>
          <div className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              {viewMode === 'EMPLOYEE' ? (
                <BarChart data={dailyChartData}>
                  <XAxis dataKey="day" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <ReferenceLine y={8} stroke="#DC2626" strokeDasharray="4 4" />
                  <Bar dataKey="hours" fill="#1F4E78" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart data={memberUtilData}>
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <ReferenceLine y={estHoursPerMember} stroke="#DC2626" strokeDasharray="4 4" />
                  <Bar dataKey="hours" fill="#2F75B5" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm h-80 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">
            Effort by Client & Module (Hours)
          </h3>
          <div className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={effortByClient} dataKey="value" nameKey="name" outerRadius={85} label>
                  {effortByClient.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {viewMode === 'TEAM' && (
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm h-72 flex flex-col lg:col-span-2">
            <h3 className="text-sm font-semibold text-slate-800 mb-3">Incident Status Breakdown</h3>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusBreakdown} layout="vertical">
                  <XAxis type="number" allowDecimals={false} fontSize={12} />
                  <YAxis type="category" dataKey="name" width={90} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#0D9488" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const KpiCard: React.FC<{ title: string; value: string; sub: string }> = ({ title, value, sub }) => (
  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
    <p className="text-xs font-medium text-slate-500">{title}</p>
    <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
    <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>
  </div>
);