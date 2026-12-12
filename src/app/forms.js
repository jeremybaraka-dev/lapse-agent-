// Add / edit clients and policies. The policy form changes shape with the
// class of business, because a boda boda, a family medical plan and a WIBA
// cover need completely different details.

import { store } from './store.js';
import { modal, esc, icon, toast, $, $$, roll } from './ui.js';
import { CLASSES, MOTOR_USES, COVERS, LIFE_PLANS, FREQ, STAGES, todayISO, addYears, addMonths, uid, kes, FREQ_MONTHS } from './domain.js';
import { requote } from './actions.js';

const val = (f, n) => f.elements[n]?.value?.trim() ?? '';
const num = (f, n) => Number(String(val(f, n)).replace(/[^\d.]/g, '')) || 0;

/* ---------------- client ---------------- */
export function clientForm(existing, onDone) {
  const c = existing || { kind: 'person', docs: { id: false, kra: false, logbook: false } };
  const m = modal({
    title: existing ? `Edit <em>${esc(c.name)}</em>` : 'New <em>client</em>',
    wide: true,
    body: `
      <form class="form" novalidate>
        <div class="seg seg--wide" role="radiogroup">
          <label class="seg__b ${c.kind !== 'company' ? 'is-on' : ''}"><input type="radio" name="kind" value="person" ${c.kind !== 'company' ? 'checked' : ''}/> ${icon('user', 15)} Person</label>
          <label class="seg__b ${c.kind === 'company' ? 'is-on' : ''}"><input type="radio" name="kind" value="company" ${c.kind === 'company' ? 'checked' : ''}/> ${icon('building', 15)} Business</label>
        </div>
        <div class="grid2">
          <label class="fld fld--full"><span>Name</span><input name="name" required value="${esc(c.name || '')}" placeholder="e.g. Grace Mumo or Baraka Hardware Ltd" /></label>
          <label class="fld" data-company><span>Contact person</span><input name="contact" value="${esc(c.contact || '')}" /></label>
          <label class="fld"><span>Phone</span><input name="phone" inputmode="tel" value="${esc(c.phone || '')}" placeholder="0712 345 678" /></label>
          <label class="fld"><span>Email</span><input name="email" type="email" value="${esc(c.email || '')}" /></label>
          <label class="fld"><span>Location</span><input name="location" value="${esc(c.location || '')}" placeholder="Estate, town" /></label>
          <label class="fld"><span>KRA PIN</span><input name="kra" value="${esc(c.kra || '')}" placeholder="A000000000X" /></label>
          <label class="fld" data-person><span>ID number</span><input name="idNo" value="${esc(c.idNo || '')}" /></label>
          <label class="fld" data-person><span>Date of birth</span><input name="dob" type="date" value="${esc(c.dob || '')}" /></label>
        </div>
        <fieldset class="checks"><legend>Documents on file</legend>
          <label class="chk"><input type="checkbox" name="d_id" ${c.docs?.id ? 'checked' : ''}/> <span>ID / registration</span></label>
          <label class="chk"><input type="checkbox" name="d_kra" ${c.docs?.kra ? 'checked' : ''}/> <span>KRA PIN</span></label>
          <label class="chk"><input type="checkbox" name="d_log" ${c.docs?.logbook ? 'checked' : ''}/> <span>Logbook copy</span></label>
        </fieldset>
        <p class="form__err" role="alert"></p>
        <div class="dlg__foot"><button type="button" class="btn btn--ghost" data-cancel>Cancel</button><button class="btn btn--ink" type="submit">${roll(existing ? 'Save client' : 'Add client')}</button></div>
      </form>`,
  });
  const f = $('form', m.el);
  const syncKind = () => {
    const company = f.elements.kind.value === 'company';
    $$('[data-company]', f).forEach((el) => (el.hidden = !company));
    $$('[data-person]', f).forEach((el) => (el.hidden = company));
    $$('.seg__b', f).forEach((b) => b.classList.toggle('is-on', b.querySelector('input').checked));
  };
  f.addEventListener('change', syncKind);
  syncKind();
  $('[data-cancel]', f).onclick = m.close;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!val(f, 'name')) {
      $('.form__err', f).textContent = 'Add the client’s name.';
      return;
    }
    const data = {
      kind: f.elements.kind.value,
      name: val(f, 'name'),
      contact: val(f, 'contact'),
      phone: val(f, 'phone'),
      email: val(f, 'email'),
      location: val(f, 'location'),
      kra: val(f, 'kra'),
      idNo: val(f, 'idNo'),
      dob: val(f, 'dob'),
      docs: { id: f.elements.d_id.checked, kra: f.elements.d_kra.checked, logbook: f.elements.d_log.checked },
    };
    let target;
    if (existing) {
      target = store.client(existing.id);
      if (data.phone !== target.phone || data.email !== target.email) target.sample = false;
      Object.assign(target, data);
    } else {
      target = { id: uid('c'), notes: '', createdAt: todayISO(), sample: false, ...data };
      store.s.clients.push(target);
    }
    store.save();
    m.close();
    toast(existing ? 'Client saved' : `${data.name} added to your book`, { tone: 'leaf' });
    onDone?.(target);
  });
}

