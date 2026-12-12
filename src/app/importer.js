// IMPORT: bring a book in from wherever it lives. An Excel sheet or a CSV, or a PDF an insurer sent
// (a renewal list, a commission statement, a policy schedule). Everything is read on this device.

import { store } from './store.js';
import { CLASSES, MOTOR_USES, uid, todayISO, addYears, addDays } from './domain.js';
import { sampleInsurers } from './sample.js';
import { requote } from './actions.js';

/* ═══════════ reading a file into rows ═══════════ */
const MAX_FILE = 25 * 1024 * 1024; // a renewal list or a statement is never this big
const MAX_PART = 80 * 1024 * 1024; // how far one part of an Excel file may unpack (stops a "zip bomb")

export async function readFile(file) {
  const name = file.name || 'file';
  if (file.size > MAX_FILE) throw new Error('That file is over 25 MB. Split it into smaller files, or save just the sheet you need.');
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || file.type === 'application/pdf') return readPDF(file, name);
  if (ext === 'xlsx' || ext === 'xlsm') return { name, kind: 'excel', rows: await readXLSX(file) };
  if (ext === 'xls') throw new Error('That is an older Excel file (.xls). Open it in Excel, choose File › Save As › Excel Workbook (.xlsx) or CSV, then drop it here.');
  if (ext === 'csv' || ext === 'txt' || ext === 'tsv' || (file.type || '').startsWith('text/')) return { name, kind: 'csv', rows: parseCSV(await file.text()) };
  throw new Error('Lapse reads Excel (.xlsx), CSV and PDF files.');
}

// CSV with quotes, any of the usual separators, and line breaks inside quoted cells
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 8);
  const seps = [',', ';', '\t', '|'];
  const sep = seps.map((s) => ({ s, n: sample.map((l) => l.split(s).length - 1) })).filter((x) => x.n[0] > 0).sort((a, b) => Math.min(...b.n) - Math.min(...a.n))[0]?.s || ',';
  const rows = [];
  let row = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) row.push(cur.trim()), (cur = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur.trim());
      rows.push(row);
      row = [];
      cur = '';
    } else cur += c;
  }
  if (cur || row.length) row.push(cur.trim()), rows.push(row);
  return rows;
}

