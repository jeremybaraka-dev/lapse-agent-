// LEADS: the business you don't have yet. A name, a number, what they asked about,
// and the day you said you'd call back. Won leads become clients in one tap.

import { store } from './store.js';
import { todayISO, addDays, daysUntil, fmtDate, rel, kes, uid, firstName, CLASSES } from './domain.js';

export const LEAD_STAGES = [
  { id: 'new', label: 'New' },
  { id: 'talking', label: 'Talking' },
  { id: 'quoted', label: 'Quote sent' },
];
export const LEAD_SOURCES = ['Referral', 'Walk-in', 'WhatsApp', 'Facebook', 'Existing client', 'Event', 'Other'];

const snapshot = () => structuredClone(store.s);
const restore = (snap) => {
  store.s = snap;
  store.save();
};

export function saveLead(o, id) {
  const s = store.s;
  if (id) {
    Object.assign(s.leads.find((l) => l.id === id), o);
  } else s.leads.push({ id: uid('d'), createdAt: todayISO(), stage: 'new', next: addDays(todayISO(), 1), ...o });
  store.save();
}

export function leadLater(id, days = 3) {
  const l = store.s.leads.find((x) => x.id === id);
  if (!l) return null;
  const snap = snapshot();
  l.next = addDays(todayISO(), days);
  store.save();
  return () => restore(snap);
}

export function closeLead(id, how) {
  const l = store.s.leads.find((x) => x.id === id);
  if (!l) return null;
  const snap = snapshot();
  l.stage = how;
  l.closedAt = todayISO();
  store.save();
  return () => restore(snap);
}

// a won lead becomes a client (the policy form opens next)
export function convertLead(id) {
  const l = store.s.leads.find((x) => x.id === id);
  if (!l) return null;
  const c = { id: uid('c'), kind: l.kind || 'person', name: l.name, contact: l.contact || '', phone: l.phone || '', email: l.email || '', location: l.location || '', kra: '', idNo: '', dob: '', notes: l.note ? `From a lead (${l.source || 'unknown source'}): ${l.note}` : '', docs: { id: false, kra: false, logbook: false }, sample: false, createdAt: todayISO() };
  store.s.clients.push(c);
  l.stage = 'won';
  l.closedAt = todayISO();
  l.clientId = c.id;
  store.log({ clientId: c.id, type: 'note', text: `New client from a lead · ${l.source || 'lead'}` });
  store.save();
  return c;
}

export const isOpenLead = (l) => !['won', 'lost'].includes(l.stage);

export function leadTasks(s) {
  return (s.leads || [])
    .filter((l) => isOpenLead(l) && l.next && daysUntil(l.next) <= 0)
    .map((l) => {
      const d = daysUntil(l.next);
      const what = CLASSES[l.interest]?.label.toLowerCase() || 'cover';
      return {
        key: `lead:${l.id}:${l.next}`, type: 'lead', priority: d < -2 ? 0 : 1, due: d, leadId: l.id, cls: l.interest,
        title: `Call ${l.name} back about ${what} cover`,
        sub: `${l.source ? `${l.source} · ` : ''}${l.stage === 'quoted' ? 'quote sent' : l.stage === 'talking' ? 'you have spoken' : 'not contacted yet'}${l.value ? ` · about ${kes(l.value, { compact: true })} a year` : ''}${l.note ? ` · “${l.note.slice(0, 70)}${l.note.length > 70 ? '…' : ''}”` : ''}`,
        primary: { label: 'Open lead', act: 'lead' },
        secondary: { label: 'In 3 days', act: 'leadLater' },
      };
    });
}

// a ready WhatsApp line for a lead (leads aren't clients yet, so they skip the composer)
export function leadMessage(l, agent) {
  const what = CLASSES[l.interest]?.label.toLowerCase() || 'insurance';
  if (l.stage === 'quoted') return `Hi ${firstName(l.contact || l.name)}, it's ${firstName(agent.name)} from ${agent.agency}. Did you get a chance to look at the ${what} quote I sent? Happy to go through it on a call.`;
  return `Hi ${firstName(l.contact || l.name)}, it's ${firstName(agent.name)} from ${agent.agency}. You asked about ${what} cover${l.note ? ` (${l.note.slice(0, 60)})` : ''}. When is a good time to call? I'll compare a few insurers for you.`;
}

export const leadSum = (s) => (s.leads || []).filter(isOpenLead).reduce((a, l) => a + (Number(l.value) || 0), 0);
export const leadDue = (l) => (l.next ? `${daysUntil(l.next) < 0 ? 'was due' : 'call'} ${rel(daysUntil(l.next))}` : '');
export const leadDate = (l) => (l.next ? fmtDate(l.next) : '');
