// CLAIMS: the moment a client finds out whether their agent was worth it.
// One checklist per kind of loss, so nothing is missing when the insurer asks,
// and the deadlines the law sets (a work injury must reach the labour office within 7 days) can't slip.

import { store } from './store.js';
import { todayISO, addDays, daysUntil, daysSince, fmtDate, rel, kes, uid, firstName, CLASSES } from './domain.js';

export const CLAIM_STAGES = [
  { id: 'open', label: 'Gathering documents' },
  { id: 'lodged', label: 'With the insurer' },
  { id: 'assess', label: 'Assessor / review' },
  { id: 'offer', label: 'Offer or approval' },
  { id: 'settled', label: 'Paid' },
];
export const CLAIM_STAGE_LABEL = { ...Object.fromEntries(CLAIM_STAGES.map((s) => [s.id, s.label])), declined: 'Declined' };

// what each kind of claim needs, in the order the insurer usually asks for it
export const CLAIM_KINDS = {
  accident: {
    label: 'Accident damage', cls: ['motor'],
    docs: ['Claim form, signed', 'Police abstract', "Driver's licence copy", 'Photos of the damage', 'Repair estimate from a garage', 'Logbook copy', 'ID and KRA PIN'],
    tip: 'Report to the police and the insurer straight away. The insurer sends an assessor before any repair starts.',
  },
  theft: {
    label: 'Vehicle stolen', cls: ['motor'],
    docs: ['Police abstract', 'Claim form, signed', 'Original logbook', 'All sets of keys', 'Tracking company report', 'ID and KRA PIN'],
    tip: 'Theft claims usually wait for the police investigation. Keep the client updated every week.',
  },
  glass: { label: 'Windscreen', cls: ['motor'], docs: ['Claim form', 'Photo of the damage', "Glass fitter's invoice"], tip: 'Most comprehensive covers pay windscreens without touching the no-claim discount.' },
  thirdparty: {
    label: 'Third party claim', cls: ['motor'],
    docs: ['Claim form, signed', 'Police abstract', "Third party's demand letter", "Driver's licence copy", 'Photos of the scene'],
    tip: 'Tell the client not to admit liability or promise to pay. Pass every letter from the other side to the insurer.',
  },
  hospital: {
    label: 'Hospital admission', cls: ['medical'],
    docs: ['Pre-authorisation request from the hospital', 'Member card or ID', "Doctor's report", 'Final invoice and discharge summary'],
    tip: 'The hospital asks the insurer for pre-authorisation before admission. Chase it the same day: the family is waiting at the desk.',
  },
  refund: { label: 'Medical refund', cls: ['medical'], docs: ['Claim form', 'Original receipts', "Doctor's prescription or report", 'Bank details'], tip: 'Refunds are paid at the insurer’s rates, not always the full receipt. Say so up front.' },
  injury: {
    label: 'Work injury', cls: ['wiba'],
    docs: ['DOSH 1 notice to the labour office', 'Claim form', 'Medical report', 'Treatment receipts', "Employee's ID copy", "Employee's earnings record"],
    tip: 'The employer must notify the labour office (DOSH) within 7 days, or within 24 hours if the injury was fatal.',
  },
  death: {
    label: 'Death claim', cls: ['life', 'wiba', 'other'],
    docs: ['Death notification', 'Original death certificate', 'Burial permit', 'Original policy document', "Claimant's statement", "Beneficiary's ID and KRA PIN", 'Bank details (EFT form)'],
    tip: 'Be gentle and quick. If no beneficiary was named, the insurer will ask for letters of administration.',
  },
  maturity: {
    label: 'Maturity payout', cls: ['life'],
    docs: ['Discharge voucher, signed', 'Original policy document', 'ID copy', 'KRA PIN', 'Bank details (EFT form)'],
    tip: 'Start a month before the maturity date, so the money lands on the day. Good moment to talk about the next plan.',
  },
  burglary: {
    label: 'Burglary or theft', cls: ['property'],
    docs: ['Police abstract with OB number', 'Claim form', 'List of items and values', 'Receipts or proof of ownership', 'Photos of the point of entry'],
    tip: 'If the sum insured is below the real value, the insurer pays only in proportion. Check it before the client is surprised.',
  },
  fire: { label: 'Fire', cls: ['property'], docs: ['Fire brigade report', 'Claim form', 'Photos of the damage', 'List of damaged items and values'], tip: 'Ask the client to keep damaged stock until the assessor has seen it.' },
  cargo: { label: 'Cargo loss or damage', cls: ['marine'], docs: ['Claim form', 'Bill of lading or airway bill', 'Commercial invoice', 'Survey report', 'Port or carrier letter noting the damage'], tip: 'Damage must be noted with the carrier at delivery, or the claim gets much harder.' },
  travel: { label: 'Travel claim', cls: ['travel'], docs: ['Claim form', 'Passport and boarding pass', 'Medical report or airline letter', 'Receipts'], tip: 'For emergencies abroad the client calls the assistance number on the card first.' },
  other: { label: 'Other loss', cls: ['motor', 'medical', 'life', 'property', 'wiba', 'travel', 'marine', 'other'], docs: ['Claim form', 'Police abstract (if anything was stolen)', 'Photos', 'Invoices or estimates'], tip: '' },
};

