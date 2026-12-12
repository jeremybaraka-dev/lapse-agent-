// ACCOUNT: signing in, the welcome screen, and keeping this device and the cloud in step.

import { store } from './store.js';
import { modal, esc, icon, toast, $, roll } from './ui.js';
import { configured, state, signIn, signUp, signOut, resetPassword, pull, push, queue, onCloud, CAPTCHA_KEY, MIN_PASSWORD, takeLink, setPassword, getBase, setBase, onMerged } from './cloud.js';
import { merge } from './merge.js';

// Cloudflare Turnstile, when a site key is set: a quiet "are you human" check that stops bots signing up in bulk
let turnstile = null;
const loadTurnstile = () =>
  (turnstile ??= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => ok(window.turnstile);
    s.onerror = fail;
    document.head.append(s);
  }));

// after signing in, on every visit, and whenever the desk comes back into view: put this device's book and the
// account's together. Changes made on another device (a phone, a laptop) are merged in, never overwritten
export async function syncNow({ quiet = false } = {}) {
  if (!state().signedIn) return null;
  try {
    const row = await pull();
    const local = store.s;
    const onlyExample = local.clients.every((c) => c.sample);
    if (row?.data && Array.isArray(row.data.policies)) {
      const base = getBase();
      // a fresh device (only the example book): take the account's book as it is
      if (onlyExample) {
        setBase(row.updated_at, row.data);
        store.replace(row.data);
        if (!quiet) toast('Your book is up to date from your account', { tone: 'leaf' });
        return 'pulled';
      }
      // nothing new in the account since this device last saw it: just send this device's changes
      if (base?.rev === row.updated_at) {
        await push(local);
        return 'pushed';
      }
      // the account moved on (another device saved): merge, show the result, and save it
      setBase(row.updated_at, row.data);
      store.replace(merge(base?.data, local, row.data));
      await push(store.s);
      if (!quiet) toast('Your book is up to date with your other devices', { tone: 'leaf' });
      return 'merged';
    }
    // a brand new account starts with an empty desk, unless this device already holds real clients
    if (onlyExample) store.clearAll();
    await push(store.s);
    if (!quiet) toast(onlyExample ? 'Account ready. Start by adding or importing your clients.' : 'Account ready. Your book is saved to it.', { tone: 'leaf' });
    return 'created';
  } catch (e) {
    if (!quiet) toast(`Couldn't reach your account: ${e.message}`);
    return null;
  }
}

// every save on this device follows to the account; a merged book comes back onto the desk; and when the desk
// comes back into view (switching from the phone to the laptop), it picks up what the other device did
export function wireCloud() {
  store.onSaved((s) => queue(() => s));
  onMerged((data) => store.replace(data));
  let last = Date.now();
  addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 20000) return;
    last = Date.now();
    syncNow({ quiet: true });
  });
}

const form = (mode) => `
  <form class="form acct__form" novalidate>
    ${mode === 'up' ? `<label class="fld"><span>Your name</span><input name="name" autocomplete="name" placeholder="As clients know you" /></label>` : ''}
    <label class="fld"><span>Email</span><input name="email" type="email" autocomplete="email" required /></label>
    <label class="fld"><span>Password</span><input name="password" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" minlength="${mode === 'up' ? MIN_PASSWORD : 1}" required />${mode === 'up' ? `<small class="fld__hint">At least ${MIN_PASSWORD} characters, with letters and numbers.</small>` : ''}</label>
    ${CAPTCHA_KEY ? '<div class="acct__captcha"></div>' : ''}
    <p class="form__err" role="alert"></p>
    <button class="btn btn--ink acct__go" type="submit">${roll(mode === 'up' ? 'Create my account' : 'Sign in')}</button>
    <p class="acct__alt">${
      mode === 'up'
        ? 'Already have an account? <button type="button" class="linkish" data-mode="in">Sign in</button>'
        : 'New to Lapse? <button type="button" class="linkish" data-mode="up">Create an account</button> · <button type="button" class="linkish" data-forgot>Forgot password</button>'
    }</p>
  </form>`;

