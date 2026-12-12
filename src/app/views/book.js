// CLIENTS: the book. A list on the left, the client's whole file on the right:
// every policy across every insurer, documents, history and notes.

import { store } from '../store.js';
import { cycle, lifeState } from '../tasks.js';
import { CLASSES, MOTOR_USES, COVERS, COVER_SHORT, FREQ, STAGE_LABEL, kes, fmtDate, rel, daysUntil, daysSince, initials, monthsSince, describe, title } from '../domain.js';
import { esc, icon, CLASS_ICON, enter, toast, confirmBox, $, $$ } from '../ui.js';
import { openComposer } from '../composer.js';
import { clientForm, policyForm } from '../forms.js';
import { renew, lifePaid, deletePolicy, deleteClient, pctFor } from '../actions.js';
import { depreciate } from '../calc.js';
import { openImport } from '../importui.js';
import { newClaim, openClaim } from '../sheets.js';
import { CLAIM_KINDS, CLAIM_STAGE_LABEL, claimRef, isOpen as claimOpen } from '../claims.js';

let filter = 'all';
let q = '';

function nextDate(c) {
  const ds = store.policiesOf(c.id).map((p) => (p.cls === 'life' ? p.d.nextDue : p.end)).filter(Boolean);
  return ds.sort()[0] || null;
}

function statusOf(p) {
  const s = store.s.settings;
  if (p.cls === 'life') {
    const L = lifeState(p, s.graceDays);
    if (L.state === 'lapsed') return { tone: 'clay', text: 'Lapsed · past grace' };
    if (L.state === 'grace') return { tone: 'clay', text: `Overdue · grace ends ${rel(L.left)}` };
    if (L.state === 'soon') return { tone: 'sun', text: `Premium due ${rel(L.dd)}` };
    return { tone: 'leaf', text: `Next premium ${fmtDate(p.d.nextDue)}` };
  }
  const c = cycle(p, s);
  if (c.phase === 'transit') return c.d < 0 ? { tone: 'muted', text: 'Shipment cover ended' } : { tone: 'leaf', text: `Covers this shipment until ${fmtDate(p.end)}` };
  if (c.phase === 'lapsed') return { tone: 'clay', text: `Lapsed ${rel(c.d)}` };
  if (c.phase === 'due') return { tone: c.d <= s.closeBy ? 'clay' : 'sun', text: `Expires ${rel(c.d)} · ${STAGE_LABEL[p.stage]}` };
  return { tone: 'leaf', text: `Renews ${fmtDate(p.end, { year: true })}` };
}

function remindKind(p) {
  const s = store.s.settings;
  if (p.cls === 'life') {
    const L = lifeState(p, s.graceDays).state;
    return L === 'grace' ? 'lifeOverdue' : L === 'lapsed' ? 'lifeRevival' : L === 'soon' ? 'lifeSoon' : 'general';
  }
  const ph = cycle(p, s).phase;
  if (ph === 'lapsed') return 'lapsed';
  if (ph !== 'due') return 'general';
  return { upcoming: 'renewal', contacted: 'followup', quoted: 'quoteNudge', confirmed: 'payment' }[p.stage] || 'renewal';
}

const row = (k, v) => (v === '' || v === null || v === undefined ? '' : `<div><dt>${k}</dt><dd>${v}</dd></div>`);