/* an .xlsx is a zip of XML files: read the first sheet without any library */
async function readXLSX(file) {
  const files = unzip(new Uint8Array(await file.arrayBuffer()));
  const xml = async (path) => {
    const f = files.get(path);
    if (!f) return null;
    return new DOMParser().parseFromString(new TextDecoder().decode(await inflate(f)), 'application/xml');
  };
  let target = 'xl/worksheets/sheet1.xml';
  const wb = await xml('xl/workbook.xml');
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const first = wb?.getElementsByTagName('sheet')[0];
  const rid = first?.getAttribute('r:id');
  if (rid && rels) for (const r of rels.getElementsByTagName('Relationship')) if (r.getAttribute('Id') === rid) target = `xl/${r.getAttribute('Target').replace(/^\/?xl\//, '')}`;
  const shared = [];
  const ss = await xml('xl/sharedStrings.xml');
  if (ss) for (const si of ss.getElementsByTagName('si')) shared.push([...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
  // which cell styles are dates, so serial numbers come out as dates
  const dateStyle = new Set();
  const st = await xml('xl/styles.xml');
  if (st) {
    const custom = {};
    for (const f of st.getElementsByTagName('numFmt')) custom[f.getAttribute('numFmtId')] = f.getAttribute('formatCode') || '';
    const isDateFmt = (id) => {
      const n = Number(id);
      if ((n >= 14 && n <= 22) || (n >= 45 && n <= 47) || (n >= 27 && n <= 36) || (n >= 50 && n <= 58)) return true;
      const code = (custom[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
      return /[dy]/i.test(code) && !/^[#0.,%\s]*$/.test(code);
    };
    const xfs = st.getElementsByTagName('cellXfs')[0];
    if (xfs) [...xfs.getElementsByTagName('xf')].forEach((xf, i) => isDateFmt(xf.getAttribute('numFmtId')) && dateStyle.add(i));
  }
  const sheet = await xml(target);
  if (!sheet) throw new Error('Lapse could not find a sheet in this Excel file.');
  const rows = [];
  for (const row of sheet.getElementsByTagName('row')) {
    const cells = [];
    for (const c of row.getElementsByTagName('c')) {
      const col = colIndex(c.getAttribute('r'));
      const t = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      let val = v;
      if (t === 's') val = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
      else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
      else if (!t || t === 'n') val = v !== '' && dateStyle.has(Number(c.getAttribute('s') || 0)) ? serialToISO(Number(v)) : v;
      cells[col] = String(val).trim();
    }
    rows[Number(row.getAttribute('r')) - 1] = Array.from(cells, (x) => x ?? '');
  }
  return Array.from(rows, (r) => r || []);
}
const colIndex = (ref = 'A1') => {
  let n = 0;
  for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
const serialToISO = (n) => (n > 20000 && n < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10) : String(n));

function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let end = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('This Excel file looks damaged or password-protected.');
  const count = dv.getUint16(end + 10, true);
  let p = dv.getUint32(end + 16, true);
  const dec = new TextDecoder();
  const files = new Map();
  for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    files.set(name, { method, data: u8.subarray(start, start + size) });
    p += 46 + nlen + elen + clen;
  }
  return files;
}
async function inflate({ method, data }) {
  if (method === 0) return data;
  // unpack in pieces, and stop if one part grows far past anything a real workbook holds
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_PART) {
      reader.cancel().catch(() => {});
      throw new Error('This Excel file unpacks to far more than a book could hold, so Lapse stopped reading it.');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/* a PDF: pull the text out with pdf.js (loaded only when a PDF arrives) and rebuild its lines and columns */
async function readPDF(file, name) {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  let doc;
  try {
    // only the text is read: no scripts, no forms, no fonts compiled into code
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, enableXfa: false, disableFontFace: true, stopAtErrors: false }).promise;
  } catch (e) {
    throw new Error(/password/i.test(e?.message || '') ? 'This PDF is password-protected. Open it, save a copy without the password, then drop that here.' : 'Lapse could not open this PDF.');
  }
  const rows = [];
  const lines = [];
  const pages = Math.min(doc.numPages, 80);
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n);
    const items = (await page.getTextContent()).items
      .filter((it) => it.str && it.str.trim())
      .map((it) => ({ x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.transform[3]) || 9, s: it.str }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const groups = [];
    for (const it of items) {
      const g = groups.find((x) => Math.abs(x.y - it.y) <= Math.max(2, it.h * 0.4));
      if (g) g.items.push(it);
      else groups.push({ y: it.y, items: [it] });
    }
    groups.sort((a, b) => b.y - a.y);
    for (const g of groups) {
      g.items.sort((a, b) => a.x - b.x);
      const cells = [];
      for (const it of g.items) {
        const last = cells[cells.length - 1];
        const gap = last ? it.x - (last.x + last.w) : Infinity;
        if (last && gap < Math.max(3, it.h * 0.9)) {
          last.s += gap > it.h * 0.12 ? ` ${it.s}` : it.s;
          last.w = it.x + it.w - last.x;
        } else cells.push({ x: it.x, w: it.w, s: it.s });
      }
      const texts = cells.map((c) => c.s.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (!texts.length) continue;
      rows.push(texts);
      lines.push(texts.join('  '));
    }
  }
  if (!lines.length) throw new Error('This PDF has no readable text (it may be a scan). Lapse reads PDFs that were exported from a system, not photos of paper.');
  return { name, kind: 'pdf', pages: doc.numPages, rows, lines };
}

/* ═══════════ understanding the rows ═══════════ */
export const FIELD_LABEL = {
  skip: 'Skip',
  name: 'Client name',
  phone: 'Phone',
  email: 'Email',
  policyNo: 'Policy no.',
  insurer: 'Insurer',
  cls: 'Class',
  reg: 'Registration',
  make: 'Make',
  model: 'Model',
  start: 'Start date',
  end: 'Expiry date',
  premium: 'Premium',
  sum: 'Sum insured',
  commission: 'Commission',
  location: 'Location',
  kra: 'KRA PIN',
  idNo: 'ID number',
};
// most specific first: "Renewal premium" is a premium, "Renewal date" is an expiry
const HEADERS = [
  ['commission', /(commission|comm\b|brokerage)/i],
  ['premium', /(premium|gross ?amount|amount ?(due|payable)|^amount$|total ?due)/i],
  ['sum', /(sum ?(insured|assured)|^value$|vehicle ?value|cover ?amount|^limit)/i],
  ['policyNo', /(policy ?(no|number|#|ref)|pol\.? ?no|^policy$|cert(ificate)? ?no|cover ?note|debit ?note)/i],
  ['end', /(expir|end ?date|renewal|due ?date|valid ?(to|until|till)|to ?date|period ?to|^to$|maturity|cover ?ends?)/i],
  ['start', /(start|inception|commenc|effective|issue ?date|from ?date|period ?from|^from$)/i],
  ['phone', /(phone|mobile|^tel|telephone|cell|msisdn|whatsapp|contact ?(no|number))/i],
  ['email', /e-?mail/i],
  ['reg', /(reg(istration)?\.? ?(no|number)?$|plate|vehicle ?(no|reg)|car ?no)/i],
  ['insurer', /(insurer|underwriter|insurance ?(co|company)|carrier|^company$|^insurance$)/i],
  ['cls', /(class|^type$|policy ?type|product|cover ?type|line ?of|^cover$|^business$)/i],
  ['make', /^(make|vehicle ?make|vehicle|car)$/i],
  ['model', /^(model|vehicle ?model)$/i],
  ['kra', /(kra|\bpin\b)/i],
  ['idNo', /(id ?(no|number)|national ?id|passport)/i],
  ['location', /(location|town|city|address|branch|area|county)/i],
  ['name', /(client|customer|insured|policy ?holder|assured|proposer|^name$|full ?name|account ?name|member)/i],
];
const fieldOfHeader = (h = '') => {
  const t = String(h).trim();
  if (!t || t.length > 40) return null;
  return HEADERS.find(([, re]) => re.test(t))?.[0] || null;
};

const PLATE = /^K[A-Z]{2}\s?\d{3}\s?[A-Z]?$|^KM[A-Z]{2}\s?\d{3}\s?[A-Z]$|^GK\s?[A-Z]?\s?\d{3,4}\s?[A-Z]?$/i;
const PLATE_IN = /\bK[A-Z]{2}\s?\d{3}\s?[A-Z]?\b|\bKM[A-Z]{2}\s?\d{3}\s?[A-Z]\b/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^(?:\+?254|0)?[17]\d{8}$/;
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

// Kenyan paperwork writes 07/12/2026 for 7 December: day first, always
export function parseDate(v, serial = false) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2,4})$/);
  if (m) return ymd(yr(+m[3]), +m[2], +m[1]);
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-/.]+([a-z]{3,9})\.?[\s\-/.,]+(\d{2,4})$/i);
  if (m && monthOf(m[2])) return ymd(yr(+m[3]), monthOf(m[2]), +m[1]);
  m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (m && monthOf(m[1])) return ymd(+m[3], monthOf(m[1]), +m[2]);
  // a bare number is only an Excel date where the column is known to hold dates
  if (serial && /^\d{5}(\.\d+)?$/.test(s)) {
    const iso = serialToISO(Number(s));
    return /^\d{4}-/.test(iso) ? iso : null;
  }
  return null;
}
const yr = (y) => (y < 100 ? 2000 + y : y);
const monthOf = (w) => MONTHS[w.slice(0, 4).toLowerCase()] || MONTHS[w.slice(0, 3).toLowerCase()];
const ymd = (y, mo, d) => {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1950 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1 ? dt.toISOString().slice(0, 10) : null;
};
export function parseAmount(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s);
  s = s.replace(/k\s?shs?\.?|kes|\/=|sh\.?\s/gi, '').replace(/[,\s]/g, '').replace(/[()]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.abs(Number(s));
  return neg ? -n : n;
}

