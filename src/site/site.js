import '@fontsource-variable/manrope';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/caveat/600.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import './site.css';
import './mobile.css';
import './cases.css';
import './photos.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { motorQuote } from '../app/calc.js';
import { sampleInsurers, DEFAULT_SETTINGS } from '../app/sample.js';
import { fmtDate, addDays, todayISO } from '../app/domain.js';

gsap.registerPlugin(ScrollTrigger);
document.documentElement.classList.add('js');

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// a reload always starts at the top: the intro plays on the hero, and a restored scroll can't leave the scenes out of step
// (through ScrollTrigger: it remembers the setting it found at start-up and puts that back on every refresh)
ScrollTrigger.clearScrollMemory('manual');
window.scrollTo(0, 0);
const desktop = () => innerWidth > 900;
const kes = (n) => `KES ${Math.round(n).toLocaleString('en-KE')}`;

/* ═══════════ text splitting (keeps <em>, <i>, <span class="hl">…) ═══════════ */
function splitWords(root) {
  let i = 0;
  const walk = (node) => {
    const frag = document.createDocumentFragment();
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) return frag.append(document.createTextNode(' '));
          const w = document.createElement('span');
          w.className = 'sw';
          const inner = document.createElement('span');
          inner.textContent = part;
          inner.style.setProperty('--i', i++);
          w.append(inner);
          frag.append(w);
        });
      } else if (n.nodeType === 1) {
        if (n.tagName === 'SVG' || n.tagName === 'svg' || n.tagName === 'BR') return frag.append(n.cloneNode(true));
        const el = n.cloneNode(false);
        el.append(walk(n));
        frag.append(el);
      }
    });
    return frag;
  };
  const out = walk(root);
  root.textContent = '';
  root.append(out);
}
function splitLetters(el) {
  const text = el.textContent;
  el.innerHTML = [...text].map((ch, i) => `<span class="lc"><span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span></span>`).join('');
}
$$('[data-split]').forEach(splitWords);
$$('[data-letters]').forEach(splitLetters);

/* ═══════════ reveals ═══════════ */
const io = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  },
  { threshold: 0.18, rootMargin: '0px 0px -6% 0px' }
);
const watch = () => $$('[data-reveal], [data-split], [data-letters], [data-draw]').forEach((el) => {
  if (el.closest('.cover')) return;
  io.observe(el);
});
$$('[data-draw] path').forEach((p) => {
  const L = p.getTotalLength();
  p.style.strokeDasharray = L;
  p.style.strokeDashoffset = L;
});
const drawIO = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && ($$('path', e.target).forEach((p) => (p.style.strokeDashoffset = 0)), drawIO.unobserve(e.target))), { threshold: 0.4 });
$$('[data-draw]').forEach((el) => drawIO.observe(el));


/* ═══════════ smooth scroll ═══════════ */
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => {
    lenis.raf(t * 1000);
  });
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
$$('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    const t = id === '#top' ? 0 : $(id);
    if (t === null) return;
    e.preventDefault();
    if (!lenis) return typeof t === 'number' ? scrollTo(0, t) : t.scrollIntoView();
    lenis.scrollTo(t, { duration: 1.6, offset: typeof t === 'number' ? 0 : -20 });
  })
);

addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  lenis?.resize();
  ScrollTrigger.refresh();
});

/* ═══════════ header & announcement ═══════════ */
const hdr = $('.hdr');
let lastY = 0;
const onScroll = () => {
  const y = window.scrollY;
  hdr.classList.toggle('is-solid', y > 40);
  hdr.classList.toggle('is-hidden', y > lastY + 2 && y > 400);
  if (y < lastY - 2) hdr.classList.remove('is-hidden');
  lastY = y;
};
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ═══════════ phones: the menu, and one clear button at the foot ═══════════ */
{
  const btn = $('.hdr__menu');
  const menu = $('#mnav');
  const setOpen = (on) => {
    menu.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    document.documentElement.classList.toggle('menu-open', on);
    if (on) {
      lenis?.stop();
      requestAnimationFrame(() => menu.classList.add('is-open'));
      $('.mnav__x', menu).focus({ preventScroll: true });
    } else {
      menu.classList.remove('is-open');
      lenis?.start();
    }
  };
  btn.addEventListener('click', () => setOpen(menu.hidden));
  $('.mnav__x', menu).addEventListener('click', () => (setOpen(false), btn.focus({ preventScroll: true })));
  addEventListener('keydown', (e) => e.key === 'Escape' && !menu.hidden && setOpen(false));
  // a link closes the menu first, so the page can scroll to where it points
  $$('a', menu).forEach((a) => a.addEventListener('click', () => setOpen(false), { capture: true }));
  addEventListener('resize', () => innerWidth > 760 && !menu.hidden && setOpen(false));

  const cta = $('.mcta');
  const storeEl = $('.store');
  const ftrEl = $('.ftr');
  let raf = 0;
  const upd = () => {
    raf = 0;
    const show = storeEl.getBoundingClientRect().bottom < innerHeight * 0.35 && (!ftrEl || ftrEl.getBoundingClientRect().top > innerHeight * 0.9);
    if (show === cta.classList.contains('is-shown')) return;
    cta.classList.toggle('is-shown', show);
    cta.inert = !show;
  };
  addEventListener('scroll', () => (raf ||= requestAnimationFrame(upd)), { passive: true });
  upd();
}

/* ═══════════ phones: /03's branches are a stack of colour; tap a card to open it ═══════════ */
{
  const phone = matchMedia('(max-width: 760px)');
  const cards = $$('.bcard:not(.bcard--end)');
  const setOpen = (c) =>
    cards.forEach((x) => {
      x.classList.toggle('is-open', x === c);
      if (phone.matches) x.setAttribute('aria-expanded', String(x === c));
    });
  const wire = () =>
    cards.forEach((x) => {
      if (phone.matches) {
        x.tabIndex = 0;
        x.setAttribute('role', 'button');
        x.setAttribute('aria-expanded', String(x.classList.contains('is-open')));
      } else ['tabindex', 'role', 'aria-expanded'].forEach((k) => x.removeAttribute(k));
    });
  const flip = (x) => setOpen(x.classList.contains('is-open') ? null : x);
  cards.forEach((x) => {
    x.addEventListener('click', (e) => phone.matches && !e.target.closest('a') && flip(x));
    x.addEventListener('keydown', (e) => phone.matches && e.target === x && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), flip(x)));
  });
  setOpen(cards[0]);
  wire();
  phone.addEventListener('change', wire);
}

/* ═══════════ phones: the morning, as Up next and Done. Two things get done while you watch;
   each one leaves the list, and the next becomes the one in pink ═══════════ */
{
  const list = $('.mday__list');
  const items = $$('.mday__i');
  const tabs = $$('.mday__tab');
  const day = $('[data-md-date]');
  if (day) day.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  let shown = 'next';
  const paint = () => {
    const done = items.filter((i) => i.classList.contains('is-done'));
    $('[data-md-n="next"]').textContent = `(${items.length - done.length})`;
    $('[data-md-n="done"]').textContent = `(${done.length})`;
    const now = items.find((i) => !i.classList.contains('is-done'));
    items.forEach((i) => {
      const isDone = i.classList.contains('is-done');
      i.hidden = shown === 'done' ? !isDone : isDone;
      i.classList.toggle('is-now', i === now && shown === 'next');
    });
  };
  tabs.forEach((t) =>
    t.addEventListener('click', () => {
      shown = t.dataset.md;
      tabs.forEach((x) => (x.classList.toggle('is-on', x === t), x.setAttribute('aria-pressed', String(x === t))));
      paint();
    })
  );
  // one done: it slides out and closes up, then the counts move
  const finish = (it) => {
    if (reduce || shown !== 'next' || it.hidden) return (it.classList.add('is-done'), paint());
    const h = it.offsetHeight;
    it.animate(
      [
        { height: `${h}px`, opacity: 1, transform: 'none' },
        { height: `${h}px`, opacity: 0, transform: 'translateX(24px)', offset: 0.45 },
        { height: '0px', opacity: 0, transform: 'translateX(24px)', marginTop: '-10px' },
      ],
      { duration: 760, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }
    ).onfinish = () => (it.classList.add('is-done'), paint());
  };
  if (list) {
    paint();
    const ob = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting) return;
        ob.disconnect();
        [0, 1].forEach((k) => setTimeout(() => finish(items[k]), reduce ? 0 : 1600 + k * 1700));
      },
      { threshold: 0.45 }
    );
    ob.observe(list);
  }
}

/* ═══════════ cursor + magnetic buttons ═══════════ */
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !reduce) {
  const cur = $('.cursor');
  const label = $('.cursor__label', cur);
  const x = gsap.quickTo(cur, 'x', { duration: 0.35, ease: 'power3' });
  const y = gsap.quickTo(cur, 'y', { duration: 0.35, ease: 'power3' });
  addEventListener('pointermove', (e) => {
    x(e.clientX);
    y(e.clientY);
    cur.classList.add('is-visible');
  });
  document.addEventListener('mouseleave', () => cur.classList.remove('is-visible'));
  document.addEventListener('pointerover', (e) => {
    const big = e.target.closest('[data-cursor]');
    const link = e.target.closest('a, button, input, .bcard');
    cur.classList.toggle('is-big', !!big);
    cur.classList.toggle('is-link', !big && !!link);
    if (big) label.textContent = big.dataset.cursor;
  });
  $$('[data-magnetic]').forEach((el) => {
    const mx = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
    const my = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      mx((e.clientX - r.left - r.width / 2) * 0.28);
      my((e.clientY - r.top - r.height / 2) * 0.35);
    });
    el.addEventListener('pointerleave', () => (mx(0), my(0)));
  });
}

/* ═══════════ marquees: drift + scroll velocity ═══════════ */
const marquees = $$('[data-marquee]').map((m) => {
  const track = $('.marquee__track', m);
  const group = $('.marquee__group', m);
  for (let k = 0; k < 3; k++) track.append(group.cloneNode(true));
  return { m, track, group, on: false, x: 0, speed: Number(m.dataset.speed || 0.5), dir: Number(m.dataset.dir || 1), w: 0 };
});
const measureMarquees = () => marquees.forEach((q) => (q.w = q.group.offsetWidth));
// they only drift while they're on screen; so do the page's endless little animations (.is-away pauses them, site.css)
const drift = new IntersectionObserver((es) => es.forEach((e) => (marquees.find((q) => q.m === e.target).on = e.isIntersecting)), { rootMargin: '80px 0px' });
marquees.forEach((q) => drift.observe(q.m));
const away = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-away', !e.isIntersecting)), { rootMargin: '80px 0px' });
$$('main > section, .ftr').forEach((s) => away.observe(s));
let flow = 1;
gsap.ticker.add(() => {
  const v = lenis ? lenis.velocity : 0;
  if (Math.abs(v) > 0.2) flow = Math.sign(v);
  marquees.forEach((q) => {
    if (!q.w || !q.on) return;
    q.x -= (q.speed + Math.min(Math.abs(v) * 0.35, 14)) * q.dir * flow;
    if (q.x <= -q.w) q.x += q.w;
    if (q.x > 0) q.x -= q.w;
    q.track.style.transform = `translate3d(${q.x}px,0,0)`;
  });
});

