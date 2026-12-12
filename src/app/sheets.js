// The sheets that open over any page: a claim's file, starting a claim,
// a payment (paste the M-Pesa message and match it), and a lead.

import { store } from './store.js';
import { modal, esc, icon, toast, $, $$, roll, confirmBox } from './ui.js';
import { CLASSES, kes, fmtDate, rel, daysSince, todayISO, describe, waNumber, firstName } from './domain.js';
import { CLAIM_KINDS, CLAIM_STAGES, CLAIM_STAGE_LABEL, kindsFor, startClaim, updateClaim, toggleDoc, setClaimStage, docsOf, missingDocs, claimRef, doshDue } from './claims.js';
import { parseMpesa, suggest, addPayment, matchPayment, METHODS, expected } from './money.js';
import { LEAD_STAGES, LEAD_SOURCES, saveLead, convertLead, closeLead, leadMessage } from './leads.js';
import { openComposer } from './composer.js';
import { policyForm } from './forms.js';

const num = (v) => Number(String(v ?? '').replace(/[^\d.]/g, '')) || 0;

/* ---------------- a claim's file ---------------- */
export function openClaim(id) {
  const c = store.s.claims.find((x) => x.id === id);
  if (!c) return;
  const client = store.client(c.clientId);
  const p = store.policy(c.policyId);
  const K = CLAIM_KINDS[c.kind] || CLAIM_KINDS.other;
  const m = modal({
    title: `${esc(K.label)} <em>${esc(client?.name || 'Client')}</em>`,
    wide: true,
    className: 'dlg--claim',
    body: `<div class="clm"></div>`,
  });
  const box = $('.clm', m.el);
  const draw = () => {
    const k = store.s.claims.find((x) => x.id === id);
    const docs = docsOf(k);
    const miss = missingDocs(k);
    const due = doshDue(k);
    box.innerHTML = `
      <p class="clm__meta">${p ? `${esc(store.insurer(p.insurerId).name)} · ${esc(describe(p))} · ` : ''}<span class="mono">${esc(claimRef(k))}</span> · loss on ${fmtDate(k.lossDate, { year: true })} · opened ${rel(-daysSince(k.openedAt))}</p>
      ${k.what ? `<p class="clm__what">“${esc(k.what)}”</p>` : ''}
      ${due ? `<p class="warnbox">${icon('alert', 15)} The DOSH 1 notice must reach the labour office by <b>${fmtDate(due)}</b> (${k.fatal ? '24 hours for a death' : '7 days after the accident'}).</p>` : ''}
      <div class="seg seg--steps" role="group" aria-label="Where the claim is">${[...CLAIM_STAGES, { id: 'declined', label: 'Declined' }]
        .map((st) => `<button type="button" class="seg__b ${k.stage === st.id ? 'is-on' : ''}" data-stage="${st.id}">${st.label}</button>`)
        .join('')}</div>
      <div class="clm__cols">
        <fieldset class="checks checks--list"><legend>Documents · ${docs.length - miss.length} of ${docs.length} in</legend>
          ${docs.map((d) => `<label class="chk"><input type="checkbox" data-doc="${esc(d)}" ${k.docs?.[d] ? 'checked' : ''}/> <span>${esc(d)}</span></label>`).join('')}
        </fieldset>
        <div class="clm__side">
          <div class="grid2">
            <label class="fld"><span>Insurer's claim no.</span><input data-k="claimNo" value="${esc(k.claimNo || '')}" placeholder="From the insurer" /></label>
            <label class="fld"><span>Estimate (KES)</span><input data-k="estimate" inputmode="numeric" value="${k.estimate || ''}" /></label>
            <label class="fld"><span>${k.stage === 'settled' ? 'Paid (KES)' : 'Offer or paid (KES)'}</span><input data-k="paid" inputmode="numeric" value="${k.paid || ''}" /></label>
            <label class="fld"><span>Date of loss</span><input data-k="lossDate" type="date" value="${esc(k.lossDate)}" /></label>
            <label class="fld fld--full"><span>Notes</span><textarea data-k="notes" rows="3" placeholder="Garage, assessor, who you spoke to at the insurer…">${esc(k.notes || '')}</textarea></label>
          </div>
          ${K.tip ? `<p class="hint">${icon('sparkle', 14)} ${esc(K.tip)}</p>` : ''}
        </div>
      </div>
      <div class="dlg__foot clm__foot">
        <button type="button" class="btn btn--ghost" data-x="chase">${icon('doc', 15)} Copy a chase note</button>
        ${miss.length && k.stage === 'open' ? `<button type="button" class="btn btn--soft" data-x="ask">${icon('chat', 15)} Ask for the ${miss.length} missing</button>` : ''}
        ${k.stage === 'offer' ? `<button type="button" class="btn btn--soft" data-x="offer">${icon('chat', 15)} Tell them about the offer</button>` : ''}
        <button type="button" class="btn btn--ink" data-x="close">${roll('Done')}</button>
      </div>`;
  };
  draw();
  box.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.doc) {
      toggleDoc(id, t.dataset.doc);
      draw();
    }
  });
  box.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset.k) return;
    const k = store.s.claims.find((x) => x.id === id);
    k[t.dataset.k] = ['estimate', 'paid'].includes(t.dataset.k) ? num(t.value) : t.value;
    k.updatedAt = todayISO();
    store.save(false);
  });
  box.addEventListener('click', (e) => {
    const st = e.target.closest('[data-stage]');
    if (st) {
      const undo = setClaimStage(id, st.dataset.stage);
      if (undo) toast(`Claim → ${CLAIM_STAGE_LABEL[st.dataset.stage]}`, { undo, tone: st.dataset.stage === 'settled' ? 'leaf' : 'ink' });
      return draw();
    }
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const k = store.s.claims.find((y) => y.id === id);
    if (x.dataset.x === 'close') {
      store.save();
      return m.close();
    }
    if (x.dataset.x === 'ask') {
      m.close();
      return openComposer({ clientId: k.clientId, policyId: k.policyId, kind: 'claimDocs', extra: { missing: missingDocs(k), claimId: k.id } });
    }
    if (x.dataset.x === 'offer') {
      m.close();
      return openComposer({ clientId: k.clientId, policyId: k.policyId, kind: 'claimOffer', extra: { claimId: k.id } });
    }
    if (x.dataset.x === 'chase') {
      const ins = p ? store.insurer(p.insurerId).name : 'Claims team';
      const a = store.s.settings.agent;
      const text = `Dear ${ins} claims team,\n\nPlease share an update on claim ${claimRef(k)} for ${client?.name} (${p ? `${p.policyNo}, ${describe(p)}` : 'policy on file'}), ${K.label.toLowerCase()} on ${fmtDate(k.lossDate, { year: true })}. It was lodged ${k.lodgedAt ? fmtDate(k.lodgedAt) : 'recently'} and the client is asking where it stands.${missingDocs(k).length ? '' : ' All the documents you asked for have been sent.'}\n\nThank you,\n${a.name}\n${a.agency} · ${a.phone}`;
      navigator.clipboard?.writeText(text).then(
        () => {
          updateClaim(id, { chasedAt: todayISO() }, `Chased ${ins} on the claim`);
          toast('Chase note copied. Paste it into your email to the insurer.', { tone: 'leaf' });
        },
        () => toast('Copy failed')
      );
    }
  });
  m.el.addEventListener('close', () => store.save());
}

