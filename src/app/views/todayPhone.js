// TODAY on a phone: the day as an app home, in the manner of the wallet and health references.
// The money first, like a balance; the renewals coming up as cards; four quick actions;
// what needs you as a list; the week as a bar card; the rest as small stat cards.

import { store } from '../store.js';
import { buildTasks, cycle, lifeState, TASK_TYPES } from '../tasks.js';
import { dueLabel } from '../taskui.js';
import { CLASSES, kes, daysUntil, todayISO, addDays, weekday } from '../domain.js';
import { esc, icon } from '../ui.js';
import { pctFor } from '../actions.js';
import { openBatch, draftable } from '../batch.js';
import { clientForm } from '../forms.js';
import { openPayment } from '../sheets.js';

const TYPE_ICON = { lapsed: 'alert', premium: 'life', revival: 'life', certificate: 'shield', renewal: 'renewals', valuation: 'car', payroll: 'wiba', commission: 'coin', premiumSoon: 'life', birthday: 'cake', docs: 'doc', claim: 'claim', payment: 'wallet', instalment: 'calendar', lead: 'lead', licence: 'shield', maturity: 'life' };
let showAll = false;
let hidden = false;

const fileHref = (t) => (t.clientId ? `#book/${t.clientId}${t.policyId ? `/${t.policyId}` : ''}` : '#today');

