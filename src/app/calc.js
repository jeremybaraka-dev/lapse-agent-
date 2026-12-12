// Motor premium calculator, Kenyan style:
//   basic premium (rate × sum insured, never below the insurer's minimum, or a flat TPO price)
// + add-ons (excess protector, political violence & terrorism, loss of use)
// + statutory levies (training levy and Policyholders Compensation Fund, % of premium) + stamp duty.
// Every rate comes from the agent's own insurer table in Settings; the shipped numbers are samples.

const round = (n) => Math.round(n);

export const DEFAULT_LEVIES = { training: 0.2, phcf: 0.25, stamp: 40 };

export function motorQuote({ insurer, use = 'private', cover = 'comprehensive', value = 0, year, addOns = {}, levies = DEFAULT_LEVIES, commissionPct }) {
  const t = insurer.motor?.[use] || insurer.motor?.private;
  const lines = [];
  const warnings = [];
  const v = Number(value) || 0;
  const age = year ? new Date().getFullYear() - Number(year) : 0;

  let basic = 0;
  if (cover === 'tpo') {
    basic = t.tpo;
    lines.push({ key: 'basic', label: 'Third party only (flat)', amount: basic });
  } else if (cover === 'tpft') {
    const raw = (v * insurer.tpft.rate) / 100;
    basic = Math.max(raw, insurer.tpft.min);
    lines.push({
      key: 'basic',
      label: `TPFT basic · ${insurer.tpft.rate}%`,
      amount: round(basic),
      note: raw < insurer.tpft.min ? `minimum ${insurer.tpft.min.toLocaleString('en-KE')}` : '',
    });
  } else {
    const raw = (v * t.rate) / 100;
    basic = Math.max(raw, t.min);
    lines.push({
      key: 'basic',
      label: `Basic premium · ${t.rate}%`,
      amount: round(basic),
      note: raw < t.min ? `minimum ${t.min.toLocaleString('en-KE')}` : '',
    });
    if (v && v < 500000) warnings.push('Below KES 500,000 many insurers only offer third party cover.');
    if (age > 15) warnings.push(`This vehicle is ${age} years old. Many insurers decline comprehensive cover past 15 years.`);
    else if (age > 12) warnings.push(`This vehicle is ${age} years old. Expect an inspection or a loading on the rate.`);
  }
  basic = round(basic);

  let extras = 0;
  const a = insurer.addons;
  if (cover !== 'tpo') {
    if (addOns.excess) {
      const raw = (v * a.excess.rate) / 100;
      const amt = round(Math.max(raw, a.excess.min));
      extras += amt;
      lines.push({ key: 'excess', label: `Excess protector · ${a.excess.rate}%`, amount: amt, note: raw < a.excess.min ? 'minimum' : '' });
    }
    if (addOns.pvt) {
      const raw = (v * a.pvt.rate) / 100;
      const amt = round(Math.max(raw, a.pvt.min));
      extras += amt;
      lines.push({ key: 'pvt', label: `Political violence & terrorism · ${a.pvt.rate}%`, amount: amt, note: raw < a.pvt.min ? 'minimum' : '' });
    }
    if (addOns.lossOfUse) {
      extras += a.lossOfUse.flat;
      lines.push({ key: 'lou', label: 'Loss of use / courtesy car', amount: a.lossOfUse.flat });
    }
  }

  const subtotal = basic + extras;
  const training = round((subtotal * levies.training) / 100);
  const phcf = round((subtotal * levies.phcf) / 100);
  const stamp = round(levies.stamp);
  const total = subtotal + training + phcf + stamp;
  const pct = commissionPct ?? insurer.commission?.motor ?? 10;
  const commission = round((subtotal * pct) / 100);

  return {
    insurerId: insurer.id,
    lines,
    basic,
    extras,
    subtotal,
    levies: [
      { key: 'training', label: `Training levy · ${levies.training}%`, amount: training },
      { key: 'phcf', label: `PHCF · ${levies.phcf}%`, amount: phcf },
      { key: 'stamp', label: 'Stamp duty', amount: stamp },
    ],
    total,
    commission,
    commissionPct: pct,
    warnings,
  };
}

// Estimated market value after n years at ~10% a year (shown as a hint only).
export const depreciate = (value, years, rate = 0.1) => Math.round(value * Math.pow(1 - rate, Math.max(0, years)));
