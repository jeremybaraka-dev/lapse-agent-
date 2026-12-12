// What happens when the agent presses a button on a task card.

import { store } from './store.js';
import { openComposer } from './composer.js';
import { askValue } from './forms.js';
import { renew, advance, lifePaid, markValued, markCertificate, docsReceived, markTask } from './actions.js';
import { toast, $, reduce, esc, icon } from './ui.js';
import { kes, STAGE_LABEL, CLASSES } from './domain.js';
import { TASK_TYPES } from './tasks.js';
import { openClaim, newClaim, openPayment, openLead } from './sheets.js';
import { toggleDoc, setClaimStage, updateClaim, CLAIM_STAGE_LABEL } from './claims.js';
import { markRemitted, instalmentPaid } from './money.js';
import { leadLater } from './leads.js';
import { nextLicenceDate } from './care.js';
import { todayISO } from './domain.js';

export const dueLabel = (n) => (n < 0 ? `${-n}d late` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days`);
export const dueTone = (n) => (n < 0 ? 'clay' : n <= 7 ? 'sun' : 'muted');

const TYPE_ICON = { lapsed: 'alert', premium: 'life', revival: 'life', certificate: 'shield', renewal: 'renewals', valuation: 'car', payroll: 'wiba', commission: 'coin', premiumSoon: 'life', birthday: 'cake', docs: 'doc', claim: 'claim', payment: 'wallet', instalment: 'calendar', lead: 'lead', licence: 'shield', maturity: 'life' };

export function taskCard(t, i = 0) {
  const type = TASK_TYPES[t.type] || { label: 'Task', tone: 'muted' };
  const cls = t.cls ? CLASSES[t.cls] : null;
  return `
  <article class="task tone-${type.tone}" data-key="${esc(t.key)}" data-in="${i}">
    <button class="task__check" type="button" data-task="done" aria-label="Mark “${esc(t.title)}” done">
      <svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12"/><path d="M8.5 14.5l3.8 3.8 7.4-8"/></svg>
    </button>
    <div class="task__body">
      <p class="task__kicker"><span class="task__type">${icon(TYPE_ICON[t.type] || 'doc', 14)}${type.label}</span>${t.insurer ? `<span>${esc(t.insurer)}</span>` : ''}${cls ? `<span class="pill" style="--c:${cls.color};--t:${cls.tint}">${cls.label}</span>` : ''}</p>
      <h3 class="task__title">${esc(t.title)}</h3>
      <p class="task__sub">${esc(t.sub)}</p>
    </div>
    <div class="task__side">
      <span class="chip chip--${dueTone(t.due)}">${dueLabel(t.due)}</span>
      <div class="task__acts">
        <button class="btn btn--ink btn--sm" type="button" data-task="primary">${esc(t.primary.label)}</button>
        ${t.secondary ? `<button class="btn btn--ghost btn--sm" type="button" data-task="secondary">${esc(t.secondary.label)}</button>` : ''}
        <button class="icon-btn" type="button" data-task="snooze" title="Snooze" aria-label="Snooze">${icon('snooze', 17)}</button>
      </div>
    </div>
  </article>`;
}

// collapse a card out of the list, then run the change
export function retire(card, after) {
  if (!card || reduce) return after();
  card.classList.add('is-done');
  const h = card.offsetHeight;
  setTimeout(() => {
    const a = card.animate(
      [
        { height: `${h}px`, opacity: 1, marginBottom: getComputedStyle(card).marginBottom },
        { height: '0px', opacity: 0, marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' },
      ],
      { duration: 380, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }
    );
    a.onfinish = after;
  }, 520);
}

export async function runTask(t, which, card) {
  if (which === 'done') return retire(card, () => markTask(t.key, 'done'));
  if (which === 'snooze') return snoozeMenu(t, card);
  const a = which === 'primary' ? t.primary : t.secondary;
  if (!a) return;
  switch (a.act) {
    case 'message':
      return openComposer({ clientId: t.clientId, policyId: t.policyId, kind: a.kind, taskKey: t.key, extra: { ...a.extra, claimId: t.claimId } });
    case 'renew': {
      const r = renew(t.policyId);
      if (r) toast(`Renewed · ${kes(r.amount)} commission booked`, { undo: r.undo, tone: 'leaf' });
      return;
    }
    case 'advance': {
      const p = store.policy(t.policyId);
      const undo = advance(t.policyId);
      if (undo) toast(`Moved to “${STAGE_LABEL[store.policy(t.policyId).stage]}”`, { undo });
      else if (p.stage === 'paid') toast('Already paid. Mark it renewed from the pipeline.');
      return;
    }
    case 'lifePaid': {
      const undo = lifePaid(t.policyId);
      toast('Premium recorded · next one scheduled', { undo, tone: 'leaf' });
      return;
    }
    case 'valued': {
      const p = store.policy(t.policyId);
      const v = await askValue({ title: `New valuation for <em>${esc(p.d.reg)}</em>`, label: 'Valued at (KES)', value: p.d.value, ok: 'Save valuation', note: 'Lapse re-works the premium from your rates when the value changes.' });
      if (v === null) return;
      const undo = markValued(t.policyId, Number(String(v).replace(/[^\d]/g, '')) || p.d.value);
      toast('Valuation saved · premium updated', { undo, tone: 'leaf' });
      return;
    }
    case 'certificate': {
      const p = store.policy(t.policyId);
      const v = await askValue({ title: `Certificate for <em>${esc(p.d.reg)}</em>`, label: 'Digital certificate number (optional)', placeholder: 'e.g. C12345678', ok: 'Mark issued' });
      if (v === null) return;
      markCertificate(t.policyId, v);
      toast('Certificate marked issued', { tone: 'leaf' });
      openComposer({ clientId: t.clientId, policyId: t.policyId, kind: 'certificate' });
      return;
    }
    case 'docs': {
      const undo = docsReceived(t.clientId, a.extra?.missing || []);
      toast('Documents marked as received', { undo, tone: 'leaf' });
      return;
    }
    case 'done':
      return retire(card, () => markTask(t.key, 'done'));
    case 'goto':
      location.hash = `#${a.to}`;
      return;
    case 'claim':
      return openClaim(t.claimId);
    case 'claimDoc':
      toggleDoc(t.claimId, a.extra.doc);
      return toast(`${a.extra.doc.split(' ').slice(0, 3).join(' ')}… ticked off`, { tone: 'leaf' });
    case 'claimStage': {
      const undo = setClaimStage(t.claimId, a.extra.stage);
      if (undo) toast(`Claim → ${CLAIM_STAGE_LABEL[a.extra.stage]}`, { undo, tone: 'leaf' });
      return;
    }
    case 'claimChased': {
      const undo = updateClaim(t.claimId, { chasedAt: todayISO() }, 'Chased the insurer on the claim');
      return toast('Noted. Lapse checks again in ten days.', { undo });
    }
    case 'newClaim':
      return newClaim({ clientId: t.clientId, policyId: t.policyId, kind: a.extra?.kind });
    case 'payment':
      return openPayment(t.paymentId);
    case 'remitted': {
      const undo = markRemitted(t.paymentId);
      return toast('Passed on to the insurer', { undo, tone: 'leaf' });
    }
    case 'instalmentPaid': {
      const undo = instalmentPaid(t.policyId);
      return toast('Instalment recorded · next one scheduled', { undo, tone: 'leaf' });
    }
    case 'lead':
      return openLead(t.leadId);
    case 'leadLater': {
      const undo = leadLater(t.leadId, 3);
      return toast('Call back in 3 days', { undo });
    }
    case 'licenceRenewed': {
      const ag = store.s.settings.agent;
      ag.licenceExpiry = nextLicenceDate(ag.licenceExpiry);
      store.save();
      return toast(`Licence renewed to ${ag.licenceExpiry}`, { tone: 'leaf' });
    }
    case 'open':
      location.hash = `#book/${t.clientId}`;
      return;
  }
}

function snoozeMenu(t, card) {
  document.querySelector('.pop')?.remove();
  const btn = card.querySelector('[data-task="snooze"]');
  const pop = document.createElement('div');
  pop.className = 'pop';
  pop.innerHTML = `<p>Snooze until…</p>${[
    [1, 'Tomorrow'],
    [3, 'In 3 days'],
    [7, 'Next week'],
  ]
    .map(([n, l]) => `<button type="button" data-n="${n}">${l}</button>`)
    .join('')}`;
  document.body.append(pop);
  const r = btn.getBoundingClientRect();
  pop.style.top = `${r.bottom + window.scrollY + 6}px`;
  pop.style.left = `${Math.min(window.innerWidth - 190, r.right - 180)}px`;
  const off = (e) => {
    if (!pop.contains(e.target)) {
      pop.remove();
      document.removeEventListener('pointerdown', off, true);
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
  pop.onclick = (e) => {
    const b = e.target.closest('[data-n]');
    if (!b) return;
    pop.remove();
    document.removeEventListener('pointerdown', off, true);
    retire(card, () => {
      markTask(t.key, 'snooze', Number(b.dataset.n));
      toast(`Snoozed until ${b.textContent.toLowerCase()}`);
    });
  };
}
