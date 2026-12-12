// RENEWALS: the pipeline. Drag a card to move it along; drop it on
// "Renewed" to roll the policy into its next year and book the commission.

import { store } from '../store.js';
import { cycle } from '../tasks.js';
import { CLASSES, STAGES, STAGE_LABEL, COVER_SHORT, kes, daysUntil, daysSince, fmtDate, rel, describe } from '../domain.js';
import { esc, icon, CLASS_ICON, enter, toast, $, $$ } from '../ui.js';
import { setStage, renew } from '../actions.js';

let win = null;
let cls = 'all';
let ins = 'all';

export function renderRenewals(root, _p, { quiet = false } = {}) {
  const s = store.s;
  win ??= s.settings.window;
  const pass = (p) => (cls === 'all' || p.cls === cls) && (ins === 'all' || p.insurerId === ins);
  const general = s.policies.filter((p) => p.cls !== 'life' && p.cls !== 'marine' && p.status !== 'cancelled' && pass(p));

  const cols = [
    ...STAGES.map((st) => ({ id: st.id, label: st.label, items: general.filter((p) => { const d = daysUntil(p.end); return d >= 0 && d <= win && p.stage === st.id; }) })),
    { id: 'renewed', label: 'Renewed', items: general.filter((p) => p.lastRenewedAt && daysSince(p.lastRenewedAt) <= 30) },
  ];
  const lapsed = general.filter((p) => { const d = daysUntil(p.end); return d < 0 && d >= -60; });
  cols.unshift({ id: 'lapsed', label: 'Lapsed', items: lapsed });
  cols.forEach((c) => c.items.sort((a, b) => a.end.localeCompare(b.end)));

  const live = cols.filter((c) => !['renewed'].includes(c.id)).flatMap((c) => c.items);
  const liveSum = live.reduce((a, p) => a + p.premium, 0);
  const late = live.filter((p) => daysUntil(p.end) <= s.settings.closeBy && p.stage !== 'paid').length;
  const usedIns = [...new Set(s.policies.map((p) => p.insurerId))].map((id) => store.insurer(id));

  const card = (p, col) => {
    const c = store.client(p.clientId);
    const d = daysUntil(p.end);
    const C = CLASSES[p.cls];
    const what = p.cls === 'motor' ? `${p.d.reg} · ${COVER_SHORT[p.d.cover]}` : describe(p);
    const tone = col === 'renewed' ? 'leaf' : d < 0 ? 'clay' : d <= s.settings.closeBy ? 'clay' : d <= 30 ? 'sun' : 'muted';
    return `<article class="kcard" draggable="${col !== 'renewed'}" data-pid="${p.id}" style="--c:${C.color};--t:${C.tint}" tabindex="0">
      <p class="kcard__top"><span class="pill">${icon(CLASS_ICON[p.cls], 13)} ${C.label}</span><span class="chip chip--${tone}">${col === 'renewed' ? `renewed ${rel(-daysSince(p.lastRenewedAt))}` : d < 0 ? `${-d}d late` : d === 0 ? 'today' : `${d}d`}</span></p>
      <h3>${esc(c?.name || 'Client')}</h3>
      <p class="kcard__what">${esc(what)}</p>
      <p class="kcard__foot"><span>${esc(store.insurer(p.insurerId).name)}</span><b>${kes(p.premium, { compact: true })}</b></p>
      ${col !== 'renewed' ? `<button class="kcard__next" type="button" data-next title="Move to the next stage" aria-label="Move to next stage">${icon('arrow', 15)}</button>` : ''}
    </article>`;
  };

  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Renewals <em>pipeline</em></h1>
      <p class="vhead__sub"><b>${kes(liveSum)}</b> in premium across ${live.length} policies${late ? ` · <span class="warn">${late} inside your ${s.settings.closeBy}-day close-by line</span>` : ''}</p>
    </div>
    <div class="filters">
      <label class="fld fld--inline"><span>Window</span><select data-win>${[30, 60, 90].map((n) => `<option value="${n}" ${win === n ? 'selected' : ''}>${n} days</option>`).join('')}</select></label>
      <label class="fld fld--inline"><span>Class</span><select data-cls><option value="all">All classes</option>${Object.entries(CLASSES).map(([k, v]) => `<option value="${k}" ${cls === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label class="fld fld--inline"><span>Insurer</span><select data-ins><option value="all">All insurers</option>${usedIns.map((i) => `<option value="${i.id}" ${ins === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
    </div>
  </header>
  <p class="hint" data-in="1">${icon('sparkle', 14)} Drag cards between columns, or press the arrow on a card. Drop on <b>Renewed</b> when the premium is paid: the policy rolls into next year and your commission is booked.</p>
  <div class="kanban">
    ${cols
      .map(
        (col, i) => `<section class="kcol kcol--${col.id}" data-col="${col.id}" data-in="${i + 2}">
        <header class="kcol__head"><h2>${col.label}</h2><span class="kcol__n">${col.items.length}</span><span class="kcol__sum">${kes(col.items.reduce((a, p) => a + p.premium, 0), { compact: true })}</span></header>
        <div class="kcol__body">${col.items.map((p) => card(p, col.id)).join('') || `<p class="kcol__empty">${col.id === 'lapsed' ? 'Nobody lapsed. Keep it that way.' : col.id === 'renewed' ? 'Renewals from the last 30 days land here.' : 'Empty'}</p>`}</div>
      </section>`
      )
      .join('')}
  </div>`;

  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));

  $('[data-win]', root).onchange = (e) => ((win = Number(e.target.value)), renderRenewals(root, '', { quiet: true }));
  $('[data-cls]', root).onchange = (e) => ((cls = e.target.value), renderRenewals(root, '', { quiet: true }));
  $('[data-ins]', root).onchange = (e) => ((ins = e.target.value), renderRenewals(root, '', { quiet: true }));

  const moveTo = (pid, to) => {
    const p = store.policy(pid);
    if (!p) return;
    if (to === 'lapsed') return toast('A policy lapses on its own when the date passes.');
    if (to === 'renewed') {
      const r = renew(pid);
      if (r) toast(`Renewed · ${kes(r.amount)} commission booked`, { undo: r.undo, tone: 'leaf' });
      return;
    }
    const undo = setStage(pid, to);
    if (undo) toast(`${store.client(p.clientId).name} → ${STAGE_LABEL[to]}`, { undo });
  };

  let dragId = null;
  root.ondragstart = (e) => {
    const c = e.target.closest('.kcard');
    if (!c) return;
    dragId = c.dataset.pid;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    requestAnimationFrame(() => c.classList.add('is-drag'));
  };
  root.ondragend = (e) => {
    e.target.closest?.('.kcard')?.classList.remove('is-drag');
    $$('.kcol', root).forEach((c) => c.classList.remove('is-over'));
  };
  root.ondragover = (e) => {
    const col = e.target.closest('.kcol');
    if (!col || !dragId) return;
    e.preventDefault();
    $$('.kcol', root).forEach((c) => c.classList.toggle('is-over', c === col));
  };
  root.ondrop = (e) => {
    const col = e.target.closest('.kcol');
    if (!col || !dragId) return;
    e.preventDefault();
    const id = dragId;
    dragId = null;
    moveTo(id, col.dataset.col);
  };
  root.onclick = (e) => {
    const next = e.target.closest('[data-next]');
    const c = e.target.closest('.kcard');
    if (!c) return;
    const p = store.policy(c.dataset.pid);
    if (next) {
      e.stopPropagation();
      const order = STAGES.map((x) => x.id);
      const i = order.indexOf(p.stage);
      if (daysUntil(p.end) < 0 && p.stage === 'paid') return moveTo(p.id, 'renewed');
      return moveTo(p.id, p.stage === 'paid' ? 'renewed' : order[Math.min(order.length - 1, i + 1)]);
    }
    location.hash = `#book/${p.clientId}/${p.id}`;
  };
  root.onkeydown = (e) => {
    const c = e.target.closest?.('.kcard');
    if (c && e.key === 'Enter') location.hash = `#book/${store.policy(c.dataset.pid).clientId}/${c.dataset.pid}`;
  };
}