const CLASS_WORDS = [
  ['motor', /(motor|vehicle|\bcar\b|private|comprehensive|third ?party|\btpo\b|\btpft\b|\bpsv\b|matatu|taxi|boda|commercial|saloon|pick ?up|lorry|truck)/i],
  ['medical', /(medical|health|inpatient|outpatient|afya|nhif|\bsha\b|dental|optical|maternity)/i],
  ['life', /(life|education|endowment|funeral|last ?expense|whole ?life|term ?assurance|pension|annuity|investment ?plan)/i],
  ['wiba', /(wiba|work ?injury|employer.?s? liability|\bgpa\b|group personal accident)/i],
  ['travel', /travel/i],
  ['property', /(fire|property|domestic|home|house|burglary|all ?risks?|perils|contents|building|stock|theft)/i],
];
export const classify = (text = '', reg = '') => CLASS_WORDS.find(([, re]) => re.test(text))?.[0] || (reg ? 'motor' : 'other');

const ALIASES = [
  ['jhealth', /jubilee\s*health/i],
  ['jubilee', /jubilee/i],
  ['icea', /icea|lion of kenya/i],
  ['oldmutual', /old\s*mutual|\buap\b/i],
  ['sanlam', /sanlam|allianz/i],
  ['britam', /britam|british[-\s]american/i],
  ['cic', /\bcic\b/i],
  ['apa', /\bapa\b/i],
  ['madison', /madison/i],
  ['aar', /\baar\b/i],
  ['ga', /\bga\b|ga\s*insurance/i],
  ['heritage', /heritage/i],
];
function findInsurer(text, cls) {
  const t = String(text || '').trim();
  if (!t) return null;
  const s = store.s;
  const byName = s.insurers.find((i) => i.name.toLowerCase() === t.toLowerCase() || i.code.toLowerCase() === t.toLowerCase());
  if (byName) return byName.id;
  for (const [id, re] of ALIASES) {
    if (!re.test(t)) continue;
    if (id === 'jubilee' && cls === 'medical' && s.insurers.some((i) => i.id === 'jhealth')) return 'jhealth';
    if (s.insurers.some((i) => i.id === id)) return id;
  }
  return s.insurers.find((i) => t.toLowerCase().includes(i.name.toLowerCase().split(' ')[0]))?.id || null;
}

