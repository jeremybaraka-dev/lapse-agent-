// LEADS: people who asked, and the day you promised to call back.

import { store } from '../store.js';
import { CLASSES, kes, daysUntil, fmtDate, rel, firstName } from '../domain.js';
import { esc, icon, CLASS_ICON, enter, countUp, toast, $$ } from '../ui.js';
import { LEAD_STAGES, isOpenLead, leadSum, leadLater } from '../leads.js';
import { openLead } from '../sheets.js';

export function renderLeads(root, _p, { quiet = false } = {}) {
  const s = store.s;
  const open = s.leads.filter(isOpenLead);
  const due = open.filter((l) => l.next && daysUntil(l.next) <= 0);
  const closed = s.leads.filter((l) => !isOpenLead(l)).sort((a, b) => (b.closedAt || '').localeCompare(a.closedAt || '')).slice(0, 6);
  const won = s.leads.filter((l) => l.stage === 'won' && (l.closedAt || '').slice(0, 4) === String(new Date().getFullYear())).length;

  // where new business can come from inside the book: covers your clients don't have yet
  const kinds = (c) => new Set(store.policiesOf(c.id).map((p) => p.cls));
  const ideas = [
    { cls: 'medical', what: 'drive with you but have no medical cover', list: s.clients.filter((c) => c.kind !== 'company' && kinds(c).has('motor') && !kinds(c).has('medical')) },
    { cls: 'property', what: 'insure a car with you, but not their home', list: s.clients.filter((c) => c.kind !== 'company' && kinds(c).has('motor') && !kinds(c).has('property')) },
    { cls: 'wiba', what: 'have staff but no WIBA cover', list: s.clients.filter((c) => c.kind === 'company' && !kinds(c).has('wiba')) },
    { cls: 'marine', what: 'are businesses: imports must now carry Kenyan cargo cover', list: s.clients.filter((c) => c.kind === 'company' && !kinds(c).has('marine')) },
  ].filter((g) => g.list.length);

  const card = (l) => {
    const C = CLASSES[l.interest] || CLASSES.other;
    const d = l.next ? daysUntil(l.next) : null;
    return `<article class="kcard" data-lead="${l.id}" style="--c:${C.color};--t:${C.tint}" tabindex="0">
      <p class="kcard__top"><span class="pill">${icon(CLASS_ICON[l.interest] || 'other', 13)} ${C.label}</span>${d !== null ? `<span class="chip chip--${d < 0 ? 'clay' : d === 0 ? 'sun' : 'muted'}">${d < 0 ? `${-d}d late` : d === 0 ? 'call today' : rel(d)}</span>` : ''}</p>
      <h3>${esc(l.name)}</h3>
      <p class="kcard__what">${esc(l.note || l.source || '')}</p>
      <p class="kcard__foot"><span>${esc(l.source || '')}</span><b>${l.value ? kes(l.value, { compact: true }) : ''}</b></p>
      ${d !== null && d <= 0 ? `<button class="kcard__next" type="button" data-later="${l.id}" title="Call back in 3 days" aria-label="Call back in 3 days">${icon('snooze', 15)}</button>` : ''}
    </article>`;
  };

  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Your <em>leads</em></h1>
      <p class="vhead__sub">Everyone who asked about cover, and the day you said you'd call. When they say yes, they become a client in one tap.</p>
    </div>
    <button type="button" class="btn btn--ink" data-new>${icon('plus', 16)} Add a lead</button>
  </header>
  <section class="kpis">
    <article class="kpi" data-in="1"><p class="kpi__k">${icon('lead', 16)} Open leads</p><p class="kpi__v">${open.length}</p><p class="kpi__s">${due.length ? `${due.length} to call today` : 'no calls due today'}</p></article>
    <article class="kpi" data-in="2"><p class="kpi__k">${icon('coin', 16)} Premium in play</p><p class="kpi__v" data-count="${leadSum(s)}">KES 0</p><p class="kpi__s">a year, if they all say yes</p></article>
    <article class="kpi" data-in="3"><p class="kpi__k">${icon('check', 16)} Won this year</p><p class="kpi__v">${won}</p><p class="kpi__s">now clients in your book</p></article>
    <article class="kpi" data-in="4"><p class="kpi__k">${icon('sparkle', 16)} Inside your book</p><p class="kpi__v">${ideas.reduce((a, g) => a + g.list.length, 0)}</p><p class="kpi__s">covers your clients could add</p></article>
  </section>
  <div class="kanban kanban--leads">
    ${LEAD_STAGES.map((col, i) => {
      const items = open.filter((l) => l.stage === col.id).sort((a, b) => (a.next || '').localeCompare(b.next || ''));
      return `<section class="kcol" data-in="${i + 5}">
        <header class="kcol__head"><h2>${col.label}</h2><span class="kcol__n">${items.length}</span><span class="kcol__sum">${kes(items.reduce((a, l) => a + (Number(l.value) || 0), 0), { compact: true })}</span></header>
        <div class="kcol__body">${items.map(card).join('') || '<p class="kcol__empty">Empty</p>'}</div>
      </section>`;
    }).join('')}
  </div>
  <div class="money">
    <section class="card" data-in="9">
      <header class="card__head"><h2>Grow inside your book</h2><span class="muted">people who already trust you</span></header>
      <ul class="ledger">${
        ideas
          .map(
            (g) => `<li><span class="dot" style="background:${CLASSES[g.cls].color}"></span>
            <span class="ledger__main"><b>${g.list.length} ${g.list.length === 1 ? 'client' : 'clients'} ${esc(g.what)}</b><small>${g.list.slice(0, 4).map((c) => esc(firstName(c.name))).join(', ')}${g.list.length > 4 ? ` and ${g.list.length - 4} more` : ''}</small></span>
            <a class="btn btn--ghost btn--sm" href="#book/${g.list[0].id}">Open first</a></li>`
          )
          .join('') || '<li class="muted pad">Every client has the covers they need. Rare, and lovely.</li>'
      }</ul>
    </section>
    <section class="card" data-in="10">
      <header class="card__head"><h2>Closed</h2><span class="muted">won and lost</span></header>
      <ul class="ledger">${
        closed
          .map(
            (l) => `<li data-lead="${l.id}" class="is-click"><span class="dot" style="background:${CLASSES[l.interest]?.color || '#999'}"></span>
            <span class="ledger__main"><b>${esc(l.name)}</b><small>${esc(CLASSES[l.interest]?.label || '')} · ${l.closedAt ? fmtDate(l.closedAt) : ''}</small></span>
            <span class="chip chip--${l.stage === 'won' ? 'leaf' : 'muted'}">${l.stage === 'won' ? 'Won' : 'Lost'}</span></li>`
          )
          .join('') || '<li class="muted pad">Nothing closed yet.</li>'
      }</ul>
    </section>
  </div>`;

  countUp(root, quiet);
  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));

  root.onclick = (e) => {
    if (e.target.closest('[data-new]')) return openLead();
    const later = e.target.closest('[data-later]');
    if (later) {
      e.stopPropagation();
      const undo = leadLater(later.dataset.later, 3);
      return toast('Call back in 3 days', { undo });
    }
    const l = e.target.closest('[data-lead]');
    if (l) openLead(l.dataset.lead);
  };
  root.onkeydown = (e) => {
    const l = e.target.closest?.('[data-lead]');
    if (l && e.key === 'Enter') openLead(l.dataset.lead);
  };
}
