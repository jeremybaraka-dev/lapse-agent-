// MONEY IN: every shilling a client sends lands somewhere. Paste the M-Pesa message,
// Lapse reads it, guesses whose it is and for which policy, and remembers to hand over
// any premium you collected yourself. Instalment plans (insurer or bank premium finance) live here too.

import { store } from './store.js';
import { todayISO, addMonths, daysUntil, daysSince, fmtDate, rel, kes, uid, firstName, describe, iso } from './domain.js';
import { renew, lifePaid } from './actions.js';

const snapshot = () => structuredClone(store.s);
const restore = (snap) => {
  store.s = snap;
  store.save();
};

export const METHODS = { mpesa: 'M-Pesa', bank: 'Bank transfer', cheque: 'Cheque', cash: 'Cash' };
const digits = (x) => String(x || '').replace(/\D/g, '');
const tail9 = (x) => digits(x).slice(-9);

// "SFK3XQ7 Confirmed. Ksh12,500.00 received from JOHN DOE 0712345678 on 4/3/26 at 10:41 AM …"
export function parseMpesa(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const code = (t.match(/\b([A-Z0-9]{8,12})\b(?=\s*Confirmed)/i) || t.match(/^([A-Z0-9]{8,12})\b/))?.[1]?.toUpperCase() || '';
  const amt = t.match(/Ksh\.?\s?([\d,]+(?:\.\d{1,2})?)/i);
  const amount = amt ? Math.round(Number(amt[1].replace(/,/g, ''))) : 0;
  const phone = t.match(/(?:\+?254|0)\s?(?:7|1)[\d\s•*x]{8,11}/i)?.[0]?.replace(/\s/g, '') || '';
  const nameM = t.match(/from\s+([A-Z][A-Z'.\- ]{2,40}?)(?:\s+(?:\+?254|0)\d|\s+on\s)/i);
  const name = nameM && !/^\d/.test(nameM[1]) ? nameM[1].trim() : '';
  const dm = t.match(/on\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i);
  let date = todayISO();
  if (dm) {
    const y = dm[3].length === 2 ? 2000 + Number(dm[3]) : Number(dm[3]);
    date = iso(new Date(y, Number(dm[2]) - 1, Number(dm[1])));
  }
  if (!amount) return null;
  return { code, amount, phone, name, date };
}

// how much a policy is expecting right now
export const expected = (p) => (p.cls === 'life' ? p.d.instalment : p.plan?.amount || p.premium);

// whose money is this, and for what? phone first, then name, then the amount
export function suggest({ phone, name, amount }) {
  const s = store.s;
  const ph = tail9(phone);
  const words = String(name || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const out = [];
  for (const p of s.policies) {
    if (p.status === 'cancelled') continue;
    const c = store.client(p.clientId);
    if (!c) continue;
    let score = 0;
    const why = [];
    if (ph && ph.length >= 6 && !ph.includes('•') && tail9(c.phone) === ph) (score += 6), why.push('same phone');
    else if (ph && tail9(c.phone).slice(-3) === ph.slice(-3) && ph.slice(-3).length === 3) (score += 1.5), why.push('number ends the same');
    const nm = c.name.toLowerCase();
    const hits = words.filter((w) => nm.includes(w)).length;
    if (hits) (score += 2 * hits), why.push('name matches');
    const want = expected(p);
    if (want && amount) {
      const r = amount / want;
      const what = p.cls === 'life' || p.plan ? 'instalment' : 'premium';
      if (Math.abs(amount - want) <= 1) (score += 4), why.push(`exactly the ${what}`);
      else if (Math.abs(r - 1) < 0.02) (score += 2.5), why.push(`close to the ${what}`);
      else if (r > 0.2 && r < 1) (score += 1), why.push('part of the premium');
    }
    const end = p.cls === 'life' ? p.d.nextDue : p.end;
    if (end && daysUntil(end) <= 60 && daysUntil(end) >= -60) (score += 1), why.push('due around now');
    if (score >= 3) out.push({ p, c, score, why });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 4);
}

export function addPayment(o) {
  const pay = { id: uid('y'), at: o.date || todayISO(), amount: Math.round(o.amount), method: o.method || 'mpesa', ref: o.code || o.ref || '', from: [o.name, o.phone].filter(Boolean).join(' · '), collected: !!o.collected, policyId: null, clientId: null, remittedAt: null, note: o.note || '' };
  store.s.payments.push(pay);
  store.save();
  return pay;
}

// tie a payment to a policy, and let the policy move: renewed, premium paid, instalment paid
export function matchPayment(payId, policyId, { roll = true } = {}) {
  const snap = snapshot();
  const pay = store.s.payments.find((x) => x.id === payId);
  const p = store.policy(policyId);
  if (!pay || !p) return null;
  pay.policyId = p.id;
  pay.clientId = p.clientId;
  let did = 'matched';
  if (roll) {
    if (p.cls === 'life' && pay.amount >= p.d.instalment * 0.98) {
      lifePaid(p.id);
      did = 'premium recorded';
    } else if (p.plan && p.plan.paid < p.plan.months && pay.amount >= p.plan.amount * 0.98) {
      instalmentPaid(p.id);
      did = 'instalment recorded';
    } else if (p.cls !== 'life' && !p.plan && daysUntil(p.end) <= 60 && pay.amount >= p.premium * 0.98) {
      renew(p.id);
      did = 'renewed';
    }
  }
  store.log({ clientId: p.clientId, policyId: p.id, type: 'payment', text: `${kes(pay.amount)} received${pay.ref ? ` · ${pay.ref}` : ''} · ${did}` });
  store.save();
  return { did, undo: () => restore(snap) };
}

export function markRemitted(payId) {
  const snap = snapshot();
  const pay = store.s.payments.find((x) => x.id === payId);
  if (!pay) return null;
  pay.remittedAt = todayISO();
  store.save();
  return () => restore(snap);
}

export function deletePayment(payId) {
  const snap = snapshot();
  store.s.payments = store.s.payments.filter((x) => x.id !== payId);
  store.save();
  return () => restore(snap);
}

/* ---------------- instalments: insurer plans and bank premium finance (IPF) ---------------- */
export function setPlan(policyId, plan) {
  const p = store.policy(policyId);
  if (!p) return;
  p.plan = plan ? { by: plan.by || 'Insurer', months: Number(plan.months) || 10, amount: Math.round(plan.amount) || Math.round(p.premium / (Number(plan.months) || 10)), nextDue: plan.nextDue || todayISO(), paid: Number(plan.paid) || 0 } : null;
  store.save();
}

export function instalmentPaid(policyId) {
  const p = store.policy(policyId);
  if (!p?.plan) return null;
  const snap = snapshot();
  p.plan.paid += 1;
  const was = p.plan.nextDue;
  p.plan.nextDue = addMonths(p.plan.nextDue, 1);
  store.log({ clientId: p.clientId, policyId: p.id, type: 'payment', text: `Instalment ${p.plan.paid} of ${p.plan.months} paid (${fmtDate(was)}) · ${kes(p.plan.amount)} to ${p.plan.by}` });
  if (p.plan.paid >= p.plan.months) p.plan.done = true;
  store.save();
  return () => restore(snap);
}

/* ---------------- what money needs doing today ---------------- */
export function moneyTasks(s) {
  const out = [];
  const name = (id) => s.clients.find((c) => c.id === id)?.name || 'Client';
  const ins = (id) => s.insurers.find((i) => i.id === id)?.name || 'the insurer';
  for (const pay of s.payments || []) {
    if (!pay.policyId) {
      out.push({
        key: `match:${pay.id}`, type: 'payment', priority: 0, due: 0, paymentId: pay.id,
        title: `Whose is the ${kes(pay.amount)} ${pay.method === 'mpesa' ? 'M-Pesa' : 'payment'}${pay.from ? ` from ${pay.from.split(' · ')[0]}` : ''}?`,
        sub: `${pay.ref ? `${pay.ref} · ` : ''}received ${fmtDate(pay.at)} · match it to a policy so the right cover moves`,
        primary: { label: 'Match it', act: 'payment' },
        secondary: null,
      });
      continue;
    }
    if (pay.collected && !pay.remittedAt) {
      const p = s.policies.find((x) => x.id === pay.policyId);
      const age = daysSince(pay.at);
      out.push({
        key: `remit:${pay.id}`, type: 'payment', priority: age >= 2 ? 0 : 1, due: -age, paymentId: pay.id, clientId: pay.clientId, policyId: pay.policyId, cls: p?.cls, insurer: p ? ins(p.insurerId) : '',
        title: `Pass ${kes(pay.amount)} on to ${p ? ins(p.insurerId) : 'the insurer'}`,
        sub: `You collected it from ${name(pay.clientId)} ${rel(-age)}${p ? ` for ${describe(p)}` : ''} · the client's money, not yours to hold`,
        primary: { label: 'Remitted', act: 'remitted' },
        secondary: { label: 'Open payments', act: 'goto', to: 'payments' },
      });
    }
  }
  for (const p of s.policies) {
    if (!p.plan || p.plan.done || p.status === 'cancelled') continue;
    const c = s.clients.find((x) => x.id === p.clientId);
    if (!c) continue;
    const d = daysUntil(p.plan.nextDue);
    const base = { clientId: c.id, policyId: p.id, cls: p.cls, insurer: ins(p.insurerId) };
    const lender = p.plan.by;
    if (d < 0)
      out.push({
        ...base, key: `inst:${p.id}:${p.plan.nextDue}`, type: 'instalment', priority: 0, due: d,
        title: `${c.name} missed an instalment to ${lender}`,
        sub: `${kes(p.plan.amount)} was due ${fmtDate(p.plan.nextDue)} (${p.plan.paid} of ${p.plan.months} paid) · if it stays unpaid, ${lender === 'Insurer' ? 'the insurer' : 'the lender'} can cancel ${describe(p)}`,
        primary: { label: 'Remind them', act: 'message', kind: 'instalmentLate' },
        secondary: { label: 'Paid', act: 'instalmentPaid' },
      });
    else if (d <= 5)
      out.push({
        ...base, key: `instsoon:${p.id}:${p.plan.nextDue}`, type: 'instalment', priority: 2, due: d,
        title: `${firstName(c.name)}'s instalment is due ${rel(d)}`,
        sub: `${kes(p.plan.amount)} to ${lender} · ${p.plan.paid} of ${p.plan.months} paid · ${describe(p)}`,
        primary: { label: 'Gentle nudge', act: 'message', kind: 'instalmentSoon' },
        secondary: { label: 'Paid', act: 'instalmentPaid' },
      });
  }
  return out;
}
