// CLOUD: sign in, and keep the book in the agent's own Supabase row.
// Talks to Supabase's auth and REST endpoints directly (no SDK to download).
// The desk stays local-first: every change saves in this browser at once, then follows to the cloud.
//
// Setup: put the project URL and the public anon key in .env.local (see .env.example),
// and run supabase/schema.sql once in the Supabase SQL editor. Row-level security keeps each book private.

import { merge } from './merge.js';

const URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const SESSION = 'lapse.session.v1';

export const configured = !!(URL && KEY);
export const CAPTCHA_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
const sec = (captcha) => (captcha ? { gotrue_meta_security: { captcha_token: captcha } } : {});
// where the links in Supabase's emails bring people back to. Add this address in Supabase:
// Authentication → URL Configuration → Redirect URLs (and set the Site URL to the site's own address)
const BACK = () => encodeURIComponent(`${location.origin}/dashboard.html`);
export const MIN_PASSWORD = 8;

let session = null;
try {
  session = JSON.parse(localStorage.getItem(SESSION));
} catch {
  session = null;
}
const keep = (s) => {
  session = s;
  if (s) localStorage.setItem(SESSION, JSON.stringify(s));
  else localStorage.removeItem(SESSION);
  listeners.forEach((fn) => fn(state()));
};

const listeners = new Set();
export const onCloud = (fn) => (listeners.add(fn), () => listeners.delete(fn));

let status = 'idle'; // idle · saving · saved · offline · error
let lastSync = null;
const setStatus = (s) => {
  status = s;
  if (s === 'saved') lastSync = new Date();
  listeners.forEach((fn) => fn(state()));
};
export const state = () => ({ configured, signedIn: !!session?.access_token, email: session?.user?.email || '', status, lastSync });

// a readable message from whatever Supabase sends back
const why = async (res) => {
  let body = {};
  try {
    body = await res.json();
  } catch {
    /* empty body */
  }
  const msg = body.error_description || body.msg || body.message || body.error || `Request failed (${res.status})`;
  if (/invalid login/i.test(msg)) return 'That email and password don’t match an account.';
  if (/not confirmed/i.test(msg)) return 'Confirm your email first: the link is in your inbox.';
  if (/already registered/i.test(msg)) return 'There’s already an account with that email. Sign in instead.';
  if (/password should|weak password|pwned|leaked/i.test(msg)) return `Choose a stronger password: at least ${MIN_PASSWORD} characters, with letters and numbers, and not one used on other sites.`;
  if (/same.*password|different from the old/i.test(msg)) return 'Choose a password different from the old one.';
  if (/expired|invalid.*(token|link)/i.test(msg)) return 'That link has expired or was already used. Ask for a new one.';
  if (/captcha/i.test(msg)) return 'Please tick the “I’m human” check first.';
  if (res.status === 429) return 'Too many tries. Wait a minute, then try again.';
  return msg;
};

const authed = async () => {
  if (!session) return null;
  // refresh a minute before the token runs out
  if (session.expires_at && Date.now() / 1000 > session.expires_at - 60) {
    const res = await call(`${URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (!res.ok) {
      keep(null);
      return null;
    }
    const s = await res.json();
    keep({ ...s, expires_at: Math.floor(Date.now() / 1000) + (s.expires_in || 3600) });
  }
  return session;
};

// fetch, but a dropped connection reads as a sentence, not a stack trace
const call = async (url, opts) => {
  try {
    return await fetch(url, opts);
  } catch {
    throw new Error('Can’t reach your account right now. Check the connection and try again.');
  }
};

const headers = (s) => ({ apikey: KEY, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' });

export async function signIn(email, password, captcha) {
  if (!configured) throw new Error('Cloud sign-in isn’t set up on this copy of Lapse yet.');
  const res = await call(`${URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, ...sec(captcha) }),
  });
  if (!res.ok) throw new Error(await why(res));
  const s = await res.json();
  keep({ ...s, expires_at: Math.floor(Date.now() / 1000) + (s.expires_in || 3600) });
  return state();
}

// returns { confirm: true } when the project asks new accounts to confirm their email first
export async function signUp(email, password, name, captcha) {
  if (!configured) throw new Error('Cloud sign-in isn’t set up on this copy of Lapse yet.');
  const res = await call(`${URL}/auth/v1/signup?redirect_to=${BACK()}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, data: { name }, ...sec(captcha) }),
  });
  if (!res.ok) throw new Error(await why(res));
  const s = await res.json();
  if (!s.access_token) return { confirm: true };
  keep({ ...s, expires_at: Math.floor(Date.now() / 1000) + (s.expires_in || 3600) });
  return { confirm: false };
}

export async function signOut() {
  const s = session;
  dropBase();
  keep(null);
  setStatus('idle');
  if (s && configured) fetch(`${URL}/auth/v1/logout`, { method: 'POST', headers: headers(s) }).catch(() => {});
}

export async function resetPassword(email, captcha) {
  const res = await call(`${URL}/auth/v1/recover?redirect_to=${BACK()}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, ...sec(captcha) }) });
  if (!res.ok) throw new Error(await why(res));
}

