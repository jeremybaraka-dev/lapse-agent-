// Local-first store. Everything stays in this browser (no login yet);
// the agent can export a backup file and import it on another device.

import { sampleState, DEFAULT_SETTINGS } from './sample.js';
import { todayISO } from './domain.js';

const KEY = 'lapse.desk.v2';

// a book that comes from outside (a backup file, the account, an old copy in this browser) is checked on the
// way in: record ids and the links between records are plain ids, numbers typed as text become numbers, and
// keys that could reach an object's prototype are dropped. So nothing odd in a file can ever reach the page.
const ID = /^[\w.-]{1,80}$/;
const NUMS = new Set(['premium', 'basic', 'amount', 'estimate', 'paid', 'value', 'commissionPct', 'months', 'sumInsured', 'valuation', 'payroll', 'staff']);
const LISTS = ['clients', 'policies', 'claims', 'payments', 'leads', 'ledger', 'activity', 'outbox', 'insurers'];
function clean(s) {
  // a record whose own id, or whose link to its client or policy, isn't a plain id is left out whole
  const okRef = (r) => Object.keys(r).every((k) => !/(^id|Id)$/.test(k) || r[k] == null || r[k] === '' || ID.test(String(r[k])));
  for (const k of LISTS) if (Array.isArray(s[k])) s[k] = s[k].filter((r) => r && typeof r === 'object' && okRef(r));
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 8) return;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') delete o[k];
      else if (/Id$/.test(k) && typeof v === 'string' && v && !ID.test(v)) o[k] = '';
      else if (NUMS.has(k) && typeof v === 'string') o[k] = Number.isFinite(Number(v.replace(/[, ]/g, ''))) ? Number(v.replace(/[, ]/g, '')) : 0;
      else if (v && typeof v === 'object') walk(v, depth + 1);
    }
  };
  walk(s, 0);
  return s;
}
const listeners = new Set();
const saved = new Set(); // runs after every save, quiet or not (the cloud follows these)

export const store = {
  s: null,

  load() {
    try {
      this.s = JSON.parse(localStorage.getItem(KEY));
    } catch {
      this.s = null;
    }
    if (!this.s || typeof this.s !== 'object' || this.s.v !== 2 || !Array.isArray(this.s.policies) || !Array.isArray(this.s.clients)) this.s = sampleState();
    // the sample book was redrawn (Dec 2026): refresh it only while it is still nothing but sample data
    else if ((this.s.sampleRev || 0) < 4 && this.s.clients.every((c) => c.sample)) this.s = sampleState();
    else clean(this.s);
    if (this.s.settings?.agent?.name === 'Amani Wekesa') this.s.settings.agent = { ...this.s.settings.agent, name: 'Amani', agency: 'Nuru Insurance Agency' };
    this.s.settings = { ...structuredClone(DEFAULT_SETTINGS), ...this.s.settings, agent: { ...DEFAULT_SETTINGS.agent, ...this.s.settings?.agent } };
    this.s.taskState ??= {};
    this.s.outbox ??= [];
    this.s.activity ??= [];
    this.s.ledger ??= [];
    this.s.claims ??= [];
    this.s.payments ??= [];
    this.s.leads ??= [];
    this.save(false, false); // tidying up on load isn't an edit: keep the book's own save time
    return this.s;
  },

  save(notify = true, touch = true) {
    if (touch) this.s.savedAt = new Date().toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
    if (notify) listeners.forEach((fn) => fn(this.s));
    saved.forEach((fn) => fn(this.s));
  },

  onSaved(fn) {
    saved.add(fn);
    return () => saved.delete(fn);
  },

  // take in a whole book (from the account), tidy it like a fresh load, and redraw everything
  replace(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...data, v: 2 }));
    } catch {
      /* fall through to memory */
    }
    const at = data.savedAt;
    this.load();
    this.s.savedAt = at;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      /* memory only */
    }
    listeners.forEach((fn) => fn(this.s));
  },

  reset() {
    this.s = sampleState();
    this.save();
  },

  clearAll() {
    const keep = { settings: this.s.settings, insurers: this.s.insurers };
    this.s = { ...sampleState(), clients: [], policies: [], ledger: [], activity: [], outbox: [], claims: [], payments: [], leads: [], taskState: {}, ...keep };
    this.save();
  },

  exportJSON() {
    return JSON.stringify({ app: 'lapse', exportedAt: new Date().toISOString(), data: this.s }, null, 2);
  },

  // restore a backup: it goes through the same door as a book from the account (checked, tidied, redrawn),
  // then saves, so a signed-in desk sends it on to the account too
  importJSON(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('This file is not a Lapse backup.');
    }
    const data = parsed?.data ?? parsed;
    if (!data || typeof data !== 'object' || !Array.isArray(data.policies) || !Array.isArray(data.clients)) throw new Error('This file is not a Lapse backup.');
    this.replace({ ...data, v: 2 });
    this.save(false);
  },

  on(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  /* ---------- lookups ---------- */
  client(id) {
    return this.s.clients.find((c) => c.id === id);
  },
  policy(id) {
    return this.s.policies.find((p) => p.id === id);
  },
  insurer(id) {
    return this.s.insurers.find((i) => i.id === id) || { id, name: 'Unknown insurer', code: '???', classes: [], commission: {}, motor: {}, addons: {} };
  },
  policiesOf(clientId) {
    return this.s.policies.filter((p) => p.clientId === clientId);
  },
  log(entry) {
    this.s.activity.push({ id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: todayISO(), ...entry });
  },
};
