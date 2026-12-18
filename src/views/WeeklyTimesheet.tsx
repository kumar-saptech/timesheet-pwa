import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Save, Trash2, FileSpreadsheet, Archive } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Member, Ticket, TimeLog, DropdownOption } from '../types/database';
import { getDaysInMonth, getMonthlyEstimatedHours, getSunThuWeeksInMonth } from '../utils/dateUtils';
import { exportFullDatabaseBackupZip, exportMonthlyTimesheetExcel } from '../utils/excelExport';

interface Props {
  year: number;
  month: number;
}

interface GridRow {
  ticketId: string;
  hoursByDate: Record<string, number>;
}

export const WeeklyTimesheet: React.FC<Props> = ({ year, month }) => {
  const { member } = useAuth();
  const isLead = member?.role === 'LEAD';

  const weeks = useMemo(() => getSunThuWeeksInMonth(year, month), [year, month]);
  const [selectedWeekIdx, setSelectedWeekIdx] = useState(0);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [monthLogs, setMonthLogs] = useState<TimeLog[]>([]);
  const [rows, setRows] = useState<GridRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const activeWeek = weeks[selectedWeekIdx] ?? weeks[0];
  const monthlyEstimated = getMonthlyEstimatedHours(year, month);

  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const monthEnd = `${year}-${String(month).padStart(2, '0')}-${String(getDaysInMonth(year, month)).padStart(2, '0')}`;

  useEffect(() => {
    setSelectedWeekIdx(0);
  }, [year, month]);

  const fetchData = async () => {
    if (!member) return;
    const [{ data: tData }, { data: lData }] = await Promise.all([
      supabase.from('ticket_master').select('*').order('ticket_no', { ascending: false }),
      supabase
        .from('time_logs')
        .select('*')
        .eq('member_id', member.id)
        .gte('work_date', monthStart)
        .lte('work_date', monthEnd),
    ]);
    setTickets((tData as Ticket[]) ?? []);
    setMonthLogs((lData as TimeLog[]) ?? []);
  };

  useEffect(() => {
    fetchData();
  }, [member, monthStart, monthEnd]);

  // Populate editable grid rows whenever the selected week or logs change
  useEffect(() => {
    if (!activeWeek) return;
    const weekDates = new Set(activeWeek.days.filter((d) => d.inMonth).map((d) => d.dateStr));
    const grouped = new Map<string, Record<string, number>>();

    monthLogs.forEach((log) => {
      if (weekDates.has(log.work_date)) {
        if (!grouped.has(log.ticket_id)) grouped.set(log.ticket_id, {});
        grouped.get(log.ticket_id)![log.work_date] = Number(log.hours);
      }
    });

    const nextRows: GridRow[] = Array.from(grouped.entries()).map(([ticketId, hoursByDate]) => ({
      ticketId,
      hoursByDate,
    }));

    setRows(nextRows.length ? nextRows : [{ ticketId: '', hoursByDate: {} }]);
  }, [activeWeek, monthLogs]);

  const ticketMap = useMemo(() => new Map(tickets.map((t) => [t.id, t])), [tickets]);

  const handleHoursChange = (rowIdx: number, dateStr: string, val: string) => {
    const num = Math.max(0, Math.min(24, Number(val) || 0));
    setRows((prev) =>
      prev.map((r, i) =>
        i === rowIdx ? { ...r, hoursByDate: { ...r.hoursByDate, [dateStr]: num } } : r
      )
    );
  };

  const handleTicketChange = (rowIdx: number, ticketId: string) => {
    setRows((prev) => prev.map((r, i) => (i === rowIdx ? { ...r, ticketId } : r)));
  };

  const addRow = () => setRows((prev) => [...prev, { ticketId: '', hoursByDate: {} }]);

  const removeRow = (rowIdx: number) =>
    setRows((prev) => prev.filter((_, i) => i !== rowIdx));

  const handleSaveWeek = async () => {
    if (!member || !activeWeek) return;
    setSaving(true);
    setToast(null);

    const validDates = activeWeek.days.filter((d) => d.inMonth).map((d) => d.dateStr);
    const upserts: { member_id: string; ticket_id: string; work_date: string; hours: number }[] = [];

    for (const row of rows) {
      if (!row.ticketId) continue;
      for (const dateStr of validDates) {
        const hrs = Number(row.hoursByDate[dateStr] ?? 0);
        upserts.push({
          member_id: member.id,
          ticket_id: row.ticketId,
          work_date: dateStr,
          hours: hrs,
        });
      }
    }

    if (upserts.length > 0) {
      const { error } = await supabase
        .from('time_logs')
        .upsert(upserts, { onConflict: 'member_id,ticket_id,work_date' });

      if (error) {
        setToast(`Error: ${error.message}`);
      } else {
        setToast('Weekly timesheet saved.');
        await fetchData();
      }
    }
    setSaving(false);
  };

  const handleDownloadMonthlyExcel = async () => {
    setExporting(true);
    const [{ data: mData }, { data: tData }, { data: lData }] = await Promise.all([
      supabase.from('members').select('*').eq('is_active', true).order('tab_order'),
      supabase.from('ticket_master').select('*'),
      supabase.from('time_logs').select('*').gte('work_date', monthStart).lte('work_date', monthEnd),
    ]);
    await exportMonthlyTimesheetExcel(
      year,
      month,
      (mData as Member[]) ?? [],
      (tData as Ticket[]) ?? [],
      (lData as TimeLog[]) ?? []
    );
    setExporting(false);
  };

  const handleFullBackup = async () => {
    setExporting(true);
    const [m, d, t, l] = await Promise.all([
      supabase.from('members').select('*'),
      supabase.from('dropdown_options').select('*'),
      supabase.from('ticket_master').select('*'),
      supabase.from('time_logs').select('*'),
    ]);
    await exportFullDatabaseBackupZip({
      members: (m.data as Member[]) ?? [],
      dropdown_options: (d.data as DropdownOption[]) ?? [],
      ticket_master: (t.data as Ticket[]) ?? [],
      time_logs: (l.data as TimeLog[]) ?? [],
    });
    setExporting(false);
  };

  const weeklyTotal = rows.reduce(
    (sum, r) =>
      sum +
      (activeWeek?.days
        .filter((d) => d.inMonth)
        .reduce((s, d) => s + Number(r.hoursByDate[d.dateStr] ?? 0), 0) ?? 0),
    0
  );
  const monthlyTotal = monthLogs.reduce((sum, l) => sum + Number(l.hours), 0);

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Weekly Timesheet</h2>
          <p className="text-xs text-slate-500">
            Month Total: <strong className="text-slate-800">{monthlyTotal.toFixed(1)}</strong> /{' '}
            {monthlyEstimated} hrs • Selected Week:{' '}
            <strong className="text-[#1F4E78]">{weeklyTotal.toFixed(1)} hrs</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedWeekIdx}
            onChange={(e) => setSelectedWeekIdx(Number(e.target.value))}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white font-medium"
          >
            {weeks.map((w, i) => (
              <option key={w.index} value={i}>
                {w.label}
              </option>
            ))}
          </select>

          {isLead && (
            <>
              <button
                onClick={handleDownloadMonthlyExcel}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="h-4 w-4" /> Monthly Excel (.xlsx)
              </button>
              <button
                onClick={handleFullBackup}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-700 hover:bg-slate-800 text-white text-sm font-medium rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Archive className="h-4 w-4" /> Backup (.zip)
              </button>
            </>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-800">
          {toast}
        </div>
      )}

      {/* Editable Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-245">
          <thead>
            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
              <th className="p-2.5 text-left w-44">Ticket No.</th>
              <th className="p-2.5 text-left">Client / Module / Task</th>
              <th className="p-2.5 text-center w-24">Status</th>
              {activeWeek?.days.map((d) => (
                <th
                  key={d.dateStr}
                  className={`p-2.5 text-center w-20 ${
                    !d.inMonth 
                    ? 'bg-slate-200 text-slate-400' 
                    : d.isWeekend 
                    ? 'bg-amber-50 text-amber-800'
                    : ''
                  }`}
                >
                  <div>{d.dayName}</div>
                  <div className="text-xs font-normal">{String(d.dayNum).padStart(2, '0')}</div>
                </th>
              ))}
              <th className="p-2.5 text-center w-16">Total</th>
              <th className="p-2.5 w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, rIdx) => {
              const t = row.ticketId ? ticketMap.get(row.ticketId) : undefined;
              const rowSum =
                activeWeek?.days
                  .filter((d) => d.inMonth)
                  .reduce((s, d) => s + Number(row.hoursByDate[d.dateStr] ?? 0), 0) ?? 0;

              return (
                <tr key={rIdx} className="hover:bg-slate-50/60">
                  <td className="p-2">
                    <select
                      value={row.ticketId}
                      onChange={(e) => handleTicketChange(rIdx, e.target.value)}
                      className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-xs bg-white"
                    >
                      <option value="">-- Select Ticket --</option>
                      {tickets.map((tk) => (
                        <option key={tk.id} value={tk.id}>
                          {tk.ticket_no}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-2">
                    {t ? (
                      <div>
                        <div className="font-medium text-slate-800 text-xs">
                          {t.client} • {t.module} • {t.task}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-xs">{t.description}</div>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Auto-fills on ticket selection</span>
                    )}
                  </td>
                  <td className="p-2 text-center">
                    {t && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700">
                        {t.status}
                      </span>
                    )}
                  </td>
                  {activeWeek?.days.map((d) => (
                    <td key={d.dateStr} className={`p-2 ${
                      !d.inMonth 
                        ? 'bg-slate-100' 
                        : d.isWeekend
                        ? 'bg-amber-50/40'
                        : ''
                        }`}>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="24"
                        disabled={!d.inMonth || !row.ticketId}
                        value={row.hoursByDate[d.dateStr] ?? ''}
                        onChange={(e) => handleHoursChange(rIdx, d.dateStr, e.target.value)}
                        className={`w-full text-center border rounded-md py-1 text-sm disabled:bg-slate-100 disabled:text-slate-400 ${
                          d.isWeekend && d.inMonth
                            ? 'border-amber-200 bg-white focus:border-amber-400'
                            : 'border-slate-300'
                        }`}
                      />
                    </td>
                  ))}
                  <td className="p-2 text-center font-semibold text-slate-800">
                    {rowSum.toFixed(1)}
                  </td>
                  <td className="p-2 text-center">
                    <button
                      onClick={() => removeRow(rIdx)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      title="Remove Row"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between">
        <button
          onClick={addRow}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Add Ticket Row
        </button>

        <button
          onClick={handleSaveWeek}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#1F4E78] hover:bg-[#163a5a] text-white text-sm font-medium rounded-lg cursor-pointer disabled:opacity-60"
        >
          <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Week'}
        </button>
      </div>
    </div>
  );
};