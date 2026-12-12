import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/manrope';
import '@fontsource/caveat/600.css';
import './app.css';
import './desk.css';
import './tools.css';
import './work.css';
import './hey.css';
import './phone.css';

import { store } from './store.js';
import { buildTasks, cycle } from './tasks.js';
import { esc, icon, $, $$, enter } from './ui.js';
import { CLASSES, initials, fmtDate, daysUntil, greeting } from './domain.js';
import { clientForm, policyForm } from './forms.js';
import { openImport } from './importui.js';

import { renderToday } from './views/today.js';
import { renderBook } from './views/book.js';
import { renderRenewals } from './views/renewals.js';
import { renderQuote } from './views/quote.js';
import { renderCommission } from './views/commission.js';
import { renderMessages } from './views/messages.js';
import { renderSettings } from './views/settings.js';
import { renderClaims } from './views/claims.js';
import { renderPayments } from './views/payments.js';
import { renderLeads } from './views/leads.js';
import { isOpen as claimOpen } from './claims.js';
import { isOpenLead } from './leads.js';
import { daysUntil as dUntil } from './domain.js';
import { newClaim, openPayment, openLead } from './sheets.js';
import { welcome, syncNow, wireCloud, paintNote, fromEmailLink } from './account.js';

store.load();

const VIEWS = {
  today: { label: 'Today', icon: 'today', render: renderToday, eyebrow: 'Your day' },
  book: { label: 'Clients', icon: 'book', render: renderBook, eyebrow: 'Your book' },
  leads: { label: 'Leads', icon: 'lead', render: renderLeads, eyebrow: 'New business' },
  renewals: { label: 'Renewals', icon: 'renewals', render: renderRenewals, eyebrow: 'Pipeline' },
  claims: { label: 'Claims', icon: 'claim', render: renderClaims, eyebrow: 'Helping clients claim' },
  payments: { label: 'Money in', icon: 'wallet', render: renderPayments, eyebrow: 'Payments' },
  quote: { label: 'Quote', icon: 'quote', render: renderQuote, eyebrow: 'Motor quote' },
  commission: { label: 'Commission', icon: 'commission', render: renderCommission, eyebrow: 'Money' },
  messages: { label: 'Messages', icon: 'messages', render: renderMessages, eyebrow: 'Sent' },
  settings: { label: 'Settings', icon: 'settings', render: renderSettings, eyebrow: 'Your setup' },
};

const view = $('#view');
let current = null;

