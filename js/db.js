// Datenzugriff: Supabase (online) oder Demo-Modus (localStorage).
// Beide Varianten haben dieselbe Schnittstelle, damit der Rest der App
// nicht wissen muss, wo die Daten liegen.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;
const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const PAGE = 1000; // Supabase liefert max. 1000 Zeilen pro Anfrage

let sb = null;

// ---------------------------------------------------------------- Auth
export const auth = {
  user: null,

  async init() {
    if (DEMO) {
      this.user = JSON.parse(localStorage.getItem('ip.demo.user') || 'null');
      return this.user;
    }
    const { createClient } = await import(SUPABASE_CDN);
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    const { data } = await sb.auth.getSession();
    this.user = data.session?.user ?? null;
    return this.user;
  },

  onChange(cb) {
    if (DEMO) return;
    sb.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null;
      const changed = (next?.id ?? null) !== (this.user?.id ?? null);
      this.user = next;
      if (changed) cb(next);
    });
  },

  async signUp(email, password) {
    if (DEMO) return this._demoLogin(email);
    const { data, error } = await sb.auth.signUp({
      email, password,
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
    // Ohne Session muss zuerst die E-Mail bestätigt werden
    if (!data.session) return { needsConfirmation: true };
    this.user = data.user;
    return { user: data.user };
  },

  async signIn(email, password) {
    if (DEMO) return this._demoLogin(email);
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    this.user = data.user;
    return { user: data.user };
  },

  async signOut() {
    if (DEMO) localStorage.removeItem('ip.demo.user');
    else await sb.auth.signOut();
    this.user = null;
  },

  _demoLogin(email) {
    this.user = { id: 'demo-user', email };
    localStorage.setItem('ip.demo.user', JSON.stringify(this.user));
    return { user: this.user };
  },
};

// ---------------------------------------------------------------- Daten
// q = { eq:{col:val}, in:{col:[...]}, lt:{col:val}, gte:{col:val},
//       order:[col,'asc'|'desc'], limit:n, columns:'a,b' }
export const db = {
  async select(table, q = {}) {
    if (DEMO) return local.select(table, q);
    const out = [];
    for (let from = 0; ; from += PAGE) {
      let qb = sb.from(table).select(q.columns || '*');
      for (const [k, v] of Object.entries(q.eq || {})) qb = qb.eq(k, v);
      for (const [k, v] of Object.entries(q.in || {})) qb = qb.in(k, v);
      for (const [k, v] of Object.entries(q.lt || {})) qb = qb.lt(k, v);
      for (const [k, v] of Object.entries(q.gte || {})) qb = qb.gte(k, v);
      if (q.order) qb = qb.order(q.order[0], { ascending: q.order[1] !== 'desc' });
      qb = qb.order('id', { ascending: true }); // stabile Reihenfolge fürs Blättern
      if (q.limit) {
        const { data, error } = await qb.limit(q.limit);
        if (error) throw error;
        return data;
      }
      const { data, error } = await qb.range(from, from + PAGE - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < PAGE) return out;
    }
  },

  async insert(table, rows) {
    const list = Array.isArray(rows) ? rows : [rows];
    if (DEMO) return local.insert(table, list);
    const { data, error } = await sb.from(table).insert(list).select();
    if (error) throw error;
    return data;
  },

  async update(table, id, patch) {
    if (DEMO) return local.update(table, id, patch);
    const { data, error } = await sb.from(table).update(patch).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async remove(table, id) {
    if (DEMO) return local.remove(table, id);
    const { error } = await sb.from(table).delete().eq('id', id);
    if (error) throw error;
  },

  async getSettings() {
    if (DEMO) return local.select('settings', { eq: { user_id: auth.user.id } })[0] || { weekly_goal: 3 };
    const { data, error } = await sb.from('settings').select('*').eq('user_id', auth.user.id).maybeSingle();
    if (error) throw error;
    return data || { weekly_goal: 3 };
  },

  async saveSettings(patch) {
    const row = { user_id: auth.user.id, ...patch, updated_at: new Date().toISOString() };
    if (DEMO) {
      const all = local.load();
      all.settings = (all.settings || []).filter(r => r.user_id !== row.user_id).concat(row);
      local.save(all);
      return row;
    }
    const { data, error } = await sb.from('settings').upsert(row).select().single();
    if (error) throw error;
    return data;
  },
};

// ---------------------------------------------------------------- Demo-Speicher
const LS_KEY = 'ip.demo.db';
const CASCADE = {
  plan_days: [['plan_exercises', 'day_id', 'delete']],
  workouts: [['workout_sets', 'workout_id', 'delete']],
};
const SET_NULL = { plan_days: [['workouts', 'day_id']] };

const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  }));

const local = {
  load() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; } },
  save(all) { localStorage.setItem(LS_KEY, JSON.stringify(all)); },
  rows(table) {
    return (this.load()[table] || []).filter(r => r.user_id === auth.user.id);
  },
  select(table, q) {
    let rows = this.rows(table);
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    for (const [k, v] of Object.entries(q.eq || {})) rows = rows.filter(r => r[k] === v);
    for (const [k, v] of Object.entries(q.in || {})) rows = rows.filter(r => v.includes(r[k]));
    for (const [k, v] of Object.entries(q.lt || {})) rows = rows.filter(r => r[k] < v);
    for (const [k, v] of Object.entries(q.gte || {})) rows = rows.filter(r => r[k] >= v);
    if (q.order) {
      const [col, dir] = q.order;
      rows.sort((a, b) => cmp(a[col], b[col]) * (dir === 'desc' ? -1 : 1) || cmp(a.id, b.id));
    }
    if (q.limit) rows = rows.slice(0, q.limit);
    return structuredClone(rows);
  },
  insert(table, list) {
    const all = this.load();
    const now = new Date().toISOString();
    const created = list.map(r => ({ id: uuid(), created_at: now, ...r, user_id: auth.user.id }));
    all[table] = (all[table] || []).concat(created);
    this.save(all);
    return structuredClone(created);
  },
  update(table, id, patch) {
    const all = this.load();
    const row = (all[table] || []).find(r => r.id === id && r.user_id === auth.user.id);
    if (!row) throw new Error('Eintrag nicht gefunden');
    Object.assign(row, patch);
    this.save(all);
    return structuredClone(row);
  },
  remove(table, id) {
    const all = this.load();
    all[table] = (all[table] || []).filter(r => !(r.id === id && r.user_id === auth.user.id));
    for (const [child, fk] of CASCADE[table] || []) all[child] = (all[child] || []).filter(r => r[fk] !== id);
    for (const [child, fk] of SET_NULL[table] || []) (all[child] || []).forEach(r => { if (r[fk] === id) r[fk] = null; });
    this.save(all);
  },
};
