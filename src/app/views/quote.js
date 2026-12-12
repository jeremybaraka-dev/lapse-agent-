// QUOTE: compare a motor renewal across every insurer the agent works with,
// with levies and the agent's own commission shown, then send it.

import { store } from '../store.js';
import { motorQuote } from '../calc.js';
import { MOTOR_USES, COVERS, kes, STAGES, firstName } from '../domain.js';
import { esc, icon, enter, toast, roll, $, $$ } from '../ui.js';
import { openComposer } from '../composer.js';

let f = null;
let fromPolicy = null;

const blank = () => ({ clientId: '', make: 'Toyota', model: 'Fielder', reg: '', year: 2017, use: 'private', cover: 'comprehensive', value: 1350000, addOns: { excess: true, pvt: true, lossOfUse: false }, pick: null });

export function renderQuote(root, param = '', { quiet = false } = {}) {
  const s = store.s;
  if (param && param !== fromPolicy) {
    const p = store.policy(param);
    if (p?.cls === 'motor') {
      f = {
        clientId: p.clientId, policyId: p.id, make: p.d.make, model: p.d.model, reg: p.d.reg, year: p.d.year, use: p.d.use, cover: p.d.cover, value: p.d.value,
        addOns: { excess: p.d.addOns?.includes('excess'), pvt: p.d.addOns?.includes('pvt'), lossOfUse: p.d.addOns?.includes('lou') }, pick: p.insurerId,
      };
      fromPolicy = param;
    }
  }
  if (!param) fromPolicy = null;
  f ??= blank();
  if (!param && f.policyId) f = { ...f, policyId: null };

  const clients = [...s.clients].sort((a, b) => a.name.localeCompare(b.name));
  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Motor <em>quote</em></h1>
      <p class="vhead__sub">Every insurer you work with, side by side, with levies and your commission. ${f.policyId ? `Renewing <b>${esc(f.reg)}</b> for ${esc(store.client(f.clientId)?.name || '')}.` : ''}</p>
    </div>
  </header>
  <div class="quote">
    <form class="card qform" data-in="1" novalidate>
      <header class="card__head"><h2>The vehicle</h2>${f.policyId ? `<a class="muted" href="#quote">Start fresh</a>` : ''}</header>
      <label class="fld"><span>Client</span><select name="clientId"><option value="">Someone new (prospect)</option>${clients.map((c) => `<option value="${c.id}" ${f.clientId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <div class="grid2">
        <label class="fld"><span>Make</span><input name="make" value="${esc(f.make)}" /></label>
        <label class="fld"><span>Model</span><input name="model" value="${esc(f.model)}" /></label>
        <label class="fld"><span>Registration</span><input name="reg" value="${esc(f.reg)}" placeholder="KDA 123A" /></label>
        <label class="fld"><span>Year</span><input name="year" type="number" min="1980" max="2030" value="${esc(f.year)}" /></label>
      </div>
      <label class="fld"><span>Use</span><select name="use">${Object.entries(MOTOR_USES).map(([k, v]) => `<option value="${k}" ${f.use === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="fld"><span>Cover</span>
        <div class="seg seg--wide">${Object.entries(COVERS).map(([k, v]) => `<label class="seg__b ${f.cover === k ? 'is-on' : ''}"><input type="radio" name="cover" value="${k}" ${f.cover === k ? 'checked' : ''}/>${v}</label>`).join('')}</div>
      </div>
      <label class="fld fld--money" data-val><span>Value / sum insured</span><span class="money"><i>KES</i><input name="value" inputmode="numeric" value="${Number(f.value || 0).toLocaleString('en-KE')}" /></span></label>
      <fieldset class="checks" data-addons><legend>Add-ons</legend>
        <label class="chk"><input type="checkbox" name="excess" ${f.addOns.excess ? 'checked' : ''}/> <span>Excess protector</span></label>
        <label class="chk"><input type="checkbox" name="pvt" ${f.addOns.pvt ? 'checked' : ''}/> <span>Political violence & terrorism</span></label>
        <label class="chk"><input type="checkbox" name="lossOfUse" ${f.addOns.lossOfUse ? 'checked' : ''}/> <span>Loss of use / courtesy car</span></label>
      </fieldset>
      <p class="hint">${icon('alert', 14)} Rates come from <a href="#settings">your insurer table</a>. The ones shipped with Lapse are samples: put in the rates your insurers give you.</p>
    </form>
    <section class="qres" data-in="2"></section>
  </div>`;

  const form = $('.qform', root);
  const res = $('.qres', root);

  const read = () => {
    const E = form.elements;
    f.clientId = E.clientId.value;
    f.make = E.make.value;
    f.model = E.model.value;
    f.reg = E.reg.value.toUpperCase();
    f.year = Number(E.year.value) || null;
    f.use = E.use.value;
    f.cover = E.cover.value;
    f.value = Number(E.value.value.replace(/[^\d]/g, '')) || 0;
    f.addOns = { excess: E.excess.checked, pvt: E.pvt.checked, lossOfUse: E.lossOfUse.checked };
  };

  const draw = () => {
    const list = s.insurers.filter((i) => i.active && i.classes.includes('motor'));
    const qs = list
      .map((ins) => motorQuote({ insurer: ins, use: f.use, cover: f.cover, value: f.value, year: f.year, addOns: f.addOns, levies: s.settings.levies }))
      .sort((a, b) => a.total - b.total);
    if (!qs.length) {
      res.innerHTML = `<div class="card empty"><p class="hand">Switch on at least one motor insurer in Settings.</p></div>`;
      return;
    }
    if (!f.pick || !qs.some((q) => q.insurerId === f.pick)) f.pick = qs[0].insurerId;
    const max = qs[qs.length - 1].total || 1;
    const min = qs[0].total;
    const chosen = qs.find((q) => q.insurerId === f.pick);
    const ins = store.insurer(chosen.insurerId);
    const current = f.policyId ? store.policy(f.policyId) : null;
    res.innerHTML = `
      <div class="card qlist">
        <header class="card__head"><h2>${qs.length} insurers compared</h2><span class="muted">${esc(COVERS[f.cover])} · ${esc(MOTOR_USES[f.use])}</span></header>
        <ol class="qrows">${qs
          .map(
            (q, i) => `<li><button type="button" class="qrow ${q.insurerId === f.pick ? 'is-on' : ''}" data-pick="${q.insurerId}">
              <span class="qrow__rank">${String(i + 1).padStart(2, '0')}</span>
              <span class="qrow__name"><b>${esc(store.insurer(q.insurerId).name)}</b>${i === 0 ? '<span class="chip chip--leaf">Best price</span>' : `<small>+${kes(q.total - min)}</small>`}${current?.insurerId === q.insurerId ? '<span class="chip chip--muted">Current</span>' : ''}</span>
              <span class="qrow__bar"><i style="--w:${Math.max(8, (q.total / max) * 100)}%"></i></span>
              <span class="qrow__total">${kes(q.total)}<small>${kes(q.commission)} to you</small></span>
            </button></li>`
          )
          .join('')}</ol>
      </div>
      <div class="card receipt">
        <header class="receipt__head">
          <p class="eyebrow">Quote · ${esc(ins.name)}</p>
          <h2>${esc([f.make, f.model].filter(Boolean).join(' ') || 'Vehicle')}${f.reg ? ` <span class="plate">${esc(f.reg)}</span>` : ''}</h2>
          <p class="muted">${esc(COVERS[f.cover])} · ${f.cover !== 'tpo' ? `sum insured ${kes(f.value)}` : 'no sum insured'}${f.year ? ` · ${f.year}` : ''}</p>
        </header>
        <ul class="receipt__lines">
          ${chosen.lines.map((l) => `<li><span>${esc(l.label)}${l.note ? ` <small>(${esc(l.note)})</small>` : ''}</span><b>${kes(l.amount, { bare: true })}</b></li>`).join('')}
          <li class="is-sub"><span>Premium before levies</span><b>${kes(chosen.subtotal, { bare: true })}</b></li>
          ${chosen.levies.map((l) => `<li class="is-levy"><span>${esc(l.label)}</span><b>${kes(l.amount, { bare: true })}</b></li>`).join('')}
          <li class="is-total"><span>Total to pay</span><b>${kes(chosen.total)}</b></li>
        </ul>
        <p class="receipt__you">${icon('coin', 16)} Your commission at ${chosen.commissionPct}%: <b>${kes(chosen.commission)}</b></p>
        ${chosen.warnings.map((w) => `<p class="warnbox">${icon('alert', 14)} ${esc(w)}</p>`).join('')}
        <div class="receipt__acts">
          <button type="button" class="btn btn--ink" data-q="send">${roll('Send this quote')} ${icon('arrow', 16)}</button>
          ${current ? `<button type="button" class="btn btn--soft" data-q="save">Use for ${esc(firstName(store.client(current.clientId).name))}'s renewal</button>` : ''}
          <button type="button" class="btn btn--ghost" data-q="copy">${icon('doc', 15)} Copy</button>
        </div>
      </div>`;
    $$('[data-val], [data-addons]', form).forEach((el) => el.classList.toggle('is-off', f.cover === 'tpo' && el.matches('[data-addons]')));
  };

  form.addEventListener('input', (e) => {
    if (e.target.name === 'value') {
      const pos = e.target.value.length - e.target.selectionStart;
      const n = Number(e.target.value.replace(/[^\d]/g, '')) || 0;
      e.target.value = n ? n.toLocaleString('en-KE') : '';
      const p = Math.max(0, e.target.value.length - pos);
      e.target.setSelectionRange(p, p);
    }
    read();
    $$('.seg__b', form).forEach((b) => b.classList.toggle('is-on', b.querySelector('input').checked));
    draw();
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  const quoteText = (q) => {
    const ins = store.insurer(q.insurerId);
    const lines = [...q.lines, { label: 'Levies & stamp duty', amount: q.levies.reduce((a, l) => a + l.amount, 0) }].map((l) => `• ${l.label}: ${kes(l.amount)}`).join('\n');
    return { insurer: ins.name, lines, total: kes(q.total), vehicle: [f.make, f.model, f.reg].filter(Boolean).join(' ') };
  };

  res.onclick = (e) => {
    const pk = e.target.closest('[data-pick]');
    if (pk) {
      f.pick = pk.dataset.pick;
      return draw();
    }
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const ins = store.insurer(f.pick);
    const q = motorQuote({ insurer: ins, use: f.use, cover: f.cover, value: f.value, year: f.year, addOns: f.addOns, levies: s.settings.levies });
    if (b.dataset.q === 'copy') {
      const t = quoteText(q);
      navigator.clipboard?.writeText(`${t.vehicle}\n${t.insurer}\n${t.lines}\nTotal: ${t.total}`).then(() => toast('Quote copied'));
    }
    if (b.dataset.q === 'send') {
      if (!f.clientId) return toast('Pick the client first (or add them in Clients).');
      openComposer({ clientId: f.clientId, policyId: f.policyId || null, kind: 'quote', extra: { quote: quoteText(q) } });
    }
    if (b.dataset.q === 'save' && f.policyId) {
      const p = store.policy(f.policyId);
      const before = structuredClone(p);
      p.insurerId = ins.id;
      p.premium = q.total;
      p.basic = q.subtotal;
      p.d.value = f.value;
      p.d.cover = f.cover;
      p.d.use = f.use;
      p.d.addOns = [f.addOns.excess && 'excess', f.addOns.pvt && 'pvt', f.addOns.lossOfUse && 'lou'].filter(Boolean);
      p.sumInsured = f.cover === 'tpo' ? 0 : f.value;
      if (STAGES.findIndex((x) => x.id === p.stage) < 2) p.stage = 'quoted';
      store.log({ clientId: p.clientId, policyId: p.id, type: 'note', text: `Renewal quote: ${ins.name} · ${kes(q.total)}` });
      store.save();
      toast(`Saved · ${ins.name} at ${kes(q.total)}`, {
        tone: 'leaf',
        undo: () => {
          Object.assign(store.policy(before.id), before);
          store.save();
        },
      });
    }
  };

  draw();
  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));
}
