// The import window: drop a file, see what Lapse understood, fix a column if it guessed wrong, bring it in.

import { modal, esc, icon, toast, $, $$ } from './ui.js';
import { store } from './store.js';
import { CLASSES, kes, fmtDate } from './domain.js';
import { readFile, analyse, planBook, commitBook, planCommission, commitCommission, FIELD_LABEL } from './importer.js';

const KIND = { excel: 'XLSX', csv: 'CSV', pdf: 'PDF' };
const TYPE = { book: 'your book: clients and policies', schedule: 'a policy schedule', commission: 'a commission statement' };
const STATUS = {
  new: ['New client', 'leaf'],
  existing: ['Adds to a client', 'muted'],
  have: ['Already in your book', 'muted'],
  skip: ['Skipped', 'clay'],
  ok: ['Paid in full', 'leaf'],
  short: ['Short-paid', 'clay'],
  over: ['Paid more', 'sun'],
  paid: ['Already received', 'muted'],
  none: ['Not in your book', 'clay'],
};
const colName = (i) => String.fromCharCode(65 + (i % 26));

export function openImport({ mode = 'book' } = {}) {
  let read = null;
  let an = null;
  let type = mode;

  const m = modal({ title: 'Bring your book <em>in</em>', wide: true, className: 'dlg--import', body: '<div class="imp"></div>' });
  const box = $('.imp', m.el);

  const drop = () => {
    box.innerHTML = `
      <label class="imp__drop" data-drop>
        <input type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt,.pdf,application/pdf,text/csv" hidden />
        <span class="imp__icons" aria-hidden="true"><i class="imp__ic imp__ic--xlsx">XLSX</i><i class="imp__ic imp__ic--csv">CSV</i><i class="imp__ic imp__ic--pdf">PDF</i></span>
        <b>Drop a file here, or choose one</b>
        <small>${type === 'commission' ? "An insurer's commission statement, as Excel, CSV or PDF." : "Your own Excel book, an insurer's renewal list, a policy schedule, or a commission statement."}</small>
      </label>
      <ul class="imp__what">
        <li><b>Excel or CSV</b><span>Any layout. Lapse finds names, phones, plates, dates and premiums, with or without headers.</span></li>
        <li><b>Insurer PDFs</b><span>Renewal lists and policy schedules become clients and policies.</span></li>
        <li><b>Commission statements</b><span>Matched to your book: paid, short-paid, or not yours.</span></li>
      </ul>
      <p class="imp__safe">${icon('shield', 15)} Read on this device. Nothing is uploaded.</p>`;
    const input = $('input', box);
    input.onchange = () => input.files[0] && load(input.files[0]);
    const zone = $('[data-drop]', box);
    zone.ondragover = (e) => {
      e.preventDefault();
      zone.classList.add('is-over');
    };
    zone.ondragleave = () => zone.classList.remove('is-over');
    zone.ondrop = (e) => {
      e.preventDefault();
      zone.classList.remove('is-over');
      const f = e.dataTransfer.files[0];
      if (f) load(f);
    };
  };

  const load = async (file) => {
    box.innerHTML = `<div class="imp__reading"><i class="imp__spin" aria-hidden="true"></i><b>Reading ${esc(file.name)}…</b><small>${/\.pdf$/i.test(file.name) ? 'Pulling the text and tables out of the PDF.' : 'Working out what each column holds.'}</small></div>`;
    try {
      read = await readFile(file);
      an = analyse(read);
      if (an.type === 'empty') throw new Error('This file looks empty.');
      type = mode === 'commission' ? 'commission' : an.type === 'commission' ? 'commission' : an.type === 'schedule' ? 'schedule' : 'book';
      review();
    } catch (e) {
      box.innerHTML = `<div class="imp__err"><p class="hand">That one didn't go in.</p><p>${esc(e.message || 'Lapse could not read this file.')}</p><button type="button" class="btn btn--ink" data-again>Try another file</button></div>`;
      $('[data-again]', box).onclick = drop;
    }
  };

  const review = () => {
    const isComm = type === 'commission';
    const plan = isComm ? planCommission(an) : planBook(an);
    const rows = an.type === 'schedule' ? 1 : an.body.length;
    const width = an.map.length;
    const sample = (c) => an.body.find((r) => r[c])?.[c] || '';
    box.innerHTML = `
      <header class="imp__file">
        <i class="imp__ic imp__ic--${(KIND[read.kind] || 'CSV').toLowerCase()}" aria-hidden="true">${KIND[read.kind] || 'CSV'}</i>
        <div><b>${esc(read.name)}</b><small>${rows} ${rows === 1 ? 'row' : 'rows'}${read.pages ? ` · ${read.pages} ${read.pages === 1 ? 'page' : 'pages'}` : ''} · looks like ${TYPE[an.type === 'schedule' ? 'schedule' : type]}</small></div>
        <button type="button" class="linkish" data-again>Choose another file</button>
      </header>
      ${
        an.type === 'schedule'
          ? ''
          : `<div class="seg imp__seg" role="tablist" aria-label="What is this file?">
        <button type="button" class="seg__b ${!isComm ? 'is-on' : ''}" data-type="book">Clients &amp; policies</button>
        <button type="button" class="seg__b ${isComm ? 'is-on' : ''}" data-type="commission">Commission statement</button>
      </div>
      <p class="imp__k">How Lapse read your columns <span>change any that are wrong</span></p>
      <div class="imp__cols">${Array.from({ length: width }, (_, c) => {
        const head = an.header[c] || `Column ${colName(c)}`;
        return `<label class="imp__col ${an.map[c] === 'skip' ? 'is-skip' : ''}"><small title="${esc(head)}">${esc(head)}</small>
          <select data-col="${c}">${Object.entries(FIELD_LABEL).map(([k, v]) => `<option value="${k}" ${an.map[c] === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <em>${esc(String(sample(c)).slice(0, 26)) || '—'}</em></label>`;
      }).join('')}</div>`
      }
      ${isComm ? commSummary(plan) : bookSummary(plan)}
      <div class="imp__table">${isComm ? commTable(plan) : bookTable(plan)}</div>
      <footer class="imp__foot">
        <span class="imp__note">${!isComm && plan.newInsurers.length ? `${icon('alert', 14)} New insurer${plan.newInsurers.length > 1 ? 's' : ''}: ${plan.newInsurers.map(esc).join(', ')}. Set ${plan.newInsurers.length > 1 ? 'their' : 'its'} rates in Settings later.` : `${icon('shield', 14)} You can undo this right after.`}</span>
        <button type="button" class="btn btn--ink" data-go ${isComm ? (plan.matched ? '' : 'disabled') : plan.newPolicies ? '' : 'disabled'}>${
          isComm ? `Mark ${kes(plan.total)} as received` : `Add ${plan.newPolicies} ${plan.newPolicies === 1 ? 'policy' : 'policies'} to your book`
        }</button>
      </footer>`;

    $('[data-again]', box).onclick = drop;
    $$('[data-type]', box).forEach((b) => (b.onclick = () => ((type = b.dataset.type), review())));
    $$('[data-col]', box).forEach(
      (sel) =>
        (sel.onchange = () => {
          const c = Number(sel.dataset.col);
          if (sel.value !== 'skip') an.map = an.map.map((f, i) => (i !== c && f === sel.value ? 'skip' : f));
          an.map[c] = sel.value;
          review();
        })
    );
    $('[data-go]', box).onclick = () => {
      if (isComm) {
        const r = commitCommission(plan, read.name);
        m.close();
        location.hash = '#commission';
        toast(`${kes(r.total)} marked as received${plan.short ? ` · ${kes(plan.short)} short-paid, noted on the clients` : ''}`, { undo: r.undo, tone: 'leaf' });
      } else {
        const r = commitBook(an, plan, read.name);
        m.close();
        location.hash = '#book';
        toast(`${r.policies} ${r.policies === 1 ? 'policy' : 'policies'} added${r.clients ? ` · ${r.clients} new ${r.clients === 1 ? 'client' : 'clients'}` : ''}`, { undo: r.undo, tone: 'leaf' });
      }
    };
  };

  drop();
}

function bookSummary(p) {
  return `<p class="imp__sum"><span><b>${p.newPolicies}</b> ${p.newPolicies === 1 ? 'policy' : 'policies'}</span><span><b>${p.newClients}</b> new ${p.newClients === 1 ? 'client' : 'clients'}</span><span><b>${p.existingClients}</b> already yours</span><span class="${p.skipped ? 'is-warn' : ''}"><b>${p.skipped}</b> skipped</span></p>`;
}
function commSummary(p) {
  return `<p class="imp__sum"><span><b>${p.matched}</b> matched</span><span><b>${kes(p.total, { compact: true })}</b> received</span><span class="${p.short ? 'is-warn' : ''}"><b>${kes(p.short, { compact: true })}</b> short-paid</span><span class="${p.unmatched ? 'is-warn' : ''}"><b>${p.unmatched}</b> not in your book</span></p>`;
}
const chip = (st) => `<span class="chip chip--${STATUS[st][1]}">${STATUS[st][0]}</span>`;

function bookTable(p) {
  const rows = p.rows.slice(0, 40);
  return `<table class="tbl"><thead><tr><th>Status</th><th>Client</th><th>Class</th><th>Insurer</th><th>Plate / policy</th><th>Expires</th><th class="num">Premium</th></tr></thead><tbody>${rows
    .map(({ r, ...x }) => {
      const ins = x.insurerId ? store.insurer(x.insurerId).name : r.insurer || '—';
      return `<tr class="${x.status === 'skip' ? 'is-skip' : ''}"><td>${chip(x.status)}${x.note && x.status !== 'have' ? `<small>${esc(x.note)}</small>` : ''}</td>
        <td><b>${esc(x.name || r.name || '—')}</b>${r.phone ? `<small>${esc(r.phone)}</small>` : ''}</td>
        <td>${x.cls ? `<span class="pill" style="--c:${CLASSES[x.cls].color};--t:${CLASSES[x.cls].tint}">${CLASSES[x.cls].label}</span>` : '—'}</td>
        <td>${esc(ins)}</td>
        <td>${r.reg ? `<span class="plate">${esc(r.reg)}</span>` : ''}${r.policyNo ? `<small class="mono">${esc(r.policyNo)}</small>` : ''}</td>
        <td>${x.end ? fmtDate(x.end, { year: true }) : '—'}</td>
        <td class="num">${r.premium ? kes(r.premium) : '—'}</td></tr>`;
    })
    .join('')}</tbody></table>${p.rows.length > rows.length ? `<p class="imp__more">…and ${p.rows.length - rows.length} more rows</p>` : ''}`;
}

function commTable(p) {
  const rows = p.rows.slice(0, 40);
  return `<table class="tbl"><thead><tr><th>Status</th><th>Client</th><th>Plate / policy</th><th class="num">Expected</th><th class="num">Paid</th></tr></thead><tbody>${rows
    .map(
      (x) => `<tr><td>${chip(x.status)}</td><td><b>${esc(x.client || '—')}</b></td>
        <td>${x.r.reg ? `<span class="plate">${esc(x.r.reg)}</span>` : ''}<small class="mono">${esc(x.r.policyNo || '')}</small></td>
        <td class="num">${x.expected ? kes(x.expected) : '—'}</td>
        <td class="num"><b>${kes(x.paid)}</b>${x.status === 'short' ? `<small class="warn">${kes(x.expected - x.paid)} short</small>` : ''}</td></tr>`
    )
    .join('')}</tbody></table>${p.rows.length > rows.length ? `<p class="imp__more">…and ${p.rows.length - rows.length} more lines</p>` : ''}`;
}