/* ---------------- start a claim ---------------- */
export function newClaim({ clientId, policyId, kind } = {}) {
  const s = store.s;
  const clients = [...s.clients].filter((c) => store.policiesOf(c.id).length).sort((a, b) => a.name.localeCompare(b.name));
  if (!clients.length) return toast('Add a client and a policy first.');
  const start = policyId ? store.policy(policyId) : null;
  let cid = start?.clientId || clientId || clients[0].id;
  const m = modal({
    title: 'Start a <em>claim</em>',
    wide: true,
    body: `<form class="form" novalidate>
      <div class="grid3">
        <label class="fld"><span>Client</span><select name="clientId">${clients.map((c) => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="fld"><span>Policy</span><select name="policyId"></select></label>
        <label class="fld"><span>What happened</span><select name="kind"></select></label>
        <label class="fld"><span>Date of loss</span><input name="lossDate" type="date" value="${todayISO()}" /></label>
        <label class="fld"><span>Estimate (KES)</span><input name="estimate" inputmode="numeric" placeholder="optional" /></label>
        <label class="fld" data-fatal hidden><span>&nbsp;</span><span class="chk"><input type="checkbox" name="fatal" /> <span>Someone died</span></span></label>
        <label class="fld fld--full"><span>In a line</span><input name="what" placeholder="e.g. Rear-ended at the Westlands roundabout" /></label>
      </div>
      <p class="hint" data-tip></p>
      <div class="dlg__foot"><button type="button" class="btn btn--ghost" data-cancel>Cancel</button><button class="btn btn--ink" type="submit">${roll('Open the claim')}</button></div>
    </form>`,
  });
  const f = $('form', m.el);
  const pols = () => store.policiesOf(f.elements.clientId.value).filter((p) => p.status !== 'cancelled');
  const drawPol = (pick) => {
    f.elements.policyId.innerHTML = pols().map((p) => `<option value="${p.id}" ${p.id === pick ? 'selected' : ''}>${esc(CLASSES[p.cls].label)} · ${esc(describe(p))} · ${esc(store.insurer(p.insurerId).name)}</option>`).join('');
    drawKind(kind);
  };
  const drawKind = (pick) => {
    const p = store.policy(f.elements.policyId.value);
    const ks = kindsFor(p?.cls || 'other');
    f.elements.kind.innerHTML = ks.map((k) => `<option value="${k.id}" ${k.id === pick ? 'selected' : ''}>${esc(k.label)}</option>`).join('');
    tip();
  };
  const tip = () => {
    const k = CLAIM_KINDS[f.elements.kind.value];
    $('[data-tip]', f).innerHTML = k?.tip ? `${icon('sparkle', 14)} ${esc(k.tip)}` : '';
    $('[data-fatal]', f).hidden = !['injury'].includes(f.elements.kind.value);
  };
  drawPol(start?.id);
  f.addEventListener('change', (e) => {
    if (e.target.name === 'clientId') drawPol();
    if (e.target.name === 'policyId') drawKind();
    if (e.target.name === 'kind') tip();
  });
  $('[data-cancel]', f).onclick = m.close;
  f.onsubmit = (e) => {
    e.preventDefault();
    if (!f.elements.policyId.value) return toast('Pick the policy the claim is on.');
    const c = startClaim({ clientId: f.elements.clientId.value, policyId: f.elements.policyId.value, kind: f.elements.kind.value, lossDate: f.elements.lossDate.value, what: f.elements.what.value.trim(), estimate: num(f.elements.estimate.value), fatal: f.elements.fatal.checked });
    m.close();
    toast('Claim opened. The checklist is ready.', { tone: 'leaf' });
    setTimeout(() => openClaim(c.id), 200);
  };
}

