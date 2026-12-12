// Everything that changes the book goes through here, so the desk, the
// pipeline and the commission ledger always agree.

import { store } from './store.js';
import { todayISO, addDays, addYears, daysUntil, kes, STAGES, firstName, uid } from './domain.js';
import { nextLifeDue } from './tasks.js';
import { motorQuote } from './calc.js';

const snapshot = () => structuredClone(store.s);
const restore = (snap) => {
  store.s = snap;
  store.save();
};

export function markTask(key, how = 'done', days = 1) {
  const T = todayISO();
  store.s.taskState[key] = how === 'done' ? { done: T } : { snooze: addDays(T, days) };
  store.save();
}

export function pctFor(p) {
  const ins = store.insurer(p.insurerId);
  return p.commissionPct ?? ins.commission?.[p.cls] ?? 10;
}

// Renew a general policy: roll the period forward a year, book the commission,
// and (for motor) open the certificate step.
export function renew(policyId, { premium, basic } = {}) {
  const snap = snapshot();
  const p = store.policy(policyId);
  if (!p || p.cls === 'life') return null;
  const T = todayISO();
  const lapsed = daysUntil(p.end) < 0;
  p.start = lapsed ? T : p.end;
  p.end = addYears(p.start, 1);
  p.lastRenewedAt = T;
  p.stage = 'upcoming';
  p.status = 'active';
  if (premium) p.premium = Math.round(premium);
  if (basic) p.basic = Math.round(basic);
  if (p.cls === 'motor') {
    p.d.certIssued = false;
    p.d.certNo = '';
  }
  const amount = Math.round((p.basic * pctFor(p)) / 100);
  store.s.ledger.push({ id: uid('l'), policyId: p.id, insurerId: p.insurerId, clientId: p.clientId, amount, earnedAt: T, receivedAt: null });
  store.log({ clientId: p.clientId, policyId: p.id, type: 'renewal', text: `Renewed with ${store.insurer(p.insurerId).name} · ${kes(p.premium)}` });
  store.save();
  return { amount, undo: () => restore(snap) };
}

export function setStage(policyId, stage) {
  const p = store.policy(policyId);
  if (!p || p.stage === stage) return;
  const snap = snapshot();
  p.stage = stage;
  store.log({ clientId: p.clientId, policyId: p.id, type: 'stage', text: `Moved to “${STAGES.find((s) => s.id === stage)?.label}”` });
  store.save();
  return () => restore(snap);
}

export function advance(policyId) {
  const p = store.policy(policyId);
  const i = STAGES.findIndex((s) => s.id === p.stage);
  const next = STAGES[Math.min(STAGES.length - 1, i + 1)].id;
  return setStage(policyId, next);
}

export function markValued(policyId, value) {
  const p = store.policy(policyId);
  const snap = snapshot();
  p.d.valuedOn = todayISO();
  if (value && value !== p.d.value) {
    p.d.value = Math.round(value);
    p.sumInsured = p.d.cover === 'tpo' ? 0 : p.d.value;
    const q = requote(p);
    p.premium = q.total;
    p.basic = q.subtotal;
  }
  store.log({ clientId: p.clientId, policyId: p.id, type: 'note', text: `Valued at ${kes(p.d.value)}` });
  store.save();
  return () => restore(snap);
}

export function requote(p, over = {}) {
  return motorQuote({
    insurer: store.insurer(over.insurerId || p.insurerId),
    use: p.d.use,
    cover: over.cover || p.d.cover,
    value: over.value ?? p.d.value,
    year: p.d.year,
    addOns: { excess: p.d.addOns?.includes('excess'), pvt: p.d.addOns?.includes('pvt'), lossOfUse: p.d.addOns?.includes('lou') },
    levies: store.s.settings.levies,
  });
}

export function markCertificate(policyId, certNo) {
  const p = store.policy(policyId);
  const snap = snapshot();
  p.d.certIssued = true;
  p.d.certNo = certNo || '';
  store.log({ clientId: p.clientId, policyId: p.id, type: 'note', text: `Digital certificate issued${certNo ? ` · ${certNo}` : ''}` });
  store.save();
  return () => restore(snap);
}