const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const digits = (x) => String(x || '').replace(/\D/g, '').replace(/^254/, '0').replace(/^(?=[17]\d{8}$)/, '0');
const titleCase = (t) => String(t).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());

/* guess what each column holds, from its header or, failing that, from what is in it */
function guessColumns(header, body) {
  const width = Math.max(header.length, ...body.slice(0, 40).map((r) => r.length));
  const map = [];
  for (let c = 0; c < width; c++) map[c] = fieldOfHeader(header[c]) || 'skip';
  const vals = (c) => body.slice(0, 60).map((r) => r[c]).filter((v) => v !== undefined && String(v).trim() !== '');
  const share = (c, test) => {
    const v = vals(c);
    return v.length ? v.filter(test).length / v.length : 0;
  };
  for (let c = 0; c < width; c++) {
    if (map[c] !== 'skip') continue;
    if (share(c, (v) => PLATE.test(String(v).trim())) > 0.6) map[c] = 'reg';
    else if (share(c, (v) => EMAIL.test(String(v).trim())) > 0.6) map[c] = 'email';
    else if (share(c, (v) => PHONE.test(String(v).replace(/[\s\-()]/g, ''))) > 0.6) map[c] = 'phone';
    else if (share(c, (v) => parseDate(v)) > 0.7) map[c] = 'date?';
    else if (share(c, (v) => parseAmount(v) !== null && parseAmount(v) >= 100) > 0.7) map[c] = 'amount?';
    else if (share(c, (v) => /^[a-z][a-z'.\-]+(\s+[a-z&'.\-]+){1,4}$/i.test(String(v).trim())) > 0.6 && !map.includes('name')) map[c] = 'name';
  }
  // unlabelled dates: the later one is the expiry
  const dateCols = map.map((f, c) => (f === 'date?' ? c : -1)).filter((c) => c >= 0);
  if (dateCols.length) {
    const avg = (c) => {
      const d = vals(c).map(parseDate).filter(Boolean).map((x) => Date.parse(x));
      return d.reduce((a, b) => a + b, 0) / (d.length || 1);
    };
    dateCols.sort((a, b) => avg(a) - avg(b));
    dateCols.forEach((c, i) => (map[c] = i === dateCols.length - 1 && !map.includes('end') ? 'end' : !map.includes('start') ? 'start' : 'skip'));
  }
  // unlabelled amounts: the biggest is the sum insured, then the premium
  const amtCols = map.map((f, c) => (f === 'amount?' ? c : -1)).filter((c) => c >= 0);
  if (amtCols.length) {
    const med = (c) => {
      const a = vals(c).map(parseAmount).filter((x) => x !== null).sort((x, y) => x - y);
      return a[Math.floor(a.length / 2)] || 0;
    };
    amtCols.sort((a, b) => med(b) - med(a));
    amtCols.forEach((c, i) => {
      if (amtCols.length > 1 && i === 0 && med(c) >= 200000 && !map.includes('sum')) map[c] = 'sum';
      else if (!map.includes('premium')) map[c] = 'premium';
      else map[c] = 'skip';
    });
  }
  // never two columns for the same field
  const seen = new Set();
  return map.map((f) => (f === 'skip' || !seen.has(f) ? (seen.add(f), f) : 'skip'));
}