function attach(el, close, { onIn } = {}) {
  let mode = new URLSearchParams(location.search).has('start') ? 'up' : 'in';
  let token = '';
  let widget = null;
  const draw = () => {
    $('.acct__slot', el).innerHTML = form(mode);
    setTimeout(() => $('.acct__slot input', el)?.focus(), 40);
    token = '';
    const box = $('.acct__captcha', el);
    if (box)
      loadTurnstile()
        .then((ts) => (widget = ts.render(box, { sitekey: CAPTCHA_KEY, callback: (t) => (token = t), 'expired-callback': () => (token = '') })))
        .catch(() => ($('.form__err', el).textContent = 'The human check didn’t load. Check the connection and try again.'));
  };
  const reset = () => {
    token = '';
    if (widget !== null) window.turnstile?.reset(widget);
  };
  draw();
  el.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) {
      mode = m.dataset.mode;
      return draw();
    }
    if (e.target.closest('[data-forgot]')) {
      const email = $('input[name="email"]', el).value.trim();
      if (!email) return ($('.form__err', el).textContent = 'Type your email first, then press “Forgot password”.');
      try {
        await resetPassword(email, token);
        reset();
        toast('Check your email for a link to set a new password.');
      } catch (err) {
        $('.form__err', el).textContent = err.message;
      }
    }
  });
  el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const err = $('.form__err', f);
    const email = f.elements.email.value.trim();
    const password = f.elements.password.value;
    if (!email || !password) return (err.textContent = 'Add your email and a password.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return (err.textContent = 'That email doesn’t look right.');
    if (mode === 'up' && (password.length < MIN_PASSWORD || !/[a-z]/i.test(password) || !/\d/.test(password))) return (err.textContent = `Use at least ${MIN_PASSWORD} characters, with letters and numbers.`);
    if (CAPTCHA_KEY && !token) return (err.textContent = 'Please tick the “I’m human” check first.');
    const go = $('.acct__go', f);
    go.disabled = true;
    err.textContent = '';
    try {
      if (mode === 'up') {
        const r = await signUp(email, password, f.elements.name?.value.trim(), token);
        if (r.confirm) {
          mode = 'in';
          draw();
          $('.form__err', el).textContent = '';
          return toast('Check your inbox: confirm your email, then sign in here.');
        }
        const name = f.elements.name?.value.trim();
        if (name) store.s.settings.agent.name = name;
      } else await signIn(email, password, token);
      close();
      await syncNow();
      onIn?.();
    } catch (ex) {
      err.textContent = ex.message;
      go.disabled = false;
      reset();
    }
  });
}

/* ---------------- coming back from a link in an email ---------------- */
// confirm-your-email signs the agent straight in; a reset link asks for the new password
export async function fromEmailLink() {
  let r = null;
  try {
    r = await takeLink();
  } catch (e) {
    r = { error: e.message };
  }
  if (!r) return false;
  if (r.error) {
    toast(r.error);
    return false;
  }
  if (r.type === 'recovery') newPassword();
  else {
    toast('Email confirmed. You’re signed in.', { tone: 'leaf' });
    await syncNow({ quiet: true });
  }
  return true;
}

function newPassword() {
  const m = modal({
    title: 'Choose a <em>new password</em>',
    className: 'dlg--acct',
    body: `<div class="acct">
      <form class="form acct__form" novalidate>
        <label class="fld"><span>New password</span><input name="password" type="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" required /><small class="fld__hint">At least ${MIN_PASSWORD} characters, with letters and numbers.</small></label>
        <label class="fld"><span>Type it again</span><input name="again" type="password" autocomplete="new-password" required /></label>
        <p class="form__err" role="alert"></p>
        <button class="btn btn--ink acct__go" type="submit">${roll('Save the new password')}</button>
      </form>
    </div>`,
  });
  setTimeout(() => $('input', m.el)?.focus(), 40);
  $('form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const err = $('.form__err', f);
    const pw = f.elements.password.value;
    if (pw.length < MIN_PASSWORD || !/[a-z]/i.test(pw) || !/\d/.test(pw)) return (err.textContent = `Use at least ${MIN_PASSWORD} characters, with letters and numbers.`);
    if (pw !== f.elements.again.value) return (err.textContent = 'The two passwords don’t match.');
    const go = $('.acct__go', f);
    go.disabled = true;
    try {
      await setPassword(pw);
      m.close();
      toast('New password saved. You’re signed in.', { tone: 'leaf' });
      await syncNow({ quiet: true });
    } catch (ex) {
      err.textContent = ex.message;
      go.disabled = false;
    }
  });
}

