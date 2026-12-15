import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth';

const pretty = (v) => (typeof v === 'string' ? v.replace('_', ' ') : v ?? '—');

// Generic list + create/edit/delete screen driven by a config object (see config.jsx).
// cfg.write: 'admin' (default) | 'any' (any signed-in user, RLS limits rows) | 'none'
export default function Crud({ cfg, extra }) {
  const { user, isAdmin } = useAuth();
  const write = cfg.write || 'admin';
  const canWrite = write === 'any' || (write === 'admin' && isAdmin);
  const canDelete = canWrite || (cfg.delete === 'admin' && isAdmin);

  const [rows, setRows] = useState([]);
  const [refs, setRefs] = useState({});
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [form, setForm] = useState(null); // { id, values }

  // Dropdown options for ref fields and ref filters.
  useEffect(() => {
    let alive = true;
    (async () => {
      const out = {};
      const items = [...cfg.fields.filter((f) => f.ref), ...(cfg.filters || []).filter((f) => f.ref)];
      for (const f of items) {
        const { data } = await supabase.from(f.ref.table).select(f.ref.select);
        out[f.name] = (data || []).map((o) => ({ id: o.id, label: f.ref.label(o) }));
      }
      if (alive) setRefs(out);
    })();
    return () => { alive = false; };
  }, [cfg]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    let query = supabase.from(cfg.table).select(cfg.select || '*')
      .order(cfg.order[0], { ascending: cfg.order[1] });
    const term = q.trim().replace(/[,()%]/g, '');
    if (term && cfg.search) query = query.or(cfg.search.map((c) => `${c}.ilike.%${term}%`).join(','));
    for (const [k, v] of Object.entries(filters)) if (v) query = query.eq(k, v);
    const { data, error: err } = await query;
    if (err) setError(err.message); else setRows(data || []);
    setLoading(false);
  }, [cfg, q, filters]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const shown = cfg.clientSearch && q.trim()
    ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q.trim().toLowerCase()))
    : rows;

  function openForm(row) {
    const values = {};
    for (const f of cfg.fields) {
      values[f.name] = row?.[f.name] ?? (f.options && !row ? f.options[0] : '');
    }
    setOk(''); setError('');
    setForm({ id: row?.id ?? null, values });
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true); setError('');
    const payload = {};
    for (const f of cfg.fields) {
      let v = form.values[f.name];
      if (v === '' || v === undefined) v = null;
      if (v === null && f.required) { setError(`${f.label} is required.`); setSaving(false); return; }
      if (v !== null && f.type === 'number') v = Number(v);
      payload[f.name] = v;
    }
    if (!form.id && cfg.insertExtra) Object.assign(payload, cfg.insertExtra(user));
    const t = supabase.from(cfg.table);
    const res = form.id ? await t.update(payload).eq('id', form.id) : await t.insert(payload);
    setSaving(false);
    if (res.error) {
      setError(res.error.code === '23505' ? 'That entry already exists.' : res.error.message);
      return;
    }
    setForm(null); setOk('Saved successfully.'); load();
  }

  async function remove(row) {
    if (!window.confirm('Delete this record? This cannot be undone.')) return;
    const { error: err } = await supabase.from(cfg.deleteTable || cfg.table).delete().eq('id', row.id);
    if (err) setError(err.code === '23503' ? 'Cannot delete: this record is still used by other records.' : err.message);
    else { setOk('Deleted.'); load(); }
  }

  const set = (name, v) => setForm((s) => ({ ...s, values: { ...s.values, [name]: v } }));

  function input(f) {
    const v = form.values[f.name];
    if (f.type === 'select')
      return <select value={v} onChange={(e) => set(f.name, e.target.value)}>
        {f.options.map((o) => <option key={o} value={o}>{pretty(o)}</option>)}</select>;
    if (f.type === 'ref')
      return <select value={v} onChange={(e) => set(f.name, e.target.value)}>
        <option value="">Select…</option>
        {(refs[f.name] || []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>;
    if (f.type === 'textarea')
      return <textarea rows={3} value={v} onChange={(e) => set(f.name, e.target.value)} />;
    return <input type={f.type || 'text'} value={v} onChange={(e) => set(f.name, e.target.value)} />;
  }

  const showActions = canWrite || canDelete || extra;
  return (
    <section>
      <h2>{cfg.title}</h2>
      <div className="bar">
        <input placeholder={`Search ${cfg.title.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
        {(cfg.filters || []).map((f) => (
          <select key={f.name} value={filters[f.name] || ''} onChange={(e) => setFilters({ ...filters, [f.name]: e.target.value })}>
            <option value="">All {f.label.toLowerCase()}</option>
            {(f.options ? f.options.map((o) => ({ id: o, label: pretty(o) })) : refs[f.name] || [])
              .map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>))}
        {canWrite && <button className="btn" onClick={() => openForm(null)}>+ Add</button>}
      </div>

      {ok && <p className="ok">{ok}</p>}
      {error && <p className="err">{error}</p>}

      {form && (
        <form className="card" onSubmit={save}>
          <h3>{form.id ? 'Edit' : 'New'} record</h3>
          <div className="fg">
            {cfg.fields.map((f) => (
              <label key={f.name}><span>{f.label}{f.required && ' *'}</span>{input(f)}</label>))}
          </div>
          <p>
            <button className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>{' '}
            <button type="button" className="ghost" onClick={() => setForm(null)}>Cancel</button>
          </p>
        </form>)}

      <div className="tw">
        <table>
          <thead><tr>{cfg.columns.map((c) => <th key={c.label}>{c.label}</th>)}{showActions && <th />}</tr></thead>
          <tbody>
            {loading && <tr><td colSpan={cfg.columns.length + 1}>Loading…</td></tr>}
            {!loading && shown.length === 0 && <tr><td colSpan={cfg.columns.length + 1} className="mu">No records found.</td></tr>}
            {!loading && shown.map((r) => (
              <tr key={r.id}>
                {cfg.columns.map((c) => <td key={c.label} className={c.wrap ? 'wrap' : ''}>{c.render ? c.render(r) : pretty(r[c.key])}</td>)}
                {showActions && <td className="act">
                  {extra && extra(r, load)}
                  {canWrite && <button className="ghost" onClick={() => openForm(r)}>Edit</button>}
                  {canDelete && <>{' '}<button className="ghost danger" onClick={() => remove(r)}>{cfg.deleteLabel || 'Delete'}</button></>}
                </td>}
              </tr>))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
