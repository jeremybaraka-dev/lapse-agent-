// The helper's brain: turns the book into "what needs you today".
// Tasks are derived fresh on every render; only done/snoozed marks are stored,
// keyed per policy period so a new renewal cycle brings the task back.

import { claimTasks } from './claims.js';
import { moneyTasks } from './money.js';
import { leadTasks } from './leads.js';
import { careTasks } from './care.js';
import { CLASSES, COVER_SHORT, daysUntil, daysSince, monthsSince, fmtDate, rel, addDays, addMonths, todayISO, kes, firstName, describe, parseISO, today, FREQ_MONTHS } from './domain.js';

// "Grace's cover", but "Kijani Cabs' cover"
const own = (n) => (/s$/i.test(n) ? `${n}'` : `${n}'s`);

export const TASK_TYPES = {
  lapsed: { label: 'Lapsed', tone: 'clay' },
  premium: { label: 'Premium overdue', tone: 'clay' },
  revival: { label: 'Life lapsed', tone: 'clay' },
  certificate: { label: 'Certificate', tone: 'clay' },
  renewal: { label: 'Renewal', tone: 'sun' },
  valuation: { label: 'Valuation', tone: 'sky' },
  payroll: { label: 'Payroll', tone: 'teal' },
  commission: { label: 'Commission', tone: 'jac' },
  premiumSoon: { label: 'Premium due', tone: 'leaf' },
  birthday: { label: 'Birthday', tone: 'rose' },
  docs: { label: 'Documents', tone: 'muted' },
  claim: { label: 'Claim', tone: 'clay' },
  payment: { label: 'Money in', tone: 'leaf' },
  instalment: { label: 'Instalment', tone: 'sun' },
  lead: { label: 'Lead', tone: 'sky' },
  licence: { label: 'Your licence', tone: 'jac' },
  maturity: { label: 'Life', tone: 'rose' },
};

export function lifeState(p, graceDays) {
  const dd = daysUntil(p.d.nextDue);
  const graceEnd = addDays(p.d.nextDue, graceDays);
  if (p.status === 'lapsed' || dd < -graceDays) return { state: 'lapsed', dd, graceEnd };
  if (dd < 0) return { state: 'grace', dd, graceEnd, left: daysUntil(graceEnd) };
  if (dd <= 7) return { state: 'soon', dd, graceEnd };
  return { state: 'ok', dd, graceEnd };
}

// where a general policy sits in its cycle
export function cycle(p, settings) {
  if (p.cls === 'life') return { phase: 'life' };
  const d = daysUntil(p.end);
  // cargo cover is for one shipment: it ends on delivery and never renews
  if (p.cls === 'marine') return { phase: 'transit', d };
  if (p.status === 'cancelled') return { phase: 'cancelled', d };
  if (d < 0) return { phase: 'lapsed', d };
  if (d <= settings.window) return { phase: 'due', d };
  return { phase: 'ok', d };
}

const recentlyRenewed = (p, days = 30) => p.lastRenewedAt && daysSince(p.lastRenewedAt) <= days;

