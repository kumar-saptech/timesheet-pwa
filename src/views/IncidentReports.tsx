import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { Member, Ticket, TimeLog } from '../types/database';
import {
  exportIncidentReportCsv,
  exportIncidentReportExcel,
  IncidentReportRow,
} from '../utils/excelExport';

export const IncidentReports: React.FC = () => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [logs, setLogs] = useState<TimeLog[]>([]);
  const [members, setMembers] = useState<Member[]>([]);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [memberFilter, setMemberFilter] = useState('');

  useEffect(() => {
    Promise.all([
      supabase.from('ticket_master').select('*').order('created_date', { ascending: false }),
      supabase.from('time_logs').select('*'),
      supabase.from('members').select('*').order('tab_order'),
    ]).then(([t, l, m]) => {
      setTickets((t.data as Ticket[]) ?? []);
      setLogs((l.data as TimeLog[]) ?? []);
      setMembers((m.data as Member[]) ?? []);
    });
  }, []);

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members]);
  const clients = useMemo(() => Array.from(new Set(tickets.map((t) => t.client))), [tickets]);
  const modules = useMemo(() => Array.from(new Set(tickets.map((t) => t.module))), [tickets]);
  const statuses = useMemo(() => Array.from(new Set(tickets.map((t) => t.status))), [tickets]);

  const reportRows: IncidentReportRow[] = useMemo(() => {
    return tickets
      .filter((t) => (!clientFilter || t.client === clientFilter))
      .filter((t) => (!moduleFilter || t.module === moduleFilter))
      .filter((t) => (!statusFilter || t.status === statusFilter))
      .map((t) => {
        const matchingLogs = logs.filter((l) => {
          if (l.ticket_id !== t.id || Number(l.hours) <= 0) return false;
          if (fromDate && l.work_date < fromDate) return false;
          if (toDate && l.work_date > toDate) return false;
          if (memberFilter && l.member_id !== memberFilter) return false;
          return true;
        });

        const totalHours = matchingLogs.reduce((s, l) => s + Number(l.hours), 0);
        const resources = Array.from(
          new Set(matchingLogs.map((l) => memberMap.get(l.member_id) ?? 'Unknown'))
        ).join(', ');

        return {
          ticket_no: t.ticket_no,
          client: t.client,
          module: t.module,
          task: t.task,
          description: t.description,
          status: t.status,
          created_date: t.created_date,
          closed_date: t.closed_date ?? '',
          total_hours: Number(totalHours.toFixed(1)),
          resources,
        };
      })
      .filter((r) => (!memberFilter && !fromDate && !toDate) || r.total_hours > 0);
  }, [tickets, logs, memberMap, fromDate, toDate, clientFilter, moduleFilter, statusFilter, memberFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">Incident Reports</h2>
        <div className="flex gap-2">
          <button
            onClick={() => exportIncidentReportExcel(reportRows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export .xlsx
          </button>
          <button
            onClick={() => exportIncidentReportCsv(reportRows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            <Download className="h-4 w-4" /> Export .csv
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-2 md:grid-cols-6 gap-2.5 text-sm">
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-1.5" />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-1.5" />
        <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white">
          <option value="">All Clients</option>
          {clients.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white">
          <option value="">All Modules</option>
          {modules.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white">
          <option value="">All Statuses</option>
          {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white">
          <option value="">All Members</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="p-3 text-left">Ticket No.</th>
              <th className="p-3 text-left">Client / Module</th>
              <th className="p-3 text-left">Description</th>
              <th className="p-3 text-center">Status</th>
              <th className="p-3 text-right">Total Hours</th>
              <th className="p-3 text-left">Resources Worked</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {reportRows.map((r) => (
              <tr key={r.ticket_no} className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-[#1F4E78]">{r.ticket_no}</td>
                <td className="p-3 text-xs">{r.client} • {r.module}</td>
                <td className="p-3 text-xs text-slate-600 max-w-xs truncate">{r.description}</td>
                <td className="p-3 text-center">
                  <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100">{r.status}</span>
                </td>
                <td className="p-3 text-right font-bold">{r.total_hours.toFixed(1)}</td>
                <td className="p-3 text-xs text-slate-700">{r.resources || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};