// The example book: a Nairobi agent placing business with several insurers,
// across motor, medical, life, WIBA, property and travel. Dates are relative to
// today so the desk always looks alive. Every rate here is a SAMPLE.

import { todayISO, addDays, addYears, addMonths, uid } from './domain.js';

const YEAR = new Date().getFullYear();
import { motorQuote, DEFAULT_LEVIES } from './calc.js';

const motorTable = (p, c, psv, taxi, moto) => ({
  private: { rate: p[0], min: p[1], tpo: p[2] },
  commercial: { rate: c[0], min: c[1], tpo: c[2] },
  psv: { rate: psv[0], min: psv[1], tpo: psv[2] },
  taxi: { rate: taxi[0], min: taxi[1], tpo: taxi[2] },
  moto: { rate: moto[0], min: moto[1], tpo: moto[2] },
});
const COMM = { motor: 10, medical: 10, life: 20, property: 20, wiba: 20, travel: 20, marine: 15, other: 15 };

export function sampleInsurers() {
  const ins = (id, name, code, classes, motor, tpft, addons, lag, active = true) => ({
    id, name, code, classes, active, watch: false, note: '',
    motor, tpft, addons, commission: { ...COMM }, lagDays: lag,
  });
  const add = (ex, pvt, lou) => ({ excess: { rate: 0.25, min: ex }, pvt: { rate: 0.25, min: pvt }, lossOfUse: { flat: lou } });
  return [
    ins('britam', 'Britam', 'BRT', ['motor', 'medical', 'life', 'property', 'travel', 'marine', 'other'],
      motorTable([4.0, 37500, 7500], [4.5, 40000, 10000], [6.5, 50000, 15000], [5.5, 40000, 12000], [6.0, 8000, 3500]),
      { rate: 2.5, min: 20000 }, add(5000, 2500, 3000), 35),
    ins('cic', 'CIC General', 'CIC', ['motor', 'medical', 'property', 'wiba', 'marine', 'other'],
      motorTable([4.5, 37500, 7500], [5.0, 40000, 10000], [6.0, 50000, 15000], [5.5, 40000, 12000], [6.0, 8000, 3500]),
      { rate: 2.75, min: 20000 }, add(5000, 2500, 3500), 80),
    ins('jubilee', 'Jubilee Allianz', 'JUB', ['motor', 'property', 'marine', 'other'],
      motorTable([4.25, 35000, 7500], [4.75, 40000, 10000], [6.5, 50000, 15000], [5.25, 38000, 12000], [6.5, 9000, 3500]),
      { rate: 2.5, min: 18000 }, add(2500, 2500, 3000), 30),
    ins('apa', 'APA', 'APA', ['motor', 'medical', 'wiba', 'other'],
      motorTable([3.75, 30000, 7500], [4.5, 38000, 10000], [6.0, 48000, 14000], [5.0, 36000, 11000], [5.5, 7500, 3000]),
      { rate: 2.25, min: 18000 }, add(3000, 2500, 3000), 40),
    ins('icea', 'ICEA LION', 'ICE', ['motor', 'life', 'property', 'marine', 'other'],
      motorTable([4.0, 40000, 7500], [4.5, 42000, 10000], [6.5, 52000, 15000], [5.5, 42000, 12000], [6.0, 9000, 3500]),
      { rate: 2.5, min: 20000 }, add(5000, 2500, 3000), 100),
    ins('oldmutual', 'Old Mutual', 'OML', ['motor', 'medical', 'life', 'property'],
      motorTable([4.5, 35000, 7500], [5.0, 40000, 10000], [7.0, 55000, 16000], [5.75, 40000, 12000], [6.5, 9000, 3800]),
      { rate: 2.75, min: 20000 }, add(4000, 2500, 3500), 30),
    ins('madison', 'Madison', 'MAD', ['motor', 'life'],
      motorTable([4.25, 33000, 7500], [4.75, 38000, 10000], [6.5, 50000, 15000], [5.5, 38000, 12000], [6.0, 8500, 3500]),
      { rate: 2.5, min: 18000 }, add(3500, 2500, 3000), 45),
    ins('sanlam', 'Sanlam Allianz', 'SAN', ['motor', 'life'],
      motorTable([4.25, 35000, 7500], [4.75, 40000, 10000], [6.5, 50000, 15000], [5.5, 40000, 12000], [6.0, 8500, 3500]),
      { rate: 2.5, min: 20000 }, add(3000, 2500, 3000), 40),
    ins('aar', 'AAR', 'AAR', ['medical'],
      motorTable([4, 35000, 7500], [4.5, 40000, 10000], [6.5, 50000, 15000], [5.5, 40000, 12000], [6, 8000, 3500]),
      { rate: 2.5, min: 20000 }, add(3000, 2500, 3000), 30),
    ins('jhealth', 'Jubilee Health', 'JHL', ['medical'],
      motorTable([4, 35000, 7500], [4.5, 40000, 10000], [6.5, 50000, 15000], [5.5, 40000, 12000], [6, 8000, 3500]),
      { rate: 2.5, min: 20000 }, add(3000, 2500, 3000), 30),
    ins('ga', 'GA Insurance', 'GAI', ['motor', 'property', 'other'],
      motorTable([4.0, 35000, 7500], [4.5, 40000, 10000], [6.5, 50000, 15000], [5.5, 40000, 12000], [6.0, 8000, 3500]),
      { rate: 2.5, min: 18000 }, add(2500, 2500, 3000), 40, false),
    ins('heritage', 'Heritage', 'HER', ['motor', 'property', 'other'],
      motorTable([4.25, 35000, 7500], [4.75, 40000, 10000], [6.5, 50000, 15000], [5.5, 40000, 12000], [6.0, 8000, 3500]),
      { rate: 2.5, min: 18000 }, add(3000, 2500, 3000), 40, false),
  ];
}

