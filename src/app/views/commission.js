// COMMISSION: what each insurer owes you, how long they take to pay,
// and what you've earned month by month.

import { store } from '../store.js';
import { kes, daysSince, fmtDate, todayISO, addMonths, CLASSES, describe } from '../domain.js';
import { esc, icon, enter, toast, countUp, $, $$ } from '../ui.js';
import { commissionReceived } from '../actions.js';
import { openImport } from '../importui.js';

let only = 'all';

export function renderCommission(root, _p, { quiet = false } = {}) {
  const s = store.s;
  const T = todayISO();
  const pending = s.ledger.filter((l) => !l.receivedAt);
  const owed = pending.reduce((a, l) => a + l.amount, 0);
  const month = T.slice(0, 7);
  const recvMonth = s.ledger.filter((l) => l.receivedAt?.startsWith(month)).reduce((a, l) => a + l.amount, 0);
  const year = s.ledger.filter((l) => l.earnedAt >= addMonths(T, -12)).reduce((a, l) => a + l.amount, 0);

  const per = {};
  for (const l of s.ledger) {
    const r = (per[l.insurerId] ??= { owed: 0, n: 0, oldest: 0, paid: 0, lags: [] });
    if (l.receivedAt) {
      r.paid += l.amount;
      r.lags.push(daysSince(l.earnedAt) - daysSince(l.receivedAt));
    } else {
      r.owed += l.amount;
      r.n += 1;
      r.oldest = Math.max(r.oldest, daysSince(l.earnedAt));
    }
  }
  const rows = Object.entries(per)
    .map(([id, r]) => ({ id, ...r, avg: r.lags.length ? Math.round(r.lags.reduce((a, b) => a + b, 0) / r.lags.length) : null }))
    .sort((a, b) => b.owed - a.owed);
  const maxAge = Math.max(90, ...rows.map((r) => r.oldest));

  // twelve months of earned commission, split paid / still owed
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = addMonths(`${month}-01`, i - 11).slice(0, 7);
    const items = s.ledger.filter((l) => l.earnedAt.startsWith(m));
    return { m, paid: items.filter((l) => l.receivedAt).reduce((a, l) => a + l.amount, 0), owed: items.filter((l) => !l.receivedAt).reduce((a, l) => a + l.amount, 0) };
  });
  const mMax = Math.max(1, ...months.map((x) => x.paid + x.owed));

  const list = pending.filter((l) => only === 'all' || l.insurerId === only).sort((a, b) => a.earnedAt.localeCompare(b.earnedAt));

  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Your <em>commission</em></h1>
      <p class="vhead__sub">Every renewal books commission here automatically. Tick it off when the insurer pays, or let their statement do it.</p>
    </div>
    <button type="button" class="btn btn--ink" data-import>${icon('upload', 16)} Read a commission statement</button>
  </header>
  <section class="kpis kpis--3">
    <article class="kpi" data-in="1"><p class="kpi__k">${icon('clock', 16)} Owed to you</p><p class="kpi__v" data-count="${owed}">KES 0</p><p class="kpi__s">${pending.length} entries across ${rows.filter((r) => r.owed).length} insurers</p></article>
    <article class="kpi" data-in="2"><p class="kpi__k">${icon('check', 16)} Received this month</p><p class="kpi__v" data-count="${recvMonth}">KES 0</p><p class="kpi__s">${new Date().toLocaleDateString('en-GB', { month: 'long' })}</p></article>
    <article class="kpi" data-in="3"><p class="kpi__k">${icon('coin', 16)} Earned · last 12 months</p><p class="kpi__v" data-count="${year}">KES 0</p><p class="kpi__s">paid and unpaid</p></article>
  </section>

  <div class="comm">
    <section class="card" data-in="4">
      <header class="card__head"><h2>By insurer</h2><span class="muted">oldest unpaid · average days to pay</span></header>
      <table class="tbl">
        <thead><tr><th>Insurer</th><th class="num">Owed</th><th>Waiting</th><th class="num">Avg. pay time</th><th></th></tr></thead>
        <tbody>${rows
          .map(
            (r) => `<tr class="${only === r.id ? 'is-on' : ''}">
            <td><button type="button" class="linkish" data-only="${r.id}"><b>${esc(store.insurer(r.id).name)}</b></button><small>${r.n ? `${r.n} unpaid` : 'all paid'}</small></td>
            <td class="num"><b>${r.owed ? kes(r.owed) : '—'}</b></td>
            <td><span class="age"><i style="--w:${(r.oldest / maxAge) * 100}%" class="${r.oldest > s.settings.chaseDays ? 'is-late' : ''}"></i></span><small>${r.oldest ? `${r.oldest} days` : ''}</small></td>
            <td class="num">${r.avg !== null ? `${r.avg} days` : '—'}</td>
            <td class="num">${r.owed ? `<button type="button" class="btn btn--ghost btn--sm" data-all="${r.id}">Mark all paid</button>` : ''}</td>
          </tr>`
          )
          .join('')}</tbody>
      </table>
    </section>

    <section class="card" data-in="5">
      <header class="card__head"><h2>Month by month</h2><span class="legend legend--inline"><span><i class="sw sw--paid"></i>Paid</span><span><i class="sw sw--owed"></i>Still owed</span></span></header>
      <div class="months">${months
        .map(
          (x) => `<div class="months__col" title="${x.m}: ${kes(x.paid)} paid, ${kes(x.owed)} owed">
          <span class="months__bar"><i class="is-owed" style="--h:${(x.owed / mMax) * 100}%"></i><i class="is-paid" style="--h:${(x.paid / mMax) * 100}%"></i></span>
          <span class="months__m">${new Date(`${x.m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short' })}</span></div>`
        )
        .join('')}</div>
    </section>

    <section class="card comm__list" data-in="6">
      <header class="card__head"><h2>Unpaid ${only === 'all' ? '' : `· ${esc(store.insurer(only).name)}`}</h2>${only !== 'all' ? '<button type="button" class="linkish" data-only="all">Show all insurers</button>' : ''}</header>
      <ul class="ledger">${
        list
          .map((l) => {
            const p = store.policy(l.policyId);
            const c = store.client(l.clientId);
            const age = daysSince(l.earnedAt);
            return `<li>
            <span class="dot" style="background:${p ? CLASSES[p.cls].color : '#999'}"></span>
            <span class="ledger__main"><b>${esc(c?.name || 'Client')}</b><small>${esc(store.insurer(l.insurerId).name)} · ${p ? esc(describe(p)) : 'policy removed'} · earned ${fmtDate(l.earnedAt)}</small></span>
            <span class="chip chip--${age > s.settings.chaseDays ? 'clay' : 'muted'}">${age}d</span>
            <b class="ledger__amt">${kes(l.amount)}</b>
            <button type="button" class="btn btn--ghost btn--sm" data-paid="${l.id}">${icon('check', 14)} Paid</button>
          </li>`;
          })
          .join('') || '<li class="muted pad">Nothing unpaid here. Lovely.</li>'
      }</ul>
    </section>
  </div>`;

  countUp(root, quiet);
  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));

  root.onclick = (e) => {
    if (e.target.closest('[data-import]')) return openImport({ mode: 'commission' });
    const o = e.target.closest('[data-only]');
    if (o) {
      only = o.dataset.only === only ? 'all' : o.dataset.only;
      return renderCommission(root, '', { quiet: true });
    }
    const one = e.target.closest('[data-paid]');
    if (one) {
      const r = commissionReceived([one.dataset.paid]);
      return toast(`${kes(r.total)} marked as received`, { undo: r.undo, tone: 'leaf' });
    }
    const all = e.target.closest('[data-all]');
    if (all) {
      const ids = s.ledger.filter((l) => !l.receivedAt && l.insurerId === all.dataset.all).map((l) => l.id);
      const r = commissionReceived(ids);
      toast(`${kes(r.total)} from ${store.insurer(all.dataset.all).name} marked as received`, { undo: r.undo, tone: 'leaf' });
    }
  };
}