// the links in the emails (confirm your email, set a new password) come back with a session in the address.
// Take it, clear it from the address bar at once (so it never sits in history), and say what kind of link it was
export async function takeLink() {
  const h = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
  const token = h.get('access_token');
  const err = h.get('error_description') || h.get('error');
  if (!token && !err) return null;
  history.replaceState(null, '', `${location.pathname}#today`);
  const stale = 'That email link has expired or was already used. Ask for a new one.';
  if (err) return { error: /expired|invalid|denied/i.test(err) ? stale : err.replace(/\+/g, ' ') };
  if (!configured) return null;
  const res = await call(`${URL}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  if (!res.ok) return { error: stale };
  const user = await res.json();
  const ttl = Number(h.get('expires_in')) || 3600;
  keep({ access_token: token, refresh_token: h.get('refresh_token'), token_type: 'bearer', expires_in: ttl, expires_at: Number(h.get('expires_at')) || Math.floor(Date.now() / 1000) + ttl, user });
  return { type: h.get('type') || 'signup' };
}

// a new password, for the account that is signed in (after a reset link, or from the account screen)
export async function setPassword(password) {
  const s = await authed();
  if (!s) throw new Error('Open the link in your email again, then choose the new password.');
  const res = await call(`${URL}/auth/v1/user`, { method: 'PUT', headers: headers(s), body: JSON.stringify({ password }) });
  if (!res.ok) throw new Error(await why(res));
}

/* ---------------- the book in the cloud: one row per agent ----------------
   Two devices (a phone and a laptop) can both edit the book. Each device remembers the last version of the row it
   saw (its updated_at, and the book as it was then: the "base"). A save only lands if the row is still at that
   version; if the other device saved in between, this one pulls their book, merges the two record by record
   (merge.js) and saves the merged book. So neither device's changes are lost. */
export async function pull() {
  const s = await authed();
  if (!s) return null;
  const res = await call(`${URL}/rest/v1/desks?select=data,updated_at&user_id=eq.${s.user.id}`, { headers: headers(s) });
  if (!res.ok) throw new Error(await why(res));
  const rows = await res.json();
  return rows[0] || null;
}

// the last version this device saw, kept per account (and wiped at sign-out: it is a copy of the book)
const baseKey = () => session?.user?.id && `lapse.cloud.base.${session.user.id}`;
export function getBase() {
  try {
    const b = JSON.parse(localStorage.getItem(baseKey()));
    return b?.rev ? { rev: b.rev, data: JSON.parse(b.data) } : null;
  } catch {
    return null;
  }
}
// `data` is the book's JSON text exactly as the account has it, so later edits on this device never leak into it
const keepBase = (rev, dataText) => {
  const k = baseKey();
  if (!k) return;
  try {
    localStorage.setItem(k, JSON.stringify({ rev, data: dataText }));
  } catch {
    localStorage.removeItem(k); // storage full: merge without a base (keeps everything from both sides)
  }
};
export const setBase = (rev, data) => keepBase(rev, JSON.stringify(data));
const dropBase = () => baseKey() && localStorage.removeItem(baseKey());

// how a merged book gets back onto the desk (account.js points this at the store)
let applyMerged = null;
export const onMerged = (fn) => (applyMerged = fn);

const MAX_BYTES = 4_500_000; // a book this big needs splitting, not one request
let inflight = null;
let retries = 0;
export async function push(data) {
  // one save at a time: a second one waits for the first, so a busy desk never floods the server
  if (inflight) return inflight.then(() => push(data));
  const s = await authed();
  if (!s) return false;
  setStatus('saving');
  inflight = send(s, data);
  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

// one attempt to write the row: true when it landed, false when the other device saved first
async function write(s, base, dataText) {
  const at = new Date().toISOString();
  const body = `{"user_id":${JSON.stringify(s.user.id)},"updated_at":"${at}","data":${dataText}}`;
  if (body.length > MAX_BYTES) throw Object.assign(new Error('The book is too large to sync in one go.'), { fatal: true });
  const pref = { ...headers(s), Prefer: 'return=representation' };
  const res = base?.rev
    ? await fetch(`${URL}/rest/v1/desks?user_id=eq.${s.user.id}&updated_at=eq.${encodeURIComponent(base.rev)}&select=updated_at`, { method: 'PATCH', headers: pref, body })
    : await fetch(`${URL}/rest/v1/desks?select=updated_at`, { method: 'POST', headers: pref, body });
  if (res.status === 409) return false; // a row already exists (first save from this device)
  if (!res.ok) throw new Error(await why(res));
  const rows = await res.json();
  if (!rows.length) return false; // the row moved on since this device last saw it
  keepBase(rows[0].updated_at, dataText);
  return true;
}

async function send(s, data) {
  try {
    for (let round = 0; round < 4; round++) {
      const base = getBase();
      if (await write(s, base, JSON.stringify(data))) {
        retries = 0;
        setStatus('saved');
        return true;
      }
      // the other device saved in between: take its book, put both together, and try again on top of it
      const row = await pull();
      if (!row?.data) {
        dropBase();
        continue;
      }
      data = merge(base?.data, data, row.data);
      setBase(row.updated_at, row.data);
      applyMerged?.(data);
    }
    throw new Error('The book kept changing on another device. It will try again shortly.');
  } catch (e) {
    setStatus(navigator.onLine === false ? 'offline' : 'error');
    console.warn('Lapse cloud save failed:', e.message);
    // try again later (5s, 20s, a minute); the book is safe on this device meanwhile
    if (!e.fatal && retries < 3 && navigator.onLine !== false) {
      const wait = [5000, 20000, 60000][retries++];
      setTimeout(() => lastGet && push(lastGet()), wait);
    }
    return false;
  }
}

// every local save follows to the cloud, a moment later (typing in a field doesn't send a request per key)
let timer = null;
let lastGet = null;
export function queue(getData) {
  if (!state().signedIn) return;
  lastGet = getData;
  clearTimeout(timer);
  setStatus('saving');
  timer = setTimeout(() => push(getData()), 1500);
}
addEventListener('online', () => {
  if (status !== 'offline') return;
  retries = 0;
  if (lastGet) push(lastGet());
  else setStatus('idle');
});