/* turn rows into a picture of what the file is */
export function analyse(read) {
  const rows = read.rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some(Boolean));
  if (!rows.length) return { type: 'empty', header: [], map: [], body: [] };
  // the header: the row near the top that names the most known fields
  let hIdx = -1;
  let best = 1;
  rows.slice(0, 25).forEach((r, i) => {
    const score = r.filter((c) => fieldOfHeader(c) && !parseDate(c) && parseAmount(c) === null).length;
    if (score > best) (best = score), (hIdx = i);
  });
  const header = hIdx >= 0 ? rows[hIdx] : [];
  const hKey = header.map(norm).join('|');
  const body = rows.slice(hIdx + 1).filter((r) => r.map(norm).join('|') !== hKey && !/^(grand\s*)?total|^sub\s*-?total|^page \d+/i.test(r[0] || ''));
  const map = guessColumns(header, body);
  // an insurer's own list names the insurer once, in its title or the file name, not on every row
  const docInsurer = map.includes('insurer') ? '' : store.insurer(findInsurer(`${read.name} ${(read.lines || rows.slice(0, 4).map((r) => r.join(' '))).slice(0, 6).join(' ')}`) || '').name;
  const text = `${read.name} ${(read.lines || []).slice(0, 60).join(' ')} ${header.join(' ')}`.toLowerCase();
  const has = (f) => map.includes(f);
  let type = 'book';
  if (has('commission') && (has('policyNo') || has('reg')) && !has('phone') && !has('email')) type = 'commission';
  else if (/commission\s*(statement|report|advice|payment)/.test(text) && (has('policyNo') || has('reg') || has('premium'))) type = 'commission';
  else if (read.kind === 'pdf' && (!has('name') || body.length < 2)) {
    const sched = scheduleFromLines(read.lines || []);
    if (sched) return { type: 'schedule', header, map, body, schedule: sched, docInsurer: docInsurer === 'Unknown insurer' ? '' : docInsurer };
  }
  return { type, header, map, body, docInsurer: docInsurer === 'Unknown insurer' ? '' : docInsurer };
}