function route() {
  const [name = 'today', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  const v = VIEWS[name] ? name : 'today';
  const changed = v !== current;
  current = v;
  document.body.dataset.view = v;
  $$('.side__link').forEach((a) => a.classList.toggle('is-on', a.dataset.view === v));
  $('.top__eyebrow').innerHTML = `<b>${VIEWS[v].eyebrow}</b><span>${new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>`;
  document.title = `${VIEWS[v].label} · Lapse`;
  paintHi(v);
  view.classList.remove('is-entering');
  void view.offsetWidth;
  if (changed) view.classList.add('is-entering');
  VIEWS[v].render(view, rest.join('/'));
  if (changed) window.scrollTo({ top: 0 });
  document.body.classList.remove('side-open');
  paintSide();
}

function paintSide() {
  const s = store.s;
  const tasks = buildTasks(s).filter((t) => t.priority <= 1);
  const pipe = s.policies.filter((p) => p.cls !== 'life' && cycle(p, s.settings).phase === 'due' && p.stage !== 'paid').length;
  const counts = {
    today: tasks.length,
    renewals: pipe,
    claims: (s.claims || []).filter(claimOpen).length,
    payments: (s.payments || []).filter((y) => !y.policyId || (y.collected && !y.remittedAt)).length,
    leads: (s.leads || []).filter((l) => isOpenLead(l) && l.next && dUntil(l.next) <= 0).length,
  };
  $('.side__nav').innerHTML = Object.entries(VIEWS)
    .map(
      ([k, v]) =>
        `<a class="side__link ${k === current ? 'is-on' : ''}" href="#${k}" data-view="${k}">${icon(v.icon, 19)}<span>${v.label}</span>${counts[k] ? `<b class="side__count">${counts[k]}</b>` : ''}</a>`
    )
    .join('');
  placeMarker();
  paintTabs(counts);
  const a = s.settings.agent;
  $('.agent').innerHTML = `<span class="avatar avatar--jac">${esc(initials(a.name))}</span><span><b>${esc(a.name)}</b><small>${esc(a.agency)}</small></span>`;
  // the whole book as a little shelf, one spine per policy, grouped by class like the file room on the site
  const order = Object.keys(CLASSES);
  const pols = [...s.policies].sort((x, y) => order.indexOf(x.cls) - order.indexOf(y.cls) || (y.premium || 0) - (x.premium || 0));
  const top = Math.max(1, ...pols.map((p) => p.premium || 0));
  $('.side__shelf').innerHTML = `<span class="side__shelf-k"><b>Your book</b><small>${pols.length} ${pols.length === 1 ? 'file' : 'files'}</small></span><span class="side__spines" aria-hidden="true">${pols
    .map((p, i) => `<i style="--c:${p.cls === 'wiba' ? '#cfc9bd' : CLASSES[p.cls].color};--h:${Math.round(40 + 60 * Math.sqrt((p.premium || 0) / top))}%;--i:${i}"></i>`)
    .join('')}</span>`;
}

// phones: the header says hello on Today, and names the page everywhere else
const HELLO = () => `${greeting().sw},`;
function paintHi(v) {
  const hi = $('.top__hi');
  if (!hi) return;
  const a = store.s.settings.agent;
  $('.top__av', hi).textContent = initials(a.name);
  $('small', hi).textContent = v === 'today' ? HELLO() : VIEWS[v].eyebrow;
  $('b', hi).textContent = v === 'today' ? (a.name || '').split(/\s+/)[0] : VIEWS[v].label;
}
// phones: search sits behind a round button and opens under the header
$('.top__find').addEventListener('click', () => {
  const on = !document.body.classList.contains('find-open');
  document.body.classList.toggle('find-open', on);
  $('.top__find').setAttribute('aria-expanded', String(on));
  if (on) setTimeout(() => $('.search input').focus(), 60);
});
// turning the phone, or a window crossing the phone size, draws the page again for it
matchMedia('(max-width: 760px)').addEventListener('change', () => route());

// phones: four pages and "More" in a floating bar. The page you're on is a light pill with its name;
// a page from the menu takes the "More" slot, so you always see where you are
const TABS = ['today', 'book', 'renewals', 'payments'];
function paintTabs(counts) {
  const bar = $('.pbar');
  if (!bar.childElementCount)
    bar.innerHTML =
      TABS.map((k) => `<a class="pbar__t" href="#${k}" data-pbar="${k}">${icon(VIEWS[k].icon, 20)}<span class="pbar__l">${VIEWS[k].label}</span><b class="pbar__n" hidden></b></a>`).join('') +
      `<button type="button" class="pbar__t pbar__more" data-pbar="more" aria-label="Menu: every page"><span class="pbar__i"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></span><span class="pbar__l">Menu</span></button>`;
  const inMore = !TABS.includes(current);
  $$('.pbar__t', bar).forEach((t) => {
    const on = t.dataset.pbar === current || (inMore && t.dataset.pbar === 'more');
    if (on) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
    const n = $('.pbar__n', t);
    if (n) {
      const c = counts[t.dataset.pbar] || 0;
      n.hidden = !c;
      n.textContent = c > 99 ? '99+' : c ? String(c) : '';
    }
  });
}
$('.pbar').addEventListener('click', (e) => {
  if (e.target.closest('.pbar__more')) document.body.classList.toggle('side-open');
});
// the menu closes on a tap outside it, or Escape
const closeSide = () => document.body.classList.toggle('side-open', false);
document.addEventListener('click', (e) => {
  if (!document.body.classList.contains('side-open')) return;
  if (e.target.closest('.side, .side-toggle, .pbar__more')) return;
  closeSide();
});
addEventListener('keydown', (e) => e.key === 'Escape' && closeSide());

// the cream marker glides from the page you were on to the one you opened
let markY = null;
function placeMarker() {
  const nav = $('.side__nav');
  const on = $('.side__link.is-on', nav);
  if (!on) return;
  const mk = document.createElement('i');
  mk.className = 'side__ind';
  mk.setAttribute('aria-hidden', 'true');
  nav.prepend(mk);
  const y = on.offsetTop;
  mk.style.height = `${on.offsetHeight}px`;
  if (markY !== null && markY !== y) {
    mk.style.transition = 'none';
    mk.style.transform = `translateY(${markY}px)`;
    void mk.offsetWidth;
    mk.style.transition = '';
  }
  mk.style.transform = `translateY(${y}px)`;
  markY = y;
}

store.on(() => {
  // re-render the open view in place (keeps scroll), and refresh the sidebar counts
  const y = window.scrollY;
  const [name, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  VIEWS[current]?.render(view, rest.join('/'), { quiet: true });
  window.scrollTo({ top: y });
  paintSide();
});

window.addEventListener('hashchange', route);

// the greeting follows the clock: if the part of the day changes while the desk is open, Today says so
let dayPart = greeting().part;
const checkDayPart = () => {
  const p = greeting().part;
  if (p === dayPart) return;
  dayPart = p;
  if (current !== 'today') return;
  VIEWS.today.render(view, '', { quiet: true });
  paintHi('today');
};
setInterval(checkDayPart, 60_000);
document.addEventListener('visibilitychange', () => !document.hidden && checkDayPart());
window.addEventListener('lapse:side', paintSide);

/* ---------------- search ---------------- */
const input = $('.search input');
const results = $('.search__results');
let hits = [];
const search = () => {
  const q = input.value.trim().toLowerCase();
  if (!q) {
    results.hidden = true;
    return;
  }
  const s = store.s;
  const norm = (x) => String(x || '').toLowerCase().replace(/\s+/g, '');
  const qn = q.replace(/\s+/g, '');
  hits = [];
  s.clients.forEach((c) => {
    if (c.name.toLowerCase().includes(q) || norm(c.phone).includes(qn) || (c.contact || '').toLowerCase().includes(q)) hits.push({ c, label: c.name, sub: c.kind === 'company' ? `Business · ${c.contact || ''}` : c.location || 'Client' });
  });
  s.policies.forEach((p) => {
    const c = store.client(p.clientId);
    if (!c) return;
    if (norm(p.policyNo).includes(qn) || norm(p.d?.reg).includes(qn)) hits.push({ c, p, label: p.d?.reg ? `${p.d.reg} · ${c.name}` : `${p.policyNo} · ${c.name}`, sub: `${CLASSES[p.cls].label} · ${store.insurer(p.insurerId).name}` });
  });
  hits = hits.slice(0, 7);
  results.hidden = false;
  results.innerHTML = hits.length
    ? hits.map((h, i) => `<a href="#book/${h.c.id}${h.p ? `/${h.p.id}` : ''}" class="${i === 0 ? 'is-on' : ''}"><span class="avatar">${esc(initials(h.c.name))}</span><span><b>${esc(h.label)}</b><small>${esc(h.sub)}</small></span></a>`).join('')
    : `<p class="search__none">No client, policy or plate matches “${esc(input.value)}”.</p>`;
};
input.addEventListener('input', search);
input.addEventListener('focus', search);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && hits[0]) {
    location.hash = `#book/${hits[0].c.id}${hits[0].p ? `/${hits[0].p.id}` : ''}`;
    input.value = '';
    results.hidden = true;
    input.blur();
  }
  if (e.key === 'Escape') {
    input.value = '';
    results.hidden = true;
    input.blur();
  }
});
results.addEventListener('click', () => {
  input.value = '';
  results.hidden = true;
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.search')) results.hidden = true;
  if (!e.target.closest('.new')) {
    $('.new__menu').hidden = true;
    $('.new__btn').setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, select, [contenteditable]')) {
    e.preventDefault();
    input.focus();
  }
});

