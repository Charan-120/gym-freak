import React, { useCallback, useEffect, useState } from 'react';
import { Database, Download, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { BadgePill, Modal } from './UI';
import { api } from '../api';

export default function DatabaseStudio({ onNotify }) {
  const [meta, setMeta] = useState(null);
  const [selectedTable, setSelectedTable] = useState('users');
  const [tableData, setTableData] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [editModal, setEditModal] = useState({ open: false, mode: 'edit', row: null });
  const [formState, setFormState] = useState({});

  const loadTables = useCallback(async () => {
    try {
      const m = await api('/api/owner/db/tables');
      setMeta(m);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadTableRows = useCallback(async (tbl, q = '') => {
    setLoading(true);
    setError('');
    try {
      const d = await api(`/api/owner/db/table/${tbl}?limit=100&search=${encodeURIComponent(q)}`);
      setTableData(d);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  useEffect(() => {
    loadTableRows(selectedTable, search);
  }, [selectedTable, loadTableRows]);

  const openEdit = (row) => {
    setFormState({ ...row });
    setEditModal({ open: true, mode: 'edit', row });
  };

  const openInsert = () => {
    const empty = {};
    (tableData?.columns || []).forEach((c) => {
      if (c.pk === 1 && selectedTable !== 'member_profiles') return;
      if (c.name === 'password_hash') return;
      empty[c.name] = c.dflt_value ? String(c.dflt_value).replace(/'/g, '') : '';
    });
    if (selectedTable === 'users') empty.new_password = 'member123';
    setFormState(empty);
    setEditModal({ open: true, mode: 'insert', row: null });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editModal.mode === 'insert') {
        await api(`/api/owner/db/table/${selectedTable}`, { method: 'POST', body: formState });
        onNotify?.(`Inserted row into ${selectedTable}`);
      } else {
        const pk = tableData.pkCol;
        await api(`/api/owner/db/table/${selectedTable}/${editModal.row[pk]}`, {
          method: 'PUT',
          body: formState,
        });
        onNotify?.(`Updated ${selectedTable} row #${editModal.row[pk]}`);
      }
      setEditModal({ open: false, mode: 'edit', row: null });
      await loadTables();
      await loadTableRows(selectedTable, search);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (row) => {
    const pk = tableData.pkCol;
    const idVal = row[pk];
    if (!window.confirm(`Delete row ${pk}=${idVal} from ${selectedTable}?`)) return;
    try {
      await api(`/api/owner/db/table/${selectedTable}/${idVal}`, { method: 'DELETE' });
      onNotify?.(`Deleted ${selectedTable} row #${idVal}`);
      await loadTables();
      await loadTableRows(selectedTable, search);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-2.5 text-emerald-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold uppercase text-white">SQLite Database Studio</h2>
            <p className="text-xs text-zinc-400">
              {meta ? `${meta.engine} • ${meta.file} • ${meta.tables.length} tables` : 'Loading schema…'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/owner/db/backup"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-white hover:border-lime-400/50 hover:text-lime-300"
          >
            <Download className="h-3.5 w-3.5" /> Backup JSON
          </a>
          <a
            href="/api/owner/export/members.csv"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-white hover:border-cyan-400/50 hover:text-cyan-300"
          >
            <Download className="h-3.5 w-3.5" /> Members CSV
          </a>
          <button
            onClick={() => { loadTables(); loadTableRows(selectedTable, search); }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Table Sidebar */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3 lg:col-span-3">
          <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Tables</p>
          <div className="max-h-[540px] space-y-1 overflow-y-auto pr-1">
            {(meta?.tables || []).map((t) => (
              <button
                key={t.name}
                onClick={() => { setSelectedTable(t.name); setSearch(''); }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                  selectedTable === t.name
                    ? 'bg-lime-400 font-bold text-zinc-950'
                    : 'text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <span className="truncate font-mono">{t.name}</span>
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                  selectedTable === t.name ? 'bg-zinc-950/20 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                }`}>
                  {t.row_count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Rows Grid */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 lg:col-span-9 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-2">
              <h3 className="font-mono text-sm font-bold text-lime-400">{selectedTable}</h3>
              <BadgePill variant="zinc">{tableData?.total ?? 0} rows</BadgePill>
            </div>
            <div className="flex items-center gap-2">
              <form
                onSubmit={(e) => { e.preventDefault(); loadTableRows(selectedTable, search); }}
                className="relative"
              >
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search rows…"
                  className="rounded-xl border border-zinc-700 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-white outline-none focus:border-lime-400"
                />
              </form>
              <button
                onClick={openInsert}
                className="inline-flex items-center gap-1 rounded-xl bg-lime-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-lime-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add Row
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            {loading ? (
              <div className="p-8 text-center text-xs text-zinc-400">Loading table rows…</div>
            ) : !tableData || tableData.rows.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">No rows found in {selectedTable}</div>
            ) : (
              <table className="w-full min-w-max border-collapse text-left text-xs">
                <thead className="bg-zinc-950 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="sticky left-0 z-10 bg-zinc-950 px-3 py-2.5">Actions</th>
                    {tableData.columns.map((c) => (
                      <th key={c.name} className="whitespace-nowrap px-3 py-2.5 font-mono">
                        {c.name} {c.pk === 1 && <span className="text-amber-400">PK</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {tableData.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-zinc-800/40">
                      <td className="sticky left-0 z-10 bg-zinc-900 px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEdit(row)}
                            className="rounded-lg border border-zinc-700 bg-zinc-800 p-1 text-lime-400 hover:bg-zinc-700"
                            title="Edit row"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          {selectedTable !== 'leaderboard_settings' && (
                            <button
                              onClick={() => handleDelete(row)}
                              className="rounded-lg border border-zinc-700 bg-zinc-800 p-1 text-rose-400 hover:bg-zinc-700"
                              title="Delete row"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      {tableData.columns.map((c) => (
                        <td
                          key={c.name}
                          className="max-w-[220px] truncate px-3 py-2 font-mono text-[11px] text-zinc-300"
                          title={String(row[c.name] ?? '')}
                        >
                          {row[c.name] === null || row[c.name] === undefined
                            ? <span className="text-zinc-600">NULL</span>
                            : String(row[c.name])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Edit / Insert Row Modal */}
      <Modal
        open={editModal.open}
        onClose={() => setEditModal({ open: false, mode: 'edit', row: null })}
        title={editModal.mode === 'insert' ? `Insert Row into ${selectedTable}` : `Edit ${selectedTable} Row`}
        subtitle="Changes are committed directly to data/gymfreak.db and recorded in audit_logs"
      >
        <form onSubmit={handleSave} className="space-y-3">
          {Object.keys(formState)
            .filter((k) => k !== 'password_hash')
            .map((key) => {
              const isPkEdit = editModal.mode === 'edit' && key === tableData?.pkCol;
              return (
                <div key={key}>
                  <label className="font-mono text-[11px] font-semibold text-zinc-400">{key}</label>
                  <input
                    disabled={isPkEdit}
                    value={formState[key] ?? ''}
                    onChange={(e) => setFormState({ ...formState, [key]: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs text-white disabled:opacity-50"
                  />
                </div>
              );
            })}
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setEditModal({ open: false, mode: 'edit', row: null })}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-lime-400 px-5 py-2 text-xs font-bold text-zinc-950 hover:bg-lime-300"
            >
              Save to Database
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