/* ---------------- the welcome screen, when the desk is opened signed out ---------------- */
export function welcome() {
  if (!configured || state().signedIn || sessionStorage.getItem('lapse.guest')) return;
  const m = modal({
    title: 'Welcome to <em>your desk</em>',
    className: 'dlg--acct',
    body: `<div class="acct">
      <p class="acct__lede">Sign in to keep your book safe in your account, on every device. Or look around the example desk first.</p>
      <div class="acct__slot"></div>
      <button type="button" class="btn btn--ghost acct__guest" data-guest>${icon('eye', 15)} Try the example desk</button>
      <p class="acct__fine">${icon('shield', 14)} Only you can read your book. Passwords go straight to the sign-in service; Lapse never sees them.</p>
    </div>`,
  });
  $('.dlg__x', m.el).hidden = true;
  m.el.addEventListener('cancel', (e) => e.preventDefault());
  $('[data-guest]', m.el).onclick = () => {
    sessionStorage.setItem('lapse.guest', '1');
    m.close();
  };
  attach(m.el, m.close);
}

/* ---------------- your account: from the sidebar note or Settings ---------------- */
export function openAccount() {
  const st = state();
  if (!configured) {
    return modal({
      title: 'Your <em>account</em>',
      body: `<div class="acct"><p class="acct__lede">Cloud sign-in isn't switched on for this copy of Lapse yet. Your book is saved in this browser, and you can export a backup from Settings.</p></div>`,
    });
  }
  if (!st.signedIn) {
    const m = modal({ title: 'Sign in to <em>Lapse</em>', className: 'dlg--acct', body: `<div class="acct"><div class="acct__slot"></div></div>` });
    return attach(m.el, m.close);
  }
  const m = modal({
    title: 'Your <em>account</em>',
    className: 'dlg--acct',
    body: `<div class="acct">
      <p class="acct__who">${icon('user', 16)} <b>${esc(st.email)}</b></p>
      <p class="acct__lede">Your book saves to your account a moment after every change${st.lastSync ? `, last at ${st.lastSync.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}.</p>
      <div class="dlg__foot">
        <button type="button" class="btn btn--ghost" data-out>Sign out of this device</button>
        <button type="button" class="btn btn--ink" data-sync>${icon('renewals', 15)} Sync now</button>
      </div>
    </div>`,
  });
  $('[data-sync]', m.el).onclick = async () => {
    const r = await syncNow({ quiet: true });
    toast(r ? 'Synced with your account' : 'Couldn’t reach your account right now', { tone: r ? 'leaf' : 'ink' });
  };
  $('[data-out]', m.el).onclick = async () => {
    await push(store.s);
    await signOut();
    sessionStorage.removeItem('lapse.guest');
    store.reset(); // nothing of the agent's book stays on a shared device
    m.close();
    toast('Signed out. Your book is safe in your account.');
    setTimeout(welcome, 300);
  };
}

/* ---------------- the line under the sidebar: where the book lives ---------------- */
export function paintNote(el) {
  const draw = (st) => {
    if (!el) return;
    const tone = !st.configured ? 'leaf' : !st.signedIn ? 'sun' : st.status === 'error' || st.status === 'offline' ? 'clay' : 'leaf';
    const text = !st.configured
      ? 'Your book stays on this device'
      : !st.signedIn
        ? 'Sign in to keep your book safe'
        : st.status === 'saving'
          ? 'Saving to your account…'
          : st.status === 'offline'
            ? 'Offline · saved on this device'
            : st.status === 'error'
              ? 'Not synced · tap to retry'
              : `Synced · ${st.email}`;
    el.innerHTML = `<span class="dot dot--${tone}"></span> ${esc(text)}`;
  };
  draw(state());
  onCloud(draw);
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.style.cursor = 'pointer';
  el.onclick = openAccount;
  el.onkeydown = (e) => e.key === 'Enter' && openAccount();
}
