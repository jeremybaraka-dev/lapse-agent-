// SETTINGS: the agent's profile, rhythm, levies, every insurer's rates and
// commission, and the data tools (backup, import, reset).

import { store } from '../store.js';
import { CLASSES, MOTOR_USES, uid, todayISO, addYears } from '../domain.js';
import { sampleInsurers } from '../sample.js';
import { esc, icon, enter, toast, confirmBox, download, roll, $, $$ } from '../ui.js';
import { requote } from '../actions.js';
import { openImport } from '../importui.js';
import { cpdHours } from '../care.js';
import { state as cloudState } from '../cloud.js';
import { openAccount } from '../account.js';
import { fmtDate, kes } from '../domain.js';

const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
const setPath = (obj, path, v) => {
  const ks = path.split('.');
  const last = ks.pop();
  const t = ks.reduce((o, k) => (o[k] ??= {}), obj);
  t[last] = v;
};

const field = (label, path, { type = 'text', suffix = '', step, wide = false } = {}) => {
  const v = get(store.s, path);
  return `<label class="fld ${wide ? 'fld--full' : ''}"><span>${label}</span><span class="${suffix ? 'money money--suffix' : ''}"><input data-path="${path}" type="${type}" ${step ? `step="${step}"` : ''} value="${esc(v ?? '')}" />${suffix ? `<i>${suffix}</i>` : ''}</span></label>`;
};

function insurerCard(ins, i) {
  const n = (k, extra = '') => `<input class="cell" data-ins="${ins.id}" data-key="${k}" inputmode="decimal" value="${esc(get(ins, k) ?? '')}" ${extra}/>`;
  return `
  <details class="ins ${ins.active ? '' : 'is-off'}" data-in="${i}">
    <summary>
      <span class="avatar avatar--sm">${esc(ins.code.slice(0, 2))}</span>
      <b>${esc(ins.name)}</b>
      <span class="ins__cls">${ins.classes.map((c) => `<i style="background:${CLASSES[c].color}" title="${CLASSES[c].label}"></i>`).join('')}</span>
      ${ins.watch ? '<span class="chip chip--clay">Watch list</span>' : ''}
      <span class="spacer"></span>
      <label class="switch" title="I place business with this insurer"><input type="checkbox" data-ins="${ins.id}" data-key="active" ${ins.active ? 'checked' : ''}/><span></span></label>
    </summary>
    <div class="ins__body">
      <div class="ins__row">
        <div class="fld"><span>Classes you place here</span><div class="chips">${Object.entries(CLASSES).map(([k, v]) => `<button type="button" class="chipbtn ${ins.classes.includes(k) ? 'is-on' : ''}" data-cls="${k}" data-insc="${ins.id}">${v.label}</button>`).join('')}</div></div>
      </div>
      <div class="ins__grid">
        <section>
          <h4>Commission %</h4>
          <div class="mini-grid">${Object.entries(CLASSES).map(([k, v]) => `<label><span>${v.label}</span>${n(`commission.${k}`)}</label>`).join('')}</div>
        </section>
        <section>
          <h4>Pays commission in about</h4>
          <label class="inline">${n('lagDays')}<span>days</span></label>
          <h4>Watch list</h4>
          <label class="chk"><input type="checkbox" data-ins="${ins.id}" data-key="watch" ${ins.watch ? 'checked' : ''}/> <span>Flag their clients at renewal (claims trouble, statutory management…)</span></label>
          <input class="cell cell--wide" data-ins="${ins.id}" data-key="note" placeholder="Why? (only you see this)" value="${esc(ins.note || '')}" />
        </section>
      </div>
      ${
        ins.classes.includes('motor')
          ? `<section class="ins__motor">
        <h4>Motor rates</h4>
        <table class="tbl tbl--rates">
          <thead><tr><th>Use</th><th>Comprehensive %</th><th>Minimum (KES)</th><th>Third party only (KES)</th></tr></thead>
          <tbody>${Object.entries(MOTOR_USES).map(([u, l]) => `<tr><td>${l}</td><td>${n(`motor.${u}.rate`)}</td><td>${n(`motor.${u}.min`)}</td><td>${n(`motor.${u}.tpo`)}</td></tr>`).join('')}</tbody>
        </table>
        <div class="mini-grid mini-grid--4">
          <label><span>TPFT %</span>${n('tpft.rate')}</label><label><span>TPFT minimum</span>${n('tpft.min')}</label>
          <label><span>Excess protector %</span>${n('addons.excess.rate')}</label><label><span>… minimum</span>${n('addons.excess.min')}</label>
          <label><span>PVT %</span>${n('addons.pvt.rate')}</label><label><span>… minimum</span>${n('addons.pvt.min')}</label>
          <label><span>Loss of use (flat)</span>${n('addons.lossOfUse.flat')}</label>
        </div>
      </section>`
          : ''
      }
    </div>
  </details>`;
}

