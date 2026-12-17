import React, { useEffect, useState } from 'react';
import { Plus, Search, Pencil } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { DropdownCategory, DropdownOption, Ticket } from '../types/database';

const EMPTY_TICKET: Omit<Ticket, 'id'> = {
  ticket_no: '',
  client: '',
  module: '',
  task: '',
  description: '',
  status: 'Open',
  created_date: new Date().toISOString().slice(0, 10),
  closed_date: null,
};

export const TicketMaster: React.FC = () => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [dropdowns, setDropdowns] = useState<DropdownOption[]>([]);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Ticket, 'id'>>(EMPTY_TICKET);

  // Dropdown manager state
  const [newCat, setNewCat] = useState<DropdownCategory>('CLIENT');
  const [newVal, setNewVal] = useState('');

  const loadAll = async () => {
    const [{ data: t }, { data: d }] = await Promise.all([
      supabase.from('ticket_master').select('*').order('created_date', { ascending: false }),
      supabase.from('dropdown_options').select('*').order('category').order('value'),
    ]);
    setTickets((t as Ticket[]) ?? []);
    setDropdowns((d as DropdownOption[]) ?? []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const optionsFor = (cat: DropdownCategory) =>
    dropdowns.filter((d) => d.category === cat && d.is_active);

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, closed_date: form.closed_date || null };
    if (editingId) {
      await supabase.from('ticket_master').update(payload).eq('id', editingId);
    } else {
      await supabase.from('ticket_master').insert(payload);
    }
    setEditingId(null);
    setForm(EMPTY_TICKET);
    loadAll();
  };

  const startEdit = (t: Ticket) => {
    setEditingId(t.id);
    setForm({
      ticket_no: t.ticket_no,
      client: t.client,
      module: t.module,
      task: t.task,
      description: t.description,
      status: t.status,
      created_date: t.created_date,
      closed_date: t.closed_date,
    });
  };

  const handleAddDropdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVal.trim()) return;
    await supabase.from('dropdown_options').insert({ category: newCat, value: newVal.trim() });
    setNewVal('');
    loadAll();
  };

  const toggleDropdown = async (opt: DropdownOption) => {
    await supabase.from('dropdown_options').update({ is_active: !opt.is_active }).eq('id', opt.id);
    loadAll();
  };

  const filtered = tickets.filter((t) =>
    `${t.ticket_no} ${t.client} ${t.module} ${t.description} ${t.status}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900">Ticket Master & Dropdowns</h2>

      {/* Add / Edit Ticket Form */}
      <form
        onSubmit={handleSaveTicket}
        className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3"
      >
        <input
          required
          placeholder="Ticket No. (e.g. INC-1005)"
          value={form.ticket_no}
          onChange={(e) => setForm({ ...form, ticket_no: e.target.value })}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        />
        <select
          required
          value={form.client}
          onChange={(e) => setForm({ ...form, client: e.target.value })}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">Select Client</option>
          {optionsFor('CLIENT').map((o) => (
            <option key={o.id} value={o.value}>{o.value}</option>
          ))}
        </select>
        <select
          required
          value={form.module}
          onChange={(e) => setForm({ ...form, module: e.target.value })}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">Select Module</option>
          {optionsFor('MODULE').map((o) => (
            <option key={o.id} value={o.value}>{o.value}</option>
          ))}
        </select>
        <select
          required
          value={form.task}
          onChange={(e) => setForm({ ...form, task: e.target.value })}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">Select Task</option>
          {optionsFor('TASK').map((o) => (
            <option key={o.id} value={o.value}>{o.value}</option>
          ))}
        </select>

        <input
          placeholder="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="md:col-span-2 border border-slate-300 rounded-lg px-3 py-2 text-sm"
        />
        <select
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          {optionsFor('STATUS').map((o) => (
            <option key={o.id} value={o.value}>{o.value}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            title="Closed Date"
            value={form.closed_date ?? ''}
            onChange={(e) => setForm({ ...form, closed_date: e.target.value || null })}
            className="w-full border border-slate-300 rounded-lg px-2 py-2 text-xs"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-[#1F4E78] text-white text-sm font-medium rounded-lg shrink-0 cursor-pointer"
          >
            {editingId ? 'Update' : 'Add'}
          </button>
        </div>
      </form>

      {/* Searchable Tickets Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-3 border-b border-slate-200 flex items-center gap-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            placeholder="Search tickets by number, client, module, or status..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-sm focus:outline-none"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="p-3 text-left">Ticket No.</th>
                <th className="p-3 text-left">Client</th>
                <th className="p-3 text-left">Module / Task</th>
                <th className="p-3 text-left">Description</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center">Closed</th>
                <th className="p-3 text-center">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-[#1F4E78]">{t.ticket_no}</td>
                  <td className="p-3">{t.client}</td>
                  <td className="p-3 text-xs">{t.module} • {t.task}</td>
                  <td className="p-3 text-xs text-slate-600 max-w-xs truncate">{t.description}</td>
                  <td className="p-3 text-center">
                    <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100">{t.status}</span>
                  </td>
                  <td className="p-3 text-center text-xs text-slate-500">{t.closed_date ?? '—'}</td>
                  <td className="p-3 text-center">
                    <button onClick={() => startEdit(t)} className="text-slate-500 hover:text-[#1F4E78] cursor-pointer">
                      <Pencil className="h-4 w-4 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dropdown Options Manager */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <h3 className="font-semibold text-slate-800 text-sm">Manage Dropdown Options</h3>
        <form onSubmit={handleAddDropdown} className="flex flex-wrap gap-2">
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as DropdownCategory)}
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
          >
            {(['CLIENT', 'MODULE', 'TASK', 'STATUS'] as DropdownCategory[]).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            placeholder="New option value..."
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm flex-1 min-w-50"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-800 text-white text-sm rounded-lg cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Add Option
          </button>
        </form>

        <div className="flex flex-wrap gap-2 pt-2">
          {dropdowns.map((d) => (
            <button
              key={d.id}
              onClick={() => toggleDropdown(d)}
              className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                d.is_active
                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                  : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
              }`}
              title="Click to toggle active/inactive"
            >
              <span className="font-semibold mr-1">{d.category}:</span> {d.value}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};