/* ---------------- money in: paste it, Lapse reads it, you confirm whose it is ---------------- */
export function openPayment(id) {
  const existing = id ? store.s.payments.find((x) => x.id === id) : null;
  const m = modal({
    title: existing ? `Whose is <em>${kes(existing.amount)}</em>?` : 'Record <em>money in</em>',
    wide: true,
    body: `<form class="form pay" novalidate>
      ${existing ? '' : `<label class="fld fld--full"><span>Paste the M-Pesa message (optional)</span><textarea name="sms" rows="3" placeholder="SFK3XQ7 Confirmed. Ksh12,500.00 received from JOHN DOE 0712345678 on 4/3/26 at 10:41 AM…"></textarea></label>`}
      <div class="grid3">
        <label class="fld"><span>Amount (KES)</span><input name="amount" inputmode="numeric" value="${existing?.amount || ''}" /></label>
        <label class="fld"><span>Reference / M-Pesa code</span><input name="ref" value="${esc(existing?.ref || '')}" /></label>
        <label class="fld"><span>Received on</span><input name="date" type="date" value="${esc(existing?.at || todayISO())}" /></label>
        <label class="fld"><span>From</span><input name="from" value="${esc(existing?.from || '')}" placeholder="Name or number" /></label>
        <label class="fld"><span>How</span><select name="method">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}" ${existing?.method === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="fld"><span>&nbsp;</span><span class="chk"><input type="checkbox" name="collected" ${existing?.collected ? 'checked' : ''}/> <span>It came to me, not the insurer</span></span></label>
      </div>
      <div class="sugg" aria-live="polite"></div>
      <div class="dlg__foot"><button type="button" class="btn btn--ghost" data-cancel>Cancel</button><button class="btn btn--ink" type="submit">${roll(existing ? 'Match it' : 'Save')}</button></div>
    </form>`,
  });
  const f = $('form', m.el);
  let pick = null;
  const drawSugg = () => {
    const from = f.elements.from.value;
    const phone = (from.match(/(?:\+?254|0)[\d\s•*]{8,13}/) || [''])[0];
    const list = suggest({ phone, name: from.replace(phone, ''), amount: num(f.elements.amount.value) });
    if (pick && !list.some((x) => x.p.id === pick)) pick = null;
    if (!pick && list[0] && list[0].score >= 5) pick = list[0].p.id;
    $('.sugg', f).innerHTML = list.length
      ? `<p class="sugg__k">${icon('sparkle', 14)} Most likely</p>${list
          .map(
            (x) => `<label class="sugg__row ${pick === x.p.id ? 'is-on' : ''}"><input type="radio" name="pick" value="${x.p.id}" ${pick === x.p.id ? 'checked' : ''}/>
            <span class="dot" style="background:${CLASSES[x.p.cls].color}"></span>
            <span class="sugg__main"><b>${esc(x.c.name)}</b><small>${esc(CLASSES[x.p.cls].label)} · ${esc(describe(x.p))} · ${esc(store.insurer(x.p.insurerId).name)} · expects ${kes(expected(x.p))}</small></span>
            <span class="sugg__why">${esc(x.why.join(' · '))}</span></label>`
          )
          .join('')}<label class="sugg__row ${pick === 'none' ? 'is-on' : ''}"><input type="radio" name="pick" value="none" ${pick === 'none' ? 'checked' : ''}/><span class="sugg__main"><b>Not sure yet</b><small>Keep it on the list to match later</small></span></label>`
      : `<p class="muted">${num(f.elements.amount.value) ? 'No policy looks like this one yet. Save it and match it later.' : 'Paste the message or type the amount, and Lapse looks for whose it is.'}</p>`;
  };
  const sms = f.elements.sms;
  if (sms)
    sms.addEventListener('input', () => {
      const r = parseMpesa(sms.value);
      if (!r) return;
      f.elements.amount.value = r.amount;
      f.elements.ref.value = r.code;
      f.elements.date.value = r.date;
      f.elements.from.value = [r.name, r.phone].filter(Boolean).join(' · ');
      f.elements.method.value = 'mpesa';
      drawSugg();
    });
  f.addEventListener('input', (e) => ['amount', 'from'].includes(e.target.name) && drawSugg());
  f.addEventListener('change', (e) => {
    if (e.target.name === 'pick') {
      pick = e.target.value;
      $$('.sugg__row', f).forEach((r) => r.classList.toggle('is-on', r.querySelector('input').checked));
    }
  });
  drawSugg();
  $('[data-cancel]', f).onclick = m.close;
  f.onsubmit = (e) => {
    e.preventDefault();
    const amount = num(f.elements.amount.value);
    if (!amount) return toast('Add the amount.');
    let pay = existing;
    if (pay) Object.assign(pay, { amount, ref: f.elements.ref.value.trim(), at: f.elements.date.value || todayISO(), from: f.elements.from.value.trim(), method: f.elements.method.value, collected: f.elements.collected.checked });
    else pay = addPayment({ amount, code: f.elements.ref.value.trim(), date: f.elements.date.value, name: f.elements.from.value.trim(), method: f.elements.method.value, collected: f.elements.collected.checked });
    store.save();
    m.close();
    if (pick && pick !== 'none') {
      const r = matchPayment(pay.id, pick);
      const p = store.policy(pick);
      toast(`${kes(amount)} → ${store.client(p.clientId).name} · ${r.did}`, { undo: r.undo, tone: 'leaf' });
    } else toast('Saved. It waits on Today until you match it.');
  };
}

