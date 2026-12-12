// MONEY IN: what clients have paid, whose it is, what you still hold for an insurer,
// and every premium being paid off in instalments.

import { store } from '../store.js';
import { CLASSES, kes, daysSince, daysUntil, fmtDate, rel, describe, todayISO } from '../domain.js';
import { esc, icon, enter, countUp, toast, $, $$ } from '../ui.js';
import { METHODS, markRemitted, instalmentPaid, deletePayment, parseMpesa, addPayment } from '../money.js';
import { openPayment, payWho } from '../sheets.js';

export function renderPayments(root, _p, { quiet = false } = {}) {
  const s = store.s;
  const month = todayISO().slice(0, 7);
  const pays = [...s.payments].sort((a, b) => (!b.policyId) - (!a.policyId) || b.at.localeCompare(a.at));
  const unmatched = pays.filter((p) => !p.policyId);
  const hold = pays.filter((p) => p.collected && !p.remittedAt && p.policyId);
  const holdSum = hold.reduce((a, p) => a + p.amount, 0);
  const inMonth = pays.filter((p) => p.at.startsWith(month)).reduce((a, p) => a + p.amount, 0);
  const plans = s.policies.filter((p) => p.plan && p.status !== 'cancelled').sort((a, b) => a.plan.nextDue.localeCompare(b.plan.nextDue));
  const late = plans.filter((p) => !p.plan.done && daysUntil(p.plan.nextDue) < 0).length;

  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Money <em>in</em></h1>
      <p class="vhead__sub">Paste an M-Pesa message and Lapse works out whose it is. Premium you collect yourself stays on the list until it reaches the insurer.</p>
    </div>
    <button type="button" class="btn btn--ink" data-new>${icon('plus', 16)} Record a payment</button>
  </header>
  <section class="kpis">
    <article class="kpi ${unmatched.length ? 'kpi--alert' : ''}" data-in="1"><p class="kpi__k">${icon('alert', 16)} To match</p><p class="kpi__v">${unmatched.length}</p><p class="kpi__s">payments with no policy yet</p></article>
    <article class="kpi ${hold.length ? 'kpi--alert' : ''}" data-in="2"><p class="kpi__k">${icon('wallet', 16)} You're holding</p><p class="kpi__v" data-count="${holdSum}">KES 0</p><p class="kpi__s">${hold.length ? `${hold.length} to pass on to insurers` : 'nothing to pass on'}</p></article>
    <article class="kpi" data-in="3"><p class="kpi__k">${icon('coin', 16)} In this month</p><p class="kpi__v" data-count="${inMonth}">KES 0</p><p class="kpi__s">${new Date().toLocaleDateString('en-GB', { month: 'long' })}</p></article>
    <article class="kpi ${late ? 'kpi--alert' : ''}" data-in="4"><p class="kpi__k">${icon('calendar', 16)} Instalment plans</p><p class="kpi__v">${plans.filter((p) => !p.plan.done).length}</p><p class="kpi__s">${late ? `${late} behind` : 'all on time'}</p></article>
  </section>

  <section class="card paste" data-in="5">
    <label class="paste__box">${icon('sms', 18)}<textarea rows="2" data-paste placeholder="Paste an M-Pesa confirmation here…"></textarea></label>
  </section>

  <div class="money money--stack">
    <section class="card" data-in="6">
      <header class="card__head"><h2>Payments</h2><span class="muted">newest first · unmatched on top</span></header>
      <ul class="ledger">${
        pays
          .map((y) => {
            const p = y.policyId ? store.policy(y.policyId) : null;
            const state = !y.policyId ? '<span class="chip chip--clay">Match it</span>' : y.collected && !y.remittedAt ? '<span class="chip chip--sun">Pass on</span>' : y.collected ? `<span class="chip chip--leaf">Remitted ${fmtDate(y.remittedAt)}</span>` : '<span class="chip chip--muted">Paid to insurer</span>';
            return `<li>
              <span class="dot" style="background:${p ? CLASSES[p.cls].color : '#cfcdc6'}"></span>
              <span class="ledger__main"><b>${esc(payWho(y))}</b><small>${esc(METHODS[y.method] || 'Payment')}${y.ref ? ` · <span class="mono">${esc(y.ref)}</span>` : ''} · ${fmtDate(y.at)}${p ? ` · ${esc(describe(p))} · ${esc(store.insurer(p.insurerId).name)}` : y.from ? ` · ${esc(y.from)}` : ''}</small></span>
              ${state}
              <b class="ledger__amt">${kes(y.amount)}</b>
              ${!y.policyId ? `<button type="button" class="btn btn--ink btn--sm" data-match="${y.id}">Match</button>` : y.collected && !y.remittedAt ? `<button type="button" class="btn btn--ghost btn--sm" data-remit="${y.id}">${icon('check', 14)} Remitted</button>` : `<button type="button" class="icon-btn" data-del="${y.id}" title="Remove" aria-label="Remove payment">${icon('trash', 16)}</button>`}
            </li>`;
          })
          .join('') || '<li class="muted pad">No payments recorded yet. Paste an M-Pesa message above.</li>'
      }</ul>
    </section>

    <section class="card" data-in="7">
      <header class="card__head"><h2>Instalment plans</h2><span class="muted">insurer plans and bank premium finance</span></header>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>Client</th><th>Paid to</th><th>Progress</th><th class="num">Each</th><th>Next</th><th></th></tr></thead>
        <tbody>${
          plans
            .map((p) => {
              const c = store.client(p.clientId);
              const d = daysUntil(p.plan.nextDue);
              const tone = p.plan.done ? 'leaf' : d < 0 ? 'clay' : d <= 5 ? 'sun' : 'muted';
              return `<tr>
                <td><b>${esc(c?.name || 'Client')}</b><small>${esc(CLASSES[p.cls].label)} · ${esc(describe(p))}</small></td>
                <td>${esc(p.plan.by === 'Insurer' ? store.insurer(p.insurerId).name : p.plan.by)}</td>
                <td><span class="age"><i style="--w:${(p.plan.paid / p.plan.months) * 100}%"></i></span><small>${p.plan.paid} of ${p.plan.months}</small></td>
                <td class="num">${kes(p.plan.amount)}</td>
                <td><span class="chip chip--${tone}">${p.plan.done ? 'Paid off' : d < 0 ? `${-d}d late` : rel(d)}</span></td>
                <td class="num">${p.plan.done ? '' : `<button type="button" class="btn btn--ghost btn--sm" data-inst="${p.id}">${icon('check', 14)} Paid</button>`}</td>
              </tr>`;
            })
            .join('') || '<tr><td colspan="6" class="muted">No instalment plans. Turn one on in any policy’s edit form.</td></tr>'
        }</tbody>
      </table></div>
    </section>
  </div>`;

  countUp(root, quiet);
  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));

  const paste = $('[data-paste]', root);
  paste.addEventListener('input', () => {
    const r = parseMpesa(paste.value);
    if (!r) return;
    const dup = s.payments.find((y) => r.code && y.ref === r.code);
    if (dup) {
      paste.value = '';
      return toast(`${r.code} is already on the list`);
    }
    const y = addPayment({ ...r, method: 'mpesa' });
    paste.value = '';
    toast(`Read it: ${kes(r.amount)}${r.name ? ` from ${r.name}` : ''}. Now say whose it is.`);
    setTimeout(() => openPayment(y.id), 120);
  });

  root.onclick = (e) => {
    if (e.target.closest('[data-new]')) return openPayment();
    const mt = e.target.closest('[data-match]');
    if (mt) return openPayment(mt.dataset.match);
    const rm = e.target.closest('[data-remit]');
    if (rm) {
      const undo = markRemitted(rm.dataset.remit);
      return toast('Marked as passed on to the insurer', { undo, tone: 'leaf' });
    }
    const ins = e.target.closest('[data-inst]');
    if (ins) {
      const undo = instalmentPaid(ins.dataset.inst);
      return toast('Instalment recorded · next one scheduled', { undo, tone: 'leaf' });
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      const undo = deletePayment(del.dataset.del);
      toast('Payment removed', { undo });
    }
  };
}
