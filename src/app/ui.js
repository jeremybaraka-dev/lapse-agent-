// Small UI toolkit for the desk: escaping, icons, toasts, dialogs, number tweens.

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- icons (24px grid, stroke) ---------------- */
const P = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  book: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  renewals: '<path d="M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4"/>',
  quote: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h8"/>',
  commission: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
  messages: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 11h0M12 11h0M15 11h0"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  sms: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 7h6M9 17h6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  car: '<path d="M5 17h14M3 17v-4l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4M6 17v2M18 17v2"/><circle cx="7.5" cy="13.5" r="1.2"/><circle cx="16.5" cy="13.5" r="1.2"/>',
  medical: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M12 9v5M9.5 11.5h5"/>',
  life: '<path d="M3 12a9 9 0 0 1 18 0zM12 12v6a2 2 0 0 0 4 0"/>',
  property: '<path d="M3 21h18M5 21V10l7-5 7 5v11M10 21v-6h4v6"/>',
  wiba: '<path d="M4 15a8 8 0 0 1 16 0zM3 15h18v2H3zM12 7V4"/>',
  travel: '<path d="M10 14L3 11l1.5-1.5 6.5 1 5-5a2 2 0 0 1 3 3l-5 5 1 6.5L13.5 21 10.5 14"/>',
  other: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17h0"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowUp: '<path d="M7 17L17 7M8 7h9v9"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M4 20h4l11-11-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  cake: '<path d="M4 21h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1.5 4 0M12 12V8M12 5.5a1 1 0 0 0 1-1C13 3.5 12 2 12 2s-1 1.5-1 2.5a1 1 0 0 0 1 1"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.5-1-1.4-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4M3 21h18"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  snooze: '<path d="M12 21a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM12 9v4l2.5 1.5M5 3L2 6M19 3l3 3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  claim: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16h0"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h11v4"/><path d="M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1.2"/>',
  lead: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M18 8v6M15 11h6"/>',
  marine: '<path d="M12 3v12M8 7h8M5 13a7 7 0 0 0 14 0M3 21c2-1 4-1 6 0s4 1 6 0 4-1 6 0"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
};
export const icon = (name, size = 18) =>
  `<svg class="i i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.doc}</svg>`;

export const CLASS_ICON = { motor: 'car', medical: 'medical', life: 'life', property: 'property', wiba: 'wiba', travel: 'travel', marine: 'marine', other: 'other' };

/* ---------------- roll text for buttons (Shanaya-style hover) ---------------- */
export const roll = (text) => `<span class="roll"><span>${text}</span><span aria-hidden="true">${text}</span></span>`;

/* ---------------- toast with optional undo ---------------- */
let toastTimer;
export function toast(msg, { undo, tone = 'ink' } = {}) {
  let t = $('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.append(t);
  }
  t.className = `toast toast--${tone}`;
  t.innerHTML = `<span class="toast__dot"></span><span class="toast__msg">${esc(msg)}</span>${undo ? '<button class="toast__undo" type="button">Undo</button>' : ''}`;
  if (undo) $('.toast__undo', t).onclick = () => {
    undo();
    t.classList.remove('is-on');
  };
  requestAnimationFrame(() => t.classList.add('is-on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), undo ? 6000 : 3200);
}

/* ---------------- modal dialog ---------------- */
export function modal({ title, body, wide = false, onOpen, className = '' }) {
  const d = document.createElement('dialog');
  d.className = `dlg ${wide ? 'dlg--wide' : ''} ${className}`;
  d.innerHTML = `
    <div class="dlg__card">
      <header class="dlg__head"><h2>${title}</h2><button class="dlg__x" type="button" aria-label="Close">${icon('x')}</button></header>
      <div class="dlg__body">${body}</div>
    </div>`;
  document.body.append(d);
  const close = () => {
    d.classList.add('is-closing');
    setTimeout(() => d.close(), reduce ? 0 : 180);
  };
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => {
    if (e.target === d) close();
  });
  $('.dlg__x', d).onclick = close;
  d.showModal();
  onOpen?.(d, close);
  return { el: d, close };
}

export function confirmBox({ title, text, ok = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const m = modal({
      title,
      body: `<p class="dlg__text">${text}</p>
        <div class="dlg__foot"><button class="btn btn--ghost" data-no type="button">Cancel</button><button class="btn ${danger ? 'btn--danger' : 'btn--ink'}" data-yes type="button">${ok}</button></div>`,
    });
    let answered = false;
    $('[data-yes]', m.el).onclick = () => {
      answered = true;
      resolve(true);
      m.close();
    };
    $('[data-no]', m.el).onclick = () => m.close();
    m.el.addEventListener('close', () => !answered && resolve(false));
  });
}

/* ---------------- numbers that count up ---------------- */
export function countUp(root = document, instant = false) {
  $$('[data-count]', root).forEach((el) => {
    const to = Number(el.dataset.count) || 0;
    const fmt = el.dataset.fmt || 'kes';
    const out = (v) => (fmt === 'kes' ? `KES ${Math.round(v).toLocaleString('en-KE')}` : fmt === 'compact' ? compact(v) : Math.round(v).toLocaleString('en-KE'));
    if (reduce || instant) return (el.textContent = out(to));
    const t0 = performance.now();
    const dur = 900 + Math.min(600, Math.log10(Math.max(10, to)) * 90);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 4);
      el.textContent = out(to * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
const compact = (v) => {
  v = Math.round(v);
  if (v >= 1e6) return `KES ${(v / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (v >= 1e4) return `KES ${Math.round(v / 1e3)}K`;
  return `KES ${v.toLocaleString('en-KE')}`;
};

/* ---------------- staggered entrance for freshly rendered views ---------------- */
export function enter(root) {
  if (reduce) return;
  $$('[data-in]', root).forEach((el, i) => {
    el.style.setProperty('--i', el.dataset.in === '' ? i : el.dataset.in);
    el.classList.remove('is-in');
    void el.offsetWidth;
    el.classList.add('is-in');
  });
}

export const download = (name, text, type = 'application/json') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