export function renderSettings(root, _p, { quiet = false } = {}) {
  const s = store.s;
  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Your <em>setup</em></h1>
      <p class="vhead__sub">Changes save as you type. Everything stays on this device until you export it.</p>
    </div>
  </header>
  <div class="settings">
    <section class="card" data-in="1">
      <header class="card__head"><h2>You</h2><span class="muted">signs every message</span></header>
      <div class="grid3">
        ${field('Your name', 'settings.agent.name')}
        ${field('Agency', 'settings.agent.agency')}
        ${field('Phone', 'settings.agent.phone')}
        ${field('Email', 'settings.agent.email', { type: 'email' })}
        ${field('IRA licence no.', 'settings.agent.ira')}
      </div>
    </section>

    ${(() => {
      const a = s.settings.agent;
      const yr = new Date().getFullYear();
      const have = cpdHours(a, yr);
      const target = Number(a.cpdTarget) || 0;
      const rows = (a.cpd || []).map((x, i) => ({ ...x, i })).filter((x) => String(x.date).startsWith(String(yr))).sort((x, y) => String(y.date).localeCompare(String(x.date)));
      return `<section class="card" data-in="1">
      <header class="card__head"><h2>Your licence</h2><span class="muted">the IRA licence renews every year · training hours count towards it</span></header>
      <div class="grid3">
        ${field('Licence expires', 'settings.agent.licenceExpiry', { type: 'date' })}
        ${field('Professional indemnity expires', 'settings.agent.piExpiry', { type: 'date' })}
        ${field('Training hours a year (CPD)', 'settings.agent.cpdTarget', { type: 'number', suffix: 'hours' })}
      </div>
      <div class="cpd">
        <p class="cpd__k"><b>${have} of ${target || '—'} hours</b> logged for ${yr}<span class="age"><i style="--w:${target ? Math.min(100, (have / target) * 100) : 0}%" class="${target && have < target ? 'is-late' : ''}"></i></span></p>
        <ul class="ledger">${
          rows
            .map((x) => `<li><span class="dot" style="background:var(--jac)"></span><span class="ledger__main"><b>${esc(x.topic || 'Training')}</b><small>${fmtDate(x.date, { year: true })}</small></span><b class="ledger__amt">${x.hours} h</b><button type="button" class="icon-btn" data-cpd-del="${x.i}" aria-label="Remove">${icon('trash', 16)}</button></li>`)
            .join('') || '<li class="muted pad">No training logged this year yet.</li>'
        }</ul>
        <div class="cpd__add">
          <label class="fld"><span>Date</span><input type="date" data-cpd="date" value="${todayISO()}" /></label>
          <label class="fld"><span>What you covered</span><input data-cpd="topic" placeholder="e.g. Claims handling, AML, ethics" /></label>
          <label class="fld"><span>Hours</span><input type="number" min="0.5" step="0.5" data-cpd="hours" value="2" /></label>
          <button type="button" class="btn btn--soft" data-cpd-add>${icon('plus', 15)} Log hours</button>
        </div>
      </div>
    </section>`;
    })()}

    <section class="card" data-in="2">
      <header class="card__head"><h2>Messages</h2></header>
      <div class="fld"><span>Write reminders in</span>
        <div class="seg">${[
          ['en', 'English'],
          ['sw', 'Kiswahili'],
        ]
          .map(([k, l]) => `<button type="button" class="seg__b ${s.settings.lang === k ? 'is-on' : ''}" data-lang="${k}">${l}</button>`)
          .join('')}</div>
      </div>
      <div class="grid2">
        ${field('How clients pay (English)', 'settings.payInfo', { wide: true })}
        ${field('How clients pay (Kiswahili)', 'settings.payInfoSw', { wide: true })}
      </div>
    </section>

    <section class="card" data-in="3">
      <header class="card__head"><h2>Your rhythm</h2><span class="muted">when the helper speaks up</span></header>
      <div class="grid4">
        ${field('Start renewals', 'settings.window', { type: 'number', suffix: 'days before' })}
        ${field('Aim to close by', 'settings.closeBy', { type: 'number', suffix: 'days before' })}
        ${field('Life grace period', 'settings.graceDays', { type: 'number', suffix: 'days' })}
        ${field('Chase commission after', 'settings.chaseDays', { type: 'number', suffix: 'days' })}
      </div>
      <p class="hint">${icon('sparkle', 14)} Closing renewals a couple of weeks early leaves time for valuations, payment and the certificate. Some monthly life plans lapse after 14 days instead of 30: check the policy.</p>
    </section>

    <section class="card" data-in="4">
      <header class="card__head"><h2>Levies on motor quotes</h2><span class="muted">confirm current figures with your insurers</span></header>
      <div class="grid3">
        ${field('Training levy', 'settings.levies.training', { type: 'number', step: '0.01', suffix: '%' })}
        ${field('Policyholders Compensation Fund', 'settings.levies.phcf', { type: 'number', step: '0.01', suffix: '%' })}
        ${field('Stamp duty', 'settings.levies.stamp', { type: 'number', suffix: 'KES' })}
      </div>
    </section>

    <section class="card card--flush" data-in="5">
      <header class="card__head"><h2>Insurers</h2><span class="muted">${s.insurers.filter((i) => i.active).length} active · rates shipped with Lapse are samples</span></header>
      <div class="insurers">${s.insurers.map((ins, i) => insurerCard(ins, 6 + i)).join('')}</div>
      <div class="add-ins"><input placeholder="Add an insurer by name…" data-new-ins /><button type="button" class="btn btn--soft btn--sm" data-add-ins>${icon('plus', 15)} Add insurer</button></div>
    </section>

    ${(() => {
      const st = cloudState();
      return `<section class="card" data-in="6">
      <header class="card__head"><h2>Your account</h2><span class="muted">${!st.configured ? 'cloud sign-in not switched on yet' : st.signedIn ? 'your book saves to it after every change' : 'signed out'}</span></header>
      <div class="acct__row">
        <p>${!st.configured ? 'This copy of Lapse saves only in this browser. Once it is connected to Supabase, sign in here and the book follows you to every device.' : st.signedIn ? `Signed in as <b>${esc(st.email)}</b>.` : 'Sign in to keep your book in your account, safe if this phone or laptop is lost.'}</p>
        <button type="button" class="btn ${st.signedIn ? 'btn--ghost' : 'btn--ink'}" data-account>${st.signedIn ? 'Manage account' : 'Sign in'}</button>
      </div>
    </section>`;
    })()}

    <section class="card" data-in="7">
      <header class="card__head"><h2>Your data</h2><span class="muted">no login yet · it lives in this browser</span></header>
      <div class="data-acts">
        <button type="button" class="btn btn--ink" data-x="export">${icon('download', 16)} Export a backup</button>
        <label class="btn btn--soft">${icon('upload', 16)} Restore a backup<input type="file" accept="application/json,.json" data-x="import" hidden /></label>
        <button type="button" class="btn btn--soft" data-x="importer">${icon('upload', 16)} Import Excel, CSV or PDF</button>
        <button type="button" class="btn btn--ghost" data-x="template">${icon('doc', 16)} A starter template</button>
      </div>
      <div class="data-acts data-acts--danger">
        <button type="button" class="btn btn--ghost" data-x="reset">Reload the example book</button>
        <button type="button" class="btn btn--danger-ghost" data-x="empty">Start with an empty book</button>
      </div>
    </section>
  </div>`;

  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));

  // keep the opened insurer panel open across quiet re-renders
  root.oninput = (e) => {
    const t = e.target;
    if (t.dataset.path) {
      const num = t.type === 'number';
      setPath(store.s, t.dataset.path, num ? Number(t.value) || 0 : t.value);
      store.save(false);
      window.dispatchEvent(new Event('lapse:side'));
    }
    if (t.dataset.ins && t.dataset.key && t.type !== 'checkbox') {
      const ins = store.insurer(t.dataset.ins);
      const isNum = t.dataset.key !== 'note';
      setPath(ins, t.dataset.key, isNum ? Number(String(t.value).replace(/[^\d.]/g, '')) || 0 : t.value);
      store.save(false);
    }
  };
  root.onchange = async (e) => {
    const t = e.target;
    if (t.dataset.ins && t.type === 'checkbox') {
      store.insurer(t.dataset.ins)[t.dataset.key] = t.checked;
      store.save(false);
      t.closest('details').classList.toggle('is-off', t.dataset.key === 'active' ? !t.checked : t.closest('details').classList.contains('is-off'));
      toast(t.dataset.key === 'active' ? `${store.insurer(t.dataset.ins).name} ${t.checked ? 'switched on' : 'switched off'}` : t.checked ? 'Added to your watch list' : 'Removed from your watch list');
    }
    if (t.dataset.x === 'import' && t.files[0]) {
      try {
        if (t.files[0].size > 20 * 1024 * 1024) throw new Error('That file is over 20 MB: it is not a Lapse backup.');
        store.importJSON(await t.files[0].text());
        toast('Backup restored', { tone: 'leaf' });
      } catch (err) {
        toast(err.message || 'Could not read that file');
      }
      t.value = '';
    }
    if (t.dataset.x === 'csv' && t.files[0]) {
      const r = importCSV(await t.files[0].text());
      toast(r.added ? `Imported ${r.added} ${r.added === 1 ? 'policy' : 'policies'} for ${r.clients} ${r.clients === 1 ? 'client' : 'clients'}${r.skipped ? ` · ${r.skipped} rows skipped` : ''}` : r.error || 'Nothing to import', { tone: r.added ? 'leaf' : 'ink' });
    }
  };
  root.onclick = async (e) => {
    if (e.target.closest('[data-account]')) return openAccount();
    if (e.target.closest('[data-cpd-add]')) {
      const v = (k) => $(`[data-cpd="${k}"]`, root).value.trim();
      const hours = Number(v('hours')) || 0;
      if (!hours) return toast('Add the hours.');
      (store.s.settings.agent.cpd ??= []).push({ date: v('date') || todayISO(), topic: v('topic') || 'Training', hours });
      store.save();
      return toast(`${hours} training ${hours === 1 ? 'hour' : 'hours'} logged`, { tone: 'leaf' });
    }
    const cd = e.target.closest('[data-cpd-del]');
    if (cd) {
      store.s.settings.agent.cpd.splice(Number(cd.dataset.cpdDel), 1);
      store.save();
      return toast('Removed');
    }
    const lang = e.target.closest('[data-lang]');
    if (lang) {
      store.s.settings.lang = lang.dataset.lang;
      store.save(false);
      $$('[data-lang]', root).forEach((b) => b.classList.toggle('is-on', b === lang));
      return toast(lang.dataset.lang === 'sw' ? 'Reminders will be drafted in Kiswahili' : 'Reminders will be drafted in English');
    }
    const c = e.target.closest('[data-cls]');
    if (c) {
      const ins = store.insurer(c.dataset.insc);
      ins.classes = ins.classes.includes(c.dataset.cls) ? ins.classes.filter((x) => x !== c.dataset.cls) : [...ins.classes, c.dataset.cls];
      store.save(false);
      c.classList.toggle('is-on');
      return;
    }
    if (e.target.closest('[data-add-ins]')) {
      const input = $('[data-new-ins]', root);
      const name = input.value.trim();
      if (!name) return input.focus();
      const base = structuredClone(sampleInsurers()[0]);
      store.s.insurers.push({ ...base, id: uid('i'), name, code: name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'INS', active: true, note: '', watch: false });
      store.save();
      return toast(`${name} added. Open it to set the rates.`, { tone: 'leaf' });
    }
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === 'export') {
      download(`lapse-backup-${todayISO()}.json`, store.exportJSON());
      toast('Backup downloaded. Keep it somewhere safe.');
    }
    if (x.dataset.x === 'importer') return openImport();
    if (x.dataset.x === 'template') {
      download('lapse-import-template.csv', CSV_TEMPLATE, 'text/csv');
    }
    if (x.dataset.x === 'reset') {
      const ok = await confirmBox({ title: 'Reload the <em>example book</em>?', text: 'This replaces everything in this browser with the example clients and policies. Export a backup first if you have real data in here.', ok: 'Reload examples', danger: true });
      if (ok) {
        store.reset();
        toast('Example book reloaded');
      }
    }
    if (x.dataset.x === 'empty') {
      const ok = await confirmBox({ title: 'Start with an <em>empty book</em>?', text: 'All clients, policies, messages and commission entries are removed. Your profile, rhythm and insurer rates stay.', ok: 'Empty the book', danger: true });
      if (ok) {
        store.clearAll();
        toast('Empty book. Add your first client from “New”.');
      }
    }
  };
}

/* ---------------- CSV import ---------------- */
const CSV_TEMPLATE =
  'client,phone,email,class,insurer,policy_no,start,expiry,premium,sum_insured,reg,make,model,year,cover,use\n' +
  'Jane Wambui,0712 345 678,jane@example.com,motor,Britam,BRT/MV/2026/00001,2026-03-14,2027-03-13,58400,1450000,KDG 123A,Toyota,Axio,2017,comprehensive,private\n' +
  'Jane Wambui,0712 345 678,jane@example.com,medical,AAR,AAR/MD/2026/00002,2026-06-01,2027-05-31,64000,1000000,,,,,,\n';

function parseLine(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') out.push(cur), (cur = '');
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}
function parseDate(sv) {
  if (!sv) return null;
  let m = sv.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = sv.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

function importCSV(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { added: 0, error: 'The file needs a header row and at least one policy.' };
  const head = parseLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const col = (...ns) => head.findIndex((h) => ns.includes(h));
  const ix = {
    client: col('client', 'name', 'clientname', 'insured'), phone: col('phone', 'mobile'), email: col('email'), cls: col('class', 'type', 'line'),
    insurer: col('insurer', 'company', 'underwriter'), no: col('policyno', 'policy', 'policynumber'), start: col('start', 'startdate', 'from'),
    end: col('expiry', 'end', 'enddate', 'renewal', 'renewaldate', 'to'), premium: col('premium'), sum: col('suminsured', 'sum', 'value'),
    reg: col('reg', 'regno', 'registration', 'plate'), make: col('make'), model: col('model'), year: col('year', 'yom'), cover: col('cover'), use: col('use', 'usage'),
  };
  if (ix.client < 0 || ix.end < 0) return { added: 0, error: 'The file needs at least “client” and “expiry” columns.' };
  let added = 0;
  let skipped = 0;
  const newClients = new Set();
  const s = store.s;
  for (const line of lines.slice(1)) {
    const v = parseLine(line);
    const g = (k) => (ix[k] >= 0 ? v[ix[k]] || '' : '');
    const end = parseDate(g('end'));
    if (!g('client') || !end) {
      skipped++;
      continue;
    }
    let c = s.clients.find((x) => x.name.toLowerCase() === g('client').toLowerCase());
    if (!c) {
      c = { id: uid('c'), kind: /\b(ltd|limited|sacco|school|academy|company|enterprises|group)\b/i.test(g('client')) ? 'company' : 'person', name: g('client'), phone: g('phone'), email: g('email'), location: '', kra: '', idNo: '', dob: '', contact: '', notes: '', docs: { id: false, kra: false, logbook: false }, createdAt: todayISO(), sample: false };
      s.clients.push(c);
      newClients.add(c.id);
    }
    const insName = g('insurer');
    let ins = s.insurers.find((i) => insName && (i.name.toLowerCase().includes(insName.toLowerCase()) || insName.toLowerCase().includes(i.name.toLowerCase().split(' ')[0])));
    if (!ins) {
      ins = { ...structuredClone(sampleInsurers()[0]), id: uid('i'), name: insName || 'Unknown insurer', code: (insName || 'INS').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), note: '', watch: false };
      s.insurers.push(ins);
    }
    const raw = g('cls').toLowerCase();
    const cls = Object.keys(CLASSES).find((k) => raw.startsWith(k)) || (g('reg') ? 'motor' : 'other');
    const p = {
      id: uid('p'), clientId: c.id, insurerId: ins.id, cls, policyNo: g('no') || `${ins.code}/${todayISO().slice(0, 4)}/${Math.floor(10000 + Math.random() * 89999)}`,
      start: parseDate(g('start')) || addYears(end, -1), end, premium: Number(g('premium').replace(/[^\d.]/g, '')) || 0, basic: 0,
      sumInsured: Number(g('sum').replace(/[^\d.]/g, '')) || 0, commissionPct: null, stage: 'upcoming', status: 'active', lastRenewedAt: null, notes: '', d: {},
    };
    if (cls === 'motor') {
      const cover = /third|tpo/i.test(g('cover')) ? (/fire|theft|tpft/i.test(g('cover')) ? 'tpft' : 'tpo') : 'comprehensive';
      const use = Object.keys(MOTOR_USES).find((k) => g('use').toLowerCase().startsWith(k)) || 'private';
      p.d = { reg: g('reg').toUpperCase(), make: g('make'), model: g('model'), year: Number(g('year')) || null, use, cover, value: p.sumInsured, valuedOn: null, addOns: [], certIssued: true, certNo: '' };
      if (!p.premium) p.premium = requote(p).total;
      p.basic = Math.round(p.premium / (1 + (s.settings.levies.training + s.settings.levies.phcf) / 100));
    } else {
      p.basic = p.premium;
      if (cls === 'life') {
        p.d = { plan: 'Life policy', freq: 'annual', instalment: p.premium, nextDue: end };
        p.end = null;
      }
    }
    s.policies.push(p);
    added++;
  }
  store.save();
  return { added, skipped, clients: newClients.size };
}