/* a policy schedule PDF: one policy laid out as "Label: value" lines */
function scheduleFromLines(lines) {
  const all = lines.join('\n');
  const get = (re) => all.match(re)?.[1]?.trim() || '';
  const name = get(/(?:insured|policy ?holder|name of insured|client)\s*[:\-]?\s*([A-Z][A-Za-z.'&\- ]{3,60})/i);
  const policyNo = get(/policy\s*(?:no\.?|number)\s*[:\-]?\s*([A-Z0-9/\-]{5,30})/i);
  const reg = (all.match(PLATE_IN) || [''])[0].toUpperCase();
  const period = all.match(/(?:period|from)[^\n]*?(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})[^\n]*?(?:to|-|–)\s*(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i);
  const end = period ? parseDate(period[2]) : parseDate(get(/(?:expiry|expires|end date|valid until)\s*(?:date)?\s*[:\-]?\s*([0-9A-Za-z/.\- ]{6,20})/i));
  const start = period ? parseDate(period[1]) : null;
  const premium = parseAmount(get(/(?:total\s*premium|premium\s*payable|gross\s*premium|premium)\s*(?:\(kes\))?\s*[:\-]?\s*(?:kes|ksh)?\.?\s*([\d,]+(?:\.\d+)?)/i));
  const insurerLine = lines.slice(0, 8).join(' ');
  if (!(policyNo || reg) || !(end || premium)) return null;
  return { name, policyNo, reg, start, end, premium, insurer: insurerLine, cls: classify(all, reg), phone: '', email: '' };
}

/* ═══════════ plans: what importing would do ═══════════ */
const pick = (row, map, f) => {
  const c = map.indexOf(f);
  return c >= 0 ? String(row[c] ?? '').trim() : '';
};

export function planBook(an) {
  const s = store.s;
  const recs = an.type === 'schedule' ? [an.schedule] : an.body.map((r) => recordOf(r, an.map));
  const out = { rows: [], newClients: 0, newPolicies: 0, existingClients: 0, skipped: 0, newInsurers: new Set() };
  const seenClients = new Map();
  const seenPolicies = new Set(s.policies.map((p) => norm(p.policyNo)).filter(Boolean));
  const seenPlates = new Set(s.policies.filter((p) => p.d?.reg).map((p) => `${norm(p.d.reg)}|${p.insurerId}`));
  for (const r of recs) {
    if (!r) continue;
    if (!r.insurer && an.docInsurer) r.insurer = an.docInsurer;
    const row = { r, status: 'new', note: '' };
    out.rows.push(row);
    const name = r.name || (r.reg ? `Vehicle ${r.reg.toUpperCase()}` : '');
    if (!name) {
      row.status = 'skip';
      row.note = 'no client name';
      out.skipped++;
      continue;
    }
    let end = r.end || (r.start ? addDays(addYears(r.start, 1), -1) : null);
    if (!end) {
      row.status = 'skip';
      row.note = 'no expiry date';
      out.skipped++;
      continue;
    }
    row.end = end;
    const cls = r.cls ? classify(r.cls, r.reg) : classify(`${r.make} ${r.model}`, r.reg);
    row.cls = cls;
    const insId = findInsurer(r.insurer, cls);
    row.insurerId = insId;
    if (!insId && r.insurer) out.newInsurers.add(titleCase(r.insurer.trim()).slice(0, 40));
    // already in the book?
    const pkey = norm(r.policyNo);
    const plateKey = r.reg ? `${norm(r.reg)}|${insId}` : '';
    if ((pkey && seenPolicies.has(pkey)) || (plateKey && seenPlates.has(plateKey))) {
      row.status = 'have';
      row.note = 'already in your book';
      out.skipped++;
      continue;
    }
    if (pkey) seenPolicies.add(pkey);
    if (plateKey) seenPlates.add(plateKey);
    // the client: matched by phone first, then by name
    const ph = digits(r.phone);
    const existing = s.clients.find((c) => (ph && digits(c.phone) === ph) || norm(c.name) === norm(name));
    const ckey = ph || norm(name);
    if (existing) {
      row.client = existing.name;
      row.status = 'existing';
      if (!seenClients.has(ckey)) out.existingClients++;
    } else if (!seenClients.has(ckey)) out.newClients++;
    seenClients.set(ckey, true);
    row.name = existing?.name || name;
    out.newPolicies++;
  }
  out.newInsurers = [...out.newInsurers];
  return out;
}

function recordOf(row, map) {
  const g = (f) => pick(row, map, f);
  const reg = (g('reg') || (row.join(' ').match(PLATE_IN) || [''])[0]).toUpperCase().replace(/\s+/g, ' ').trim();
  return {
    name: titleCase(g('name').replace(/\s+/g, ' ')),
    phone: g('phone'),
    email: g('email'),
    policyNo: g('policyNo'),
    insurer: g('insurer'),
    cls: g('cls'),
    reg,
    make: g('make'),
    model: g('model'),
    start: parseDate(g('start'), true),
    end: parseDate(g('end'), true),
    premium: parseAmount(g('premium')),
    sum: parseAmount(g('sum')),
    commission: parseAmount(g('commission')),
    location: g('location'),
    kra: g('kra'),
    idNo: g('idNo'),
  };
}

/* do it: clients, insurers and policies go into the book; returns how to undo */
export function commitBook(an, plan, fileName) {
  const s = store.s;
  const before = structuredClone(s);
  const base = sampleInsurers()[0];
  const newIns = {};
  const ensureInsurer = (text, cls) => {
    const found = findInsurer(text, cls);
    if (found) return found;
    const name = titleCase(String(text || 'Insurer not set').trim()).slice(0, 40);
    if (newIns[name]) return newIns[name];
    const ins = { ...structuredClone(base), id: uid('i'), name, code: name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'INS', classes: Object.keys(CLASSES), active: true, note: 'Added by an import. Set its rates in Settings.', watch: false };
    s.insurers.push(ins);
    newIns[name] = ins.id;
    return ins.id;
  };
  const year = todayISO().slice(0, 4);
  let clients = 0;
  let policies = 0;
  for (const row of plan.rows) {
    if (row.status === 'skip' || row.status === 'have') continue;
    const r = row.r;
    const ph = digits(r.phone);
    let c = s.clients.find((x) => (ph && digits(x.phone) === ph) || norm(x.name) === norm(row.name));
    if (!c) {
      c = {
        id: uid('c'), kind: /\b(ltd|limited|sacco|school|academy|company|enterprises?|group|hospital|church|bistro|hotel|logistics|pharmacy|traders?)\b/i.test(row.name) ? 'company' : 'person',
        name: row.name, phone: r.phone || '', email: r.email || '', location: r.location || '', kra: r.kra || '', idNo: r.idNo || '', dob: '', contact: '', notes: '',
        docs: { id: false, kra: !!r.kra, logbook: false }, createdAt: todayISO(), sample: false,
      };
      s.clients.push(c);
      clients++;
    } else {
      c.phone ||= r.phone || '';
      c.email ||= r.email || '';
      c.location ||= r.location || '';
    }
    const insurerId = ensureInsurer(r.insurer, row.cls);
    const ins = s.insurers.find((i) => i.id === insurerId);
    const p = {
      id: uid('p'), clientId: c.id, insurerId, cls: row.cls,
      policyNo: r.policyNo || `${ins?.code || 'INS'}/${year}/${Math.floor(10000 + Math.random() * 89999)}`,
      start: r.start || addYears(row.end, -1), end: row.end, premium: r.premium || 0, basic: 0, sumInsured: r.sum || 0,
      commissionPct: null, stage: 'upcoming', status: 'active', lastRenewedAt: null, notes: `Imported from ${fileName}`, d: {},
    };
    if (row.cls === 'motor') {
      const use = Object.keys(MOTOR_USES).find((k) => new RegExp(k, 'i').test(r.cls)) || (/taxi|uber|bolt/i.test(r.cls) ? 'taxi' : /psv|matatu/i.test(r.cls) ? 'psv' : 'private');
      const cover = /third|tpo/i.test(r.cls) ? (/fire|theft|tpft/i.test(r.cls) ? 'tpft' : 'tpo') : 'comprehensive';
      p.d = { reg: r.reg, make: r.make || '', model: r.model || '', year: null, use, cover, value: p.sumInsured, valuedOn: null, addOns: [], certIssued: true, certNo: '' };
      if (!p.premium && p.sumInsured) p.premium = requote(p).total;
      p.basic = Math.round(p.premium / (1 + (s.settings.levies.training + s.settings.levies.phcf) / 100));
    } else {
      p.basic = p.premium;
      if (row.cls === 'life') {
        p.d = { plan: 'Life policy', freq: 'annual', instalment: p.premium, nextDue: row.end };
        p.end = null;
      }
    }
    s.policies.push(p);
    policies++;
  }
  store.log({ clientId: null, policyId: null, type: 'note', text: `Imported ${policies} policies from ${fileName}` });
  store.save();
  return {
    clients,
    policies,
    undo: () => {
      store.s = before;
      store.save();
    },
  };
}

/* a commission statement: match each line to a policy, compare with what you expected */
export function planCommission(an) {
  const s = store.s;
  const recs = an.body.map((r) => recordOf(r, an.map));
  const out = { rows: [], matched: 0, total: 0, short: 0, unmatched: 0 };
  for (const r of recs) {
    const paid = r.commission ?? (an.map.includes('commission') ? null : r.premium);
    if (!paid || paid <= 0) continue;
    const p =
      (r.policyNo && s.policies.find((x) => norm(x.policyNo) === norm(r.policyNo))) ||
      (r.reg && s.policies.find((x) => x.d?.reg && norm(x.d.reg) === norm(r.reg))) ||
      null;
    const row = { r, paid, policy: p, client: p ? store.client(p.clientId)?.name : r.name || '' };
    if (!p) {
      row.status = 'none';
      out.unmatched++;
    } else {
      const open = s.ledger.filter((l) => l.policyId === p.id && !l.receivedAt);
      row.entries = open.map((l) => l.id);
      row.expected = open.reduce((a, l) => a + l.amount, 0);
      if (!open.length) row.status = 'paid';
      else if (Math.abs(row.expected - paid) <= Math.max(1, row.expected * 0.01)) row.status = 'ok';
      else row.status = paid < row.expected ? 'short' : 'over';
      if (open.length) {
        out.matched++;
        out.total += paid;
        if (row.status === 'short') out.short += row.expected - paid;
      }
    }
    out.rows.push(row);
  }
  return out;
}

export function commitCommission(plan, fileName) {
  const s = store.s;
  const before = structuredClone(s);
  const today = todayISO();
  let n = 0;
  let total = 0;
  for (const row of plan.rows) {
    if (!row.entries?.length) continue;
    for (const id of row.entries) {
      const l = s.ledger.find((x) => x.id === id);
      if (l && !l.receivedAt) {
        l.receivedAt = today;
        n++;
      }
    }
    total += row.paid;
    if (row.status === 'short') store.log({ clientId: row.policy.clientId, policyId: row.policy.id, type: 'payment', text: `Commission short-paid: received ${Math.round(row.paid).toLocaleString('en-KE')} of ${Math.round(row.expected).toLocaleString('en-KE')} (${fileName})` });
  }
  store.log({ clientId: null, policyId: null, type: 'payment', text: `Commission statement ${fileName}: ${n} entries marked received` });
  store.save();
  return {
    n,
    total,
    undo: () => {
      store.s = before;
      store.save();
    },
  };
}