export function lifePaid(policyId) {
  const p = store.policy(policyId);
  const snap = snapshot();
  const ins = store.insurer(p.insurerId);
  const amount = Math.round((p.d.instalment * pctFor(p)) / 100);
  store.s.ledger.push({ id: uid('l'), policyId: p.id, insurerId: p.insurerId, clientId: p.clientId, amount, earnedAt: todayISO(), receivedAt: null });
  const was = p.d.nextDue;
  p.d.nextDue = nextLifeDue(p);
  p.status = 'active';
  store.log({ clientId: p.clientId, policyId: p.id, type: 'payment', text: `Premium for ${was} received · ${kes(p.d.instalment)} (${ins.name})` });
  store.save();
  return () => restore(snap);
}

export function docsReceived(clientId, missing = []) {
  const c = store.client(clientId);
  const snap = snapshot();
  missing.forEach((m) => {
    if (m.includes('KRA')) c.docs.kra = true;
    if (m.includes('logbook')) c.docs.logbook = true;
    if (m.includes('ID') || m.includes('incorporation')) c.docs.id = true;
  });
  store.save();
  return () => restore(snap);
}

export function commissionReceived(ids) {
  const snap = snapshot();
  const T = todayISO();
  let total = 0;
  store.s.ledger.forEach((l) => {
    if (ids.includes(l.id) && !l.receivedAt) {
      l.receivedAt = T;
      total += l.amount;
    }
  });
  store.save();
  return { total, undo: () => restore(snap) };
}

// After a message is logged, move the renewal along where it makes sense.
const STAGE_AFTER = { renewal: 'contacted', lapsed: 'contacted', payroll: 'contacted', quote: 'quoted', quoteNudge: 'quoted' };
const ORDER = STAGES.map((s) => s.id);
export function logMessage({ client, policy, kind, channel, text, lang, taskKey }) {
  const T = todayISO();
  store.s.outbox.push({ id: uid('m'), at: new Date().toISOString(), clientId: client.id, policyId: policy?.id || null, kind, channel, lang, text });
  store.log({ clientId: client.id, policyId: policy?.id || null, type: 'message', channel, text: `${{ whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' }[channel]} · ${text.split('\n')[0].slice(0, 90)}${text.length > 90 ? '…' : ''}` });
  if (policy && STAGE_AFTER[kind] && policy.cls !== 'life') {
    const target = STAGE_AFTER[kind];
    if (ORDER.indexOf(target) > ORDER.indexOf(policy.stage)) policy.stage = target;
  }
  const stageless = ['valuation', 'lifeOverdue', 'lifeRevival', 'lifeSoon', 'docs', 'birthday', 'certificate', 'lapsed', 'payroll', 'general', 'claimDocs', 'claimOffer', 'instalmentSoon', 'instalmentLate', 'maturity', 'beneficiary', 'offerMarine'];
  if (taskKey && stageless.includes(kind)) store.s.taskState[taskKey] = { done: T };
  store.save();
  return `Logged · ${{ whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' }[channel]} to ${firstName(client.kind === 'company' ? client.contact || client.name : client.name)}`;
}

export function deletePolicy(policyId) {
  const snap = snapshot();
  store.s.policies = store.s.policies.filter((p) => p.id !== policyId);
  store.s.ledger = store.s.ledger.filter((l) => l.policyId !== policyId || l.receivedAt);
  store.save();
  return () => restore(snap);
}

export function deleteClient(clientId) {
  const snap = snapshot();
  const ids = store.policiesOf(clientId).map((p) => p.id);
  store.s.clients = store.s.clients.filter((c) => c.id !== clientId);
  store.s.policies = store.s.policies.filter((p) => p.clientId !== clientId);
  store.s.ledger = store.s.ledger.filter((l) => !ids.includes(l.policyId) || l.receivedAt);
  store.save();
  return () => restore(snap);
}