/* ═══════════ the hero: the file room ═══════════ */
const CLS = { motor: '#ee4423', medical: '#d9a52e', life: '#d6338f', wiba: '#2b2b2b', property: '#4f6fa8', travel: '#1f9a8f' };
const CLS_LABEL = { motor: 'Motor', medical: 'Medical', life: 'Life', wiba: 'WIBA', property: 'Property', travel: 'Travel' };
const plate = (p) => `<span class="plate">${p}</span>`;
const FILES = [
  { name: 'Grace', cls: 'motor', ins: 'Britam', where: 'Kileleshwa', days: 5, prem: 'KES 56,330', chips: '2 policies · KES 56,330', action: 'Send the renewal reminder', lang: 'EN · WhatsApp', rows: [['Motor · KDA 314P', '5d'], ['Valuation · 13 mo', 'due'], ['Family medical · AAR', '140d']], k1: 'Motor · Comprehensive', t1: 'Toyota Fielder', p1: plate('KDA 314P'), s1: 'Renews Fri' },
  { name: 'Achieng Odhiambo', cls: 'motor', ins: 'CIC', where: 'Westlands', days: 12, prem: 'KES 142,890', chips: '2 policies · KES 142,890', action: 'Book a valuation before renewing', lang: 'EN · WhatsApp', rows: [['Motor · KDJ 221B', '12d'], ['Quote sent · CIC', '4d ago'], ['Medical · Jubilee', '200d']], k1: 'Motor · Comprehensive', t1: 'Mazda CX-5', p1: plate('KDJ 221B'), s1: 'Quote sent' },
  { name: 'Hassan Omar', cls: 'motor', ins: 'APA', where: 'Eastleigh', days: 3, prem: 'KES 52,710', chips: '1 policy · KES 52,710', action: 'Client said yes. Collect payment.', lang: 'SW · WhatsApp', rows: [['Taxi · KCY 551E', '3d'], ['Said yes', '2d ago']], k1: 'Motor · Taxi', t1: 'Toyota Axio', p1: plate('KCY 551E'), s1: 'Pay by Fri' },
  { name: 'Fatuma Hassan', cls: 'medical', ins: 'AAR', where: 'Nyali', days: 21, prem: 'KES 112,000', chips: '3 policies · KES 196,000', action: 'Domestic package renews in 21 days', lang: 'EN · Email', rows: [['Domestic · Jubilee', '21d'], ['Family medical · AAR', '75d'], ['Motor · KDF 602S', '340d']], k1: 'Family medical', t1: '3 members', p1: 'Inpatient KES 2M', s1: '75 days' },
  { name: 'Akinyi Atieno', cls: 'medical', ins: 'CIC', where: 'Kisumu', days: 18, prem: 'KES 38,000', chips: '2 policies · KES 76,000', action: 'Follow up: reminder sent 8 days ago', lang: 'SW · SMS', rows: [['Medical · CIC', '18d'], ['Motor · KCR 219W', '291d']], k1: 'Individual medical', t1: 'KES 500K cover', p1: 'Outpatient KES 50K', s1: '18 days' },
  { name: 'Brian Otieno', cls: 'life', ins: 'Old Mutual', where: 'Kisumu', days: 3, prem: 'KES 5,000 / mo', chips: '2 policies · KES 67,574', action: 'Premium overdue: grace ends in 3 days', lang: 'SW · WhatsApp', rows: [['Education plan', 'late'], ['Grace period', '3d'], ['Motor TPO · APA', '40d']], k1: 'Education plan', t1: 'For Imani', p1: 'Due 4 Nov', s1: 'Grace 3 days' },
  { name: 'Mutua Musyoka', cls: 'life', ins: 'Sanlam', where: 'Machakos', days: 6, prem: 'KES 3,500 / mo', chips: '2 policies · KES 48,800', action: 'Premium due. Birthday in 5 days too.', lang: 'EN · WhatsApp', rows: [['Whole life · Sanlam', '6d'], ['Travel · Dubai', '30d'], ['Birthday', '5d']], k1: 'Whole life', t1: 'KES 2.5M cover', p1: 'Due in 6 days', s1: 'On time' },
  { name: 'Baraka Hardware', cls: 'wiba', ins: 'CIC', where: 'Ruiru', days: 35, prem: 'KES 50,400', chips: '3 policies · KES 147,000', action: 'Ask for this year’s payroll', lang: 'EN · Email', rows: [['WIBA · 14 staff', '35d'], ['Hilux · KCZ 870A', '64d'], ['Fire & perils', '90d']], k1: 'WIBA', t1: '14 staff', p1: 'Payroll KES 8.4M', s1: 'Payroll due' },
  { name: 'Mwangaza Academy', cls: 'property', ins: 'Jubilee', where: 'Kiambu', days: 52, prem: 'KES 96,000', chips: '4 policies · KES 1.43M', action: 'School bus renews in 52 days', lang: 'EN · Email', rows: [['School bus · KCH 600G', '52d'], ['Staff medical · 38', '80d'], ['WIBA · APA', '120d'], ['Fire & perils', '210d']], k1: 'Fire & perils', t1: 'Kiambu campus', p1: 'Sum KES 48M', s1: '210 days' },
  { name: 'Mutua Travel', cls: 'travel', ins: 'Britam', where: 'Machakos', days: 30, prem: 'KES 6,800', chips: '1 policy · KES 6,800', action: 'Wish them a safe trip on the 4th', lang: 'EN · WhatsApp', rows: [['Travel · Dubai', '30d']], k1: 'Travel', t1: 'Nairobi → Dubai', p1: 'Back on the 15th', s1: '30 days' },
];
FILES.forEach((f) => (f.rich = true));
const MORE = ['Mwangi Njoroge', 'Njeri Mwangi', 'Aisha Abdi', 'Barasa Simiyu', 'Kamau Kariuki', 'Kiprono Langat', 'Tumaini Sacco', 'Savanna Bistro', 'Jamii Pharmacy', 'Upande Logistics', 'Faith Wairimu', 'Otieno Ouma', 'Zawadi Njoki', 'Kevin Mutai', 'Halima Yusuf', 'Peter Kibet', 'Mercy Chepkoech', 'Daniel Kiptoo', 'Lucy Achieng', 'Rose Wanjiku', 'Ahmed Noor', 'Joy Mumbi', 'Ian Kiprotich', 'Faith Nyambura', 'Moses Ochieng', 'Esther Wambui', 'Tom Odhiambo', 'Nuru Bakari', 'Paul Kimani', 'Salma Ali', 'Victor Rotich', 'Chebet Koech', 'Wekesa Juma', 'Amina Said', 'Brenda Atieno', 'Collins Kibet', 'Diana Wangari', 'Eric Mwenda', 'Gloria Muthoni', 'Ibrahim Hassan', 'Janet Akoth', 'Kelvin Ndungu'];
const kinds = Object.keys(CLS);
const extra = MORE.map((name, i) => {
  const cls = kinds[(i * 5 + 1) % kinds.length];
  const ins = ['Britam', 'CIC', 'APA', 'ICEA LION', 'Old Mutual', 'Jubilee', 'Madison'][i % 7];
  const days = 20 + ((i * 37) % 240);
  return { name, cls, ins, where: 'Nairobi', days, prem: 'On time', chips: `${1 + (i % 3)} ${i % 3 ? 'policies' : 'policy'} · all paid`, action: 'Nothing urgent. Lapse is watching.', lang: 'EN · WhatsApp', rows: [[`${CLS_LABEL[cls]} · ${ins}`, `${days}d`], ['Documents', 'all in']], k1: CLS_LABEL[cls], t1: ins, p1: `Renews in ${days} days`, s1: 'On time' };
});
// grouped by class, like records by decade; the detailed files lead each group.
// The black section (WIBA) opens the shelf, so the room starts dark, not orange
const SHELF_ORDER = ['wiba', ...kinds.filter((k) => k !== 'wiba')];
const shelfFiles = SHELF_ORDER.flatMap((k) => [...FILES.filter((f) => f.cls === k), ...extra.filter((f) => f.cls === k)]);
shelfFiles.forEach((f, i) => (f.no = `Nº ${String(i + 1).padStart(3, '0')}`));
const richList = shelfFiles.filter((f) => f.rich);

const store = $('.store');
const rowEl = $('.shelf__row');
const coverEl = $('.cover');
const sheetEl = $('.sheet');
let sel = 0;

// a real shelf: bookends, an index card before each class, the last file of a class leaning on the next card
rowEl.innerHTML =
  '<span class="bookend" aria-hidden="true"></span>' +
  shelfFiles
    .map((f, i) => {
      const first = i === 0 || shelfFiles[i - 1].cls !== f.cls;
      const last = i === shelfFiles.length - 1 || shelfFiles[i + 1].cls !== f.cls;
      const n = shelfFiles.filter((x) => x.cls === f.cls).length;
      const card = first ? `<span class="divider" style="--c:${CLS[f.cls]}" aria-hidden="true"><b>${CLS_LABEL[f.cls]}</b><small>${n}</small></span>` : '';
      return `${card}<button type="button" role="option" class="spine${f.cls === 'medical' ? ' spine--light' : ''}${last ? ' spine--lean' : ''}" data-i="${i}" style="--c:${CLS[f.cls]};--h:${70 + ((i * 37) % 20)}%;--sw:${22 + ((i * 11) % 10)}px" aria-label="${f.name}, ${CLS_LABEL[f.cls]}"><span>${f.name}</span><i></i></button>`;
    })
    .join('') +
  '<span class="bookend bookend--r" aria-hidden="true"></span>';

// LAPSE fills the width: measure once at 100px, scale to the room, cap by height
const wordEl = $('.store__word');
const fitWord = () => {
  store.style.setProperty('--wfs', '100px');
  const w = wordEl.firstElementChild.getBoundingClientRect().width;
  if (!w) return;
  const mobile = innerWidth <= 760;
  const room = wordEl.clientWidth * (mobile ? 1 : 0.97);
  const fs = Math.min((100 * room) / w, mobile ? Infinity : innerHeight * 0.42);
  store.style.setProperty('--wfs', `${fs.toFixed(1)}px`);
};
fitWord();
document.fonts?.ready.then(fitWord);
addEventListener('resize', fitWord);

const fill = (f) => {
  const map = {
    ...f, kicker: `${CLS_LABEL[f.cls]} · ${f.ins} · ${f.where}`, clsins: `${CLS_LABEL[f.cls]} · ${f.ins}`, clsbig: CLS_LABEL[f.cls],
    ini: f.name.split(' ').map((w) => w[0]).join('').slice(0, 2), count: f.rich ? `Task ${richList.indexOf(f) + 1} / ${richList.length}` : 'Watching quietly',
  };
  $$('.store [data-f]').forEach((el) => {
    const k = el.dataset.f;
    if (k === 'p1') el.innerHTML = map.p1;
    else if (map[k] !== undefined) el.textContent = map[k];
  });
  coverEl.style.setProperty('--c', CLS[f.cls]);
  coverEl.style.setProperty('--photo', `url('/img/photo/${f.cls}.webp')`);
};

let busy = null;
const select = (i, { animate = true } = {}) => {
  sel = (i + shelfFiles.length) % shelfFiles.length;
  const f = shelfFiles[sel];
  const spine = $(`.spine[data-i="${sel}"]`);
  $$('.spine').forEach((s) => {
    const on = s === spine;
    s.classList.toggle('is-on', on);
    s.setAttribute('aria-selected', String(on));
  });
  rowEl.scrollTo({ left: spine.offsetLeft - rowEl.clientWidth / 2 + spine.offsetWidth / 2, behavior: animate && !reduce ? 'smooth' : 'auto' });
  store.style.setProperty('--a', CLS[f.cls]);
  if (!animate || reduce) {
    fill(f);
    return;
  }
  bloomWave();
  busy?.kill();
  $$('.flyer').forEach((x) => x.remove());
  // 1. the open file slides its sheet back in and steps aside
  // 2. the new file flies up off the shelf into the centre
  // 3. it lands, and the policy sheet slides out
  const from = spine.getBoundingClientRect();
  const to = coverEl.getBoundingClientRect();
  const fly = document.createElement('div');
  fly.className = 'flyer';
  fly.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;background:linear-gradient(160deg, color-mix(in srgb, ${CLS[f.cls]} 85%, #fff), ${CLS[f.cls]} 55%, color-mix(in srgb, ${CLS[f.cls]} 70%, #000))`;
  document.body.append(fly);
  busy = gsap
    .timeline({ onComplete: () => fly.remove() })
    .to(sheetEl, { '--k': 0, duration: 0.3, ease: 'power2.in' }, 0)
    .to(coverEl, { opacity: 0, scale: 0.92, duration: 0.3, ease: 'power2.in' }, 0)
    .to(fly, { left: to.left, top: to.top, width: to.width, height: to.height, rotation: 0, duration: 0.75, ease: 'expo.inOut', keyframes: { rotation: [-12, 6, 0] } }, 0.05)
    .add(() => fill(f), 0.4)
    .fromTo('.pill__v span', { yPercent: 100 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' }, 0.4)
    .set(coverEl, { opacity: 1, scale: 1 }, 0.8)
    .to(fly, { opacity: 0, duration: 0.15 }, 0.8)
    .to(sheetEl, { '--k': 1, duration: 1, ease: 'expo.out' }, 0.85);
};

rowEl.addEventListener('click', (e) => {
  const s = e.target.closest('.spine');
  if (s && Number(s.dataset.i) !== sel) select(Number(s.dataset.i));
});
addEventListener('keydown', (e) => {
  if (window.scrollY > innerHeight * 0.6 || e.target.closest?.('input, textarea')) return;
  if (e.key === 'ArrowRight') select(sel + 1);
  if (e.key === 'ArrowLeft') select(sel - 1);
});
// turning the mouse wheel over the shelf slides along it, like flipping through a crate
rowEl.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    rowEl.scrollLeft += e.deltaY;
    e.preventDefault();
    e.stopPropagation();
  }
}, { passive: false });
rowEl.setAttribute('data-lenis-prevent', '');

select(0, { animate: false });

/* ═══════════ a flowering vine grows out of the shelf and laces through LAPSE ═══════════ */
// It passes in front of one stroke and behind the next, so it really reads as woven through the letters.
// One SVG layer sits behind the word and one in front; the letters themselves do the hiding.
const SVGNS = 'http://www.w3.org/2000/svg';
const vineBack = $('.vine--back');
const vineFront = $('.vine--front');
const shelfEl = $('.store .shelf');
const lMark = document.createElement('i');
lMark.className = 'word-base';
$('.store__word .lc > span').append(lMark);
const mk = (tag, attrs, parent) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const a in attrs) e.setAttribute(a, attrs[a]);
  if (parent) parent.append(e);
  return e;
};
const fontOf = (px) => `800 ${px}px ${getComputedStyle(wordEl).fontFamily}`;
const stretch = (g) => {
  if ('fontStretch' in g) g.fontStretch = 'expanded';
};

// each letter's real shape, read from the font on a hidden canvas: its ink box, its stems, its holes
const GLYPH = {};
const glyph = (ch) => {
  if (GLYPH[ch]) return GLYPH[ch];
  const W = 560, H = 320, X0 = 70, Y0 = 262, S = 200;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = fontOf(S);
  stretch(g);
  g.fillText(ch, X0, Y0);
  const d = g.getImageData(0, 0, W, H).data;
  const ink = (x, y) => d[(y * W + x) * 4 + 3] > 120;
  let l = W, r = 0, t = H;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (ink(x, y)) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
      }
  const cap = Y0 - t;
  const runs = (v) => {
    const y = Math.min(Y0 - 1, Math.round(t + v * cap));
    const out = [];
    let a = l, on = ink(l, y);
    for (let x = l + 1; x <= r + 1; x++) {
      const k = x <= r && ink(x, y);
      if (k !== on) {
        out.push({ on, a, b: x });
        a = x;
        on = k;
      }
    }
    return out;
  };
  const nx = (x) => (x - X0) / S;
  return (GLYPH[ch] = {
    adv: g.measureText(ch).width / S,
    left: nx(l),
    right: nx(r + 1),
    cap: cap / S,
    // the middle of the widest gap at height v: a counter, or with open=true the open side of an S or an E
    hole(v, open = false) {
      const rs = runs(v);
      const gaps = rs.filter((q, i) => !q.on && (open || (i > 0 && i < rs.length - 1)));
      const best = gaps.sort((p, q) => q.b - q.a - (p.b - p.a))[0];
      return best ? nx((best.a + best.b) / 2) : nx((l + r) / 2);
    },
    // the first stroke from the left at height v: a stem
    stem(v) {
      const q = runs(v).find((p) => p.on);
      return q ? [nx(q.a), nx(q.b)] : [nx(l), nx(l) + 0.15];
    },
  });
};

// centripetal Catmull-Rom through the control points, sampled every `step` px
const spline = (pts, step) => {
  const out = [];
  const P = [[2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]], ...pts, [2 * pts[pts.length - 1][0] - pts[pts.length - 2][0], 2 * pts[pts.length - 1][1] - pts[pts.length - 2][1]]];
  const kn = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    const t0 = 0, t1 = t0 + kn(p0, p1), t2 = t1 + kn(p1, p2), t3 = t2 + kn(p2, p3);
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = t1 + ((t2 - t1) * k) / n;
      const L = (a, b, ta, tb) => [((tb - t) / (tb - ta)) * a[0] + ((t - ta) / (tb - ta)) * b[0], ((tb - t) / (tb - ta)) * a[1] + ((t - ta) / (tb - ta)) * b[1]];
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      const C = L(B1, B2, t1, t2);
      out.push({ x: C[0], y: C[1] });
    }
  }
  const e = pts[pts.length - 1];
  out.push({ x: e[0], y: e[1] });
  let s = 0;
  out.forEach((p, i) => {
    if (i) s += Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y);
    p.s = s;
  });
  return out;
};