function details(p) {
  const d = p.d || {};
  switch (p.cls) {
    case 'motor': {
      const age = d.valuedOn ? monthsSince(d.valuedOn) : null;
      const est = d.valuedOn && d.cover !== 'tpo' ? depreciate(d.value, daysSince(d.valuedOn) / 365) : null;
      return `
        ${row('Registration', `<span class="plate">${esc(d.reg)}</span>`)}
        ${row('Vehicle', esc(`${d.make || ''} ${d.model || ''} ${d.year ? `· ${d.year}` : ''}`))}
        ${row('Use', esc(MOTOR_USES[d.use] || ''))}
        ${row('Cover', esc(COVERS[d.cover] || ''))}
        ${d.cover !== 'tpo' ? row('Sum insured', kes(d.value)) : ''}
        ${d.cover === 'comprehensive' ? row('Last valued', d.valuedOn ? `${fmtDate(d.valuedOn, { year: true })} <span class="${age >= 11 ? 'warn' : 'muted'}">(${age} mo)</span>` : '<span class="warn">never</span>') : ''}
        ${d.addOns?.length ? row('Add-ons', d.addOns.map((a) => ({ excess: 'Excess protector', pvt: 'PVT', lou: 'Loss of use' })[a]).join(', ')) : ''}
        ${row('Certificate', d.certIssued ? `Issued${d.certNo ? ` · <span class="mono">${esc(d.certNo)}</span>` : ''}` : '<span class="warn">Not issued yet</span>')}
        ${est && age >= 11 ? `<p class="insight">${icon('sparkle', 14)} At about 10% a year, this car is worth roughly <b>${kes(est)}</b> now. Update the sum insured at renewal so ${esc(store.client(p.clientId).name.split(' ')[0])} isn't paying for value the car no longer has.</p>` : ''}`;
    }
    case 'medical':
      return `
        ${row('Plan', esc(d.plan))}
        ${row('Inpatient', kes(d.inpatient))}
        ${row('Outpatient', d.outpatient ? kes(d.outpatient) : '—')}
        ${d.maternity ? row('Maternity', kes(d.maternity)) : ''}
        ${d.dental ? row('Dental', kes(d.dental)) : ''}
        ${d.optical ? row('Optical', kes(d.optical)) : ''}
        ${row('Members', `${d.members?.length || 1}${d.members?.some((m) => m.name) ? ` · ${d.members.filter((m) => m.name).slice(0, 4).map((m) => `${esc(m.name.split(' ')[0])} <span class="muted">(${esc(m.rel.toLowerCase())})</span>`).join(', ')}` : ''}`)}`;
    case 'life':
      return `
        ${row('Plan', esc(d.plan))}
        ${row('Sum assured', kes(p.sumInsured))}
        ${row('Premium', `${kes(d.instalment)} <span class="muted">${esc((FREQ[d.freq] || '').toLowerCase())}</span>`)}
        ${row('Next due', fmtDate(d.nextDue, { year: true }))}
        ${row('Grace period', `${store.s.settings.graceDays} days`)}
        ${d.maturity ? row('Matures', `${fmtDate(d.maturity, { year: true })} <span class="muted">(${rel(daysUntil(d.maturity))})</span>`) : ''}
        ${row('Beneficiary', d.beneficiary ? esc(d.beneficiary) : '<span class="warn">Nobody named</span>')}`;
    case 'property':
      return `${row('Cover', esc(d.kind))}${row('Location', esc(d.location || ''))}${d.buildings ? row('Buildings', kes(d.buildings)) : ''}${d.contents ? row('Contents / stock', kes(d.contents)) : ''}`;
    case 'wiba':
      return `${row('Employees', d.employees)}${row('Declared payroll', kes(d.payroll))}${row('Rate', `${d.rate}% of payroll`)}`;
    case 'travel':
      return `${row('Destination', esc(d.destination || ''))}${row('Travel dates', d.from ? `${fmtDate(d.from)} – ${fmtDate(d.to)}` : '')}`;
    case 'marine':
      return `${row('Goods', esc(d.goods || ''))}${row('From', esc([d.origin, d.mode && `by ${d.mode.toLowerCase()}`].filter(Boolean).join(' · ')))}${row('Cargo value', p.sumInsured ? kes(p.sumInsured) : '')}${row('IDF no.', d.idf ? `<span class="mono">${esc(d.idf)}</span>` : '')}${row('Arrives', d.arrival ? fmtDate(d.arrival, { year: true }) : '')}`;
    default:
      return `${row('Cover', esc(d.kind || ''))}${p.sumInsured ? row('Limit', kes(p.sumInsured)) : ''}`;
  }
}