/* ---------------- policy ---------------- */
const classFields = (p) => {
  const d = p.d || {};
  return {
    motor: `
      <div class="grid3">
        <label class="fld"><span>Registration</span><input name="reg" value="${esc(d.reg || '')}" placeholder="KDA 123A" /></label>
        <label class="fld"><span>Make</span><input name="make" value="${esc(d.make || '')}" placeholder="Toyota" /></label>
        <label class="fld"><span>Model</span><input name="model" value="${esc(d.model || '')}" placeholder="Fielder" /></label>
        <label class="fld"><span>Year of manufacture</span><input name="year" type="number" min="1980" max="2030" value="${esc(d.year || '')}" /></label>
        <label class="fld"><span>Use</span><select name="use">${Object.entries(MOTOR_USES).map(([k, v]) => `<option value="${k}" ${d.use === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="fld"><span>Cover</span><select name="cover">${Object.entries(COVERS).map(([k, v]) => `<option value="${k}" ${d.cover === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="fld"><span>Value / sum insured (KES)</span><input name="value" inputmode="numeric" value="${esc(d.value || '')}" /></label>
        <label class="fld"><span>Last valuation</span><input name="valuedOn" type="date" value="${esc(d.valuedOn || '')}" /></label>
        <label class="fld"><span>Certificate no.</span><input name="certNo" value="${esc(d.certNo || '')}" /></label>
      </div>
      <fieldset class="checks"><legend>Add-ons</legend>
        <label class="chk"><input type="checkbox" name="a_excess" ${d.addOns?.includes('excess') ? 'checked' : ''}/> <span>Excess protector</span></label>
        <label class="chk"><input type="checkbox" name="a_pvt" ${d.addOns?.includes('pvt') ? 'checked' : ''}/> <span>Political violence & terrorism</span></label>
        <label class="chk"><input type="checkbox" name="a_lou" ${d.addOns?.includes('lou') ? 'checked' : ''}/> <span>Loss of use</span></label>
      </fieldset>
      <button type="button" class="btn btn--soft btn--sm" data-calc>${icon('quote', 15)} Work out the premium from my rates</button>`,
    medical: `
      <div class="grid3">
        <label class="fld"><span>Plan name</span><input name="plan" value="${esc(d.plan || '')}" placeholder="Family Medical" /></label>
        <label class="fld"><span>Inpatient limit</span><input name="inpatient" inputmode="numeric" value="${esc(d.inpatient || '')}" /></label>
        <label class="fld"><span>Outpatient limit</span><input name="outpatient" inputmode="numeric" value="${esc(d.outpatient || '')}" /></label>
        <label class="fld"><span>Maternity</span><input name="maternity" inputmode="numeric" value="${esc(d.maternity || '')}" /></label>
        <label class="fld"><span>Dental</span><input name="dental" inputmode="numeric" value="${esc(d.dental || '')}" /></label>
        <label class="fld"><span>Optical</span><input name="optical" inputmode="numeric" value="${esc(d.optical || '')}" /></label>
        <label class="fld fld--full"><span>Members (one per line: relationship, name)</span><textarea name="members" rows="3" placeholder="Principal, Grace Mumo&#10;Spouse, Peter Mumo">${esc((d.members || []).filter((x) => x.name).map((x) => `${x.rel}, ${x.name}`).join('\n'))}</textarea></label>
      </div>`,
    life: `
      <div class="grid3">
        <label class="fld"><span>Plan</span><select name="plan">${LIFE_PLANS.map((x) => `<option ${d.plan === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="fld"><span>Sum assured</span><input name="sumAssured" inputmode="numeric" value="${esc(p.sumInsured || '')}" /></label>
        <label class="fld"><span>Premium frequency</span><select name="freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${d.freq === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="fld"><span>Instalment (KES)</span><input name="instalment" inputmode="numeric" value="${esc(d.instalment || '')}" /></label>
        <label class="fld"><span>Next premium due</span><input name="nextDue" type="date" value="${esc(d.nextDue || '')}" /></label>
        <label class="fld"><span>Beneficiary</span><input name="beneficiary" value="${esc(d.beneficiary || '')}" placeholder="Who receives it" /></label>
        <label class="fld"><span>Matures on (if it does)</span><input name="maturity" type="date" value="${esc(d.maturity || '')}" /></label>
      </div>`,
    property: `
      <div class="grid3">
        <label class="fld"><span>Cover</span><select name="kind">${['Domestic package', 'Fire & perils', 'Burglary & fire', 'All risks', 'Contractors all risk'].map((x) => `<option ${d.kind === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="fld"><span>Location</span><input name="location" value="${esc(d.location || '')}" /></label>
        <label class="fld"><span>Buildings (KES)</span><input name="buildings" inputmode="numeric" value="${esc(d.buildings || '')}" /></label>
        <label class="fld"><span>Contents / stock (KES)</span><input name="contents" inputmode="numeric" value="${esc(d.contents || '')}" /></label>
      </div>`,
    wiba: `
      <div class="grid3">
        <label class="fld"><span>Employees</span><input name="employees" type="number" min="1" value="${esc(d.employees || '')}" /></label>
        <label class="fld"><span>Annual payroll (KES)</span><input name="payroll" inputmode="numeric" value="${esc(d.payroll || '')}" /></label>
        <label class="fld"><span>Rate on payroll (%)</span><input name="rate" inputmode="decimal" value="${esc(d.rate || '')}" placeholder="0.6" /></label>
      </div>
      <p class="hint">${icon('sparkle', 14)} Premium is worked out as payroll × rate when you leave it blank.</p>`,
    travel: `
      <div class="grid3">
        <label class="fld"><span>Destination</span><input name="destination" value="${esc(d.destination || '')}" /></label>
        <label class="fld"><span>Travel from</span><input name="from" type="date" value="${esc(d.from || '')}" /></label>
        <label class="fld"><span>Travel to</span><input name="to" type="date" value="${esc(d.to || '')}" /></label>
      </div>`,
    marine: `
      <div class="grid3">
        <label class="fld"><span>Goods</span><input name="goods" value="${esc(d.goods || '')}" placeholder="Roofing sheets" /></label>
        <label class="fld"><span>Shipped from</span><input name="origin" value="${esc(d.origin || '')}" placeholder="Port or city" /></label>
        <label class="fld"><span>By</span><select name="mode">${['Sea', 'Air', 'Road'].map((x) => `<option ${d.mode === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="fld"><span>Import declaration (IDF) no.</span><input name="idf" value="${esc(d.idf || '')}" /></label>
        <label class="fld"><span>Arrives</span><input name="arrival" type="date" value="${esc(d.arrival || '')}" /></label>
      </div>
      <p class="hint">${icon('sparkle', 14)} Imports into Kenya must carry cargo cover from a Kenyan insurer. Put the cargo value (CIF) as the sum insured.</p>`,
    other: `
      <div class="grid3">
        <label class="fld fld--full"><span>Type of cover</span><input name="kind" value="${esc(d.kind || '')}" placeholder="Public liability, goods in transit, professional indemnity…" /></label>
      </div>`,
  };
};

export function policyForm({ policy, clientId, cls = 'motor' } = {}, onDone) {
  const s = store.s;
  const p = policy ? structuredClone(policy) : { cls, clientId, insurerId: '', d: cls === 'motor' ? { use: 'private', cover: 'comprehensive', addOns: ['excess', 'pvt'] } : {}, stage: 'upcoming' };
  const clients = [...s.clients].sort((a, b) => a.name.localeCompare(b.name));
  const m = modal({
    title: policy ? `Edit <em>${esc(CLASSES[p.cls].label.toLowerCase())} policy</em>` : 'New <em>policy</em>',
    wide: true,
    body: `
      <form class="form" novalidate>
        <div class="cls-pick" role="radiogroup" aria-label="Class of business">
          ${Object.entries(CLASSES).map(([k, v]) => `<label class="cls-pick__b ${p.cls === k ? 'is-on' : ''}" style="--c:${v.color};--t:${v.tint}"><input type="radio" name="cls" value="${k}" ${p.cls === k ? 'checked' : ''} ${policy ? 'disabled' : ''}/>${v.label}</label>`).join('')}
        </div>
        <div class="grid3">
          <label class="fld"><span>Client</span><select name="clientId" required>${clients.map((c) => `<option value="${c.id}" ${p.clientId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <label class="fld"><span>Insurer</span><select name="insurerId" data-insurers></select></label>
          <label class="fld"><span>Policy number</span><input name="policyNo" value="${esc(p.policyNo || '')}" placeholder="From the insurer" /></label>
          <label class="fld" data-general><span>Period start</span><input name="start" type="date" value="${esc(p.start || todayISO())}" /></label>
          <label class="fld" data-general><span>Expiry / renewal date</span><input name="end" type="date" value="${esc(p.end || addYears(todayISO(), 1))}" /></label>
          <label class="fld" data-general><span>Annual premium (KES)</span><input name="premium" inputmode="numeric" value="${esc(p.premium || '')}" /></label>
          <label class="fld" data-sum><span>Sum insured (KES)</span><input name="sumInsured" inputmode="numeric" value="${esc(p.sumInsured || '')}" /></label>
          <label class="fld" data-general><span>Renewal stage</span><select name="stage">${STAGES.map((x) => `<option value="${x.id}" ${p.stage === x.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
          <label class="fld"><span>Commission % (blank = insurer default)</span><input name="commissionPct" inputmode="decimal" value="${p.commissionPct ?? ''}" /></label>
        </div>
        <div class="cls-fields"></div>
        <fieldset class="checks plan" data-general>
          <legend>Paying in instalments</legend>
          <label class="chk"><input type="checkbox" name="p_on" ${p.plan ? 'checked' : ''}/> <span>The client pays this premium in instalments</span></label>
          <div class="grid3 plan__f" ${p.plan ? '' : 'hidden'}>
            <label class="fld"><span>Paid to</span><input name="p_by" value="${esc(p.plan?.by || 'Insurer')}" placeholder="Insurer, or the bank's premium finance" /></label>
            <label class="fld"><span>Number of instalments</span><input name="p_months" type="number" min="2" max="12" value="${p.plan?.months || 10}" /></label>
            <label class="fld"><span>Each instalment (KES)</span><input name="p_amount" inputmode="numeric" value="${p.plan?.amount || ''}" placeholder="blank = premium ÷ instalments" /></label>
            <label class="fld"><span>Next instalment due</span><input name="p_next" type="date" value="${esc(p.plan?.nextDue || todayISO())}" /></label>
            <label class="fld"><span>Already paid</span><input name="p_paid" type="number" min="0" max="12" value="${p.plan?.paid || 0}" /></label>
          </div>
        </fieldset>
        <p class="form__err" role="alert"></p>
        <div class="dlg__foot"><button type="button" class="btn btn--ghost" data-cancel>Cancel</button><button class="btn btn--ink" type="submit">${roll(policy ? 'Save policy' : 'Add to book')}</button></div>
      </form>`,
  });
  const f = $('form', m.el);
  const draw = () => {
    const c = f.elements.cls.value || p.cls;
    p.cls = c;
    $('.cls-fields', f).innerHTML = classFields(p)[c];
    $$('[data-general]', f).forEach((el) => (el.hidden = c === 'life'));
    $$('[data-sum]', f).forEach((el) => (el.hidden = c === 'life' || c === 'motor' || c === 'wiba'));
    $$('.cls-pick__b', f).forEach((b) => b.classList.toggle('is-on', b.querySelector('input').value === c));
    const list = s.insurers.filter((i) => i.active && i.classes.includes(c));
    const opts = (list.length ? list : s.insurers.filter((i) => i.classes.includes(c))).map((i) => `<option value="${i.id}" ${p.insurerId === i.id ? 'selected' : ''}>${esc(i.name)}</option>`);
    $('[data-insurers]', f).innerHTML = opts.join('');
    const calc = $('[data-calc]', f);
    if (calc)
      calc.onclick = () => {
        const tmp = { ...p, insurerId: f.elements.insurerId.value, d: readDetails('motor') };
        const q = requote(tmp);
        f.elements.premium.value = q.total;
        toast(`${store.insurer(tmp.insurerId).name}: ${kes(q.total)} including levies`);
      };
  };
  const readDetails = (c) => {
    const E = f.elements;
    switch (c) {
      case 'motor':
        return {
          ...(policy?.d || {}),
          reg: val(f, 'reg').toUpperCase(), make: val(f, 'make'), model: val(f, 'model'), year: num(f, 'year') || null,
          use: E.use.value, cover: E.cover.value, value: num(f, 'value'), valuedOn: val(f, 'valuedOn') || null,
          certNo: val(f, 'certNo'), certIssued: policy ? policy.d.certIssued || !!val(f, 'certNo') : true,
          addOns: [E.a_excess.checked && 'excess', E.a_pvt.checked && 'pvt', E.a_lou.checked && 'lou'].filter(Boolean),
        };
      case 'medical':
        return {
          plan: val(f, 'plan') || 'Medical cover', inpatient: num(f, 'inpatient'), outpatient: num(f, 'outpatient'), maternity: num(f, 'maternity'), dental: num(f, 'dental'), optical: num(f, 'optical'),
          members: val(f, 'members').split('\n').map((l) => l.split(',').map((x) => x.trim())).filter((x) => x[0]).map(([rel, name]) => ({ rel, name: name || '' })),
        };
      case 'life':
        return { plan: E.plan.value, freq: E.freq.value, instalment: num(f, 'instalment'), nextDue: val(f, 'nextDue') || todayISO(), beneficiary: val(f, 'beneficiary'), maturity: val(f, 'maturity') || null };
      case 'marine':
        return { goods: val(f, 'goods'), origin: val(f, 'origin'), mode: E.mode.value, idf: val(f, 'idf'), arrival: val(f, 'arrival') || null };
      case 'property':
        return { kind: E.kind.value, location: val(f, 'location'), buildings: num(f, 'buildings'), contents: num(f, 'contents') };
      case 'wiba':
        return { employees: num(f, 'employees'), payroll: num(f, 'payroll'), rate: Number(val(f, 'rate')) || 0 };
      case 'travel':
        return { destination: val(f, 'destination'), from: val(f, 'from'), to: val(f, 'to') };
      default:
        return { kind: val(f, 'kind') || 'Other cover' };
    }
  };
  f.addEventListener('change', (e) => {
    if (e.target.name === 'p_on') $('.plan__f', f).hidden = !e.target.checked;
    if (e.target.name === 'cls') {
      p.d = e.target.value === 'motor' ? { use: 'private', cover: 'comprehensive', addOns: ['excess', 'pvt'] } : {};
      draw();
    }
  });
  draw();
  $('[data-cancel]', f).onclick = m.close;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const c = p.cls;
    const d = readDetails(c);
    const err = $('.form__err', f);
    if (!f.elements.insurerId.value) return (err.textContent = 'Pick the insurer.');
    if (c === 'motor' && !d.reg) return (err.textContent = 'Add the registration number.');
    if (c !== 'life' && !val(f, 'end')) return (err.textContent = 'Add the expiry date.');
    if (c === 'life' && !d.instalment) return (err.textContent = 'Add the premium instalment.');
    const next = {
      ...(policy || { id: uid('p'), status: 'active', lastRenewedAt: null, notes: '' }),
      cls: c,
      clientId: f.elements.clientId.value,
      insurerId: f.elements.insurerId.value,
      policyNo: val(f, 'policyNo') || `${store.insurer(f.elements.insurerId.value).code}/${todayISO().slice(0, 4)}/${Math.floor(10000 + Math.random() * 89999)}`,
      commissionPct: val(f, 'commissionPct') === '' ? null : Number(val(f, 'commissionPct')),
      d,
    };
    if (c === 'life') {
      next.start = policy?.start || todayISO();
      next.end = null;
      next.premium = d.instalment * (12 / (FREQ_MONTHS[d.freq] || 1));
      next.basic = next.premium;
      next.sumInsured = num(f, 'sumAssured');
    } else {
      next.start = val(f, 'start') || todayISO();
      next.end = val(f, 'end');
      next.stage = f.elements.stage.value;
      let premium = num(f, 'premium');
      if (c === 'motor') {
        const q = requote(next);
        if (!premium) premium = q.total;
        next.basic = Math.round(premium === q.total ? q.subtotal : premium / (1 + (s.settings.levies.training + s.settings.levies.phcf) / 100));
        next.sumInsured = d.cover === 'tpo' ? 0 : d.value;
      } else if (c === 'wiba') {
        if (!premium) premium = Math.round((d.payroll * d.rate) / 100);
        next.basic = premium;
        next.sumInsured = d.payroll;
      } else {
        next.basic = premium;
        next.sumInsured = num(f, 'sumInsured') || (c === 'property' ? d.buildings + d.contents : c === 'medical' ? d.inpatient : 0);
      }
      next.premium = premium;
      // instalments: kept only while the box is ticked
      if (f.elements.p_on.checked) {
        const months = Math.max(2, Math.min(12, num(f, 'p_months') || 10));
        next.plan = { by: val(f, 'p_by') || 'Insurer', months, amount: num(f, 'p_amount') || Math.round(premium / months), nextDue: val(f, 'p_next') || todayISO(), paid: Math.min(months, num(f, 'p_paid')), done: false };
        if (next.plan.paid >= months) next.plan.done = true;
      } else next.plan = null;
    }
    if (policy) Object.assign(store.policy(policy.id), next);
    else store.s.policies.push(next);
    store.save();
    m.close();
    toast(policy ? 'Policy saved' : 'Policy added to the book', { tone: 'leaf' });
    onDone?.(next);
  });
}

/* ---------------- quick prompt for a value (valuation, certificate…) ---------------- */
export function askValue({ title, label, value = '', placeholder = '', ok = 'Save', type = 'text', note = '' }) {
  return new Promise((resolve) => {
    const m = modal({
      title,
      body: `<form class="form"><label class="fld"><span>${label}</span><input name="v" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" /></label>${note ? `<p class="hint">${note}</p>` : ''}
        <div class="dlg__foot"><button type="button" class="btn btn--ghost" data-cancel>Cancel</button><button class="btn btn--ink" type="submit">${roll(ok)}</button></div></form>`,
    });
    let done = false;
    const f = $('form', m.el);
    setTimeout(() => f.elements.v.focus(), 50);
    $('[data-cancel]', f).onclick = () => m.close();
    f.onsubmit = (e) => {
      e.preventDefault();
      done = true;
      resolve(f.elements.v.value.trim());
      m.close();
    };
    m.el.addEventListener('close', () => !done && resolve(null));
  });
}