/* ---------------- new menu ---------------- */
$('.new__btn').addEventListener('click', () => {
  const m = $('.new__menu');
  m.hidden = !m.hidden;
  $('.new__btn').setAttribute('aria-expanded', String(!m.hidden));
});
$('.new__menu').addEventListener('click', (e) => {
  const b = e.target.closest('[data-new]');
  if (!b) return;
  $('.new__menu').hidden = true;
  if (b.dataset.new === 'client') clientForm(null, (c) => (location.hash = `#book/${c.id}`));
  if (b.dataset.new === 'policy') policyForm({ clientId: store.s.clients[0]?.id }, (p) => (location.hash = `#book/${p.clientId}/${p.id}`));
  if (b.dataset.new === 'quote') location.hash = '#quote';
  if (b.dataset.new === 'import') openImport();
  if (b.dataset.new === 'claim') newClaim();
  if (b.dataset.new === 'payment') openPayment();
  if (b.dataset.new === 'lead') openLead();
});

/* ---------------- mobile side menu ---------------- */
$('.side-toggle').addEventListener('click', () => document.body.classList.toggle('side-open'));

/* ---------------- boot ---------------- */
document.fonts?.ready.then(() => document.body.classList.add('fonts-in'));
// a link from an email (confirm, or set a new password) is read before the page draws, so its token
// never becomes a "page" and leaves the address bar at once
const fromLink = /access_token=|error_description=/.test(location.hash) ? fromEmailLink() : Promise.resolve(false);
route();
// the account: every save follows to it; on each visit the newer book wins; signed out, a welcome screen
wireCloud();
paintNote($('.side__note'));
fromLink.then((handled) => {
  if (handled) return;
  syncNow({ quiet: true });
  welcome();
});