const LEAF = 'M0 0 C4 -4.6 11 -5.6 16 -0.6 C11 4 4 4.4 0 0 Z';
const LEAF_COLS = ['#6f9b53', '#5b8743', '#7ba760'];
const TULIP = [
  ['M0 -2 C-9 -4 -10 -20 -3 -27 C-1 -24 1 -24 3 -27 C10 -20 9 -4 0 -2 Z', '#ece3cf'],
  ['M0 0 C-10 -1 -12 -16 -6 -25 C-2 -20 1 -12 1 0 Z', '#f8f3e8'],
  ['M0 0 C10 -1 12 -16 6 -25 C2 -20 -1 -12 -1 0 Z', '#f1eadb'],
  ['M0 0 C-7 -1 -8 -15 0 -26 C8 -15 7 -1 0 0 Z', '#fffcf5'],
];
let vineTl = null;
let leaves = [];
const drawVines = (grow = false) => {
  vineTl?.kill();
  vineBack.replaceChildren();
  vineFront.replaceChildren();
  leaves = [];
  const lcs = $$('.store__word .lc');
  if (lcs.length < 5) return;
  const mobile = innerWidth <= 760;
  const fs = parseFloat(getComputedStyle(wordEl).fontSize);
  const u = fs / 300;
  // decorations never get too small to read; on a phone the leaves are fewer and bigger, and the flowers open wider
  const du = mobile ? Math.max(u * 1.55, 0.6) : Math.max(u, 0.42);
  const fl = mobile ? 1.75 : 1; // flower size against the word
  const W = store.offsetWidth, Hs = store.offsetHeight;
  // where everything is, in the store's own pixels (layout offsets ignore the intro slide and the scroll scaling)
  const chars = lcs.map((l) => l.textContent.trim());
  const G = chars.map(glyph);
  const ox = lcs.map((l) => wordEl.offsetLeft + l.offsetLeft);
  const sx = lcs.map((l, i) => (l.offsetWidth / fs + 0.055) / G[i].adv);
  const by = wordEl.offsetTop + lMark.offsetTop;
  const H = G[0].cap * fs;
  const capY = by - H;
  const X = (i, n) => ox[i] + n * fs * sx[i];
  const box = (i, f) => X(i, G[i].left + f * (G[i].right - G[i].left));
  const Y = (v) => capY + v * H;

  // the word as a mask, so we know when the vine is over a letter
  const R = 0.5;
  const mc = document.createElement('canvas');
  mc.width = Math.ceil(W * R);
  mc.height = Math.ceil(Hs * R);
  const m = mc.getContext('2d', { willReadFrequently: true });
  m.font = fontOf(fs * R);
  stretch(m);
  chars.forEach((ch, i) => {
    m.save();
    m.translate(ox[i] * R, by * R);
    m.scale(sx[i], 1);
    m.fillText(ch, 0, 0);
    m.restore();
  });
  const md = m.getImageData(0, 0, mc.width, mc.height).data;
  const inkAt = (x, y) => {
    const px = Math.round(x * R), py = Math.round(y * R);
    return px >= 0 && py >= 0 && px < mc.width && py < mc.height && md[(py * mc.width + px) * 4 + 3] > 110;
  };

  // ── the route: out of the L itself, round its stem, through the A, the P's bowl, the S, and the arms of the E ──
  const C = [];
  const [s0, s1] = G[0].stem(0.45).map((n) => X(0, n));
  const cx = (s0 + s1) / 2, Rl = (s1 - s0) / 2 + 15 * u;
  // it starts inside the foot of the L: that first stretch runs hidden behind the letter, so it seems to grow out of it
  C.push([cx + 0.03 * fs, Y(0.97)], [cx, Y(0.93)]);
  const turns = 2, cy0 = Y(0.86), cy1 = Y(0.14), t0 = -Math.PI / 2 + 0.25, nC = 110;
  for (let i = 0; i <= nC; i++) {
    const t = t0 + (i / nC) * turns * Math.PI * 2;
    C.push([cx + Rl * Math.sin(t), cy0 + ((cy1 - cy0) * i) / nC]);
  }
  const coilTop = C.length - 1;
  const mark = {};
  const at = (name, p) => {
    mark[name] = p;
    C.push(p);
  };
  at('aHole', [X(1, G[1].hole(0.46)), Y(0.46)]);
  at('aUnder', [box(1, 0.5), Y(1.1)]);
  C.push([box(1, 0.96), Y(1.05)]);
  C.push([box(2, 0.1), Y(0.07)]);
  at('pHole', [X(2, G[2].hole(0.3)), Y(0.3)]);
  at('pTop', [box(2, 0.9), Y(0.05)]);
  at('sHole', [X(3, G[3].hole(0.32, true)), Y(0.33)]);
  at('sOut', [box(3, 1.05), Y(0.52)]);
  C.push([box(4, -0.06), Y(0.7)]);
  C.push([box(4, 0.88), Y(0.7)]);
  C.push([box(4, 0.5), Y(0.3)]);
  at('end', [box(4, 0.93), Y(0.06)]);

  const Q = spline(C, 2 * Math.max(u, 0.6));
  const total = Q[Q.length - 1].s;
  // in front or behind: each time the vine enters a letter it swaps sides (with a little hysteresis)
  let front = false, wasInk = inkAt(Q[0].x, Q[0].y), outRun = 0;
  const dmin = 7 * u;
  Q.forEach((p, i) => {
    const ink = inkAt(p.x, p.y);
    if (ink && !wasInk && outRun > dmin) front = !front;
    outRun = ink ? 0 : outRun + (i ? p.s - Q[i - 1].s : 0);
    wasInk = ink;
    p.ink = ink;
    p.f = front;
  });
  const near = (pt) => {
    let bi = 0, bd = 1e9;
    Q.forEach((p, i) => {
      const dd = (p.x - pt[0]) ** 2 + (p.y - pt[1]) ** 2;
      if (dd < bd) (bd = dd), (bi = i);
    });
    return bi;
  };
  const ang = (i) => (Math.atan2(Q[Math.min(i + 2, Q.length - 1)].y - Q[Math.max(i - 2, 0)].y, Q[Math.min(i + 2, Q.length - 1)].x - Q[Math.max(i - 2, 0)].x) * 180) / Math.PI;
  const layer = (f) => (f ? vineFront : vineBack);
  const runs = [];
  const pops = [];

  // the stem, split wherever it changes sides
  let a = 0;
  for (let i = 1; i <= Q.length; i++) {
    if (i < Q.length && Q[i].f === Q[a].f) continue;
    const seg = Q.slice(a, Math.min(i + 1, Q.length));
    if (seg.length > 1) {
      const f = Q[a].f;
      const el = mk('path', {
        d: 'M' + seg.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L'),
        fill: 'none',
        stroke: f ? '#5e8845' : '#45653a',
        'stroke-width': ((4.4 - 2.3 * (Q[a].s / total)) * du).toFixed(2),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }, layer(f));
      runs.push({ el, s0: Q[a].s });
    }
    a = i;
  }

  const leaf = (x, y, rot, size, f, col, s, idle) => {
    const g = mk('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})` }, layer(f));
    const pop = mk('g', {}, g);
    const sway = mk('g', { class: idle ? 'sway idle' : 'sway', style: `--sd:${(-Math.random() * 5).toFixed(2)}s` }, pop);
    const sc = mk('g', { transform: `scale(${(size / 16).toFixed(3)})` }, sway);
    mk('path', { d: LEAF, fill: col }, sc);
    mk('path', { d: 'M1.5 0 L13 -0.5', stroke: '#fff', 'stroke-opacity': f ? 0.3 : 0.14, 'stroke-width': 0.7, fill: 'none' }, sc);
    pops.push({ el: pop, s });
    leaves.push({ x, y, el: sway });
  };
  const jasmine = (x, y, r, s) => {
    const g = mk('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, vineFront);
    const pop = mk('g', {}, g);
    const b = mk('g', { class: 'bloom', style: `--d:${((x / W) * 0.8).toFixed(2)}s` }, pop);
    for (let i = 0; i < 5; i++) mk('ellipse', { cx: 0, cy: (-r * 0.55).toFixed(2), rx: (r * 0.34).toFixed(2), ry: (r * 0.56).toFixed(2), fill: '#fffaf0', stroke: '#e3d6bf', 'stroke-width': 0.5, transform: `rotate(${i * 72 + 18})` }, b);
    mk('circle', { r: (r * 0.24).toFixed(2), style: 'fill: var(--petal-2)' }, b);
    pops.push({ el: pop, s });
  };
  // the big ones take the colour of the room: pull a Life file and they turn rose, Property and they go blue
  const bloom = (x, y, r, s, rot = 0) => {
    const g = mk('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot})` }, vineFront);
    const pop = mk('g', {}, g);
    const b = mk('g', { class: 'bloom', style: `--d:${((x / W) * 0.8).toFixed(2)}s` }, pop);
    for (let i = 0; i < 6; i++) mk('ellipse', { cx: 0, cy: (-r * 0.5).toFixed(2), rx: (r * 0.37).toFixed(2), ry: (r * 0.56).toFixed(2), transform: `rotate(${i * 60})`, style: 'fill: var(--petal)', stroke: 'rgba(60,20,10,.12)', 'stroke-width': 0.6 }, b);
    for (let i = 0; i < 6; i++) mk('ellipse', { cx: 0, cy: (-r * 0.28).toFixed(2), rx: (r * 0.2).toFixed(2), ry: (r * 0.33).toFixed(2), transform: `rotate(${i * 60 + 30})`, style: 'fill: var(--petal-2)' }, b);
    mk('circle', { r: (r * 0.17).toFixed(2), fill: '#f6d77a' }, b);
    for (let i = 0; i < 8; i++) {
      const q = (i / 8) * Math.PI * 2;
      mk('circle', { cx: (Math.cos(q) * r * 0.25).toFixed(2), cy: (Math.sin(q) * r * 0.25).toFixed(2), r: (r * 0.045).toFixed(2), fill: '#b9792a' }, b);
    }
    pops.push({ el: pop, s });
  };
  const tulip = (x, y, rot, sc, s) => {
    const g = mk('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot})` }, vineFront);
    const pop = mk('g', {}, g);
    const b = mk('g', { class: 'bloom', style: `--d:${((x / W) * 0.8).toFixed(2)}s` }, pop);
    const h = mk('g', { transform: `scale(${sc.toFixed(3)})` }, b);
    TULIP.forEach(([d, fill], i) => mk('path', i === 3 ? { d, fill, stroke: '#e6dcc7', 'stroke-width': 0.6 } : { d, fill }, h));
    mk('ellipse', { cx: 0, cy: -1.6, rx: 5, ry: 2.2, fill: '#cfd8a8', opacity: 0.55 }, h);
    pops.push({ el: pop, s });
  };
  const curl = (i, dir) => {
    const p = Q[i];
    const pts = Array.from({ length: 26 }, (_, k) => {
      const q = (k / 25) * Math.PI * 2.3;
      const rr = 8 * du * (1 - k / 32);
      return { x: p.x + dir * Math.sin(q) * rr, y: p.y - k * 0.5 * du - Math.cos(q) * rr + rr };
    });
    const el = mk('path', { d: 'M' + pts.map((t) => `${t.x.toFixed(1)} ${t.y.toFixed(1)}`).join(' L'), fill: 'none', stroke: '#6a944f', 'stroke-width': (1.5 * du).toFixed(2), 'stroke-linecap': 'round' }, vineFront);
    runs.push({ el, s0: p.s });
  };

  // leaves all along, alternating sides; jasmine every few; nothing drawn where it would sit hidden behind a letter
  const gap = (mobile ? 36 : 27) * du;
  let side = 1, n = 0;
  for (let i = 3, next = 0; i < Q.length - 3; i++) {
    const p = Q[i];
    if (p.s < next) continue;
    next += gap;
    side *= -1;
    if (!p.f && p.ink) continue;
    const t = ang(i);
    leaf(p.x, p.y, t + side * 56, (13 + (n % 3) * 2.6) * du, p.f, LEAF_COLS[n % 3], p.s, n % 3 === 0);
    if (n % 4 === 2 && (p.f || !p.ink)) {
      const q = ((t - side * 70) * Math.PI) / 180;
      jasmine(p.x + Math.cos(q) * 9 * du, p.y + Math.sin(q) * 9 * du, 8.5 * du, p.s);
    }
    n++;
  }
  // the flowers: a tulip on top of the L, blooms nestled in the A and the P, one on the S, the biggest on the E
  const top = near(C[coilTop]);
  tulip(Q[top].x, Q[top].y, 28, (mobile ? 1.35 : 1.15) * du, Q[top].s);
  curl(Math.min(Q.length - 1, top + 8), -1);
  const hole = (name, r, dy = 0) => {
    const i = near(mark[name]);
    bloom(Q[i].x, Q[i].y + dy, r, Q[i].s, (i * 37) % 60);
  };
  hole('aHole', 0.052 * fs * fl);
  hole('pHole', 0.046 * fs * fl);
  hole('sOut', 0.04 * fs * fl);
  const e = Q.length - 1;
  bloom(Q[e].x, Q[e].y, 0.066 * fs * fl, Q[e].s, 12);
  curl(near(mark.sOut), 1);

  if (!grow || reduce) return;
  // grow: the stem draws itself out of the L; leaves and flowers open as it reaches them
  const speed = Math.max(total / 4.6, 260 * u);
  vineTl = gsap.timeline();
  runs.forEach(({ el, s0 }) => {
    const len = el.getTotalLength();
    el.style.strokeDasharray = `${len} ${len + 10}`;
    el.style.strokeDashoffset = `${len + 1}`;
    vineTl.to(el, {
      strokeDashoffset: 0,
      duration: len / speed,
      ease: 'none',
      onComplete: () => {
        el.style.strokeDasharray = '';
        el.style.strokeDashoffset = '';
      },
    }, s0 / speed);
  });
  pops.forEach(({ el, s }) => {
    el.setAttribute('transform', 'scale(0)');
    const o = { v: 0 };
    vineTl.to(o, { v: 1, duration: 0.6, ease: 'back.out(2.2)', onUpdate: () => el.setAttribute('transform', `scale(${o.v.toFixed(3)})`) }, s / speed + 0.05);
  });
};
const vinesReady = document.fonts ? document.fonts.ready : Promise.resolve();
let vineTimer = 0;
addEventListener('resize', () => {
  clearTimeout(vineTimer);
  vineTimer = setTimeout(() => drawVines(false), 140);
});

// pull a file and a ripple of blooms runs along the vine while it changes colour with the room
let waveTimer = 0;
const bloomWave = () => {
  if (reduce) return;
  vineFront.classList.remove('is-wave');
  void vineFront.getBoundingClientRect();
  vineFront.classList.add('is-wave');
  clearTimeout(waveTimer);
  waveTimer = setTimeout(() => vineFront.classList.remove('is-wave'), 2000);
};

// a breeze: leaves near the cursor rustle
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !reduce) {
  let bx = 0, bY = 0, raf = 0;
  const breeze = () => {
    raf = 0;
    const r = store.getBoundingClientRect();
    const k = r.width / store.offsetWidth || 1;
    const x = (bx - r.left) / k, y = (bY - r.top) / k;
    for (const l of leaves) {
      if (Math.abs(l.x - x) > 70 || Math.abs(l.y - y) > 70 || l.el.classList.contains('is-ruffle')) continue;
      if (Math.hypot(l.x - x, l.y - y) < 70) l.el.classList.add('is-ruffle');
    }
  };
  store.addEventListener('pointermove', (e) => {
    bx = e.clientX;
    bY = e.clientY;
    if (!raf) raf = requestAnimationFrame(breeze);
  });
  const settle = (e) => e.target.classList?.contains('is-ruffle') && e.animationName === 'vRuffle' && e.target.classList.remove('is-ruffle');
  vineFront.addEventListener('animationend', settle);
  vineBack.addEventListener('animationend', settle);
}

/* ═══════════ motor quote (real calculator, sample rates) ═══════════ */
const INS = sampleInsurers();
const pick = ['apa', 'britam', 'icea', 'jubilee', 'cic'];
const car = { use: 'private', cover: 'comprehensive', value: 1350000, year: 2017, addOns: { excess: true, pvt: true } };
const quotes = pick
  .map((id) => motorQuote({ insurer: INS.find((i) => i.id === id), ...car, levies: DEFAULT_SETTINGS.levies }))
  .sort((a, b) => a.total - b.total);
const best = quotes[0];
const nameOf = (id) => INS.find((i) => i.id === id).name;
// an insurer's mark: its short name, or the first letters of its words (Britam → BR, ICEA LION → IL)
const abbr = (n) => (n.length <= 4 ? n : n.split(/\s+/).length > 1 ? n.split(/\s+/).map((w) => w[0]).join('').slice(0, 3) : n.slice(0, 2)).toUpperCase();
$('[data-best-name]').textContent = nameOf(best.insurerId);
$('[data-lines]').innerHTML =
  best.lines.map((l) => `<li><span>${l.label}${l.note ? ` <small>(${l.note})</small>` : ''}</span><b data-amt="${l.amount}">KES 0</b></li>`).join('') +
  `<li class="is-sub"><span>Premium before levies</span><b data-amt="${best.subtotal}">KES 0</b></li>` +
  best.levies.map((l) => `<li class="is-levy"><span>${l.label}</span><b data-amt="${l.amount}">KES 0</b></li>`).join('');
$('[data-total]').dataset.amt = best.total;
$('[data-comm]').dataset.amt = best.commission;
const maxQ = quotes[quotes.length - 1].total;
$('[data-compare]').innerHTML = quotes
  .map((q, i) => `<div class="cmp${i === 0 ? ' is-best' : ''}"><i class="compare__ab" aria-hidden="true">${abbr(nameOf(q.insurerId))}</i><span>${nameOf(q.insurerId)}${i === 0 ? '<small>Best price</small>' : ''}</span><span class="compare__bar"><i style="--w:${(q.total / maxQ) * 100}%"></i></span><b data-amt="${q.total}">KES 0</b></div>`)
  .join('');
const setAmt = (el, k) => (el.textContent = kes(Number(el.dataset.amt) * k));
// tap an insurer: its quote goes on the receipt, line by line
const cmpRows = $$('[data-compare] .cmp');
const showQuote = (q) => {
  $('[data-best-name]').textContent = nameOf(q.insurerId);
  const all = [
    ...q.lines.map((l) => [`${l.label}${l.note ? ` <small>(${l.note})</small>` : ''}`, l.amount]),
    ['Premium before levies', q.subtotal],
    ...q.levies.map((l) => [l.label, l.amount]),
  ];
  const lis = $$('[data-lines] li');
  if (lis.length === all.length)
    lis.forEach((li, i) => {
      $('span', li).innerHTML = all[i][0];
      const b = $('b', li);
      b.dataset.amt = all[i][1];
      b.textContent = kes(all[i][1]);
    });
  for (const [sel, v] of [['[data-total]', q.total], ['[data-comm]', q.commission]]) {
    const el = $(sel);
    el.dataset.amt = v;
    el.textContent = kes(v);
  }
  cmpRows.forEach((r, i) => {
    r.classList.toggle('is-pick', quotes[i] === q);
    r.setAttribute('aria-pressed', String(quotes[i] === q));
  });
  paintMq(q);
};
// phones: the chosen insurer's total, big, the way a wallet shows a balance
function paintMq(q, still = false) {
  const v = $('[data-mq-v]');
  if (!v) return;
  $('[data-mq-ins]').textContent = nameOf(q.insurerId);
  v.textContent = Math.round(q.total).toLocaleString('en-KE');
  $('[data-mq-c]').textContent = kes(q.commission);
  if (!still && !reduce) v.animate([{ transform: 'translateY(35%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
}
paintMq(best, true);
// the breakdown: everything, just the premium, or just the levies
{
  const tabs = $$('[data-pl]');
  tabs.forEach((t) =>
    t.addEventListener('click', () => {
      tabs.forEach((x) => x.classList.toggle('is-on', x === t));
      $$('[data-lines] li').forEach((li) => {
        const levy = li.classList.contains('is-levy');
        li.hidden = (t.dataset.pl === 'prem' && levy) || (t.dataset.pl === 'levy' && !levy);
      });
    })
  );
}
cmpRows.forEach((r, i) => {
  r.tabIndex = 0;
  r.setAttribute('role', 'button');
  r.setAttribute('aria-pressed', String(i === 0));
  r.classList.toggle('is-pick', i === 0);
  r.addEventListener('click', () => showQuote(quotes[i]));
  r.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), showQuote(quotes[i])));
});

/* ═══════════ pricing: the maths, then monthly or yearly ═══════════ */
// phones: the plan picker over the sheet; the billing cards carry that plan's two prices
{
  const tabs = $$('.ptabs button');
  const plans = $$('.sched');
  const cta = $('.pcta__a');
  const ACT = [
    ['Start free', '/dashboard.html?start'],
    ['Start free', '/dashboard.html?start'],
    ['Talk to us', '#demo'],
  ];
  const showPlan = (i) => {
    tabs.forEach((t, k) => (t.classList.toggle('is-on', k === i), t.setAttribute('aria-pressed', String(k === i))));
    plans.forEach((s, k) => s.classList.toggle('is-shown', k === i));
    const m = Number($('[data-price]', plans[i])?.dataset.price) || 0;
    $('[data-bp="m"]').textContent = m ? `${kes(m)} / mo` : 'Quoted';
    $('[data-bp="y"]').textContent = m ? `${kes(m * 10)} / yr` : 'Quoted';
    cta.textContent = ACT[i][0];
    cta.setAttribute('href', ACT[i][1]);
  };
  tabs.forEach((t, i) => t.addEventListener('click', () => showPlan(i)));
  cta.addEventListener('click', (e) => {
    if (cta.getAttribute('href') !== '#demo') return;
    e.preventDefault();
    const t = $('#demo');
    lenis ? lenis.scrollTo(t, { duration: 1.4, offset: -20 }) : t.scrollIntoView();
  });
  showPlan(0);
}
// what one renewal earns: the average commission on the sample motor quotes above
const perRenewal = Math.round(quotes.reduce((s, q) => s + q.commission, 0) / quotes.length / 10) * 10;
const SOLO = 1500;
let yearly = false;
const roiN = $('#roi-n');
const roiPut = (k, v) => ($(`[data-roi="${k}"]`).textContent = kes(v));
const roi = () => {
  const n = Number(roiN.value);
  const max = Number(roiN.max) * perRenewal;
  const gain = n * perRenewal;
  const cost = yearly ? (SOLO * 10) / 12 : SOLO;
  roiN.style.setProperty('--p', `${((n - roiN.min) / (roiN.max - roiN.min)) * 100}%`);
  $('#roi-out').textContent = n;
  roiPut('gain', gain);
  roiPut('cost', cost);
  roiPut('net', gain - cost);
  $('[data-roi-plan]').textContent = yearly ? 'Lapse Solo, paid yearly' : 'Lapse Solo';
  $('.roi__gain').style.transform = `scaleX(${gain / max})`;
  $('.roi__cost').style.transform = `scaleX(${Math.max(cost / max, 0.012)})`;
};
roiN.addEventListener('input', roi);
roi();

const bills = $$('[data-bill]');
const setBill = (b) => {
  yearly = b.dataset.bill === 'y';
  bills.forEach((x) => {
    const on = x === b;
    x.classList.toggle('is-on', on);
    x.setAttribute('aria-checked', String(on));
    x.tabIndex = on ? 0 : -1;
  });
  $$('[data-price]').forEach((el) => {
    const m = Number(el.dataset.price);
    el.textContent = kes(yearly ? (m * 10) / 12 : m);
    if (!reduce) el.animate([{ transform: 'translateY(45%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  });
  $$('[data-per]').forEach((el) => (el.textContent = yearly ? 'a month, billed yearly' : 'a month'));
  $$('[data-period]').forEach((el) => (el.textContent = yearly ? 'Yearly · two months free' : 'Monthly · cancel any time'));
  roi();
};
bills.forEach((b, i) => {
  b.tabIndex = i ? -1 : 0;
  b.addEventListener('click', () => setBill(b));
  // a radio group: the arrow keys move the choice
  b.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const next = bills[(i + 1) % bills.length];
    setBill(next);
    next.focus();
  });
});

/* ═══════════ footer: the giant line, cut out of the same shelf of files as the hero ═══════════ */
const ftr = $('.ftr');
const ftrLine = $('.ftr__line2');
{
  // a designed run of files, classes mixed in short groups so every letter gets a few colours
  const RUN = 'motor motor medical life life property travel motor wiba wiba medical medical life travel travel property motor medical life wiba property property travel life motor motor medical travel'.split(' ');
  const FILL = { ...CLS, wiba: '#efe9dd' };
  const H = 200;
  let x = 0;
  let body = '';
  RUN.forEach((c, i) => {
    const w = 22 + ((i * 7) % 13);
    const light = c === 'medical' || c === 'wiba';
    const ink = light ? 'rgba(17,17,17,.3)' : 'rgba(255,255,255,.55)';
    body +=
      `<rect x="${x}" width="${w}" height="${H}" fill="${FILL[c]}"/>` +
      `<rect x="${x}" width="${w}" height="${H}" fill="url(#r)"/>` +
      `<rect x="${x + 4}" y="22" width="${w - 8}" height="7" rx="1.5" fill="${ink}"/>` +
      `<rect x="${x + w / 2 - 1.6}" y="44" width="3.2" height="${52 + ((i * 29) % 46)}" rx="1.6" fill="${ink}"/>` +
      `<circle cx="${x + w / 2}" cy="162" r="${Math.min(6, w / 4)}" fill="none" stroke="${ink}" stroke-width="2.6"/>` +
      `<rect x="${x + w - 1.6}" width="1.6" height="${H}" fill="rgba(0,0,0,.4)"/>`;
    x += w;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${x}" height="${H}" viewBox="0 0 ${x} ${H}" preserveAspectRatio="none"><defs><linearGradient id="r"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".2" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient></defs>${body}</svg>`;
  $('.ftr__fill').style.setProperty('--shelf', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
// the line always runs the full width, whatever the language
const fitFtr = () => {
  const inner = $('.ftr__in', ftrLine);
  const room = ftrLine.clientWidth * 0.99;
  let fs = 100;
  // two passes: glyphs don't scale perfectly linearly, the second one lands it
  for (let k = 0; k < 2; k++) {
    ftrLine.style.setProperty('--ffs', `${fs}px`);
    const w = inner.getBoundingClientRect().width;
    if (!w) return;
    fs = Math.min((fs * room) / w, 460);
  }
  ftrLine.style.setProperty('--ffs', `${fs.toFixed(1)}px`);
};
fitFtr();
document.fonts?.ready.then(fitFtr);
// refit whenever the line's width changes (a window resize, or the scrollbar arriving after the loader)
let ftrW = 0;
new ResizeObserver(() => {
  if (ftrLine.clientWidth === ftrW) return;
  ftrW = ftrLine.clientWidth;
  fitFtr();
}).observe(ftrLine);

// EN / SW: the whole footer switches, and the big lines rise again in the other language
const ftrLangs = $$('.ftr__lang button');
ftrLangs.forEach((b) =>
  b.addEventListener('click', () => {
    const sw = b.dataset.fl === 'sw';
    if ((ftr.lang === 'sw') === sw) return;
    ftr.lang = sw ? 'sw' : 'en';
    ftrLangs.forEach((x) => {
      x.classList.toggle('is-on', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    const big = $$('.ftr__line1, .ftr__line2', ftr);
    const kids = $$('.ftr__in > span', ftr);
    kids.forEach((k) => (k.style.transition = 'none'));
    big.forEach((el) => el.classList.remove('is-in'));
    $$('[data-en]', ftr).forEach((el) => {
      el.textContent = sw ? el.dataset.sw : el.dataset.en;
      if (el.hasAttribute('data-split')) splitWords(el);
    });
    fitFtr();
    void ftr.offsetWidth;
    kids.forEach((k) => (k.style.transition = ''));
    requestAnimationFrame(() => requestAnimationFrame(() => big.forEach((el) => el.classList.add('is-in'))));
  })
);

/* ═══════════ language demo ═══════════ */
const britam = motorQuote({ insurer: INS.find((i) => i.id === 'britam'), ...car, levies: DEFAULT_SETTINGS.levies });
const exp = addDays(todayISO(), 5);
const LANG = {
  sw: {
    out: `Habari Grace, ni Amani wa Nuru Insurance Agency. Bima yako ya gari KDA 314P na Britam inaisha tarehe ${fmtDate(exp, { lang: 'sw' })}. Ada ya kuihuisha ni ${kes(britam.total)}. Jibu NDIYO nikushughulikie, au PIGA nikupigie.`,
    in: 'NDIYO 🙏 asante kwa kunikumbusha!',
  },
  en: {
    out: `Hi Grace, it's Amani from Nuru Insurance Agency. Your Britam motor cover for KDA 314P expires on ${fmtDate(exp)}. The renewal premium is ${kes(britam.total)}. Reply YES and I'll take care of it, or CALL and I'll ring you.`,
    in: 'YES 🙏 thanks for the reminder!',
  },
};
const bubble = $('[data-bubble]');
const reply = $('[data-reply]');
const chat = $('.lang .phone__chat');
$('[data-pamt]').textContent = kes(britam.total);
$('[data-pexp]').textContent = `Expires ${fmtDate(exp)}`;
const inItems = $$('[data-inlist] li');
let lang = 'sw';
let played = false;
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, reduce ? 0 : ms));
const fillText = () => {
  bubble.textContent = LANG[lang].out;
  reply.textContent = LANG[lang].in;
  $('[data-plang]').textContent = lang.toUpperCase();
};
// calm: Lapse drafts, the message lands, the list lights up one by one, then she replies
const play = () => {
  timers.forEach(clearTimeout);
  timers = [];
  chat.classList.remove('is-msg', 'is-reply');
  chat.classList.add('is-typing');
  inItems.forEach((li) => li.classList.remove('is-on'));
  later(() => {
    fillText();
    chat.classList.remove('is-typing');
    chat.classList.add('is-msg');
  }, 1200);
  inItems.forEach((li, i) => later(() => li.classList.add('is-on'), 1700 + i * 280));
  later(() => chat.classList.add('is-reply'), 1700 + inItems.length * 280 + 500);
};
fillText();
$$('[data-l]').forEach((b) =>
  b.addEventListener('click', () => {
    if (b.dataset.l === lang && played) return;
    lang = b.dataset.l;
    $$('[data-l]').forEach((x) => (x.classList.toggle('is-on', x === b), x.setAttribute('aria-pressed', String(x === b))));
    played = true;
    play();
  })
);
const langOb = new IntersectionObserver(
  (es) => {
    if (!es[0].isIntersecting || played) return;
    played = true;
    langOb.disconnect();
    play();
  },
  { threshold: 0.45 }
);
langOb.observe($('.lang .phone'));
$$('.lang__w').forEach((w) => w.addEventListener('click', () => $(`.lpill[data-l="${w.classList.contains('lang__w--l') ? 'sw' : 'en'}"]`)?.click()));

/* ═══════════ morning: the archive edition ═══════════ */
const arts = $$('.art');
const archN = $('[data-arch-n]');
const archStatus = $('[data-arch-status]');
$('[data-arch-date]').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const setDone = (done) => {
  arts.forEach((a, i) => a.classList.toggle('is-done', i < done));
  archN.textContent = String(done).padStart(2, '0');
  const left = arts.length - done;
  archStatus.textContent = left ? `${left} ${left === 1 ? 'thing' : 'things'} before chai` : 'All done. Go sell something ✿';
};
// the giant line fills the sheet's width, like the masthead of a printed edition
const archFit = $('.arch__fit');
const fitArch = () => {
  archFit.style.fontSize = '100px';
  const w = archFit.getBoundingClientRect().width;
  if (!w) return;
  const room = archFit.parentElement.clientWidth;
  archFit.style.fontSize = `${Math.min((100 * room) / w, innerWidth > 900 ? innerHeight * 0.22 : 999).toFixed(1)}px`;
};
fitArch();
document.fonts?.ready.then(fitArch);
addEventListener('resize', fitArch);

/* ═══════════ small bits ═══════════ */
$$('[data-staff]').forEach((el) => (el.innerHTML = '<i></i>'.repeat(Number(el.dataset.staff))));
// "Book a demo": the email goes to the book-demo function in Supabase, which keeps the request and emails it
// to the team through Resend (supabase/functions/book-demo). The hidden "website" field is a trap for bots
const SB_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
$('.cta__form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const input = $('#email');
  const msg = $('.cta__msg');
  const btn = $('button[type="submit"]', form);
  const email = input.value.trim();
  const say = (text, ok = false) => {
    msg.textContent = text;
    msg.style.color = ok ? 'var(--leaf)' : 'var(--clay)';
  };
  if (!email || !input.checkValidity() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return say('That email doesn’t look right.');
  if (form.elements.website?.value) return say('Asante! We’ll be in touch within a day.', true);
  if (!SB_URL || !SB_KEY) return say('Booking opens very soon. Please try again in a little while.');
  btn.disabled = true;
  say('Sending…', true);
  try {
    const res = await fetch(`${SB_URL}/functions/v1/book-demo`, {
      method: 'POST',
      headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, page: 'site' }),
    });
    if (res.status === 429) throw new Error('Too many tries. Wait a minute, then try again.');
    if (!res.ok) throw new Error('That didn’t go through. Try again in a moment.');
    say('Asante! We’ll be in touch within a day.', true);
    input.value = '';
  } catch (err) {
    say(/fetch|network/i.test(err.message) ? 'Can’t reach us right now. Check the connection and try again.' : err.message);
  } finally {
    btn.disabled = false;
  }
});

/* ═══════════ the closing shelf: pull a volume and it turns face-out ═══════════ */
const vols = $$('.vol');
const library = $('.library');
// phones: the open volume's page goes on the sheet under the shelf (the node itself moves, so its form keeps working)
const shelfInfo = $('.shelf__info');
const phoneShelf = matchMedia('(max-width: 760px)');
let lent = null;
const placeInfo = (v) => {
  if (lent) lent.home.append(lent.info);
  lent = null;
  if (!phoneShelf.matches || !v || !shelfInfo) return;
  const info = $('.vol__info', v);
  lent = { info, home: info.parentElement };
  shelfInfo.append(info);
};
const openVol = (v) => {
  vols.forEach((x) => {
    const on = x === v;
    x.classList.toggle('is-open', on);
    $('.vol__spine', x).setAttribute('aria-expanded', String(on));
    // a closed book keeps its links and form out of the tab order
    $('.vol__book', x).inert = !on;
  });
  placeInfo(v);
  // on a narrow screen, bring the open one into view once it has grown
  setTimeout(() => {
    const lr = library.getBoundingClientRect(), vr = v.getBoundingClientRect();
    if (vr.left < lr.left || vr.right > lr.right) library.scrollTo({ left: library.scrollLeft + vr.left - lr.left - 8, behavior: reduce ? 'auto' : 'smooth' });
  }, 900);
};
vols.forEach((v) => $('.vol__spine', v).addEventListener('click', () => openVol(v)));
// the arrow keys walk along the spines
library.addEventListener('keydown', (e) => {
  const i = vols.findIndex((v) => v.contains(document.activeElement));
  if (i < 0 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
  e.preventDefault();
  e.stopPropagation();
  $('.vol__spine', vols[(i + (e.key === 'ArrowRight' ? 1 : -1) + vols.length) % vols.length]).focus();
});
$('[data-demo]').addEventListener('click', () => {
  openVol(vols[vols.length - 1]);
  setTimeout(() => $('#email').focus({ preventScroll: true }), 750);
});
openVol(vols[0]);
phoneShelf.addEventListener('change', () => placeInfo(vols.find((x) => x.classList.contains('is-open'))));
// the spines rise onto the shelf as it comes into view
if (!reduce) {
  gsap.set(vols, { yPercent: 104 });
  const shelfIO = new IntersectionObserver(
    (es) => {
      if (!es[0].isIntersecting) return;
      shelfIO.disconnect();
      gsap.to(vols, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: 0.05, clearProps: 'transform' });
    },
    { threshold: 0.25 }
  );
  shelfIO.observe(library);
}

/* ═══════════ 2. one policy, one fortnight: the open photo walks along the row, a day at a time,
   while the line underneath counts down. 14 days to go … due today, nothing rang, lapsed quietly ═══════════ */
// the giant line, letter by letter, so each word can roll (the odometer's digits roll as whole columns)
$$('.tlb').forEach((line) => {
  const walk = (node) =>
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 1) return n.classList.contains('odo') ? null : walk(n);
      if (n.nodeType !== 3) return;
      const frag = document.createDocumentFragment();
      [...n.textContent].forEach((ch) => {
        const i = document.createElement('i');
        i.textContent = ch === ' ' ? ' ' : ch;
        frag.append(i);
      });
      n.replaceWith(frag);
    });
  walk(line);
});

// one timeline for the fortnight; the page decides what drives it. pan: the row slides to keep the open photo in view
function tlScene({ pan, far }) {
  const FAR = far ?? (pan ? 230 : 110); // how far a word rolls to be out of sight (on phones the line is two lines tall)
  const run = $('.fort__run');
  const stage = $('.fort');
  const row = $('.fort__row');
  const tiles = $$('.tlt');
  const lines = $$('.tlb');
  const letters = lines.map((l) => $$(':scope > .odo, :scope > i, :scope > em > i', l));
  const [tens, ones] = $$('.tlb--count .odo b');
  const days = $$('.fort__idx span');
  const clock = $('.fort__time');
  const ring = $('.tls--pdoc .pdoc__ring path', row);
  const ping = $('.tls--ping .ping', row);
  const N = tiles.length;
  const TIME = ['28 Feb, 09:40', '03 Mar, 17:05', '04 Mar, 10:41', '09 Mar, 14:20', '14 Mar, 23:59', '15 Mar, 08:00', '16 Mar, 08:12'];
  const LINE = [0, 0, 0, 0, 1, 2, 3]; // the countdown for four days, then due, nothing, lapsed
  const ODO = [0, 3, 4, 9]; // where the odometer stands on 14, 13, 12 … 5: 14, 11, 10, 05
  run.classList.add('is-live');
  stage.classList.add('is-live');

  // the photo that's open is centred, as far as the row allows
  const u = () => row.offsetWidth / (N + 1);
  const panX = (p) => (pan ? gsap.utils.clamp(stage.clientWidth - row.offsetWidth, 0, stage.clientWidth / 2 - u() * (p + 1)) : 0);

  // how open each photo is (0 closed, 1 open), written straight to the tile's --o
  const O = tiles.map((s, i) => ({ v: i ? 0 : 1 }));
  const put = (i) => tiles[i].style.setProperty('--o', O[i].v.toFixed(4));
  tiles.forEach((s, i) => put(i));
  gsap.set(letters.slice(1).flat(), { yPercent: FAR });
  gsap.set([ones, tens], { yPercent: 0 });

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });
  const HOLD = 0.7;
  const MOVE = 1;
  const at = (k) => HOLD + (k - 1) * (MOVE + HOLD); // when the day before k starts giving way to day k
  tl.fromTo(row, { x: () => panX(0) }, { x: () => panX(0), duration: 0.01, immediateRender: true }, 0);
  for (let k = 1; k < N; k++) {
    const t = at(k);
    tl.fromTo(O[k - 1], { v: 1 }, { v: 0, duration: MOVE, immediateRender: false, onUpdate: () => put(k - 1) }, t)
      .fromTo(O[k], { v: 0 }, { v: 1, duration: MOVE, immediateRender: false, onUpdate: () => put(k) }, t);
    if (pan) tl.fromTo(row, { x: () => panX(k - 1) }, { x: () => panX(k), duration: MOVE, immediateRender: false }, t);
    if (LINE[k] === LINE[k - 1]) {
      // the same line: only the days roll by
      tl.fromTo(ones, { yPercent: -10 * ODO[k - 1] }, { yPercent: -10 * ODO[k], duration: MOVE, immediateRender: false }, t);
      if (ODO[k - 1] < 5 && ODO[k] >= 5) tl.fromTo(tens, { yPercent: 0 }, { yPercent: -50, duration: 0.3, immediateRender: false }, t + 0.12);
    } else {
      // a new line: the old one rolls up and away, letter by letter, and the new one rolls in under it
      tl.fromTo(letters[LINE[k - 1]], { yPercent: 0 }, { yPercent: -FAR, duration: 0.42, stagger: 0.018, ease: 'power3.in', immediateRender: false }, t + 0.08).fromTo(
        letters[LINE[k]],
        { yPercent: FAR },
        { yPercent: 0, duration: 0.55, stagger: 0.018, ease: 'power3.out', immediateRender: false },
        t + 0.42
      );
    }
  }
  // 14 March: the date was circled the day the policy came in
  tl.fromTo(ring, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut', immediateRender: true }, at(4) + 0.55).fromTo(
    ring,
    { opacity: 0 },
    { opacity: 0.9, duration: 0.03, ease: 'none', immediateRender: true },
    at(4) + 0.55
  );
  // 16 March: the phone goes
  tl.fromTo(ping, { x: 0 }, { x: () => u() * 0.012, duration: 0.025, repeat: 9, yoyo: true, ease: 'sine.inOut', immediateRender: false }, at(6) + MOVE);
  tl.to({}, { duration: HOLD + 0.3 });

  // the date at the top and the time at the bottom follow the playhead, both ways
  let shown = -1;
  const sync = () => {
    const t = tl.time();
    let d = 0;
    for (let k = 1; k < N; k++) if (t >= at(k) + MOVE / 2) d = k;
    if (d === shown) return;
    shown = d;
    days.forEach((s, i) => s.classList.toggle('is-on', i === d));
    tiles.forEach((s, i) => s.classList.toggle('is-on', i === d));
    clock.textContent = TIME[d];
  };
  tl.eventCallback('onUpdate', sync);
  sync();

  const undo = () => {
    run.classList.remove('is-live');
    stage.classList.remove('is-live');
    tiles.forEach((s, i) => s.style.setProperty('--o', i === N - 1 ? 1 : 0));
    gsap.set(tiles, { clearProps: 'transform,opacity,visibility' });
    gsap.set([row, ping, ones, tens, ...letters.flat()], { clearProps: 'transform,opacity,visibility' });
    gsap.set(ring, { clearProps: 'strokeDashoffset,opacity' });
  };
  return { tl, first: letters[0], far: FAR, undo, at, MOVE, N };
}

// /02 as a carousel: a new day every two seconds on its own, or wherever you click.
// The same timeline the scroll used to drive is now tweened from day to day.
function carousel(D, { onGo, onHold, tapNav = false } = {}) {
  const stage = $('.fort');
  const tiles = $$('.tlt');
  const days = $$('.fort__idx span');
  const play = $('[data-car="play"]');
  const bar = $('.fort__bar > i');
  const N = D.N;
  const HOLD = 2000; // how long each day stays open
  const stepAt = (k) => (k === 0 ? 0 : D.at(k) + D.MOVE);
  let cur = 0;
  let tw = null;
  let wait = null;
  let paused = reduce;
  let seen = false;
  let over = false;

  const dur = (k) => (reduce ? 0 : Math.min(1.5, 0.8 + 0.12 * Math.abs(k - cur)));
  const go = (to, { user = false } = {}) => {
    const k = (to + N) % N;
    if (k === cur && !user) return;
    tw?.kill();
    bar && gsap.killTweensOf(bar);
    if (cur === N - 1 && k === 0 && !reduce) {
      // back to the start: a quick fade rather than winding every day backwards
      // (a class, so the fade never touches the opacity the scroll reveal owns)
      tw = gsap
        .timeline()
        .add(() => stage.classList.add('is-wrap'))
        .add(() => {
          D.tl.time(0);
          onGo?.(0);
          void stage.offsetHeight; // the jump lands while nothing is moving
        }, 0.34)
        .add(() => stage.classList.remove('is-wrap'), 0.42)
        .to({}, { duration: 0.45 });
    } else {
      tw = D.tl.tweenTo(stepAt(k), { duration: dur(k), ease: 'power2.inOut' });
      onGo?.(k);
    }
    cur = k;
    tw.eventCallback?.('onComplete', schedule);
    if (reduce || !tw.eventCallback) schedule();
  };
  // the next day, after a two-second hold (shown as a thin bar filling up)
  const schedule = () => {
    clearTimeout(wait);
    if (bar) gsap.set(bar, { scaleX: 0 });
    onHold?.(cur, 0);
    if (paused || !seen || over || document.hidden) return;
    if (bar) gsap.to(bar, { scaleX: 1, duration: HOLD / 1000, ease: 'none' });
    onHold?.(cur, HOLD);
    wait = setTimeout(() => go(cur + 1), HOLD);
  };
  const setPaused = (p) => {
    paused = p;
    play?.classList.toggle('is-paused', p);
    play?.setAttribute('aria-label', p ? 'Play' : 'Pause');
    schedule();
  };

  const onClick = (e) => {
    if (swiped) return;
    const sg = e.target.closest('[data-seg]');
    if (sg) return go(Number(sg.dataset.seg), { user: true });
    const t = e.target.closest('.tlt');
    // on the phone deck, as in a story: the left of the photo goes back a day, the rest goes on
    if (t && tapNav) {
      const r = row.getBoundingClientRect();
      return go(cur + (e.clientX - r.left < r.width * 0.34 ? -1 : 1), { user: true });
    }
    if (t) return go(tiles.indexOf(t), { user: true });
    const d = e.target.closest('.fort__idx span');
    if (d) return go(days.indexOf(d), { user: true });
    const b = e.target.closest('[data-car]');
    if (!b) return;
    if (b.dataset.car === 'prev') go(cur - 1, { user: true });
    if (b.dataset.car === 'next') go(cur + 1, { user: true });
    if (b.dataset.car === 'play') setPaused(!paused);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowRight') go(cur + 1, { user: true });
    if (e.key === 'ArrowLeft') go(cur - 1, { user: true });
  };
  // stop while the pointer rests on a photo, so it can be read
  const enter = () => ((over = true), schedule());
  const leave = () => ((over = false), schedule());
  stage.addEventListener('click', onClick);
  stage.addEventListener('keydown', onKey);
  const row = $('.fort__row');
  row.addEventListener('pointerenter', enter);
  row.addEventListener('pointerleave', leave);
  // a finger can flick the days along: left for the next day, right for the one before
  let sx = null;
  let sy = 0;
  let swiped = false;
  const down = (e) => {
    if (e.pointerType === 'mouse') return;
    sx = e.clientX;
    sy = e.clientY;
  };
  const up = (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    swiped = true;
    setTimeout(() => (swiped = false), 450);
    go(cur + (dx < 0 ? 1 : -1), { user: true });
  };
  const cancel = () => (sx = null);
  row.addEventListener('pointerdown', down);
  row.addEventListener('pointerup', up);
  row.addEventListener('pointercancel', cancel);
  const vis = () => schedule();
  document.addEventListener('visibilitychange', vis);
  // only plays while it's on screen
  const io = new IntersectionObserver(([en]) => ((seen = en.isIntersecting), schedule()), { threshold: 0.35 });
  io.observe(stage);
  play?.classList.toggle('is-paused', paused);
  onGo?.(0);

  return () => {
    clearTimeout(wait);
    tw?.kill();
    io.disconnect();
    row.removeEventListener('pointerdown', down);
    row.removeEventListener('pointerup', up);
    row.removeEventListener('pointercancel', cancel);
    stage.removeEventListener('click', onClick);
    stage.removeEventListener('keydown', onKey);
    row.removeEventListener('pointerenter', enter);
    row.removeEventListener('pointerleave', leave);
    document.removeEventListener('visibilitychange', vis);
  };
}

// the commission in the renewal card, as an odometer: one column per digit
$$('[data-odo]').forEach((el) => {
  el.innerHTML = [...el.textContent.trim()]
    .map((ch) =>
      /\d/.test(ch)
        ? `<span class="fodo"><span data-d="${ch}">${Array.from({ length: 20 }, (_, k) => `<i>${k % 10}</i>`).join('')}</span></span>`
        : `<span class="fodo fodo--sep">${ch}</span>`
    )
    .join('');
  // without motion the digits stand at their place from the start
  if (reduce) $$('.fodo > span', el).forEach((c) => (c.style.transform = `translateY(${-5 * (10 + Number(c.dataset.d))}%)`));
});

/* ═══════════ phones: /02 as a shelf of seven covers ═══════════
   The covers are the seven photographs, copied in. Pick one (or let it run) and its page opens
   on the white sheet underneath; the tabs show one phase of the fortnight at a time */
{
  const shelf = $('.mshelf');
  const books = $('.mshelf__books');
  const tiles = $$('.tlt');
  if (shelf && books && tiles.length) {
    const DAY = [
      { d: '28 Feb', tag: 'In the post', t: 'Renewal notice', s: 'It arrives fourteen days early, and goes in the pile.', n: '14', u: 'days left', ph: 'before' },
      { d: '03 Mar', tag: 'Still open', t: 'The Excel, v3', s: 'The date sits in a sheet nobody opens in a busy week.', n: '11', u: 'days left', ph: 'before' },
      { d: '04 Mar', tag: 'Which policy?', t: 'Ksh 12,500 in', s: 'Money lands on M-Pesa with no name on it.', n: '10', u: 'days left', ph: 'before' },
      { d: '09 Mar', tag: 'Urgent', t: 'A claim form', s: 'Another client’s accident takes the whole week.', n: '5', u: 'days left', ph: 'before' },
      { d: '14 Mar', tag: 'Midnight', t: 'Cover ends', s: 'Midnight on the fourteenth. It ends without a sound.', n: '0', u: 'days left', ph: 'due' },
      { d: '15 Mar', tag: 'No reminder', t: 'The phone', s: 'Sunday morning. No reminder, no call, nothing.', n: '1', u: 'day late', ph: 'after' },
      { d: '16 Mar', tag: 'Two days late', t: 'The client', s: '“Small bump at Westlands. I’m covered, right?” He isn’t.', n: '2', u: 'days late', ph: 'after' },
    ];
    tiles.forEach((t, i) => {
      const li = document.createElement('li');
      li.dataset.ph = DAY[i].ph;
      li.innerHTML = `<button type="button" class="mshelf__b" aria-label="${DAY[i].d}: ${DAY[i].t}"><span class="mshelf__cv" aria-hidden="true"></span></button>`;
      $('.mshelf__cv', li).append($('.tls', t).cloneNode(true));
      books.append(li);
    });
    const items = $$('li', books);
    const big = $('[data-ms-big]');
    const info = $('.mshelf__info');
    const put = (sel, v) => ($(sel, shelf).textContent = v);
    let cur = -1;
    const pick = (i, { scroll = true } = {}) => {
      if (i === cur || i == null) return;
      cur = i;
      const d = DAY[i];
      items.forEach((li, k) => (li.classList.toggle('is-on', k === i), $('button', li).setAttribute('aria-pressed', String(k === i))));
      put('[data-ms-c1]', d.d);
      put('[data-ms-c2]', d.tag);
      put('[data-ms-t]', d.t);
      put('[data-ms-s]', d.s);
      put('[data-ms-n]', d.n);
      put('[data-ms-u]', d.u);
      big.replaceChildren($('.tls', tiles[i]).cloneNode(true));
      shelf.classList.toggle('is-late', d.ph !== 'before');
      if (!reduce) [info, big].forEach((el) => el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }));
      if (!scroll) return;
      const r = items[i].getBoundingClientRect();
      const p = books.getBoundingClientRect();
      if (r.left < p.left + 12 || r.right > p.right - 12) books.scrollTo({ left: books.scrollLeft + r.left - p.left - 20, behavior: reduce ? 'auto' : 'smooth' });
    };
    const visible = () => items.map((_, i) => i).filter((i) => !items[i].hidden);
    const step = (dir) => {
      const v = visible();
      pick(v[(v.indexOf(cur) + dir + v.length) % v.length]);
    };
    // a tap holds the shelf on that day for a while before it runs on
    let held = 0;
    const hold = () => (held = Date.now() + 9000);
    $$('[data-mt]', shelf).forEach((b) =>
      b.addEventListener('click', () => {
        const ph = b.dataset.mt;
        $$('[data-mt]', shelf).forEach((x) => (x.classList.toggle('is-on', x === b), x.setAttribute('aria-pressed', String(x === b))));
        items.forEach((li) => (li.hidden = ph !== 'all' && li.dataset.ph !== ph));
        const n = visible().length;
        put('[data-ms-count]', `${n} ${n === 1 ? 'day' : 'days'}`);
        cur = -1;
        pick(visible()[0]);
        hold();
      })
    );
    items.forEach((li, i) => $('button', li).addEventListener('click', () => (pick(i), hold())));
    $('[data-ms="prev"]', shelf).addEventListener('click', () => (step(-1), hold()));
    $('[data-ms="next"]', shelf).addEventListener('click', () => (step(1), hold()));
    let timer = null;
    let seen = false;
    const tick = () => {
      clearTimeout(timer);
      if (!seen || reduce) return;
      timer = setTimeout(() => {
        if (Date.now() > held && !document.hidden) step(1);
        tick();
      }, 2800);
    };
    new IntersectionObserver(([e]) => ((seen = e.isIntersecting), tick()), { threshold: 0.4 }).observe(shelf);
    pick(0, { scroll: false });
  }
}

/* ═══════════ desktop: /02 as a sticky scroll ═══════════
   Before, due, after, and the same fortnight with Lapse. The films scroll past on the left; the facts, the story
   and the countdown stay in place and change as each film arrives. The countdown rolls each time:
   14 → 5 days to go, 5 → 0 due today, 0 → 2 days late; then the commission */
/* a film with a "Play with sound" button: it starts from the top with the voice and the browser's own controls;
   when it ends, or was never started, it is a quiet picture again. `rest` says what the quiet film does */
function talkie(screen, v, btn, rest = () => {}) {
  const film = { loud: false };
  const quiet = () => {
    film.loud = false;
    v.controls = false;
    v.muted = true;
    btn.hidden = false;
    screen.classList.remove('is-loud');
    screen.dataset.cursor = 'Play';
  };
  screen.addEventListener('click', () => {
    if (film.loud) return;
    film.loud = true;
    v.muted = false;
    v.controls = true;
    v.currentTime = 0;
    btn.hidden = true;
    screen.classList.add('is-loud');
    delete screen.dataset.cursor;
    v.focus({ preventScroll: true });
    v.play().catch(() => {});
  });
  v.addEventListener('ended', () => {
    if (!film.loud) return;
    const back = document.activeElement === v;
    if (document.fullscreenElement === v) document.exitFullscreen();
    quiet();
    v.load(); // back to the cover
    if (back) btn.focus({ preventScroll: true });
    rest();
  });
  quiet();
  return film;
}

/* phones and tablets: the cover waits, and nothing loads before the tap; the sound stops when it leaves the screen */
{
  const screen = $('.film__screen');
  const v = $('.film__v');
  if (v) {
    const film = talkie(screen, v, $('.film__play', screen));
    new IntersectionObserver(([e]) => film.loud && !e.isIntersecting && document.pictureInPictureElement !== v && v.pause(), { threshold: 0.3 }).observe(screen);
  }
}

const casesEl = $('.cases');
const casePages = casesEl ? $$('.case', casesEl) : [];
const caseFigs = casePages.map((pg) => $('.case__media', pg));
const caseHead = () => $('.cases__nav', casesEl).offsetHeight; // the films come to rest under the row along the top
if (casesEl && casePages.length) {
  const pages = casePages;
  const N = pages.length;
  const nav = $('.cases__nav', casesEl);
  const links = $$('.cases__jump a', nav);
  const pageNo = $('[data-page]', nav);

  casesEl.addEventListener(
    'click',
    (e) => {
      const k = links.indexOf(e.target.closest('.cases__jump a'));
      if (k < 0) return;
      e.preventDefault();
      e.stopPropagation();
      const y = caseFigs[k].getBoundingClientRect().top + scrollY - caseHead();
      lenis ? lenis.scrollTo(y, { duration: 1.4 }) : scrollTo(0, y);
    },
    { capture: true }
  );

  // the films: every page shows its own part of the Lapse film, muted, over and over (page 1 all of it, and with
  // sound when asked); only the film whose story is showing plays
  let voice = null;
  const films = pages.map((pg) => {
    const fig = $('.case__media', pg);
    if (!fig?.dataset.to) return null;
    const { from, to, cover } = Object.fromEntries(Object.entries(fig.dataset).map(([k, x]) => [k, Number(x)]));
    const btn = $('.film__play', fig);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'none';
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    if (btn) v.setAttribute('aria-label', 'The Lapse film, 48 seconds, with voice and music');
    else v.setAttribute('aria-hidden', 'true');
    // phones never see these pages, so they don't pay for the covers
    const wide = matchMedia('(min-width: 901px)');
    const dress = () => wide.matches && !v.poster && (v.poster = fig.dataset.poster);
    dress();
    wide.addEventListener('change', dress);
    // the sharper, lighter kind first; browsers that can't play it take the other
    v.innerHTML = `<source src="/media/lapse-film-av1.mp4" type='video/mp4; codecs="av01.0.08M.08, mp4a.40.2"'><source src="/media/lapse-film.mp4" type="video/mp4">${btn ? '<track kind="captions" src="/media/lapse-film.vtt" srclang="en" label="English">' : ''}`;
    $('.case__screen', fig).prepend(v);
    // the picture carries on from its cover
    const rest = () => {
      v.currentTime = cover;
      watch();
    };
    // if a quiet film does reach the very end, it goes round again (this has to hear about it before talkie does)
    v.addEventListener('ended', () => {
      if (film?.loud) return;
      v.currentTime = from;
      watch();
    });
    const film = btn && talkie($('.case__screen', fig), v, btn, rest);
    if (film) voice = { film, v };
    v.currentTime = cover;
    // back to the start of the part two frames before it ends, so the next part never shows
    const turn = (t) => !film?.loud && !v.seeking && t >= to - 0.1 && (v.currentTime = from);
    if (v.requestVideoFrameCallback) {
      const each = (_, m) => (turn(m.mediaTime), v.requestVideoFrameCallback(each));
      v.requestVideoFrameCallback(each);
    } else v.addEventListener('timeupdate', () => turn(v.currentTime));
    return v;
  });
  let fraf = 0;
  const watch = () => {
    fraf = 0;
    if (!casesEl.offsetParent) return films.forEach((v) => v && !v.paused && v.pause());
    const H = innerHeight;
    const head = caseHead();
    const rs = caseFigs.map((f) => f.getBoundingClientRect());
    // the film nearest its resting place is the one the text is about
    let k = 0;
    rs.forEach((r, i) => Math.abs(r.top - head) < Math.abs(rs[k].top - head) && (k = i));
    if (rs[0].top < H * 0.9) show(k);
    films.forEach((v, i) => {
      if (!v) return;
      const top = i === k && Math.min(rs[i].bottom, H) - Math.max(rs[i].top, head) > rs[i].height * 0.3;
      if (voice?.v === v && voice.film.loud) {
        // with sound on it stops once it has scrolled away, and waits to be started again
        if (!top && !v.paused && ![document.fullscreenElement, document.pictureInPictureElement].includes(v)) v.pause();
        return;
      }
      const on = !document.hidden && !reduce && !navigator.connection?.saveData && top;
      // the next page's film starts loading while this one plays
      if (on && films[i + 1] && films[i + 1].preload === 'none') films[i + 1].preload = 'auto';
      if (on && v.paused) v.play().catch(() => {});
      else if (!on && !v.paused) v.pause();
    });
  };

  // a part arrives: its facts and story take the place of the last one's, and its countdown rolls through its days
  const lapse = $('.case--lapse', casesEl);
  const odo = lapse ? $$('.fodo:not(.fodo--sep) > span', lapse) : [];
  let now = -1;
  let ticks = [];
  const roll = (pg) => {
    ticks.forEach(clearTimeout);
    ticks = [];
    const col = $('.case__roll > span', pg);
    if (col) {
      const steps = $$('i', col);
      const units = (pg.dataset.units || '').split('|');
      const unit = $('[data-unit]', pg);
      const at = (n) => {
        col.style.transform = `translateY(${(-100 * n) / steps.length}%)`;
        if (units[n] && unit) unit.textContent = units[n];
      };
      if (reduce) return at(steps.length - 1);
      col.style.transition = 'none';
      at(0);
      col.offsetHeight; // the count starts from its first day again
      col.style.transition = '';
      ticks = steps.slice(1).map((_, n) => setTimeout(at, 550 + n * 480, n + 1));
    }
    if (pg === lapse && odo.length && !reduce) gsap.fromTo(odo, { yPercent: 0 }, { yPercent: (i, el) => -5 * (10 + Number(el.dataset.d)), duration: 1.7, stagger: 0.08, ease: 'expo.out', delay: 0.25, overwrite: true });
  };
  const show = (k) => {
    if (k === now) return;
    now = k;
    pages.forEach((pg, i) => {
      pg.classList.toggle('is-on', i === k);
      pg.classList.toggle('is-past', i < k);
    });
    links.forEach((a, i) => {
      a.classList.toggle('is-here', i === k);
      i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });
    pageNo.textContent = `${String(k + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
    roll(pages[k]);
  };

  addEventListener('scroll', () => (fraf ||= requestAnimationFrame(watch)), { passive: true });
  document.addEventListener('visibilitychange', watch);
  addEventListener('resize', watch);
  watch();
}

/* ═══════════ /03 on desktop: the cards scale to fit the window, so none is ever cut off at the bottom ═══════════ */
{
  const pin = $('.branches__pin');
  const head = $('.branches__head');
  const card = $('.branches .bcard');
  const fitCards = () => {
    if (!pin || !head || !card) return;
    if (innerWidth <= 900) return pin.style.removeProperty('--bk');
    const ps = getComputedStyle(pin);
    const room = innerHeight - parseFloat(ps.paddingTop) - parseFloat(ps.paddingBottom) - head.offsetHeight - 8;
    const h = Math.min(520, Math.max(440, innerHeight - 380)); // the card's own height, as in cases.css
    pin.style.setProperty('--bk', Math.max(0.55, Math.min(1, room / h)).toFixed(3));
  };
  fitCards();
  addEventListener('resize', fitCards);
  document.fonts?.ready.then(fitCards);
}

/* ═══════════ phones: the answer as a wallet ═══════════
   The papers rise out of the pocket, the commission counts up on the leather, the eye hides it */
{
  const w = $('.mwal');
  if (w) {
    const eye = $('.mwal__eye', w);
    const amt = $('[data-wal]', w);
    eye.addEventListener('click', () => {
      const hide = eye.getAttribute('aria-pressed') !== 'true';
      eye.setAttribute('aria-pressed', String(hide));
      eye.setAttribute('aria-label', hide ? 'Show the amount' : 'Hide the amount');
      w.classList.toggle('is-hidden', hide);
    });
    if (!reduce) {
      w.classList.add('is-wait');
      const ob = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          ob.disconnect();
          w.classList.remove('is-wait');
          w.classList.add('is-in');
          const o = { v: 0 };
          gsap.to(o, { v: 5604, duration: 1.6, ease: 'expo.out', delay: 0.55, onUpdate: () => (amt.textContent = kes(o.v)) });
        },
        { threshold: 0.35 }
      );
      ob.observe($('.mwal__wallet', w));
    }
  }
}

// computers: once the page has settled the photographs load ahead, so a fast scroll never meets an empty frame
addEventListener('load', () =>
  setTimeout(() => innerWidth > 900 && $$('.branches__track .bcard__photo, .art__photo').forEach((i) => (i.loading = 'eager')), 2500)
);

/* ═══════════ phones: /03 as posters ═══════════
   Each branch poster borrows its photograph from the matching card; the dots follow the swipe */
{
  const deck = $('.msc__deck');
  if (deck) {
    const arts = $$('.bcard__art');
    $$('[data-art]', deck).forEach((slot) => {
      const a = arts[Number(slot.dataset.art)];
      if (a) slot.append(a.cloneNode(true));
    });
    const posters = $$('.msc__p', deck);
    const dots = $$('.msc__dots i');
    let raf = 0;
    deck.addEventListener(
      'scroll',
      () =>
        (raf ||= requestAnimationFrame(() => {
          raf = 0;
          const mid = deck.getBoundingClientRect().left + deck.clientWidth / 2;
          let k = 0;
          let best = Infinity;
          posters.forEach((p, i) => {
            const r = p.getBoundingClientRect();
            const d = Math.abs(r.left + r.width / 2 - mid);
            if (d < best) (best = d), (k = i);
          });
          dots.forEach((d, i) => d.classList.toggle('is-on', i === k));
        })),
      { passive: true }
    );
  }
}

/* ═══════════ scroll scenes ═══════════ */
function scenes() {
  const mm = gsap.matchMedia();
  // triggers are created out of page order (the sticky scroll before the pinned /03 and /04 above it):
  // measure them top to bottom on every refresh so each one counts the pins above it
  ScrollTrigger.addEventListener('refreshInit', () => ScrollTrigger.sort());

  /* calm hand-offs: each section lies on top of the one before it (so its rounded shoulders rise over it),
     and the one underneath dims a little as the next one comes up. Only opacity moves, so the pinned
     sections are never disturbed */
  const rooms = $$('main > section');
  rooms.forEach((s, i) => (s.style.zIndex = String(i + 1)));
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    rooms.slice(0, -1).forEach((s, i) => {
      const veil = document.createElement('div');
      veil.className = 'handoff';
      veil.setAttribute('aria-hidden', 'true');
      s.append(veil);
      gsap.fromTo(veil, { opacity: 0 }, { opacity: 0.4, ease: 'none', scrollTrigger: { trigger: rooms[i + 1], start: 'top bottom', end: 'top 8%', scrub: 0.9 } });
    });
    return () => $$('.handoff').forEach((v) => v.remove());
  });

  mm.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)', () => {
    /* 2. the sticky scroll: each film settles into its frame on its way up */
    caseFigs.forEach((fig) => {
      const st = () => ({ trigger: fig, start: 'top bottom', end: () => `top top+=${caseHead()}`, scrub: true, invalidateOnRefresh: true });
      gsap.fromTo($('.case__screen', fig), { scale: 0.86 }, { scale: 1, ease: 'none', scrollTrigger: st() });
      gsap.fromTo($('.case__bg', fig), { scale: 1.5 }, { scale: 1.22, ease: 'none', scrollTrigger: st() });
    });

    /* 3. branches: the cards roll past sideways */
    const track = $('.branches__track');
    const cards = $$('.bcard:not(.bcard--end)');
    const count = $('.branches__count');
    const branchesEl = $('.branches');
    const clsEl = $('.branches__cls');
    const dots = $$('.branches__dots i');
    let shown = -1;
    const run = gsap.to(track, {
      x: () => -(track.scrollWidth - innerWidth),
      ease: 'none',
      onUpdate: () => {
        const mid = innerWidth * 0.6;
        let k = 0;
        cards.forEach((c, i) => c.getBoundingClientRect().left < mid && (k = i));
        if (k !== shown) {
          shown = k;
          count.textContent = `${String(k + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
          // the room takes the colour of the branch in front of you
          const c = cards[k];
          branchesEl.style.setProperty('--room', c.style.getPropertyValue('--c').trim());
          clsEl.textContent = c.dataset.cls || '';
          dots.forEach((d, i) => d.classList.toggle('is-on', i === k));
        }
      },
      scrollTrigger: {
        trigger: '.branches',
        start: 'top top',
        end: () => `+=${track.scrollWidth - innerWidth}`,
        scrub: 0.8,
        pin: '.branches__pin',
        invalidateOnRefresh: true,
      },
    });
    gsap.to('.branches__word', { xPercent: -30, ease: 'none', scrollTrigger: { trigger: '.branches', start: 'top top', end: () => `+=${track.scrollWidth - innerWidth}`, scrub: 1 } });
    $$('.bcard').forEach((c, i) =>
      gsap.fromTo(c, { rotate: i % 2 ? -3 : 3, y: 50 }, { rotate: 0, y: 0, ease: 'none', scrollTrigger: { trigger: c, containerAnimation: run, start: 'left right', end: 'left 55%', scrub: true } })
    );

    /* 4. motor: the receipt prints, then the insurers line up */
    const lines = $$('[data-lines] li');
    const amts = $$('[data-lines] [data-amt]');
    const rows = $$('[data-compare] .cmp');
    const mt = gsap.timeline({ scrollTrigger: { trigger: '.motor', start: 'top top', end: '+=150%', scrub: 0.6, pin: '.motor__pin' } });
    lines.forEach((li, i) => {
      const o = { k: 0 };
      mt.fromTo(li, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.06 }, 0.04 + i * 0.06).to(o, { k: 1, duration: 0.08, onUpdate: () => setAmt(amts[i], o.k) }, 0.04 + i * 0.06);
    });
    const tot = { k: 0 };
    const at = 0.06 + lines.length * 0.06;
    mt.to(tot, { k: 1, duration: 0.12, onUpdate: () => (setAmt($('[data-total]'), tot.k), setAmt($('[data-comm]'), tot.k)) }, at);
    rows.forEach((r, i) => {
      const o = { k: 0 };
      mt.fromTo(r, { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.06 }, at + 0.12 + i * 0.05)
        .fromTo($('.compare__bar i', r), { scaleX: 0 }, { scaleX: 1, duration: 0.1 }, at + 0.12 + i * 0.05)
        .to(o, { k: 1, duration: 0.1, onUpdate: () => setAmt($('b', r), o.k) }, at + 0.12 + i * 0.05);
    });
    mt.to({}, { duration: 0.1 });

    /* 5. morning: scrolling works through the day, card by card */
    ScrollTrigger.create({
      trigger: '.morning',
      start: 'top top',
      end: '+=160%',
      pin: '.morning__pin',
      onUpdate: (self) => setDone(Math.min(arts.length, Math.floor(self.progress * (arts.length + 1.2)))),
    });
    gsap.from('.art', { y: 80, opacity: 0, stagger: 0.08, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.morning', start: 'top 70%' } });

    /* 8. how: giant rows rise at different speeds */
    $$('.how__row').forEach((row, i) =>
      gsap.fromTo(row, { y: 120 + i * 18 }, { y: -140 - i * 26, ease: 'none', scrollTrigger: { trigger: '.how', start: 'top bottom', end: 'bottom top', scrub: 1 } })
    );
    gsap.fromTo('.how__fg', { y: 140 }, { y: -40, ease: 'none', scrollTrigger: { trigger: '.how', start: 'top bottom', end: 'bottom top', scrub: 1 } });
  });

  // the shelf inside the footer's giant line slides along as the footer comes up
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.fromTo(
      '.ftr__fill',
      { backgroundPositionX: '0px' },
      { backgroundPositionX: () => `${Math.round(-0.45 * innerWidth)}px`, ease: 'none', scrollTrigger: { trigger: '.ftr', start: 'top bottom', end: 'bottom bottom', scrub: 1, invalidateOnRefresh: true } }
    );
  });

  // phones and tablets: the same fortnight; the row slides along to keep the open photo in view
  mm.add('(min-width: 761px) and (max-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
    const D = tlScene({ pan: false, far: 230 });
    const stage = $('.fort');
    const tiles = $$('.tlt');
    const segs = $$('.fort__seg [data-seg]');
    const bars = $$('.fort__prog i');
    const fday = $('[data-fday]');
    const fstate = $('[data-fstate]');
    const DAYS = ['28 Feb', '03 Mar', '04 Mar', '09 Mar', '14 Mar', '15 Mar', '16 Mar'];
    const STATE = ['14 days to go', '11 days to go', '10 days to go', '5 days to go', 'Due today', 'Nothing rang', 'Lapsed, quietly'];
    stage.classList.add('is-deck');
    // each photo's place in the deck: the day open in front, the days gone stacked behind it, the days to come waiting below
    const place = (k) => {
      tiles.forEach((t, i) => {
        const d = i - k;
        t.style.setProperty('--d', d);
        t.classList.toggle('is-front', d === 0);
        t.classList.toggle('is-past', d < 0);
        t.classList.toggle('is-next', d > 0);
        t.classList.toggle('is-far', d > 2);
      });
      // the phase lights up, the date and the state change, the story bars fill to here
      segs.forEach((s) => s.classList.toggle('is-on', Number(s.dataset.seg) === (k < 4 ? 0 : k === 4 ? 4 : 5)));
      bars.forEach((b, i) => b.classList.toggle('is-done', i < k));
      if (fday.textContent !== DAYS[k]) {
        fday.textContent = DAYS[k];
        fstate.textContent = STATE[k];
        fday.parentElement.classList.toggle('is-late', k >= 4);
        if (!reduce) fday.animate([{ transform: 'translateY(30%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
    };
    // the bar for the day on screen fills while it holds; paused, it stands still
    let fill = null;
    const hold = (k, ms) => {
      fill?.cancel();
      fill = null;
      const b = bars[k] && $('b', bars[k]);
      if (!b) return;
      if (!ms) return (b.style.transform = 'scaleX(0.04)');
      b.style.transform = '';
      fill = b.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
    };
    gsap
      .timeline({ scrollTrigger: { trigger: '.fort__run', start: 'top 85%', end: 'top 25%', scrub: true } })
      .fromTo('.fort__row', { y: 70, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, ease: 'power3.out', immediateRender: true }, 0)
      .fromTo('.fort__big', { yPercent: 30, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.45, ease: 'power3.out', immediateRender: true }, 0.3);
    const stopCar = carousel(D, { onGo: place, onHold: hold, tapNav: true });
    return () => {
      stopCar();
      D.undo();
      stage.classList.remove('is-deck');
      tiles.forEach((t) => (t.style.removeProperty('--d'), t.classList.remove('is-front', 'is-past', 'is-next', 'is-far')));
      gsap.set(['.fort__row', '.fort__big'], { clearProps: 'transform,opacity,visibility' });
    };
  });

  // tablets: the answer as a card. The updates arrive one by one, the count ticks up, and the last one opens into the renewal
  mm.add('(min-width: 761px) and (max-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
    const fix = $('.fix');
    const rows = $$('.fix__n');
    const win = $('.fix__win');
    const body = $('.fix__wbody');
    const count = $('[data-fix-count]');
    const word = (n) => `${n} ${n === 1 ? 'update' : 'updates'}`;
    const odo = $$('.fix__odo .fodo:not(.fodo--sep) > span');
    const st = { trigger: '.fix', start: 'top 70%', once: true };
    gsap.set(rows, { autoAlpha: 0, y: -18, scale: 0.97 });
    gsap.set(win, { autoAlpha: 0, y: -18, scale: 0.97 });
    gsap.set(body, { height: 0, autoAlpha: 0 });
    gsap.set(odo, { yPercent: 0 });
    count.textContent = word(0);
    const tl = gsap.timeline({ scrollTrigger: st, defaults: { ease: 'expo.out' } });
    tl.from('.fix__head > *', { autoAlpha: 0, y: 30, duration: 1, stagger: 0.1 }, 0);
    rows.forEach((r, i) => tl.to(r, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9, onStart: () => (count.textContent = word(i + 1)) }, 0.5 + i * 0.55));
    const t = 0.5 + rows.length * 0.55 + 0.2;
    tl.to(win, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9, onStart: () => (count.textContent = word(rows.length + 1)) }, t)
      .add(() => fix.classList.add('is-won'), t + 0.6)
      .to(body, { height: 'auto', autoAlpha: 1, duration: 1.1, ease: 'expo.inOut' }, t + 0.6)
      .to(odo, { yPercent: (i, el) => -5 * (10 + Number(el.dataset.d)), duration: 1.8, stagger: 0.09, ease: 'expo.out' }, t + 0.9)
      .from('.fix__side', { autoAlpha: 0, y: 20, duration: 1, stagger: 0.12 }, t + 1.2);
    return () => {
      fix.classList.remove('is-won');
      gsap.set([rows, win, body, '.fix__head > *', '.fix__side'].flat(), { clearProps: 'all' });
      gsap.set(odo, { yPercent: (i, el) => -5 * (10 + Number(el.dataset.d)) });
      count.textContent = word(rows.length + 1);
    };
  });

  // phones, tablets and reduced motion: everything readable, no pinning
  mm.add('(max-width: 900px), (prefers-reduced-motion: reduce)', () => {
    $$('[data-amt]').forEach((el) => setAmt(el, 1));
    const ob = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting) return;
        ob.disconnect();
        arts.forEach((_, i) => setTimeout(() => setDone(i + 1), reduce ? 0 : 600 + i * 700));
      },
      { threshold: 0.4 }
    );
    ob.observe($('.arch'));
  });
}