function policyCard(p, i, hot) {
  const ins = store.insurer(p.insurerId);
  const C = CLASSES[p.cls];
  const st = statusOf(p);
  const ph = p.cls === 'life' ? null : cycle(p, store.s.settings).phase;
  const canRenew = ph === 'due' || ph === 'lapsed';
  return `
  <article class="pol ${hot ? 'is-hot' : ''}" id="pol-${p.id}" data-pid="${p.id}" style="--c:${C.color};--t:${C.tint}" data-in="${i}">
    <header class="pol__head">
      <span class="pol__ico">${icon(CLASS_ICON[p.cls], 20)}</span>
      <div class="pol__title">
        <p class="pol__kicker">${C.label} · ${esc(ins.name)}${ins.watch ? ` <span class="chip chip--clay">On your watch list</span>` : ''}</p>
        <h3>${esc(title(p))}</h3>
        <p class="pol__no mono">${esc(p.policyNo)}</p>
      </div>
      <div class="pol__money">
        <b>${kes(p.cls === 'life' ? p.d.instalment : p.premium)}</b>
        <span>${p.cls === 'life' ? (FREQ[p.d.freq] || '').toLowerCase() : p.cls === 'marine' ? 'this shipment' : 'a year'} · ${kes(Math.round(((p.cls === 'life' ? p.d.instalment : p.basic) * pctFor(p)) / 100))} to you</span>
      </div>
    </header>
    <p class="pol__status chip chip--${st.tone}">${st.text}</p>
    <dl class="pol__grid">${details(p)}${p.plan ? row('Instalments', `${p.plan.paid} of ${p.plan.months} paid · ${kes(p.plan.amount)} each to ${esc(p.plan.by === 'Insurer' ? store.insurer(p.insurerId).name : p.plan.by)}${p.plan.done ? '' : ` · next ${fmtDate(p.plan.nextDue)}`}`) : ''}</dl>
    <footer class="pol__acts">
      <button class="btn btn--ink btn--sm" type="button" data-p="remind">${icon('chat', 15)} Remind</button>
      ${p.cls === 'motor' ? `<a class="btn btn--ghost btn--sm" href="#quote/${p.id}">${icon('quote', 15)} Compare quotes</a>` : ''}
      ${canRenew ? `<button class="btn btn--leaf btn--sm" type="button" data-p="renew">${icon('check', 15)} Renewed</button>` : ''}
      ${p.cls === 'life' ? `<button class="btn btn--leaf btn--sm" type="button" data-p="paid">${icon('check', 15)} Premium paid</button>` : ''}
      <button class="btn btn--ghost btn--sm" type="button" data-p="claim">${icon('claim', 15)} Claim</button>
      <span class="spacer"></span>
      <button class="icon-btn" type="button" data-p="edit" title="Edit policy" aria-label="Edit policy">${icon('edit', 17)}</button>
      <button class="icon-btn" type="button" data-p="delete" title="Delete policy" aria-label="Delete policy">${icon('trash', 17)}</button>
    </footer>
  </article>`;
}

const ACT_ICON = { message: 'chat', renewal: 'renewals', stage: 'arrow', note: 'edit', payment: 'coin' };