export function buildTasks(s, { includeDone = false } = {}) {
  const T = todayISO();
  const out = [];
  const set = s.settings;
  const client = (id) => s.clients.find((c) => c.id === id);
  const insurer = (id) => s.insurers.find((i) => i.id === id) || { name: 'Insurer', commission: {} };

  const push = (t) => {
    const mark = s.taskState[t.key];
    const doneToday = mark?.done === T;
    if (mark?.done && !includeDone && !(doneToday && t.keepDone)) return;
    if (mark?.snooze && mark.snooze > T) return;
    out.push({ ...t, done: !!mark?.done, doneToday });
  };

  for (const p of s.policies) {
    const c = client(p.clientId);
    if (!c) continue;
    const ins = insurer(p.insurerId);
    const who = c.name;
    const cls = CLASSES[p.cls]?.label || 'Policy';

    if (p.cls === 'life') {
      if (p.status === 'cancelled') continue;
      const L = lifeState(p, set.graceDays);
      const plan = p.d.plan || 'life policy';
      const base = { clientId: c.id, policyId: p.id, cls: p.cls, insurer: ins.name };
      if (L.state === 'grace') {
        push({
          ...base, key: `premium:${p.id}:${p.d.nextDue}`, type: 'premium', priority: 0, due: L.left,
          title: `${own(who)} ${plan.toLowerCase()} premium is overdue`,
          sub: `${kes(p.d.instalment)} was due ${fmtDate(p.d.nextDue)} · grace ends ${fmtDate(L.graceEnd)} (${rel(L.left)})`,
          primary: { label: 'Send reminder', act: 'message', kind: 'lifeOverdue' },
          secondary: { label: 'Mark paid', act: 'lifePaid' },
        });
      } else if (L.state === 'lapsed') {
        push({
          ...base, key: `revival:${p.id}:${p.d.nextDue}`, type: 'revival', priority: 0, due: -1,
          title: `${own(who)} ${plan.toLowerCase()} has lapsed`,
          sub: `${ins.name} · unpaid since ${fmtDate(p.d.nextDue)} · talk revival before the client gives up on it`,
          primary: { label: 'Talk revival', act: 'message', kind: 'lifeRevival' },
          secondary: { label: 'Mark paid', act: 'lifePaid' },
        });
      } else if (L.state === 'soon') {
        push({
          ...base, key: `psoon:${p.id}:${p.d.nextDue}`, type: 'premiumSoon', priority: 2, due: L.dd,
          title: `${firstName(who)}'s premium is due ${rel(L.dd)}`,
          sub: `${ins.name} ${plan.toLowerCase()} · ${kes(p.d.instalment)} on ${fmtDate(p.d.nextDue)}`,
          primary: { label: 'Gentle nudge', act: 'message', kind: 'lifeSoon' },
          secondary: { label: 'Mark paid', act: 'lifePaid' },
        });
      }
      continue;
    }

    if (p.status === 'cancelled' || p.cls === 'marine') continue;
    const d = daysUntil(p.end);
    const base = { clientId: c.id, policyId: p.id, cls: p.cls, insurer: ins.name };
    const what = p.cls === 'motor' ? `${p.d.reg} · ${COVER_SHORT[p.d.cover]}` : describe(p);

    // certificate after a motor renewal
    if (p.cls === 'motor' && recentlyRenewed(p) && !p.d.certIssued) {
      push({
        ...base, key: `cert:${p.id}:${p.end}`, type: 'certificate', priority: 0, due: 0,
        title: `Issue the digital certificate for ${p.d.reg}`,
        sub: `${who} renewed ${rel(-daysSince(p.lastRenewedAt))} with ${ins.name}. The car isn't legally covered on the road until the certificate is out.`,
        primary: { label: 'Mark issued', act: 'certificate' },
        secondary: { label: 'Open file', act: 'open' },
      });
    }

    if (d < 0 && d >= -60 && p.status !== 'lapsed-lost') {
      push({
        ...base, key: `lapsed:${p.id}:${p.end}`, type: 'lapsed', priority: 0, due: d,
        title: `${own(who)} ${cls.toLowerCase()} cover lapsed ${rel(d)}`,
        sub: `${ins.name} · ${what} · they may be driving or trading uninsured right now`,
        primary: { label: 'Reach out', act: 'message', kind: 'lapsed' },
        secondary: { label: 'Mark renewed', act: 'renew' },
      });
      continue;
    }
    if (d < 0) continue;

    // give the client a couple of days to answer before nudging again
    const lastMsg = s.activity.filter((a) => a.policyId === p.id && a.type === 'message').map((a) => a.at).sort().pop();
    const waited = lastMsg ? daysSince(lastMsg) : null;
    const waiting = ['contacted', 'quoted'].includes(p.stage) && waited !== null && waited < 3 && d > set.closeBy;

    if (d <= set.window && p.stage !== 'paid' && !waiting) {
      const urgent = d <= set.closeBy;
      const byStage = {
        upcoming: { t: `Start ${own(who)} renewal`, a: { label: 'Draft reminder', act: 'message', kind: 'renewal' } },
        contacted: { t: `Follow up with ${who}`, a: { label: 'Send follow-up', act: 'message', kind: 'followup' } },
        quoted: { t: `Get ${firstName(who)}'s go-ahead on the quote`, a: { label: 'Nudge on quote', act: 'message', kind: 'quoteNudge' } },
        confirmed: { t: `Collect payment from ${who}`, a: { label: 'Send payment details', act: 'message', kind: 'payment' } },
      }[p.stage] || { t: `Renew ${who}`, a: { label: 'Draft reminder', act: 'message', kind: 'renewal' } };
      push({
        ...base, key: `renew:${p.id}:${p.end}:${p.stage}`, type: 'renewal', priority: urgent ? 0 : d <= 30 ? 1 : 2, due: d,
        title: byStage.t,
        sub: `${ins.name} ${cls.toLowerCase()} · ${what} · expires ${fmtDate(p.end)} (${rel(d)})${waited !== null && p.stage !== 'upcoming' ? ` · last message ${rel(-waited)}` : ''}${urgent ? ` · inside your ${set.closeBy}-day close-by line` : ''}`,
        primary: byStage.a,
        secondary: { label: 'Next stage', act: 'advance' },
      });
    }

    // valuation before a comprehensive motor renewal
    if (p.cls === 'motor' && p.d.cover === 'comprehensive' && p.d.valuedOn && d <= set.window && daysSince(p.d.valuedOn) >= 330) {
      const m = monthsSince(p.d.valuedOn);
      push({
        ...base, key: `val:${p.id}:${p.end}`, type: 'valuation', priority: d <= set.closeBy ? 0 : 1, due: d,
        title: `Book a valuation for ${p.d.reg}`,
        sub: `${p.d.make} ${p.d.model} · last valued ${fmtDate(p.d.valuedOn, { year: true })} (${m} months ago) · ${ins.name} renews ${rel(d)}`,
        primary: { label: 'Ask client for a day', act: 'message', kind: 'valuation' },
        secondary: { label: 'Mark valued', act: 'valued' },
      });
    }

    // WIBA renews on the declared payroll
    if (p.cls === 'wiba' && d <= 45 && p.stage === 'upcoming') {
      push({
        ...base, key: `payroll:${p.id}:${p.end}`, type: 'payroll', priority: 1, due: d,
        title: `Ask ${who} for this year's payroll`,
        sub: `WIBA with ${ins.name} renews on declared earnings · ${p.d.employees} staff, ${kes(p.d.payroll, { compact: true })} last year`,
        primary: { label: 'Request payroll', act: 'message', kind: 'payroll' },
        secondary: { label: 'Got it', act: 'done' },
      });
    }

    // missing documents ahead of a renewal
    if (d <= set.window && c.docs) {
      const missing = [];
      if (!c.docs.kra) missing.push('KRA PIN');
      if (!c.docs.id) missing.push(c.kind === 'company' ? 'certificate of incorporation' : 'ID copy');
      if (p.cls === 'motor' && !c.docs.logbook) missing.push('logbook copy');
      if (missing.length) {
        push({
          ...base, key: `docs:${c.id}:${p.end}`, type: 'docs', priority: 2, due: d,
          title: `Collect ${missing.join(' and ')} from ${firstName(who)}`,
          sub: `Needed for the ${ins.name} ${cls.toLowerCase()} renewal on ${fmtDate(p.end)}`,
          primary: { label: 'Ask for documents', act: 'message', kind: 'docs', extra: { missing } },
          secondary: { label: 'Received', act: 'docs', extra: { missing } },
        });
      }
    }
  }

  // commission owed, grouped per insurer
  const owed = {};
  for (const l of s.ledger) {
    if (l.receivedAt) continue;
    const age = daysSince(l.earnedAt);
    if (age < set.chaseDays) continue;
    (owed[l.insurerId] ??= { total: 0, n: 0, oldest: 0 });
    owed[l.insurerId].total += l.amount;
    owed[l.insurerId].n += 1;
    owed[l.insurerId].oldest = Math.max(owed[l.insurerId].oldest, age);
  }
  for (const [insId, o] of Object.entries(owed)) {
    push({
      key: `comm:${insId}:${todayISO().slice(0, 7)}`, type: 'commission', priority: 1, due: -o.oldest, insurerId: insId,
      title: `Chase ${insurer(insId).name} for ${kes(o.total)} in commission`,
      sub: `${o.n} ${o.n === 1 ? 'policy' : 'policies'} unpaid · the oldest has waited ${o.oldest} days`,
      primary: { label: 'Open commission', act: 'goto', to: 'commission' },
      secondary: { label: 'Done', act: 'done' },
    });
  }

  // birthdays this week: the small things that keep clients loyal
  for (const c of s.clients) {
    if (!c.dob || c.kind === 'company') continue;
    const t = today();
    const b = parseISO(c.dob);
    let next = new Date(t.getFullYear(), b.getMonth(), b.getDate());
    if (next < t) next = new Date(t.getFullYear() + 1, b.getMonth(), b.getDate());
    const n = Math.round((next - t) / 86400000);
    if (n <= 7) {
      push({
        key: `bday:${c.id}:${next.getFullYear()}`, type: 'birthday', priority: 2, due: n, clientId: c.id,
        title: n === 0 ? `It's ${firstName(c.name)}'s birthday today` : `${firstName(c.name)}'s birthday is ${rel(n)}`,
        sub: `${next.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · a short message goes a long way at renewal time`,
        primary: { label: 'Send wishes', act: 'message', kind: 'birthday' },
        secondary: { label: 'Done', act: 'done' },
      });
    }
  }

  // claims, money in, leads, the agent's own licence, life payouts
  [...claimTasks(s), ...moneyTasks(s), ...leadTasks(s), ...careTasks(s)].forEach(push);

  return out.sort((a, b) => a.priority - b.priority || a.due - b.due);
}

// advance a life policy's next due date by one instalment
export const nextLifeDue = (p) => addMonths(p.d.nextDue, FREQ_MONTHS[p.d.freq] || 1);