export const kindsFor = (cls) => Object.entries(CLAIM_KINDS).filter(([, k]) => k.cls.includes(cls)).map(([id, k]) => ({ id, ...k }));

const snapshot = () => structuredClone(store.s);
const restore = (snap) => {
  store.s = snap;
  store.save();
};

export const claimRef = (c) => c.claimNo || `CL-${c.id.slice(-4).toUpperCase()}`;
export const docsOf = (c) => CLAIM_KINDS[c.kind]?.docs || CLAIM_KINDS.other.docs;
export const missingDocs = (c) => docsOf(c).filter((d) => !c.docs?.[d]);
export const isOpen = (c) => !['settled', 'declined'].includes(c.stage);

// the work-injury deadline: 7 days, or 24 hours when someone died
export function doshDue(c) {
  if (c.kind !== 'injury' || c.docs?.[CLAIM_KINDS.injury.docs[0]]) return null;
  return addDays(c.lossDate, c.fatal ? 1 : 7);
}

export function startClaim({ clientId, policyId, kind, lossDate, what = '', estimate = 0, fatal = false }) {
  const p = store.policy(policyId);
  const c = {
    id: uid('k'), clientId, policyId, cls: p?.cls || 'other', insurerId: p?.insurerId || null, kind,
    lossDate: lossDate || todayISO(), openedAt: todayISO(), updatedAt: todayISO(), stage: 'open',
    claimNo: '', what, estimate: Number(estimate) || 0, paid: 0, fatal: !!fatal, docs: {}, notes: '',
  };
  store.s.claims.push(c);
  store.log({ clientId, policyId, type: 'claim', text: `Claim opened · ${CLAIM_KINDS[kind].label}${what ? ` · ${what}` : ''}` });
  store.save();
  return c;
}

export function updateClaim(id, patch, note) {
  const c = store.s.claims.find((x) => x.id === id);
  if (!c) return null;
  const snap = snapshot();
  Object.assign(c, patch, { updatedAt: todayISO() });
  if (note) store.log({ clientId: c.clientId, policyId: c.policyId, type: 'claim', text: note });
  store.save();
  return () => restore(snap);
}

export function toggleDoc(id, doc) {
  const c = store.s.claims.find((x) => x.id === id);
  if (!c) return;
  c.docs = { ...c.docs, [doc]: !c.docs?.[doc] };
  c.updatedAt = todayISO();
  store.save();
}

export function setClaimStage(id, stage) {
  const c = store.s.claims.find((x) => x.id === id);
  if (!c || c.stage === stage) return null;
  return updateClaim(id, { stage, ...(stage === 'lodged' && !c.lodgedAt ? { lodgedAt: todayISO() } : {}), ...(['settled', 'declined'].includes(stage) ? { closedAt: todayISO() } : {}) }, `Claim → ${CLAIM_STAGE_LABEL[stage]}`);
}