export const DEFAULT_SETTINGS = {
  agent: {
    name: 'Amani', agency: 'Nuru Insurance Agency', phone: '0700 000 000', email: 'amani@example.com', ira: 'IRA/AG/000000',
    // the licence renews every year; training hours (CPD) are logged against the year
    licenceExpiry: `${YEAR}-12-31`, piExpiry: '', cpdTarget: 30,
    cpd: [
      { date: `${YEAR}-03-12`, topic: 'Treating customers fairly', hours: 6 },
      { date: `${YEAR}-07-20`, topic: 'Anti-money laundering', hours: 8 },
    ],
  },
  lang: 'en',
  window: 60, // days before expiry a renewal enters the pipeline
  closeBy: 14, // aim to finish renewals this many days before expiry
  graceDays: 30, // life premium grace period
  chaseDays: 45, // chase commission older than this
  levies: { ...DEFAULT_LEVIES },
  payInfo: "pay to the insurer's paybill and use your policy number as the account number",
  payInfoSw: 'lipa kwa paybill ya kampuni ya bima na utumie nambari ya sera kama nambari ya akaunti',
};

export function sampleState() {
  const T = todayISO();
  const at = (n) => addDays(T, n);
  const insurers = sampleInsurers();
  const byIns = Object.fromEntries(insurers.map((i) => [i.id, i]));
  const clients = [];
  const policies = [];
  const ledger = [];
  const activity = [];
  let seq = 4100;

  const dobIn = (days, year) => {
    const d = at(days);
    return `${year}${d.slice(4)}`;
  };
  const client = (o) => {
    const c = {
      id: uid('c'), kind: 'person', phone: '', email: '', kra: '', idNo: '', dob: '', location: '', contact: '', notes: '',
      docs: { id: true, kra: true, logbook: true }, sample: true, createdAt: at(-700), ...o,
    };
    clients.push(c);
    return c;
  };
  const policyNo = (ins, cls) => `${byIns[ins].code}/${{ motor: 'MV', medical: 'MD', life: 'LF', property: 'PR', wiba: 'WB', travel: 'TR', marine: 'MC', other: 'GN' }[cls]}/${new Date().getFullYear()}/${String(seq++).padStart(5, '0')}`;

  const pol = (c, ins, cls, o) => {
    const p = {
      id: uid('p'), clientId: c.id, insurerId: ins, cls, policyNo: policyNo(ins, cls),
      start: o.end ? addYears(o.end, -1) : o.start || at(-300), end: o.end || null,
      premium: o.premium || 0, basic: o.basic || o.premium || 0, sumInsured: o.sumInsured || 0,
      commissionPct: null, stage: o.stage || 'upcoming', status: 'active', lastRenewedAt: o.lastRenewedAt || null,
      notes: o.notes || '', d: o.d || {},
    };
    if (cls === 'motor') {
      const q = motorQuote({
        insurer: byIns[ins], use: p.d.use, cover: p.d.cover, value: p.d.value, year: p.d.year,
        addOns: { excess: p.d.addOns?.includes('excess'), pvt: p.d.addOns?.includes('pvt'), lossOfUse: p.d.addOns?.includes('lou') },
      });
      p.premium = q.total;
      p.basic = q.subtotal;
      p.sumInsured = p.d.cover === 'tpo' ? 0 : p.d.value;
    }
    if (o.start) p.start = o.start;
    policies.push(p);
    return p;
  };
  const motor = (c, ins, o, extra = {}) =>
    pol(c, ins, 'motor', {
      ...extra,
      d: { use: 'private', cover: 'comprehensive', addOns: ['excess', 'pvt'], certIssued: true, certNo: 'C' + (8800000 + seq), ...o },
    });
  const log = (c, p, daysAgo, type, text, channel) => activity.push({ id: uid('a'), at: at(-daysAgo), clientId: c.id, policyId: p?.id || null, type, text, channel });

  /* ---------- people ---------- */
  const wanjiru = client({ name: 'Grace Mumo', phone: '0700 000 101', email: 'grace.mumo@example.com', location: 'Kileleshwa, Nairobi', dob: dobIn(2, 1988), kra: 'A000101101K', idNo: '24xxxx01' });
  const wM = motor(wanjiru, 'britam', { make: 'Toyota', model: 'Fielder', year: 2017, reg: 'KDA 314P', value: 1350000, valuedOn: at(-395) }, { end: at(5), stage: 'contacted' });
  pol(wanjiru, 'aar', 'medical', { end: at(140), premium: 86500, sumInsured: 1000000, d: { plan: 'Family Medical', inpatient: 1000000, outpatient: 100000, maternity: 0, dental: 15000, optical: 15000, members: [{ rel: 'Principal', name: 'Grace Mumo' }, { rel: 'Spouse', name: 'Peter Mumo' }, { rel: 'Child', name: 'Zawadi Mumo' }] } });
  log(wanjiru, wM, 9, 'message', 'Renewal reminder sent', 'whatsapp');

  const brian = client({ name: 'Brian Otieno', phone: '0700 000 102', email: 'brian.otieno@example.com', location: 'Milimani, Kisumu', dob: '1991-07-19', kra: 'A000101102B' });
  pol(brian, 'oldmutual', 'life', { start: at(-700), premium: 60000, sumInsured: 1200000, d: { plan: 'Education plan', freq: 'monthly', instalment: 5000, nextDue: at(-27), beneficiary: 'Imani Otieno (daughter)' } });
  motor(brian, 'apa', { make: 'Toyota', model: 'Probox', year: 2009, reg: 'KBZ 778J', value: 420000, cover: 'tpo', addOns: [] }, { end: at(40) });

  const achieng = client({ name: 'Achieng Odhiambo', phone: '0700 000 103', email: 'achieng.o@example.com', location: 'Westlands, Nairobi', dob: '1985-03-02', kra: 'A000101103C' });
  const aM = motor(achieng, 'cic', { make: 'Mazda', model: 'CX-5', year: 2019, reg: 'KDJ 221B', value: 2900000, valuedOn: at(-352), addOns: ['excess', 'pvt', 'lou'] }, { end: at(12), stage: 'quoted' });
  pol(achieng, 'jhealth', 'medical', { end: at(200), premium: 42000, sumInsured: 500000, d: { plan: 'Individual Medical', inpatient: 500000, outpatient: 50000, members: [{ rel: 'Principal', name: 'Achieng Odhiambo' }] } });
  log(achieng, aM, 4, 'message', 'Quote sent: CIC comprehensive', 'whatsapp');

  const mwangi = client({ name: 'Kijani Cabs', kind: 'company', contact: 'Daniel', phone: '0700 000 104', email: 'bookings@kijani-cabs.example.com', location: 'Thika', kra: 'P051101104D' });
  const mM = motor(mwangi, 'icea', { make: 'Toyota', model: 'Axio', year: 2016, reg: 'KCT 905D', value: 1250000, valuedOn: at(-300), use: 'taxi' }, { end: at(-4), stage: 'contacted' });
  pol(mwangi, 'icea', 'life', { start: at(-65), premium: 18000, sumInsured: 3000000, d: { plan: 'Term life', freq: 'annual', instalment: 18000, nextDue: at(300), beneficiary: 'Kijani Cabs (key person)' } });
  pol(mwangi, 'icea', 'property', { end: at(300), premium: 21500, sumInsured: 4800000, d: { kind: 'Fire & perils', location: 'Thika garage', buildings: 4000000, contents: 800000 } });
  log(mwangi, mM, 20, 'message', 'Renewal reminder sent', 'sms');
  log(mwangi, mM, 10, 'message', 'Follow-up sent', 'whatsapp');

  const fatuma = client({ name: 'Fatuma Hassan', phone: '0700 000 105', email: 'fatuma.h@example.com', location: 'Nyali, Mombasa', dob: '1983-09-14', kra: 'A000101105E' });
  pol(fatuma, 'jubilee', 'property', { end: at(21), premium: 24800, sumInsured: 7700000, d: { kind: 'Domestic package', location: 'Nyali', buildings: 6500000, contents: 1200000 } });
  const fMed = pol(fatuma, 'aar', 'medical', { end: at(75), premium: 112000, sumInsured: 2000000, d: { plan: 'Family Medical', inpatient: 2000000, outpatient: 150000, maternity: 0, members: [{ rel: 'Principal', name: 'Fatuma Hassan' }, { rel: 'Child', name: 'Amina Hassan' }, { rel: 'Child', name: 'Yusuf Hassan' }] } });
  motor(fatuma, 'britam', { make: 'Toyota', model: 'Rush', year: 2020, reg: 'KDF 602S', value: 2350000, valuedOn: at(-26) }, { end: at(340) });

  const kiprono = client({ name: 'Kiprono Langat', phone: '0700 000 106', location: 'Eldoret', dob: '1996-05-30', docs: { id: true, kra: true, logbook: false } });
  motor(kiprono, 'apa', { use: 'moto', make: 'Bajaj', model: 'Boxer 150', year: 2022, reg: 'KMFA 552K', value: 135000, cover: 'tpo', addOns: [] }, { end: at(9) });

  const njeri = client({ name: 'Njeri Mwangi', phone: '0700 000 107', email: 'njeri.mwangi@example.com', location: 'Karen, Nairobi', dob: '1990-02-08', kra: 'A000101107G' });
  const nM = motor(njeri, 'oldmutual', { make: 'Toyota', model: 'Harrier', year: 2018, reg: 'KDB 660T', value: 3200000, valuedOn: at(-20), certIssued: false, certNo: '' }, { start: at(-3), end: at(362), lastRenewedAt: at(-3) });
  log(njeri, nM, 3, 'renewal', 'Renewed with Old Mutual', null);

  const mutua = client({ name: 'Mutua Musyoka', phone: '0700 000 108', email: 'mutua.m@example.com', location: 'Machakos', dob: dobIn(5, 1982), kra: 'A000101108H' });
  pol(mutua, 'britam', 'travel', { end: at(30), premium: 6800, d: { destination: 'Dubai', from: at(34), to: at(45) } });
  pol(mutua, 'sanlam', 'life', { start: at(-420), premium: 42000, sumInsured: 2500000, d: { plan: 'Whole life', freq: 'monthly', instalment: 3500, nextDue: at(6), beneficiary: '' } });

  const aisha = client({ name: 'Aisha Abdi', phone: '0700 000 109', email: 'aisha.abdi@example.com', location: 'South C, Nairobi', dob: '1987-12-29', kra: 'A000101109J' });
  const aMed = pol(aisha, 'britam', 'medical', { end: at(33), premium: 95000, sumInsured: 1500000, d: { plan: 'Family Medical', inpatient: 1500000, outpatient: 120000, maternity: 100000, members: [{ rel: 'Principal', name: 'Aisha Abdi' }, { rel: 'Spouse', name: 'Omar Abdi' }] } });
  motor(aisha, 'jubilee', { make: 'Nissan', model: 'Note', year: 2014, reg: 'KCM 120Q', value: 650000, cover: 'tpft', addOns: [] }, { end: at(58) });

  const barasa = client({ name: 'Barasa Simiyu', phone: '0700 000 110', email: 'barasa.s@example.com', location: 'Bungoma', dob: '1975-08-03', kra: 'A000101110K' });
  const bM = motor(barasa, 'madison', { use: 'commercial', make: 'Isuzu', model: 'NPR', year: 2020, reg: 'KDE 418H', value: 3600000, valuedOn: at(-200) }, { end: at(26), stage: 'contacted' });
  pol(barasa, 'cic', 'medical', { end: at(310), premium: 46000, sumInsured: 500000, d: { plan: 'Individual Medical', inpatient: 500000, outpatient: 60000, members: [{ rel: 'Principal', name: 'Barasa Simiyu' }] } });
  log(barasa, bM, 6, 'message', 'Renewal reminder sent', 'whatsapp');

  const chebet = client({ name: 'Chebet Koech', phone: '0700 000 111', email: 'chebet.k@example.com', location: 'Kericho', dob: '1993-04-11', kra: 'A000101111L' });
  pol(chebet, 'britam', 'life', { start: at(-260), premium: 14400, sumInsured: 200000, d: { plan: 'Last expense', freq: 'monthly', instalment: 1200, nextDue: at(12), beneficiary: 'Kipchirchir Koech' } });
  motor(chebet, 'britam', { make: 'Volkswagen', model: 'Polo', year: 2015, reg: 'KCQ 333L', value: 780000, valuedOn: at(-190) }, { end: at(160) });
  pol(chebet, 'cic', 'property', { end: at(315), premium: 12600, sumInsured: 2400000, d: { kind: 'Domestic package', location: 'Kericho', buildings: 2000000, contents: 400000 } });

  const kamau = client({ name: 'Kamau Kariuki', phone: '0700 000 112', email: 'kamau.kariuki@example.com', location: 'Runda, Nairobi', dob: '1970-06-21', kra: 'A000101112M' });
  const kM = motor(kamau, 'britam', { make: 'Toyota', model: 'Land Cruiser Prado', year: 2021, reg: 'KDH 007K', value: 6800000, valuedOn: at(-340), addOns: ['excess', 'pvt', 'lou'] }, { end: at(47) });

  const akinyi = client({ name: 'Akinyi Atieno', phone: '0700 000 113', email: 'akinyi.a@example.com', location: 'Kisumu', dob: '1998-10-17', kra: 'A000101113N' });
  const akMed = pol(akinyi, 'cic', 'medical', { end: at(18), premium: 38000, sumInsured: 500000, stage: 'contacted', d: { plan: 'Individual Medical', inpatient: 500000, outpatient: 50000, members: [{ rel: 'Principal', name: 'Akinyi Atieno' }] } });
  motor(akinyi, 'cic', { make: 'Toyota', model: 'Vitz', year: 2015, reg: 'KCR 219W', value: 720000, valuedOn: at(-74) }, { end: at(291) });
  log(akinyi, akMed, 8, 'message', 'Renewal reminder sent', 'email');

  const hassan = client({ name: 'Hassan Omar', phone: '0700 000 114', location: 'Eastleigh, Nairobi', dob: '1989-01-05', kra: 'A000101114P' });
  const hM = motor(hassan, 'apa', { use: 'taxi', make: 'Toyota', model: 'Axio', year: 2016, reg: 'KCY 551E', value: 1050000, valuedOn: at(-40) }, { end: at(3), stage: 'confirmed' });
  log(hassan, hM, 6, 'message', 'Quote sent: APA comprehensive (taxi)', 'whatsapp');
  log(hassan, hM, 2, 'note', 'Client said yes. Paying on Friday.', null);

  /* ---------- businesses ---------- */
  const baraka = client({ name: 'Baraka Hardware Ltd', kind: 'company', contact: 'James Mwaura', phone: '0700 000 201', email: 'accounts@baraka-hardware.example.com', location: 'Ruiru', kra: 'P000201201A' });
  const bW = pol(baraka, 'cic', 'wiba', { end: at(35), premium: 50400, d: { employees: 14, payroll: 8400000, rate: 0.6 } });
  pol(baraka, 'icea', 'property', { end: at(90), premium: 45000, sumInsured: 15000000, d: { kind: 'Fire & perils', location: 'Ruiru', buildings: 9000000, contents: 6000000 } });
  motor(baraka, 'cic', { use: 'commercial', make: 'Toyota', model: 'Hilux', year: 2019, reg: 'KCZ 870A', value: 2700000, valuedOn: at(-310) }, { end: at(64) });

  const tumaini = client({ name: 'Tumaini Shuttle Sacco', kind: 'company', contact: 'Peter Kibet', phone: '0700 000 202', email: 'ops@tumaini-sacco.example.com', location: 'Nakuru', kra: 'P000201202B' });
  const t1 = motor(tumaini, 'madison', { use: 'psv', make: 'Toyota', model: 'Hiace', year: 2018, reg: 'KDA 902M', value: 3100000, valuedOn: at(-330) }, { end: at(15), stage: 'quoted' });
  motor(tumaini, 'madison', { use: 'psv', make: 'Nissan', model: 'Caravan', year: 2017, reg: 'KCU 455S', value: 2600000, valuedOn: at(-330) }, { end: at(15), stage: 'quoted' });
  motor(tumaini, 'apa', { use: 'psv', make: 'Isuzu', model: 'NQR bus', year: 2019, reg: 'KDC 118B', value: 5400000, valuedOn: at(-345) }, { end: at(15), stage: 'quoted' });
  log(tumaini, t1, 3, 'message', 'Fleet quote sent (3 vehicles)', 'email');

  const mwangaza = client({ name: 'Mwangaza Academy', kind: 'company', contact: 'Rose Wairimu', phone: '0700 000 203', email: 'bursar@mwangaza.example.com', location: 'Kiambu', kra: 'P000201203C' });
  motor(mwangaza, 'britam', { use: 'commercial', make: 'Isuzu', model: 'FRR school bus', year: 2016, reg: 'KCH 600G', value: 4200000, valuedOn: at(-320) }, { end: at(52) });
  pol(mwangaza, 'apa', 'wiba', { end: at(120), premium: 97200, d: { employees: 38, payroll: 21600000, rate: 0.45 } });
  pol(mwangaza, 'jubilee', 'property', { end: at(210), premium: 96000, sumInsured: 48000000, d: { kind: 'Fire & perils', location: 'Kiambu campus', buildings: 42000000, contents: 6000000 } });
  pol(mwangaza, 'aar', 'medical', { end: at(80), premium: 1140000, sumInsured: 500000, d: { plan: 'Staff Medical', inpatient: 500000, outpatient: 50000, members: Array.from({ length: 38 }, (_, i) => ({ rel: i ? 'Staff' : 'Principal', name: '' })) } });

  const savanna = client({ name: 'Savanna Bistro', kind: 'company', contact: 'Lucy Achieng', phone: '0700 000 204', email: 'hello@savanna-bistro.example.com', location: 'Westlands, Nairobi', kra: 'P000201204D' });
  pol(savanna, 'oldmutual', 'property', { end: at(7), premium: 32000, sumInsured: 5500000, d: { kind: 'Burglary & fire', location: 'Westlands', buildings: 0, contents: 5500000 } });
  const sW = pol(savanna, 'cic', 'wiba', { end: at(7), premium: 27700, stage: 'contacted', d: { employees: 11, payroll: 4620000, rate: 0.6 } });
  log(savanna, sW, 5, 'message', 'Payroll declaration requested', 'email');

  const jamii = client({ name: 'Jamii Pharmacy', kind: 'company', contact: 'Ahmed Noor', phone: '0700 000 205', email: 'admin@jamii-pharmacy.example.com', location: 'Kitengela', kra: 'P000201205E' });
  pol(jamii, 'jhealth', 'medical', { end: at(45), premium: 315000, sumInsured: 500000, d: { plan: 'Staff Medical', inpatient: 500000, outpatient: 40000, members: Array.from({ length: 9 }, (_, i) => ({ rel: i ? 'Staff' : 'Principal', name: '' })) } });
  pol(jamii, 'britam', 'other', { end: at(100), premium: 18500, sumInsured: 5000000, d: { kind: 'Public liability' } });

  const upande = client({ name: 'Upande Logistics', kind: 'company', contact: 'Kevin Otieno', phone: '0700 000 206', email: 'fleet@upande.example.com', location: 'Mombasa Road, Nairobi', kra: 'P000201206F' });
  motor(upande, 'icea', { use: 'commercial', make: 'Mercedes-Benz', model: 'Actros', year: 2018, reg: 'KCX 774M', value: 9500000, valuedOn: at(-300) }, { end: at(70) });
  motor(upande, 'icea', { use: 'commercial', make: 'Isuzu', model: 'FVZ', year: 2017, reg: 'KCN 312P', value: 6200000, valuedOn: at(-125) }, { end: at(240) });
  motor(upande, 'icea', { use: 'commercial', make: 'Isuzu', model: 'FRR', year: 2020, reg: 'KDD 540J', value: 5100000, valuedOn: at(-95) }, { end: at(270) });
  pol(upande, 'icea', 'other', { end: at(70), premium: 64000, sumInsured: 12000000, d: { kind: 'Goods in transit' } });

  /* ---------- the rest of the job: claims, money in, leads ---------- */
  // a long-running endowment about to pay out
  pol(kamau, 'icea', 'life', { start: at(-3620), premium: 120000, sumInsured: 1500000, d: { plan: 'Endowment', freq: 'monthly', instalment: 10000, nextDue: at(20), maturity: at(38), beneficiary: 'Mary Kamau (wife)' } });
  // imported stock: cargo cover has to be bought from a Kenyan insurer
  pol(baraka, 'cic', 'marine', { end: at(25), premium: 11600, sumInsured: 3800000, d: { goods: 'Roofing sheets', origin: 'Guangzhou, China', mode: 'Sea', idf: 'E26-04418', arrival: at(-5) } });
  // premium paid in instalments: a bank premium-finance plan, and an insurer plan
  aMed.plan = { by: 'NCBA premium finance', months: 8, amount: 12500, nextDue: at(-2), paid: 3 };
  bM.plan = { by: 'Insurer', months: 4, amount: 45000, nextDue: at(3), paid: 1 };
  kM.stage = 'paid'; // paid early, by bank transfer (see payments)

  const allDocs = (list) => Object.fromEntries(list.map((d) => [d, true]));
  const claims = [
    {
      id: uid('k'), clientId: achieng.id, policyId: aM.id, cls: 'motor', insurerId: 'cic', kind: 'accident', lossDate: at(-6), openedAt: at(-6), updatedAt: at(-4), stage: 'open', claimNo: '',
      what: 'Rear-ended at the Westlands roundabout', estimate: 180000, paid: 0, fatal: false, notes: 'Garage: Toyota Kenya, Ngong Road.',
      docs: allDocs(['Claim form, signed', 'Police abstract', "Driver's licence copy", 'Photos of the damage']),
    },
    {
      id: uid('k'), clientId: baraka.id, policyId: bW.id, cls: 'wiba', insurerId: 'cic', kind: 'injury', lossDate: at(-4), openedAt: at(-3), updatedAt: at(-3), stage: 'open', claimNo: '',
      what: 'Storeman cut his hand on roofing sheets', estimate: 35000, paid: 0, fatal: false, notes: '', docs: allDocs(['Medical report']),
    },
    {
      id: uid('k'), clientId: fatuma.id, policyId: fMed.id, cls: 'medical', insurerId: 'aar', kind: 'refund', lossDate: at(-24), openedAt: at(-22), lodgedAt: at(-18), updatedAt: at(-15), stage: 'lodged', claimNo: 'AAR/CLM/88214',
      what: "Yusuf's outpatient visit and scan", estimate: 23400, paid: 0, fatal: false, notes: '',
      docs: allDocs(['Claim form', 'Original receipts', "Doctor's prescription or report", 'Bank details']),
    },
    {
      id: uid('k'), clientId: barasa.id, policyId: bM.id, cls: 'motor', insurerId: 'madison', kind: 'accident', lossDate: at(-41), openedAt: at(-40), lodgedAt: at(-37), updatedAt: at(-2), stage: 'offer', claimNo: 'MAD/MV/CL/2291',
      what: 'Side swipe on Thika Road, near Githurai', estimate: 260000, paid: 236500, fatal: false, notes: 'The assessor cut the bumper price. The offer is after the excess.',
      docs: allDocs(['Claim form, signed', 'Police abstract', "Driver's licence copy", 'Photos of the damage', 'Repair estimate from a garage', 'Logbook copy', 'ID and KRA PIN']),
    },
    {
      id: uid('k'), clientId: kamau.id, policyId: kM.id, cls: 'motor', insurerId: 'britam', kind: 'glass', lossDate: at(-52), openedAt: at(-52), lodgedAt: at(-51), updatedAt: at(-38), closedAt: at(-38), stage: 'settled', claimNo: 'BRT/GL/7781',
      what: 'Cracked windscreen', estimate: 38000, paid: 38000, fatal: false, notes: '', docs: allDocs(['Claim form', 'Photo of the damage', "Glass fitter's invoice"]),
    },
  ];

  const payments = [
    // the site's story: money arrives with no name on it
    { id: uid('y'), at: at(-1), amount: 12500, method: 'mpesa', ref: 'SFK3XQ7', from: '07•• ••• 552', collected: false, policyId: null, clientId: null, remittedAt: null, note: '' },
    { id: uid('y'), at: at(0), amount: 5000, method: 'mpesa', ref: 'SGB7H2KQ1M', from: 'BRIAN OTIENO · 0700000102', collected: false, policyId: null, clientId: null, remittedAt: null, note: '' },
    { id: uid('y'), at: at(-3), amount: nM.premium, method: 'mpesa', ref: 'SGA1Q8ZT4P', from: 'NJERI MWANGI · 0700000107', collected: true, policyId: nM.id, clientId: njeri.id, remittedAt: null, note: 'Sent to my own number' },
    { id: uid('y'), at: at(-12), amount: kM.premium, method: 'bank', ref: 'EFT 4471209', from: 'Kamau Kariuki', collected: false, policyId: kM.id, clientId: kamau.id, remittedAt: null, note: '' },
  ];

  const leads = [
    { id: uid('d'), name: 'Neema Bakery', kind: 'company', contact: 'Ruth', phone: '0700 000 301', interest: 'property', source: 'Referral', value: 40000, stage: 'new', next: at(0), createdAt: at(-2), note: 'Fire and burglary for the new branch in Rongai. Referred by Savanna Bistro.' },
    { id: uid('d'), name: 'Joseph Wafula', kind: 'person', phone: '0700 000 302', interest: 'marine', source: 'WhatsApp', value: 185000, stage: 'talking', next: at(-1), createdAt: at(-9), note: 'Importing a Prado from Japan, lands in Mombasa in January. Needs cargo cover, then motor.' },
    { id: uid('d'), name: 'Halima Said', kind: 'person', phone: '0700 000 303', interest: 'medical', source: 'Existing client', value: 120000, stage: 'quoted', next: at(2), createdAt: at(-12), note: 'Family of four. Wants maternity. Compared AAR and Jubilee Health.' },
    { id: uid('d'), name: 'Kevin Ouma', kind: 'person', phone: '0700 000 304', interest: 'life', source: 'Event', value: 36000, stage: 'new', next: at(6), createdAt: at(-1), note: 'Met at the chama meeting. Education plan for two children.' },
  ];

  /* ---------- commission ledger ---------- */
  // every general policy earned commission when its current period started;
  // insurers pay after their own delay (lagDays), so the recent ones are still owed.
  policies.forEach((p) => {
    const ins = byIns[p.insurerId];
    const pct = ins.commission[p.cls] ?? 10;
    if (p.cls === 'life') {
      // life: commission on each instalment paid over the last six months
      const months = FREQ_STEP[p.d.freq] || 1;
      for (let k = 1; k <= 6; k += months) {
        const due = addMonths(p.d.nextDue, -k);
        if (due > T || due < addDays(T, -190)) continue;
        const amount = Math.round((p.d.instalment * pct) / 100);
        const received = addDays(due, ins.lagDays);
        ledger.push({ id: uid('l'), policyId: p.id, insurerId: p.insurerId, clientId: p.clientId, amount, earnedAt: due, receivedAt: received <= T ? received : null });
      }
      return;
    }
    if (p.start > T || p.start < addDays(T, -365)) return;
    const amount = Math.round((p.basic * pct) / 100);
    const received = addDays(p.start, ins.lagDays);
    ledger.push({ id: uid('l'), policyId: p.id, insurerId: p.insurerId, clientId: p.clientId, amount, earnedAt: p.start, receivedAt: received <= T ? received : null });
  });

  return {
    v: 2,
    sampleRev: 4,
    createdAt: T,
    settings: structuredClone(DEFAULT_SETTINGS),
    insurers,
    clients,
    policies,
    ledger,
    activity,
    outbox: [],
    claims,
    payments,
    leads,
    taskState: {},
  };
}

const FREQ_STEP = { monthly: 1, quarterly: 3, annual: 12 };
