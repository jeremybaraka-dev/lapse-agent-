// CLAIMS: every claim your clients have open, where it stands, and what it still needs.

import { store } from '../store.js';
import { CLASSES, kes, daysSince, fmtDate, rel, describe } from '../domain.js';
import { esc, icon, CLASS_ICON, enter, countUp, $$ } from '../ui.js';
import { CLAIM_STAGES, CLAIM_KINDS, CLAIM_STAGE_LABEL, claimStats, docsOf, missingDocs, claimRef, doshDue, isOpen } from '../claims.js';
import { openClaim, newClaim } from '../sheets.js';

export function renderClaims(root, _p, { quiet = false } = {}) {
  const s = store.s;
  const st = claimStats(s);
  const open = s.claims.filter(isOpen);
  const closed = s.claims.filter((c) => !isOpen(c)).sort((a, b) => (b.closedAt || b.updatedAt).localeCompare(a.closedAt || a.updatedAt)).slice(0, 8);

  const card = (k) => {
    const c = store.client(k.clientId);
    const p = store.policy(k.policyId);
    const C = CLASSES[k.cls] || CLASSES.other;
    const docs = docsOf(k);
    const have = docs.length - missingDocs(k).length;
    const due = doshDue(k);
    const age = daysSince(k.openedAt);
    const quiet = daysSince(k.chasedAt || k.updatedAt);
    const flag = due ? { t: `DOSH 1 ${rel(Math.round((new Date(due) - new Date()) / 864e5) + 1)}`, tone: 'clay' } : k.stage === 'open' && have === docs.length ? { t: 'Ready to lodge', tone: 'leaf' } : ['lodged', 'assess'].includes(k.stage) && quiet >= 10 ? { t: `quiet ${quiet}d`, tone: 'sun' } : { t: `${age}d open`, tone: 'muted' };
    return `<article class="kcard kcard--claim" data-claim="${k.id}" style="--c:${C.color};--t:${C.tint}" tabindex="0">
      <p class="kcard__top"><span class="pill">${icon(CLASS_ICON[k.cls] || 'other', 13)} ${esc(CLAIM_KINDS[k.kind]?.label || 'Claim')}</span><span class="chip chip--${flag.tone}">${esc(flag.t)}</span></p>
      <h3>${esc(c?.name || 'Client')}</h3>
      <p class="kcard__what">${p ? esc(describe(p)) : ''}${k.what ? ` · ${esc(k.what)}` : ''}</p>
      <p class="docbar" title="${have} of ${docs.length} documents in"><i style="--w:${(have / docs.length) * 100}%"></i></p>
      <p class="kcard__foot"><span>${p ? esc(store.insurer(p.insurerId).name) : ''} · <span class="mono">${esc(claimRef(k))}</span></span><b>${k.paid ? kes(k.paid, { compact: true }) : k.estimate ? kes(k.estimate, { compact: true }) : ''}</b></p>
    </article>`;
  };

  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Your clients' <em>claims</em></h1>
      <p class="vhead__sub">The day a client claims is the day they decide if you were worth it. Every document, every deadline, every chase, in one place.</p>
    </div>
    <button type="button" class="btn btn--ink" data-new>${icon('plus', 16)} Start a claim</button>
  </header>
  <section class="kpis">
    <article class="kpi" data-in="1"><p class="kpi__k">${icon('claim', 16)} Open claims</p><p class="kpi__v">${st.open}</p><p class="kpi__s">${open.filter((k) => k.stage === 'open').length} still gathering documents</p></article>
    <article class="kpi" data-in="2"><p class="kpi__k">${icon('coin', 16)} Being claimed</p><p class="kpi__v" data-count="${st.value}">KES 0</p><p class="kpi__s">estimates on open claims</p></article>
    <article class="kpi" data-in="3"><p class="kpi__k">${icon('clock', 16)} Average age</p><p class="kpi__v">${st.avgDays} days</p><p class="kpi__s">since the loss was reported</p></article>
    <article class="kpi" data-in="4"><p class="kpi__k">${icon('check', 16)} Paid to clients</p><p class="kpi__v" data-count="${st.paidYear}">KES 0</p><p class="kpi__s">in the last 12 months</p></article>
  </section>
  <div class="kanban kanban--claims">
    ${CLAIM_STAGES.filter((x) => x.id !== 'settled')
      .map((col, i) => {
        const items = open.filter((k) => k.stage === col.id).sort((a, b) => a.openedAt.localeCompare(b.openedAt));
        return `<section class="kcol" data-in="${i + 5}">
          <header class="kcol__head"><h2>${col.label}</h2><span class="kcol__n">${items.length}</span></header>
          <div class="kcol__body">${items.map(card).join('') || `<p class="kcol__empty">${col.id === 'open' ? 'No claims waiting on documents.' : 'Empty'}</p>`}</div>
        </section>`;
      })
      .join('')}
  </div>
  <section class="card" data-in="10">
    <header class="card__head"><h2>Closed recently</h2><span class="muted">paid or declined</span></header>
    <ul class="ledger">${
      closed
        .map((k) => {
          const c = store.client(k.clientId);
          return `<li data-claim="${k.id}" class="is-click">
            <span class="dot" style="background:${CLASSES[k.cls]?.color || '#999'}"></span>
            <span class="ledger__main"><b>${esc(c?.name || 'Client')} · ${esc(CLAIM_KINDS[k.kind]?.label || 'Claim')}</b><small>${esc(claimRef(k))} · closed ${fmtDate(k.closedAt || k.updatedAt)} · took ${Math.max(0, daysSince(k.openedAt) - daysSince(k.closedAt || k.updatedAt))} days</small></span>
            <span class="chip chip--${k.stage === 'settled' ? 'leaf' : 'clay'}">${CLAIM_STAGE_LABEL[k.stage]}</span>
            <b class="ledger__amt">${k.paid ? kes(k.paid) : '—'}</b>
          </li>`;
        })
        .join('') || '<li class="muted pad">Nothing closed yet.</li>'
    }</ul>
  </section>`;

  countUp(root, quiet);
  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));

  root.onclick = (e) => {
    if (e.target.closest('[data-new]')) return newClaim();
    const k = e.target.closest('[data-claim]');
    if (k) openClaim(k.dataset.claim);
  };
  root.onkeydown = (e) => {
    const k = e.target.closest?.('[data-claim]');
    if (k && e.key === 'Enter') openClaim(k.dataset.claim);
  };
}
