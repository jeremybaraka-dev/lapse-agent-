// CARE: the quieter jobs that still cost clients and licences when they slip.
// The agent's own licence and training, and life policies that are about to pay out
// or would pay the wrong person.

import { todayISO, today, daysUntil, fmtDate, rel, kes, firstName } from './domain.js';

// training hours (CPD) logged this calendar year
export const cpdHours = (agent, year = today().getFullYear()) => (agent.cpd || []).filter((x) => String(x.date).startsWith(String(year))).reduce((a, x) => a + (Number(x.hours) || 0), 0);

export function careTasks(s) {
  const out = [];
  const a = s.settings.agent;
  const yr = today().getFullYear();

  // the IRA licence renews every year
  if (a.licenceExpiry) {
    const d = daysUntil(a.licenceExpiry);
    if (d <= 45)
      out.push({
        key: `lic:${a.licenceExpiry}`, type: 'licence', priority: d <= 10 ? 0 : 1, due: d,
        title: d < 0 ? 'Your IRA agent licence has expired' : 'Renew your IRA agent licence',
        sub: `${a.ira ? `${a.ira} · ` : ''}${d < 0 ? `expired ${fmtDate(a.licenceExpiry)}` : `expires ${fmtDate(a.licenceExpiry, { year: true })} (${rel(d)})`} · you can't place business on an expired licence`,
        primary: { label: 'Open your setup', act: 'goto', to: 'settings' },
        secondary: { label: 'Renewed', act: 'licenceRenewed' },
      });
  }
  // professional indemnity cover (coming in under the new rules)
  if (a.piExpiry) {
    const d = daysUntil(a.piExpiry);
    if (d <= 30)
      out.push({
        key: `pi:${a.piExpiry}`, type: 'licence', priority: d <= 7 ? 0 : 1, due: d,
        title: 'Renew your professional indemnity cover',
        sub: `It protects you if a client says your advice cost them · expires ${fmtDate(a.piExpiry, { year: true })} (${rel(d)})`,
        primary: { label: 'Open your setup', act: 'goto', to: 'settings' },
        secondary: { label: 'Done', act: 'done' },
      });
  }
  // CPD hours: warn from September while the year's target isn't met
  const target = Number(a.cpdTarget) || 0;
  const have = cpdHours(a, yr);
  const left = daysUntil(`${yr}-12-31`);
  if (target && have < target && left <= 120)
    out.push({
      key: `cpd:${yr}:${Math.floor(have)}`, type: 'licence', priority: left <= 30 ? 1 : 2, due: left,
      title: `${target - have} training hours to go this year`,
      sub: `${have} of ${target} CPD hours logged for ${yr} · licence renewals ask for them`,
      primary: { label: 'Log hours', act: 'goto', to: 'settings' },
      secondary: { label: 'Later', act: 'done' },
    });

  // life: maturities coming up, and plans with nobody named to receive the money
  for (const p of s.policies) {
    if (p.cls !== 'life' || p.status === 'cancelled') continue;
    const c = s.clients.find((x) => x.id === p.clientId);
    if (!c) continue;
    const ins = s.insurers.find((i) => i.id === p.insurerId)?.name || 'Insurer';
    const base = { clientId: c.id, policyId: p.id, cls: 'life', insurer: ins };
    const plan = (p.d.plan || 'life plan').toLowerCase();
    if (p.d.maturity) {
      const d = daysUntil(p.d.maturity);
      const started = (s.claims || []).some((k) => k.policyId === p.id && k.kind === 'maturity');
      if (d <= 60 && d >= -30 && !started)
        out.push({
          ...base, key: `mature:${p.id}:${p.d.maturity}`, type: 'maturity', priority: d <= 21 ? 0 : 1, due: d,
          title: `${firstName(c.name)}'s ${plan} pays out ${rel(d)}`,
          sub: `${kes(p.sumInsured)} matures on ${fmtDate(p.d.maturity, { year: true })} · start the payout papers now so the money lands on the day`,
          primary: { label: 'Start the payout', act: 'newClaim', extra: { kind: 'maturity' } },
          secondary: { label: 'Tell them', act: 'message', kind: 'maturity' },
        });
    }
    if (!String(p.d.beneficiary || '').trim())
      out.push({
        ...base, key: `benef:${p.id}`, type: 'maturity', priority: 2, due: 30,
        title: `Nobody is named to receive ${firstName(c.name)}'s ${plan}`,
        sub: `${ins} · without a beneficiary the family needs letters of administration before anything is paid`,
        primary: { label: 'Ask who', act: 'message', kind: 'beneficiary' },
        secondary: { label: 'Open file', act: 'open' },
      });
  }
  return out;
}

export const nextLicenceDate = (iso) => {
  const y = Number(String(iso || todayISO()).slice(0, 4)) || today().getFullYear();
  return `${Math.max(y + 1, today().getFullYear())}-12-31`;
};