function fileHTML(c, hotPid) {
  const s = store.s;
  const pols = store.policiesOf(c.id).sort((a, b) => (a.cls === 'life' ? a.d.nextDue : a.end).localeCompare(b.cls === 'life' ? b.d.nextDue : b.end));
  const annual = pols.reduce((a, p) => a + (p.premium || 0), 0);
  const comm = pols.reduce((a, p) => a + Math.round(((p.cls === 'life' ? p.premium : p.basic) * pctFor(p)) / 100), 0);
  const insurers = [...new Set(pols.map((p) => store.insurer(p.insurerId).name))];
  const acts = s.activity.filter((a) => a.clientId === c.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  const age = c.dob && c.kind !== 'company' ? new Date().getFullYear() - Number(c.dob.slice(0, 4)) : null;
  return `
    <header class="file__head" data-in="0">
      <a class="file__back" href="#book">${icon('arrow', 16)} All clients</a>
      <div class="file__id">
        <span class="avatar avatar--xl ${c.kind === 'company' ? 'avatar--biz' : ''}">${esc(initials(c.name))}</span>
        <div>
          <p class="eyebrow">${c.kind === 'company' ? `Business · contact ${esc(c.contact || '—')}` : `Client${age ? ` · ${age} years` : ''}`}${c.sample ? ' · example' : ''}</p>
          <h1 class="display display--md">${esc(c.name)}</h1>
          <p class="file__contact">
            ${c.phone ? `<span>${icon('phone', 14)} ${esc(c.phone)}</span>` : ''}
            ${c.email ? `<span>${icon('mail', 14)} ${esc(c.email)}</span>` : ''}
            ${c.location ? `<span>${icon('property', 14)} ${esc(c.location)}</span>` : ''}
            ${c.kra ? `<span class="mono">PIN ${esc(c.kra)}</span>` : ''}
            ${c.dob && c.kind !== 'company' ? `<span>${icon('cake', 14)} ${fmtDate(c.dob)}</span>` : ''}
          </p>
        </div>
      </div>
      <div class="file__acts">
        <button class="btn btn--ink btn--sm" type="button" data-c="message">${icon('chat', 15)} Message</button>
        <button class="btn btn--soft btn--sm" type="button" data-c="add">${icon('plus', 15)} Add policy</button>
        <button class="icon-btn" type="button" data-c="edit" title="Edit client" aria-label="Edit client">${icon('edit', 17)}</button>
        <button class="icon-btn" type="button" data-c="delete" title="Delete client" aria-label="Delete client">${icon('trash', 17)}</button>
      </div>
    </header>

    <section class="file__stats" data-in="1">
      <div><span>Annual premium</span><b>${kes(annual)}</b></div>
      <div><span>Your commission</span><b>${kes(comm)}<small> / year</small></b></div>
      <div><span>Policies</span><b>${pols.length}<small> with ${insurers.length} ${insurers.length === 1 ? 'insurer' : 'insurers'}</small></b></div>
      <div class="file__docs"><span>Documents</span>
        <p>${[
          ['id', c.kind === 'company' ? 'Registration' : 'ID'],
          ['kra', 'KRA PIN'],
          ['logbook', 'Logbook'],
        ]
          .map(([k, l]) => `<button type="button" class="doc ${c.docs?.[k] ? 'is-on' : ''}" data-doc="${k}" aria-pressed="${!!c.docs?.[k]}">${c.docs?.[k] ? icon('check', 13) : icon('plus', 13)}${l}</button>`)
          .join('')}</p>
      </div>
    </section>

    <section class="file__pols">
      ${pols.length ? pols.map((p, i) => policyCard(p, i + 2, p.id === hotPid)).join('') : `<div class="empty"><p class="hand">No policies yet. Add the first one ✿</p></div>`}
    </section>

    ${(() => {
      const ks = (s.claims || []).filter((k) => k.clientId === c.id).sort((a, b) => b.openedAt.localeCompare(a.openedAt));
      return ks.length
        ? `<section class="card file__claims" data-in="8"><header class="card__head"><h2>Claims</h2><span class="muted">${ks.filter(claimOpen).length} open</span></header><ul class="ledger">${ks
            .map((k) => `<li data-claim="${k.id}" class="is-click"><span class="dot" style="background:${CLASSES[k.cls]?.color || '#999'}"></span><span class="ledger__main"><b>${esc(CLAIM_KINDS[k.kind]?.label || 'Claim')}${k.what ? ` · ${esc(k.what)}` : ''}</b><small>${esc(claimRef(k))} · loss on ${fmtDate(k.lossDate, { year: true })}</small></span><span class="chip chip--${k.stage === 'settled' ? 'leaf' : k.stage === 'declined' ? 'clay' : 'sun'}">${CLAIM_STAGE_LABEL[k.stage]}</span><b class="ledger__amt">${k.paid ? kes(k.paid) : k.estimate ? kes(k.estimate) : ''}</b></li>`)
            .join('')}</ul></section>`
        : '';
    })()}

    <section class="file__bottom">
      <div class="card" data-in="9">
        <header class="card__head"><h2>History</h2></header>
        <ol class="history">${
          acts.length
            ? acts.map((a) => `<li>${icon(ACT_ICON[a.type] || 'doc', 15)}<span><b>${esc(a.text)}</b><small>${fmtDate(a.at, { year: true })} · ${rel(-daysSince(a.at))}</small></span></li>`).join('')
            : '<li class="muted">Nothing logged yet. Messages, renewals and notes will show here.</li>'
        }</ol>
      </div>
      <div class="card" data-in="10">
        <header class="card__head"><h2>Notes</h2><span class="muted save-state"></span></header>
        <textarea class="notes" rows="6" placeholder="Anything worth remembering: their kids' names, the best time to call, the claim last year…">${esc(c.notes || '')}</textarea>
      </div>
    </section>`;
}

export function renderBook(root, param = '', { quiet = false } = {}) {
  const s = store.s;
  const [cid, pid] = param.split('/');
  const sel = cid ? store.client(cid) : null;

  const clients = s.clients
    .filter((c) => {
      if (filter === 'people' && c.kind === 'company') return false;
      if (filter === 'business' && c.kind !== 'company') return false;
      if (CLASSES[filter] && !store.policiesOf(c.id).some((p) => p.cls === filter)) return false;
      if (q) {
        const hay = `${c.name} ${c.contact || ''} ${c.phone} ${store.policiesOf(c.id).map((p) => `${p.policyNo} ${p.d?.reg || ''}`).join(' ')}`.toLowerCase().replace(/\s+/g, '');
        if (!hay.includes(q.toLowerCase().replace(/\s+/g, ''))) return false;
      }
      return true;
    })
    .sort((a, b) => (nextDate(a) || '9999').localeCompare(nextDate(b) || '9999'));

  root.innerHTML = `
  <div class="book ${sel ? 'has-file' : ''}">
    <aside class="book__list">
      <header class="book__head" data-in="0">
        <div class="book__top"><h1 class="display display--sm">Clients <em>${s.clients.length}</em></h1><button type="button" class="btn btn--soft btn--sm" data-c="import">${icon('upload', 15)} Import</button></div>
        <label class="book__search">${icon('search', 16)}<input type="search" placeholder="Filter by name, plate, policy…" value="${esc(q)}" /></label>
        <div class="chips">
          ${[
            ['all', 'All'],
            ['people', 'People'],
            ['business', 'Businesses'],
            ...Object.entries(CLASSES).map(([k, v]) => [k, v.label]),
          ]
            .map(([k, l]) => `<button type="button" class="chipbtn ${filter === k ? 'is-on' : ''}" data-f="${k}">${l}</button>`)
            .join('')}
        </div>
      </header>
      <ul class="clients">
        ${
          clients
            .map((c, i) => {
              const pols = store.policiesOf(c.id);
              const nd = nextDate(c);
              const n = nd ? daysUntil(nd) : null;
              return `<li data-in="${Math.min(i + 1, 14)}"><a href="#book/${c.id}" class="${sel?.id === c.id ? 'is-on' : ''}">
              <span class="avatar ${c.kind === 'company' ? 'avatar--biz' : ''}">${esc(initials(c.name))}</span>
              <span class="clients__main"><b>${esc(c.name)}</b><small>${[...new Set(pols.map((p) => p.cls))].map((k) => `<i style="background:${CLASSES[k].color}" title="${CLASSES[k].label}"></i>`).join('')} ${pols.length} ${pols.length === 1 ? 'policy' : 'policies'}</small></span>
              ${n !== null ? `<span class="chip chip--${n < 0 ? 'clay' : n <= 14 ? 'sun' : 'muted'}">${n < 0 ? `${-n}d late` : n === 0 ? 'today' : `${n}d`}</span>` : ''}
            </a></li>`;
            })
            .join('') || '<li class="muted pad">No clients match.</li>'
        }
      </ul>
    </aside>
    <section class="file">${
      sel
        ? fileHTML(sel, pid)
        : `<div class="file__empty" data-in="1"><p class="hand">Pick a client to open their file.</p><p class="muted">Every policy, every insurer, every message: one place.</p><button class="btn btn--ink" type="button" data-c="new">${icon('plus', 16)} Add a client</button></div>`
    }</section>
  </div>`;

  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));

  if (pid && !quiet) {
    const el = $(`#pol-${pid}`, root);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
  }

  const search = $('.book__search input', root);
  search.oninput = () => {
    q = search.value;
    const pos = search.selectionStart;
    renderBook(root, param, { quiet: true });
    const again = $('.book__search input', root);
    again.focus();
    again.setSelectionRange(pos, pos);
  };

  const notes = $('.notes', root);
  if (notes && sel) {
    let t;
    notes.oninput = () => {
      $('.save-state', root).textContent = 'saving…';
      clearTimeout(t);
      t = setTimeout(() => {
        store.client(sel.id).notes = notes.value;
        store.save(false);
        $('.save-state', root).textContent = 'saved';
      }, 500);
    };
  }

  root.onclick = async (e) => {
    const f = e.target.closest('[data-f]');
    if (f) {
      filter = f.dataset.f;
      return renderBook(root, param, { quiet: true });
    }
    const ck = e.target.closest('[data-claim]');
    if (ck) return openClaim(ck.dataset.claim);
    const doc = e.target.closest('[data-doc]');
    if (doc && sel) {
      const c = store.client(sel.id);
      c.docs = { ...c.docs, [doc.dataset.doc]: !c.docs?.[doc.dataset.doc] };
      store.save();
      return;
    }
    const cb = e.target.closest('[data-c]');
    if (cb) {
      const a = cb.dataset.c;
      if (a === 'new') return clientForm(null, (c) => (location.hash = `#book/${c.id}`));
      if (a === 'import') return openImport();
      if (!sel) return;
      if (a === 'message') return openComposer({ clientId: sel.id, kind: 'general' });
      if (a === 'add') return policyForm({ clientId: sel.id }, (p) => (location.hash = `#book/${sel.id}/${p.id}`));
      if (a === 'edit') return clientForm(sel);
      if (a === 'delete') {
        const n = store.policiesOf(sel.id).length;
        const ok = await confirmBox({ title: `Delete <em>${esc(sel.name)}</em>?`, text: `This removes the client and their ${n} ${n === 1 ? 'policy' : 'policies'} from your book. You can undo right after.`, ok: 'Delete client', danger: true });
        if (!ok) return;
        const undo = deleteClient(sel.id);
        location.hash = '#book';
        toast('Client deleted', { undo });
      }
      return;
    }
    const pb = e.target.closest('[data-p]');
    if (pb) {
      const p = store.policy(pb.closest('[data-pid]').dataset.pid);
      const a = pb.dataset.p;
      if (a === 'remind') return openComposer({ clientId: p.clientId, policyId: p.id, kind: remindKind(p) });
      if (a === 'renew') {
        const r = renew(p.id);
        if (r) toast(`Renewed · ${kes(r.amount)} commission booked${p.cls === 'motor' ? '. Next: the certificate' : ''}`, { undo: r.undo, tone: 'leaf' });
        return;
      }
      if (a === 'paid') {
        const undo = lifePaid(p.id);
        return toast('Premium recorded · next one scheduled', { undo, tone: 'leaf' });
      }
      if (a === 'claim') return newClaim({ policyId: p.id });
      if (a === 'edit') return policyForm({ policy: p });
      if (a === 'delete') {
        const ok = await confirmBox({ title: 'Delete this <em>policy</em>?', text: `${esc(describe(p))} (${esc(p.policyNo)}) will be removed from the book.`, ok: 'Delete policy', danger: true });
        if (!ok) return;
        const undo = deletePolicy(p.id);
        toast('Policy deleted', { undo });
      }
    }
  };
}