/* ---------------- a lead ---------------- */
export function openLead(id) {
  const s = store.s;
  const l = id ? s.leads.find((x) => x.id === id) : { kind: 'person', stage: 'new', interest: 'motor', next: todayISO() };
  const m = modal({
    title: id ? `<em>${esc(l.name)}</em>` : 'New <em>lead</em>',
    wide: true,
    body: `<form class="form" novalidate>
      <div class="grid3">
        <label class="fld"><span>Name</span><input name="name" value="${esc(l.name || '')}" placeholder="Person or business" /></label>
        <label class="fld"><span>Phone</span><input name="phone" inputmode="tel" value="${esc(l.phone || '')}" placeholder="0712 345 678" /></label>
        <label class="fld"><span>Contact person (business)</span><input name="contact" value="${esc(l.contact || '')}" /></label>
        <label class="fld"><span>Interested in</span><select name="interest">${Object.entries(CLASSES).map(([k, v]) => `<option value="${k}" ${l.interest === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
        <label class="fld"><span>Where they came from</span><select name="source">${LEAD_SOURCES.map((x) => `<option ${l.source === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="fld"><span>Likely premium a year (KES)</span><input name="value" inputmode="numeric" value="${l.value || ''}" /></label>
        <label class="fld"><span>Where it stands</span><select name="stage">${LEAD_STAGES.map((x) => `<option value="${x.id}" ${l.stage === x.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
        <label class="fld"><span>Call back on</span><input name="next" type="date" value="${esc(l.next || todayISO())}" /></label>
        <label class="fld"><span>&nbsp;</span><span class="chk"><input type="checkbox" name="company" ${l.kind === 'company' ? 'checked' : ''}/> <span>It's a business</span></span></label>
        <label class="fld fld--full"><span>What they need</span><textarea name="note" rows="3" placeholder="What they asked about, who referred them…">${esc(l.note || '')}</textarea></label>
      </div>
      <div class="dlg__foot lead__foot">
        ${id ? `<button type="button" class="btn btn--ghost" data-x="lost">Lost it</button><a class="btn btn--ghost" data-x="wa" target="_blank" rel="noopener">${icon('chat', 15)} WhatsApp them</a><button type="button" class="btn btn--leaf" data-x="won">${icon('check', 15)} Won: make a client</button>` : '<button type="button" class="btn btn--ghost" data-cancel>Cancel</button>'}
        <button class="btn btn--ink" type="submit">${roll(id ? 'Save' : 'Add lead')}</button>
      </div>
    </form>`,
  });
  const f = $('form', m.el);
  const read = () => ({
    name: f.elements.name.value.trim(), phone: f.elements.phone.value.trim(), contact: f.elements.contact.value.trim(), interest: f.elements.interest.value,
    source: f.elements.source.value, value: num(f.elements.value.value), stage: f.elements.stage.value, next: f.elements.next.value, kind: f.elements.company.checked ? 'company' : 'person', note: f.elements.note.value.trim(),
  });
  const wa = $('[data-x="wa"]', f);
  const link = () => {
    if (!wa) return;
    const n = waNumber(f.elements.phone.value);
    const sample = /^0700 000/.test(f.elements.phone.value);
    if (n && !sample) wa.href = `https://wa.me/${n}?text=${encodeURIComponent(leadMessage({ ...l, ...read() }, s.settings.agent))}`;
    else {
      wa.removeAttribute('href');
      wa.setAttribute('aria-disabled', 'true');
      wa.title = sample ? 'Example lead with a placeholder number' : 'Add a phone number first';
    }
  };
  link();
  f.addEventListener('input', link);
  $('[data-cancel]', f)?.addEventListener('click', m.close);
  f.addEventListener('click', async (e) => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === 'wa' && x.hasAttribute('aria-disabled')) return e.preventDefault();
    if (x.dataset.x === 'lost') {
      const ok = await confirmBox({ title: `Mark <em>${esc(l.name)}</em> as lost?`, text: 'It leaves your open leads. You can still find it under “Closed” on the Leads page.', ok: 'Mark lost' });
      if (!ok) return;
      saveLead(read(), id);
      const undo = closeLead(id, 'lost');
      m.close();
      toast('Marked lost', { undo });
    }
    if (x.dataset.x === 'won') {
      saveLead(read(), id);
      const c = convertLead(id);
      m.close();
      toast(`${c.name} is now a client. Add their first policy.`, { tone: 'leaf' });
      location.hash = `#book/${c.id}`;
      setTimeout(() => policyForm({ clientId: c.id, cls: l.interest || 'motor' }, (p) => (location.hash = `#book/${p.clientId}/${p.id}`)), 260);
    }
  });
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = read();
    if (!d.name) return toast('Add a name.');
    saveLead(d, id);
    m.close();
    toast(id ? 'Lead saved' : `${d.name} added to your leads`, { tone: 'leaf' });
  };
}

export const claimWho = (k) => store.client(k.clientId)?.name || 'Client';
export const payWho = (p) => (p.clientId ? store.client(p.clientId)?.name : p.from?.split(' · ')[0]) || 'Unknown';
export const fmtFirst = firstName;
