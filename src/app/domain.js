// Shared vocabulary of a Kenyan insurance agent's book, plus date and money helpers.

export const DAY = 86400000;

/* ---------------- dates (all local, ISO yyyy-mm-dd) ---------------- */
export const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
export const iso = (d) => {
  const x = d instanceof Date ? d : parseISO(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const parseISO = (s) => {
  if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const todayISO = () => iso(today());
export const addDays = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const addMonths = (s, n) => {
  const d = parseISO(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return iso(d);
};
export const addYears = (s, n) => addMonths(s, n * 12);
export const daysUntil = (s) => Math.round((parseISO(s) - today()) / DAY);
export const daysSince = (s) => -daysUntil(s);
export const monthsSince = (s) => {
  const a = parseISO(s);
  const b = today();
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0);
};

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_SW = ['Januari', 'Februari', 'Machi', 'Aprili', 'Mei', 'Juni', 'Julai', 'Agosti', 'Septemba', 'Oktoba', 'Novemba', 'Desemba'];
export const fmtDate = (s, { year = false, lang = 'en' } = {}) => {
  if (!s) return '—';
  const d = parseISO(s);
  if (lang === 'sw') return `${d.getDate()} ${MON_SW[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`;
  const showYear = year || d.getFullYear() !== today().getFullYear();
  return `${d.getDate()} ${MON[d.getMonth()]}${showYear ? ` ${d.getFullYear()}` : ''}`;
};
export const weekday = (s) => parseISO(s).toLocaleDateString('en-GB', { weekday: 'short' });
export const rel = (n, lang = 'en') => {
  if (lang === 'sw') {
    if (n === 0) return 'leo';
    if (n === 1) return 'kesho';
    if (n === -1) return 'jana';
    return n > 0 ? `baada ya siku ${n}` : `siku ${-n} zilizopita`;
  }
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
};

/* ---------------- money ---------------- */
export const kes = (n, { compact = false, bare = false } = {}) => {
  const v = Math.round(Number(n) || 0);
  if (compact && Math.abs(v) >= 1e6) return `${bare ? '' : 'KES '}${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}M`;
  if (compact && Math.abs(v) >= 1e4) return `${bare ? '' : 'KES '}${Math.round(v / 1e3)}K`;
  return `${bare ? '' : 'KES '}${v.toLocaleString('en-KE')}`;
};

/* ---------------- classes of business ---------------- */
export const CLASSES = {
  motor: { label: 'Motor', sw: 'gari', color: '#ee4423', tint: '#fde6df' },
  medical: { label: 'Medical', sw: 'matibabu', color: '#d9a52e', tint: '#fbf0d6' },
  life: { label: 'Life', sw: 'maisha', color: '#d6338f', tint: '#fbe3f0' },
  property: { label: 'Property', sw: 'mali', color: '#4f6fa8', tint: '#e5ebf5' },
  wiba: { label: 'WIBA', sw: 'WIBA ya wafanyakazi', color: '#2b2b2b', tint: '#e9e8e4' },
  travel: { label: 'Travel', sw: 'usafiri', color: '#1f9a8f', tint: '#ddf2ef' },
  marine: { label: 'Marine cargo', sw: 'mizigo', color: '#2d6a96', tint: '#e1edf6' },
  other: { label: 'Other', sw: 'bima', color: '#8b8b86', tint: '#ecebe7' },
};

export const MOTOR_USES = {
  private: 'Private car',
  commercial: 'Commercial',
  psv: 'PSV · matatu & bus',
  taxi: 'Taxi & ride-hailing',
  moto: 'Motorcycle · boda boda',
};
export const COVERS = {
  comprehensive: 'Comprehensive',
  tpft: 'Third party, fire & theft',
  tpo: 'Third party only',
};
export const COVER_SHORT = { comprehensive: 'Comprehensive', tpft: 'TPFT', tpo: 'TPO' };
export const LIFE_PLANS = ['Education plan', 'Term life', 'Whole life', 'Endowment', 'Last expense', 'Funeral plan'];
export const FREQ = { monthly: 'Monthly', quarterly: 'Quarterly', annual: 'Annual' };
export const FREQ_MONTHS = { monthly: 1, quarterly: 3, annual: 12 };

export const STAGES = [
  { id: 'upcoming', label: 'To contact' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'quoted', label: 'Quote sent' },
  { id: 'confirmed', label: 'Client said yes' },
  { id: 'paid', label: 'Paid' },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.id, s.label]));

/* ---------------- policy helpers ---------------- */
// a one-line human description: "motor cover for KDA 314P", "family medical cover"…
export function describe(p, lang = 'en') {
  const d = p.d || {};
  if (lang === 'sw') {
    if (p.cls === 'motor') return `gari ${d.reg || ''}`.trim();
    return CLASSES[p.cls]?.sw || 'bima';
  }
  switch (p.cls) {
    case 'motor':
      return `${COVER_SHORT[d.cover] || ''} motor cover for ${d.reg || 'the vehicle'}`.trim();
    case 'medical':
      return d.members?.length > 1 ? 'family medical cover' : 'medical cover';
    case 'life':
      return d.plan ? d.plan.toLowerCase() : 'life policy';
    case 'property':
      return (d.kind || 'property cover').toLowerCase();
    case 'wiba':
      return 'WIBA cover';
    case 'travel':
      return `travel cover${d.destination ? ` to ${d.destination}` : ''}`;
    case 'marine':
      return `cargo cover${d.goods ? ` for ${d.goods.toLowerCase()}` : ''}`;
    default:
      return (d.kind || 'cover').toLowerCase();
  }
}

export function title(p) {
  const d = p.d || {};
  switch (p.cls) {
    case 'motor':
      return `${d.make || ''} ${d.model || ''}`.trim() || 'Vehicle';
    case 'medical':
      return d.plan || 'Medical cover';
    case 'life':
      return d.plan || 'Life policy';
    case 'property':
      return d.kind || 'Property';
    case 'wiba':
      return 'Work injury benefits';
    case 'travel':
      return d.destination ? `Travel · ${d.destination}` : 'Travel';
    case 'marine':
      return d.goods ? `Cargo · ${d.goods}` : 'Marine cargo';
    default:
      return d.kind || 'Cover';
  }
}

export const isLife = (p) => p.cls === 'life';
export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
export const firstName = (name = '') => name.split(/\s+/)[0] || name;

// the time of day as a greeting, in English and Kiswahili: morning until noon, afternoon until five,
// evening until ten, and after that the desk notices you're working late
export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return { part: 'morning', en: 'Good morning', sw: 'Habari za asubuhi' };
  if (h >= 12 && h < 17) return { part: 'afternoon', en: 'Good afternoon', sw: 'Habari za mchana' };
  if (h >= 17 && h < 22) return { part: 'evening', en: 'Good evening', sw: 'Habari za jioni' };
  return { part: 'night', en: 'Working late', sw: 'Habari za usiku' };
}

// Kenyan numbers → 2547XXXXXXXX for wa.me links
export function waNumber(phone = '') {
  let n = String(phone).replace(/\D/g, '');
  if (n.startsWith('0')) n = '254' + n.slice(1);
  if (n.length === 9 && (n.startsWith('7') || n.startsWith('1'))) n = '254' + n;
  return n.length >= 11 ? n : '';
}

export const uid = (p = 'x') => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