// what the agent should do about each claim, today
export function claimTasks(s) {
  const out = [];
  const name = (id) => s.clients.find((c) => c.id === id)?.name || 'Client';
  // people by first name; a business by its contact, or its full name
  const call = (id) => {
    const k = s.clients.find((c) => c.id === id);
    return !k ? 'the client' : k.kind === 'company' ? k.contact || k.name : firstName(k.name);
  };
  const ins = (id) => s.insurers.find((i) => i.id === id)?.name || 'the insurer';
  for (const c of s.claims || []) {
    if (!isOpen(c)) continue;
    const who = name(c.clientId);
    const K = CLAIM_KINDS[c.kind] || CLAIM_KINDS.other;
    const base = { clientId: c.clientId, policyId: c.policyId, cls: c.cls, insurer: ins(c.insurerId), claimId: c.id };
    const miss = missingDocs(c);

    // the law's clock first
    const due = doshDue(c);
    if (due) {
      const d = daysUntil(due);
      out.push({
        ...base, key: `dosh:${c.id}`, type: 'claim', priority: 0, due: d,
        title: `File the DOSH 1 notice for ${who}'s ${c.fatal ? 'fatal ' : ''}work injury`,
        sub: `The labour office needs it within ${c.fatal ? '24 hours' : '7 days'} of the accident on ${fmtDate(c.lossDate)} · ${d < 0 ? `${-d} days late` : `due ${rel(d)}`}${c.what ? ` · ${c.what}` : ''}`,
        primary: { label: 'Open claim', act: 'claim' },
        secondary: { label: 'Filed', act: 'claimDoc', extra: { doc: K.docs[0] } },
      });
    }

    if (c.stage === 'open') {
      if (!miss.length) {
        out.push({
          ...base, key: `lodge:${c.id}`, type: 'claim', priority: 0, due: 0,
          title: `Lodge ${who}'s ${K.label.toLowerCase()} claim with ${ins(c.insurerId)}`,
          sub: `Every document is in · opened ${rel(-daysSince(c.openedAt))}`,
          primary: { label: 'Open claim', act: 'claim' },
          secondary: { label: 'Lodged', act: 'claimStage', extra: { stage: 'lodged' } },
        });
      } else {
        const ask = miss.filter((d) => d !== K.docs[0] || c.kind !== 'injury');
        if (ask.length)
          out.push({
            ...base, key: `cdocs:${c.id}:${ask.length}`, type: 'claim', priority: daysSince(c.openedAt) >= 3 ? 0 : 1, due: 0,
            title: `Collect ${ask.slice(0, 2).map((d) => d.replace(/, signed$/, '').toLowerCase()).join(' and ')}${ask.length > 2 ? ` (+${ask.length - 2} more)` : ''} from ${call(c.clientId)}`,
            sub: `${K.label} claim · ${docsOf(c).length - miss.length} of ${docsOf(c).length} documents in`,
            primary: { label: 'Ask for them', act: 'message', kind: 'claimDocs', extra: { missing: ask } },
            secondary: { label: 'Open claim', act: 'claim' },
          });
      }
    }

    // with the insurer: chase if nothing has moved in ten days
    if (['lodged', 'assess'].includes(c.stage)) {
      const quiet = daysSince(c.chasedAt || c.updatedAt);
      if (quiet >= 10)
        out.push({
          ...base, key: `chase:${c.id}:${c.chasedAt || c.updatedAt}`, type: 'claim', priority: 1, due: 10 - quiet,
          title: `Chase ${ins(c.insurerId)} on ${who}'s claim`,
          sub: `${claimRef(c)} · ${K.label.toLowerCase()} · nothing new for ${quiet} days · open ${daysSince(c.openedAt)} days in all`,
          primary: { label: 'Open claim', act: 'claim' },
          secondary: { label: 'Chased today', act: 'claimChased' },
        });
    }

    if (c.stage === 'offer')
      out.push({
        ...base, key: `coffer:${c.id}`, type: 'claim', priority: 1, due: 0,
        title: `Take ${call(c.clientId)} through the insurer's offer`,
        sub: `${claimRef(c)} · ${c.paid ? kes(c.paid) : 'amount not entered'} · they sign the discharge voucher once they agree`,
        primary: { label: 'Tell them', act: 'message', kind: 'claimOffer' },
        secondary: { label: 'Paid', act: 'claimStage', extra: { stage: 'settled' } },
      });
  }
  return out;
}

export const claimStats = (s) => {
  const open = (s.claims || []).filter(isOpen);
  return {
    open: open.length,
    value: open.reduce((a, c) => a + (c.estimate || 0), 0),
    avgDays: open.length ? Math.round(open.reduce((a, c) => a + daysSince(c.openedAt), 0) / open.length) : 0,
    paidYear: (s.claims || []).filter((c) => c.stage === 'settled' && daysSince(c.closedAt || c.updatedAt) <= 365).reduce((a, c) => a + (c.paid || 0), 0),
  };
};

export const claimColor = (c) => CLASSES[c.cls]?.color || '#8b8b86';