/* ═══════════ loader → intro ═══════════ */
// a cursor hand, drawn twice: an ink copy a little fatter underneath, a white copy on top, so it reads as one outline
const HAND = (() => {
  const shapes = `<rect class="f" x="12.4" y="7" width="6.6" height="25" rx="3.3" />
    <rect class="f" x="20.2" y="3.5" width="6.6" height="28.5" rx="3.3" />
    <rect class="f" x="28" y="5.5" width="6.6" height="26.5" rx="3.3" />
    <rect class="f" x="35.8" y="11" width="6.2" height="21" rx="3.1" />
    <rect x="12.4" y="23" width="29.6" height="25" rx="9.5" />
    <g transform="rotate(-38 16 40)"><rect class="t" x="12.7" y="21" width="6.6" height="19" rx="3.3" /></g>`;
  return `<svg viewBox="-7 0 53 52"><g fill="#111" stroke="#111" stroke-width="4.4" stroke-linejoin="round">${shapes}</g><g fill="#fff">${shapes}</g></svg>`;
})();

function loaderMarkup() {
  const word = `<p class="ld__word">${[...'Lapse'].map((c) => `<span class="ldc"><span>${c}</span></span>`).join('')}<i class="ld__mark"></i></p>`;
  const layer = (kind) => `<div class="ld__layer ld__layer--${kind}">
      <span class="ld__tag ld__tag--tl">For insurance agents</span>
      <span class="ld__tag ld__tag--tr">Motor · Medical · Life · WIBA · Property</span>
      <span class="ld__tag ld__tag--bl">Nairobi · 2026</span>
      ${word}
      <span class="ld__count"><b>0</b>%</span>
    </div>`;
  return `${layer('base')}${layer('ink')}
    <div class="ld__slot"><div class="ld__hang"><div class="ld__dot">
      <div class="ld__eyes"><i class="ld__eye ld__eye--l"></i><i class="ld__eye ld__eye--r"></i></div>
      <svg class="ld__smile" viewBox="0 0 20 10"><path pathLength="1" d="M2.6 2.4Q10 10.4 17.4 2.4" /></svg>
    </div></div></div>
    <div class="ld__hand">${HAND}</div>
    <i class="ld__ring"></i>`;
}