export function renderTodayPhone(root) {
  const s = store.s;
  const all = buildTasks(s, { includeDone: true });
  const open = all.filter((t) => !t.done).sort((a, b) => a.priority - b.priority || a.due - b.due);
  const doneToday = all.filter((t) => t.doneToday).length;

  // the money: commission riding on the renewals that are due
  const general = s.policies.filter((p) => p.cls !== 'life' && p.status !== 'cancelled');
  const due = general.filter((p) => cycle(p, s.settings).phase === 'due' && p.stage !== 'paid').sort((a, b) => (a.end > b.end ? 1 : -1));
  const atStake = due.reduce((a, p) => a + Math.round((p.basic * pctFor(p)) / 100), 0);
  const dueSum = due.reduce((a, p) => a + (p.premium || 0), 0);

  // the rest of the job, counted
  const claims = (s.claims || []).filter((k) => !['settled', 'declined'].includes(k.stage)).length;
  const toMatch = (s.payments || []).filter((y) => !y.policyId).length;
  const leads = (s.leads || []).filter((l) => !['won', 'lost'].includes(l.stage) && l.next && daysUntil(l.next) <= 0).length;
  const lapsedGen = general.filter((p) => cycle(p, s.settings).phase === 'lapsed' && daysUntil(p.end) >= -60).length;
  const lapsedLife = s.policies.filter((p) => p.cls === 'life' && lifeState(p, s.settings.graceDays).state === 'lapsed').length;
  const uncovered = lapsedGen + lapsedLife;

  // the week: how many policies come up each day
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(todayISO(), i);
    const n = s.policies.filter((p) => (p.cls === 'life' ? p.d?.nextDue === d : p.end === d && p.status !== 'cancelled')).length;
    return { d, n };
  });
  const weekN = days.reduce((a, x) => a + x.n, 0);
  const top = Math.max(1, ...days.map((x) => x.n));
  const drafts = draftable(s).length;

  const money = atStake.toLocaleString('en-KE');
  const list = showAll ? open : open.slice(0, 5);

  root.innerHTML = `
  <section class="ph-bal" data-in="0">
    <p class="ph-bal__k"><span>Commission at stake</span><button type="button" class="ph-eye" data-eye aria-pressed="${hidden}" aria-label="${hidden ? 'Show the amount' : 'Hide the amount'}">${icon('eye', 16)}</button></p>
    <p class="ph-bal__v ${hidden ? 'is-hidden' : ''}"><small>KES</small><b>${money}</b></p>
    <p class="ph-bal__s">${due.length} ${due.length === 1 ? 'renewal' : 'renewals'} in the next ${s.settings.window} days · ${kes(dueSum, { compact: true })} in premium</p>
  </section>

  ${
    due.length
      ? `<section class="ph-sec" data-in="1">
    <header class="ph-sec__h"><h2>Renewing soon</h2><a href="#renewals">See all ${icon('arrow', 14)}</a></header>
    <div class="ph-cards">${due
      .slice(0, 8)
      .map((p) => {
        const c = store.client(p.clientId);
        const cl = CLASSES[p.cls] || CLASSES.other;
        const d = daysUntil(p.end);
        return `<a class="ph-card" href="#book/${c.id}/${p.id}" style="--c:${cl.color}">
          <span class="ph-card__k"><span>${esc(cl.label)}</span><i>${esc(store.insurer(p.insurerId)?.name || '')}</i></span>
          <b class="ph-card__n">${esc(c.name)}</b>
          <span class="ph-card__f"><em>${d <= 0 ? 'Due today' : d === 1 ? 'Tomorrow' : `In ${d} days`}</em><span>${kes(p.premium, { compact: true })}</span></span>
        </a>`;
      })
      .join('')}</div>
  </section>`
      : ''
  }

  <section class="ph-acts" data-in="2" aria-label="Quick actions">
    <button type="button" data-act="client">${icon('user', 21)}<span>Client</span></button>
    <a href="#quote">${icon('quote', 21)}<span>Quote</span></a>
    <button type="button" data-act="pay">${icon('wallet', 21)}<span>Payment</span></button>
    <button type="button" data-act="remind" ${drafts ? '' : 'disabled'}>${icon('chat', 21)}<span>Remind${drafts ? ` <b>${drafts}</b>` : ''}</span></button>
  </section>

  <section class="ph-sec" data-in="3">
    <header class="ph-sec__h"><h2>Needs you <b>${open.length}</b></h2>${open.length > 5 ? `<button type="button" data-all>${showAll ? 'Show fewer' : 'See all'} ${icon('arrow', 14)}</button>` : ''}</header>
    <ul class="ph-list">${
      list
        .map((t) => {
          const cl = t.cls ? CLASSES[t.cls] : null;
          return `<li><a href="${fileHref(t)}">
            <span class="ph-ic" style="--c:${cl?.color || '#111'};--t:${cl?.tint || '#ecebe7'}">${icon(TYPE_ICON[t.type] || 'doc', 18)}</span>
            <span class="ph-tx"><b>${esc(t.title)}</b><small>${esc(TASK_TYPES[t.type]?.label || 'Task')} · ${esc(t.sub)}</small></span>
            <span class="ph-due ${t.due < 0 ? 'is-late' : t.due === 0 ? 'is-now' : ''}">${dueLabel(t.due)}</span>
          </a></li>`;
        })
        .join('') || `<li class="ph-list__empty">Nothing waiting. Every client is covered and every renewal is moving.</li>`
    }</ul>
    ${doneToday ? `<p class="ph-done">${icon('check', 14)} ${doneToday} done today</p>` : ''}
  </section>

  <section class="ph-stats" data-in="4">
    <a class="ph-week" href="#renewals">
      <p class="ph-st__k">${icon('calendar', 16)} Next seven days</p>
      <p class="ph-week__v"><b>${weekN}</b><small>${weekN === 1 ? 'policy' : 'policies'}</small></p>
      <span class="ph-bars" aria-hidden="true">${days
        .map((x, i) => `<span class="${i === 0 ? 'is-today' : ''}"><i style="--h:${Math.max(8, Math.round((x.n / top) * 100))}%"></i><small>${i === 0 ? 'Today' : weekday(x.d).slice(0, 3)}</small></span>`)
        .join('')}</span>
    </a>
    <a class="ph-st" href="#claims" style="--c:#ee4423"><p class="ph-st__k">${icon('claim', 16)} Claims</p><p class="ph-st__v"><b>${claims}</b><small>open</small></p></a>
    <a class="ph-st" href="#payments" style="--c:#1f9d55"><p class="ph-st__k">${icon('wallet', 16)} Money in</p><p class="ph-st__v"><b>${toMatch}</b><small>to match</small></p></a>
    <a class="ph-st" href="#leads" style="--c:#4f6fa8"><p class="ph-st__k">${icon('lead', 16)} Leads</p><p class="ph-st__v"><b>${leads}</b><small>to call</small></p></a>
    <a class="ph-st ${uncovered ? 'is-alert' : ''}" href="#renewals" style="--c:#d23a1c"><p class="ph-st__k">${icon('alert', 16)} Uncovered</p><p class="ph-st__v"><b>${uncovered}</b><small>${uncovered === 1 ? 'client' : 'clients'}</small></p></a>
  </section>`;

  root.querySelectorAll('[data-in]').forEach((el) => el.classList.add('is-in', 'is-static'));
  root.onclick = (e) => {
    if (e.target.closest('[data-eye]')) {
      hidden = !hidden;
      return renderTodayPhone(root);
    }
    if (e.target.closest('[data-all]')) {
      showAll = !showAll;
      return renderTodayPhone(root);
    }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'client') clientForm(null, (c) => (location.hash = `#book/${c.id}`));
    if (a.dataset.act === 'pay') openPayment();
    if (a.dataset.act === 'remind') openBatch();
  };
}