/* the whole loader is one timeline. It calls open() when the page starts to show through, and resolves when it's gone */
function loaderShow(loader, open) {
  return new Promise((done) => {
    const one = (s) => $(s, loader);
    const all = (s) => $$(s, loader);
    const ink = one('.ld__layer--ink');
    const slot = one('.ld__slot');
    const hang = one('.ld__hang');
    const dot = one('.ld__dot');
    const eyes = one('.ld__eyes');
    const eye = all('.ld__eye');
    const smile = one('.ld__smile path');
    const hand = one('.ld__hand');
    const ring = one('.ld__ring');
    const letters = all('.ldc > span');
    const words = all('.ld__word');
    const notes = all('.ld__tag, .ld__count');
    const nums = all('.ld__count b');

    // where the full stop belongs, measured once the font is in
    const m = one('.ld__layer--base .ld__mark').getBoundingClientRect();
    const fs = parseFloat(getComputedStyle(words[0]).fontSize);
    const D = m.width;
    const cx = m.left + D / 2;
    const cy = m.top + D / 2;
    const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 4;
    const H = D * 0.58;
    // the hand holds the dot by its crown: palm centre over the dot's centre line, a little below its top
    const hx = (x) => x - H * 0.15;
    const hy = (y) => y + D * 0.02 - H * 0.6;
    const PEEK = D * 0.5;
    const UP = -D * 0.46;

    gsap.set(slot, { left: m.left, top: m.top, width: D, height: D });
    gsap.set(hand, { left: cx - H / 2, top: m.top, width: H });
    gsap.set(letters, { yPercent: 135, rotation: 7, transformOrigin: '0% 100%' });
    gsap.set([words, slot], { y: fs * 0.14 });
    gsap.set(notes, { opacity: 0 });
    gsap.set(hang, { y: D * 1.04, transformOrigin: '50% 14%' });
    gsap.set(dot, { transformOrigin: '50% 100%' });
    gsap.set(hand, { x: hx(D * 2.4), y: hy(D * 3.4), rotation: 26 });
    gsap.set(ink, { clipPath: `circle(0px at ${cx}px ${cy}px)` });

    // while the hand holds it, the hand follows the dot's crown wherever the dot goes
    let held = false;
    const follow = () => {
      if (!held) return;
      const y = gsap.getProperty(hang, 'y') + (1 - gsap.getProperty(dot, 'scaleY')) * D;
      gsap.set(hand, { x: hx(gsap.getProperty(hang, 'x')), y: hy(y), rotation: gsap.getProperty(hang, 'rotation') * 0.4 });
    };

    const tl = gsap.timeline({
      defaults: { ease: 'expo.out' },
      onUpdate: follow,
      onComplete: () => {
        loader.classList.add('is-done');
        done();
      },
    });
    tl.timeScale(1.1);
    if (import.meta.env.DEV) {
      window.__ld = tl;
      if (location.search.includes('ldpause')) tl.pause();
    }
    const blink = (at, n = 1) =>
      tl.to(eye, { scaleY: 0.1, duration: 0.07, ease: 'power2.in', yoyo: true, repeat: n * 2 - 1, repeatDelay: 0.05 }, at);
    const look = (at, x, y, d = 0.2) => tl.to(eyes, { x: D * x, y: D * y, duration: d, ease: 'power2.out' }, at);

    // 1. the word rises, line-of-type style: each letter out of its window while the whole word glides up
    tl.to(notes, { opacity: 1, duration: 0.8, ease: 'power2.out', stagger: 0.05 }, 0.1);
    tl.to(letters, { yPercent: 0, rotation: 0, duration: 0.9, stagger: (i) => (i % 5) * 0.05 }, 0.08);
    tl.to([words, slot], { y: 0, duration: 1.2 }, 0.08);
    const count = { n: 0 };

    // 2. its full stop peeks up from behind the floor, reads the word, blinks, and sees the hand coming
    const PK = 0.55;
    tl.to(hang, { y: PEEK, duration: 0.5, ease: 'back.out(2.4)' }, PK);
    look(PK + 0.3, -0.1, 0.03);
    blink(PK + 0.62);
    look(PK + 0.8, 0.09, -0.07);

    // 3. a hand comes in from the corner and takes hold of it
    const HI = PK + 0.42;
    tl.to(hand, { opacity: 1, duration: 0.12, ease: 'none' }, HI);
    tl.to(hand, { x: hx(0), duration: 0.5, ease: 'power2.out' }, HI);
    tl.to(hand, { y: hy(PEEK), duration: 0.5, ease: 'power3.out' }, HI);
    tl.to(hand, { rotation: -7, duration: 0.36, ease: 'power2.out' }, HI);
    tl.to(hand, { rotation: 0, duration: 0.2, ease: 'power2.inOut' }, HI + 0.36);
    const GR = HI + 0.52;
    tl.call(() => {
      hand.classList.add('is-grab');
      held = true;
    }, null, GR);

    // 4. pulls it out (it stretches, then pops free), it dangles, and gets set down as the full stop
    const PU = GR + 0.12;
    tl.to(eyes, { scale: 1.25, x: 0, y: -D * 0.05, duration: 0.16, ease: 'power2.out' }, PU);
    tl.to(dot, { scaleY: 1.22, scaleX: 0.86, duration: 0.16, ease: 'power2.out' }, PU);
    tl.to(hang, { y: UP, duration: 0.42, ease: 'power3.out' }, PU + 0.12);
    tl.to(dot, { scaleY: 1, scaleX: 1, duration: 0.55, ease: 'elastic.out(1, 0.38)' }, PU + 0.22);
    tl.to(hang, { keyframes: { rotation: [0, 13, -9, 4, 0] }, duration: 0.62, ease: 'sine.inOut' }, PU + 0.2);
    tl.to(hang, { keyframes: { x: [0, D * 0.12, 0] }, duration: 0.6, ease: 'sine.inOut' }, PU + 0.12);
    tl.to(eyes, { scale: 1, y: 0, duration: 0.3, ease: 'power2.out' }, PU + 0.5);
    const SD = PU + 0.7;
    tl.to(hang, { y: 0, duration: 0.26, ease: 'power2.in' }, SD);
    const LAND = SD + 0.26;
    tl.to(dot, { scaleY: 0.74, scaleX: 1.22, duration: 0.07, ease: 'power2.out' }, LAND);
    tl.to(dot, { scaleY: 1, scaleX: 1, duration: 0.7, ease: 'elastic.out(1, 0.35)' }, LAND + 0.07);
    tl.to(count, { n: 100, duration: LAND - 0.1, ease: 'power1.inOut', onUpdate: () => nums.forEach((b) => (b.textContent = Math.round(count.n))) }, 0.1);

    // 5. lets go and leaves; the dot looks at you
    const LET = LAND + 0.14;
    tl.call(() => {
      held = false;
      hand.classList.remove('is-grab');
    }, null, LET);
    tl.to(hand, { x: `+=${D * 1.5}`, y: `-=${D * 1.9}`, rotation: 18, duration: 0.5, ease: 'power2.in' }, LET + 0.06);
    tl.to(hand, { opacity: 0, duration: 0.2, ease: 'none' }, LET + 0.36);
    look(LET + 0.1, 0, 0, 0.25);

    // 6. the dark opens out of the dot; the word turns over inside it; the dot blinks, and smiles
    const DARK = LET + 0.2;
    tl.to(ink, { clipPath: `circle(${far}px at ${cx}px ${cy}px)`, duration: 0.8, ease: 'power3.inOut' }, DARK);
    look(DARK + 0.2, -0.08, 0.02);
    look(DARK + 0.45, 0.08, 0.02);
    look(DARK + 0.68, 0, 0);
    blink(DARK + 0.74);
    tl.to(smile, { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, DARK + 0.9);
    tl.to(eye, { scaleY: 0.78, duration: 0.2, ease: 'power2.out' }, DARK + 0.96);
    tl.to(hang, { y: -D * 0.3, duration: 0.22, ease: 'power2.out' }, DARK + 0.98);
    tl.to(hang, { y: 0, duration: 0.2, ease: 'power2.in' }, DARK + 1.2);
    tl.to(dot, { scaleY: 0.84, scaleX: 1.12, duration: 0.06, ease: 'power2.out' }, DARK + 1.4);
    tl.to(dot, { scaleY: 1, scaleX: 1, duration: 0.34, ease: 'elastic.out(1, 0.45)' }, DARK + 1.46);

    // 7. the word goes back down; the dot closes its eyes, gathers itself, and opens onto the page
    const BYE = DARK + 1.45;
    tl.to(letters, { yPercent: 135, duration: 0.45, ease: 'power3.in', stagger: (i) => (i % 5) * 0.035 }, BYE);
    tl.to(notes, { opacity: 0, duration: 0.3, ease: 'none' }, BYE);
    tl.to(eye, { scaleY: 0.08, duration: 0.12, ease: 'power2.in' }, BYE + 0.28);
    tl.to(smile, { opacity: 0, duration: 0.12, ease: 'none' }, BYE + 0.3);
    tl.set(dot, { transformOrigin: '50% 50%' }, BYE + 0.36);
    tl.to(dot, { scale: 0.76, duration: 0.2, ease: 'power2.inOut' }, BYE + 0.36);
    const OPEN = BYE + 0.56;
    const r0 = D * 0.38;
    const grow = gsap.parseEase('power3.inOut');
    const RING = far * 1.02;
    gsap.set(ring, { width: RING * 2, height: RING * 2, left: cx - RING, top: cy - RING, scale: 0 });
    const ringAt = (p) => {
      const R = r0 + (far * 1.02 - r0) * grow(p);
      const q = Math.max(0, (p - 0.1) / 0.9);
      const h = Math.min(R, far * 1.02 * grow(q));
      gsap.set(ring, { scale: R / RING }); // a full disc: the hole in the mask below makes it a ring
      const mask = `radial-gradient(circle at ${cx}px ${cy}px, transparent ${Math.max(0, h - 0.5)}px, #000 ${h + 0.5}px)`;
      loader.style.webkitMaskImage = mask;
      loader.style.maskImage = mask;
    };
    const ringP = { p: 0 };
    tl.call(() => ringAt(0), null, OPEN);
    tl.set(ring, { opacity: 1 }, OPEN);
    tl.set(slot, { autoAlpha: 0 }, OPEN);
    tl.to(ringP, { p: 1, duration: 0.9, ease: 'none', onUpdate: () => ringAt(ringP.p) }, OPEN);
    tl.call(open, null, OPEN + 0.1);
  });
}

function intro() {
  document.body.classList.remove('is-loading');
  lenis?.start();
  if (!reduce) {
    $('.store__word [data-letters]').classList.add('is-in');
    gsap.from('.cover', { y: 120, rotation: -8, opacity: 0, duration: 1.4, ease: 'expo.out', delay: 0.45 });
    gsap.fromTo(sheetEl, { '--k': 0 }, { '--k': 1, duration: 1.3, ease: 'expo.out', delay: 1.2 });
    gsap.from('.spine', { yPercent: 110, duration: 1, stagger: 0.012, ease: 'expo.out', delay: 0.7, clearProps: 'transform' });
    gsap.from('.store__pill', { opacity: 0, y: 20, duration: 1, ease: 'expo.out', delay: 1, clearProps: 'all' });
    vinesReady.then(() => setTimeout(() => drawVines(true), 1500));
    gsap.from('.hdr', { opacity: 0, duration: 1, delay: 0.3 });
  }
  if (reduce) vinesReady.then(() => drawVines(false));
  watch();
}

async function boot() {
  const loader = $('.loader');
  loader.innerHTML = loaderMarkup();
  measureMarquees();
  addEventListener('resize', measureMarquees);

  if (reduce) {
    loader.classList.add('is-done');
    await document.fonts.ready;
    measureMarquees();
    scenes();
    intro();
    return;
  }
  // the word needs its real font before anything is measured; never hold the page hostage to a slow one
  const heavy = document.fonts?.load('800 100px "Archivo Variable"').catch(() => {});
  await Promise.race([Promise.all([heavy, document.fonts?.ready]), new Promise((r) => setTimeout(r, 1600))]);
  measureMarquees();
  scenes();
  ScrollTrigger.refresh();
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  await loaderShow(loader, intro);
}
boot();
