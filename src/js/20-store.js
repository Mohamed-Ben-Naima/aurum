/* ───────────── State, model & derived numbers ───────────── */

const S = {
  data: null,
  view: 'overview',
  month: monthKey(today()),
  f: { q: '', type: 'all', cat: '', acct: '', all: false, more: 0 },
  animate: true,
};

const PALETTE = [
  '#6F8FA6', '#7F9A6B', '#C08A5B', '#8C7BA6', '#5E9A95', '#B87474', '#B49A55', '#A77A9A',
  '#6B9BC0', '#9A8C7A', '#C07A8F', '#8E8E86', '#6E9F7F', '#93A864', '#7FA3A0', '#B5896B',
];

const DEFAULT_CATEGORIES = [
  ['Housing', 'expense', '#6F8FA6'], ['Groceries', 'expense', '#7F9A6B'], ['Dining', 'expense', '#C08A5B'],
  ['Transport', 'expense', '#8C7BA6'], ['Utilities', 'expense', '#5E9A95'], ['Health', 'expense', '#B87474'],
  ['Shopping', 'expense', '#B49A55'], ['Leisure', 'expense', '#A77A9A'], ['Travel', 'expense', '#6B9BC0'],
  ['Subscriptions', 'expense', '#9A8C7A'], ['Gifts', 'expense', '#C07A8F'], ['Other', 'expense', '#8E8E86'],
  ['Salary', 'income', '#6E9F7F'], ['Freelance', 'income', '#93A864'], ['Other income', 'income', '#7FA3A0'],
];

const ACCOUNT_KINDS = { bank: 'Bank', card: 'Card', cash: 'Cash', savings: 'Savings' };
const ACCOUNT_TONES = ['#94733A', '#6E9F7F', '#6F8FA6', '#A77A9A', '#C08A5B', '#5E9A95', '#8C7BA6', '#9A8C7A'];

/* ───── Currencies: every current ISO 4217 currency, named in plain English ───── */

const ISO_CURRENCIES = (
  'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF ' +
  'CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG ' +
  'HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA ' +
  'MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD ' +
  'RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX ' +
  'USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW'
).split(' ');

/** Shown first, in this order; the rest follow alphabetically. */
const COMMON_CURRENCIES = ['TND', 'EUR', 'USD', 'MAD', 'DZD', 'LYD', 'EGP', 'GBP', 'AED', 'SAR', 'QAR', 'CAD', 'CHF', 'TRY', 'XOF'];

// Rough size of a typical amount relative to USD; only used to make sample entries look realistic.
const SAMPLE_SCALE = {
  EUR: 1, GBP: 0.8, CHF: 0.9, CAD: 1.35, AUD: 1.5, TND: 3, MAD: 10, DZD: 135, LYD: 4.8, EGP: 48, AED: 3.7, SAR: 3.75,
  QAR: 3.6, KWD: 0.3, BHD: 0.38, OMR: 0.38, JOD: 0.7, XOF: 600, XAF: 600, TRY: 33, INR: 83, PKR: 280, JPY: 150,
  CNY: 7, KRW: 1350, BRL: 5, MXN: 18, SEK: 10, NOK: 10, DKK: 7, PLN: 4, CZK: 23, HUF: 360, RUB: 90, NGN: 1500,
  ZAR: 18, KES: 130, IDR: 15500, VND: 25000, THB: 35, PHP: 56,
};

const currencyName = (() => {
  let dn = null;
  try { dn = new Intl.DisplayNames(['en'], { type: 'currency' }); } catch { /* old browser */ }
  return code => {
    const n = dn?.of(code) || code;
    return n.charAt(0).toUpperCase() + n.slice(1);
  };
})();

const CURRENCIES = ISO_CURRENCIES
  .filter(c => { try { new Intl.NumberFormat('en', { style: 'currency', currency: c }); return true; } catch { return false; } })
  .map(c => [c, currencyName(c)])
  .sort((a, b) => a[1].localeCompare(b[1]));
const CURRENCY_CODES = new Set(CURRENCIES.map(c => c[0]));

/** <option>s for a currency <select>: "Tunisian dinar (TND)", common ones grouped first. */
function currencyOptions(selected) {
  const opt = ([c, n]) => `<option value="${c}"${c === selected ? ' selected' : ''}>${esc(n)} (${c})</option>`;
  const common = COMMON_CURRENCIES.filter(c => CURRENCY_CODES.has(c)).map(c => [c, currencyName(c)]);
  return `<optgroup label="Common">${common.map(opt).join('')}</optgroup>`
    + `<optgroup label="All currencies">${CURRENCIES.filter(([c]) => !COMMON_CURRENCIES.includes(c)).map(opt).join('')}</optgroup>`;
}

/** Best guess from the computer's time zone, then its language region. */
function guessCurrency() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
  const byZone = {
    'Africa/Tunis': 'TND', 'Africa/Casablanca': 'MAD', 'Africa/El_Aaiun': 'MAD', 'Africa/Algiers': 'DZD',
    'Africa/Tripoli': 'LYD', 'Africa/Cairo': 'EGP', 'Africa/Dakar': 'XOF', 'Africa/Abidjan': 'XOF', 'Asia/Dubai': 'AED',
    'Asia/Riyadh': 'SAR', 'Asia/Qatar': 'QAR', 'Asia/Kuwait': 'KWD', 'Europe/Istanbul': 'TRY', 'Europe/London': 'GBP',
    'Europe/Zurich': 'CHF', 'Asia/Tokyo': 'JPY', 'Asia/Kolkata': 'INR', 'Asia/Shanghai': 'CNY', 'America/Toronto': 'CAD',
  };
  if (byZone[tz]) return byZone[tz];
  const euroZones = ['Paris', 'Berlin', 'Madrid', 'Rome', 'Amsterdam', 'Brussels', 'Lisbon', 'Vienna', 'Dublin', 'Helsinki', 'Athens', 'Luxembourg'];
  if (euroZones.some(z => tz === 'Europe/' + z)) return 'EUR';
  if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage)$/.test(tz)) return 'USD';

  const region = (LOCALE.split('-')[1] || '').toUpperCase();
  const map = {
    US: 'USD', GB: 'GBP', MA: 'MAD', CA: 'CAD', CH: 'CHF', AE: 'AED', SA: 'SAR', TN: 'TND', DZ: 'DZD', EG: 'EGP',
    LY: 'LYD', SN: 'XOF', CI: 'XOF', TR: 'TRY', IN: 'INR', JP: 'JPY', CN: 'CNY', AU: 'AUD', BR: 'BRL', MX: 'MXN', SE: 'SEK',
  };
  const euro = ['FR', 'DE', 'ES', 'IT', 'NL', 'BE', 'PT', 'IE', 'AT', 'FI', 'GR', 'LU', 'SK', 'SI', 'EE', 'LV', 'LT', 'HR', 'MT', 'CY'];
  return map[region] || (euro.includes(region) ? 'EUR' : 'USD');
}

function newData({ name, currency }) {
  return {
    v: 1,
    created: Date.now(),
    sample: false,
    profile: { name: String(name || '').slice(0, 40), currency },
    settings: { autoLock: 5, lockOnHide: false, discreet: false },
    accounts: [
      { id: uid(), name: 'Main account', kind: 'bank', opening: 0 },
      { id: uid(), name: 'Cash', kind: 'cash', opening: 0 },
      { id: uid(), name: 'Savings', kind: 'savings', opening: 0 },
    ],
    categories: DEFAULT_CATEGORIES.map(([n, kind, color]) => ({ id: uid(), name: n, kind, color, limit: 0 })),
    txns: [],
    recurring: [],
  };
}

/** Defensive normalisation of anything decrypted (own vault or restored backup). */
function sanitize(d) {
  if (!d || typeof d !== 'object' || d.v !== 1) throw new Error('This isn’t Aurum data.');
  const str = (v, max = 120) => String(v ?? '').slice(0, max);
  const int = v => (Number.isFinite(+v) ? Math.round(+v) : 0);
  const iso = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : today());
  const arr = v => (Array.isArray(v) ? v : []);
  const TYPES = ['expense', 'income', 'transfer'];

  const out = {
    v: 1,
    created: int(d.created) || Date.now(),
    sample: !!d.sample,
    profile: {
      name: str(d.profile?.name, 40),
      currency: CURRENCY_CODES.has(d.profile?.currency) ? d.profile.currency : 'USD',
    },
    settings: {
      autoLock: [0, 1, 5, 15, 30].includes(d.settings?.autoLock) ? d.settings.autoLock : 5,
      lockOnHide: !!d.settings?.lockOnHide,
      discreet: !!d.settings?.discreet,
    },
    accounts: arr(d.accounts).slice(0, 50).map(a => ({
      id: str(a.id, 24) || uid(), name: str(a.name, 40) || 'Account',
      kind: ACCOUNT_KINDS[a.kind] ? a.kind : 'bank', opening: int(a.opening),
    })),
    categories: arr(d.categories).slice(0, 80).map(c => ({
      id: str(c.id, 24) || uid(), name: str(c.name, 32) || 'Category',
      kind: c.kind === 'income' ? 'income' : 'expense', color: safeColor(c.color), limit: Math.max(0, int(c.limit)),
    })),
    txns: arr(d.txns).filter(t => TYPES.includes(t?.type)).map(t => ({
      id: str(t.id, 24) || uid(), type: t.type, amount: Math.abs(int(t.amount)), date: iso(t.date),
      cat: str(t.cat, 24), acct: str(t.acct, 24), to: str(t.to, 24), note: str(t.note, 140),
      rec: str(t.rec, 24), sample: !!t.sample, created: int(t.created),
    })).filter(t => t.amount > 0),
    recurring: arr(d.recurring).filter(r => TYPES.includes(r?.type)).map(r => ({
      id: str(r.id, 24) || uid(), type: r.type, amount: Math.abs(int(r.amount)),
      cat: str(r.cat, 24), acct: str(r.acct, 24), to: str(r.to, 24), note: str(r.note, 140),
      day: clamp(int(r.day) || 1, 1, 31), next: iso(r.next), active: r.active !== false, sample: !!r.sample,
    })),
  };
  if (!out.accounts.length) out.accounts.push({ id: uid(), name: 'Main account', kind: 'bank', opening: 0 });
  for (const kind of ['expense', 'income']) {
    if (!out.categories.some(c => c.kind === kind)) {
      out.categories.push({ id: uid(), name: kind === 'income' ? 'Other income' : 'Other', kind, color: '#8E8E86', limit: 0 });
    }
  }
  return out;
}

/* ───────────── Persistence ───────────── */

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  document.documentElement.classList.add('saving');
  saveTimer = setTimeout(flushSave, 180);
}
async function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (S.data) await Vault.save(S.data);
  document.documentElement.classList.remove('saving');
}
function dropPendingSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  document.documentElement.classList.remove('saving');
}

/* ───────────── Index & derived numbers (memoised until the next change) ───────────── */

let _idx = null;
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0);

function idx() {
  if (_idx) return _idx;
  const byMonth = new Map(), cats = new Map(), accts = new Map();
  for (const c of S.data.categories) cats.set(c.id, c);
  for (const a of S.data.accounts) accts.set(a.id, a);
  let first = null;
  for (const t of S.data.txns) {
    const k = t.date.slice(0, 7);
    let list = byMonth.get(k);
    if (!list) byMonth.set(k, (list = []));
    list.push(t);
    if (!first || k < first) first = k;
  }
  for (const list of byMonth.values()) list.sort(byDateDesc);
  return (_idx = { byMonth, cats, accts, first, sums: new Map() });
}

/** Call after any mutation of S.data. */
function changed() {
  _idx = null;
  scheduleSave();
}

const FALLBACK_CAT = { id: '', name: 'Uncategorised', kind: 'expense', color: '#8E8E86', limit: 0 };
const cat = id => idx().cats.get(id) || FALLBACK_CAT;
const acct = id => idx().accts.get(id);
const monthTxns = mk => idx().byMonth.get(mk) || [];

function summary(mk, uptoDay = 0) {
  const memo = !uptoDay && idx().sums.get(mk);
  if (memo) return memo;
  const days = daysInMonth(mk);
  const s = { inc: 0, exp: 0, net: 0, recExp: 0, byCat: new Map(), daily: new Array(days).fill(0), count: 0 };
  for (const t of monthTxns(mk)) {
    const day = +t.date.slice(8);
    if (uptoDay && day > uptoDay) continue;
    s.count++;
    if (t.type === 'income') s.inc += t.amount;
    else if (t.type === 'expense') {
      s.exp += t.amount;
      if (t.rec) s.recExp += t.amount;
      s.byCat.set(t.cat, (s.byCat.get(t.cat) || 0) + t.amount);
      s.daily[day - 1] += t.amount;
    }
  }
  s.net = s.inc - s.exp;
  if (!uptoDay) idx().sums.set(mk, s);
  return s;
}

function monthPos(mk) {
  const t = today(), cur = t.slice(0, 7), days = daysInMonth(mk);
  if (mk < cur) return { state: 'past', day: days, days, frac: 1 };
  if (mk > cur) return { state: 'future', day: 0, days, frac: 0 };
  const day = +t.slice(8);
  return { state: 'current', day, days, frac: day / days };
}

function balances(upTo = today()) {
  const m = new Map(S.data.accounts.map(a => [a.id, a.opening]));
  const add = (id, v) => { if (m.has(id)) m.set(id, m.get(id) + v); };
  for (const t of S.data.txns) {
    if (t.date > upTo) continue;
    if (t.type === 'income') add(t.acct, t.amount);
    else if (t.type === 'expense') add(t.acct, -t.amount);
    else { add(t.acct, -t.amount); add(t.to, t.amount); }
  }
  return m;
}

const limitsTotal = () => S.data.categories.reduce((a, c) => a + (c.kind === 'expense' ? c.limit : 0), 0);

/** Average monthly spend in a category over up to n full months before mk (only months with any data). */
function catAverage(catId, mk, n = 3) {
  const first = idx().first;
  if (!first) return null;
  let total = 0, months = 0;
  for (let i = 1; i <= n; i++) {
    const m = addMonths(mk, -i);
    if (m < first) break;
    total += summary(m).byCat.get(catId) || 0;
    months++;
  }
  return months ? total / months : null;
}

function niceRound(units) {
  const major = units / SCALE;
  const step = major < 100 ? 5 : major < 1000 ? 10 : major < 10000 ? 50 : 100;
  return toUnits(Math.ceil(major / step) * step);
}

/** Frequently used categories first (last 90 days), then the rest in their set order. */
function categoriesByUse(kind) {
  const since = isoDate(new Date(Date.now() - 90 * 864e5));
  const count = new Map();
  for (const t of S.data.txns) if (t.date >= since && t.type === kind) count.set(t.cat, (count.get(t.cat) || 0) + 1);
  const list = S.data.categories.filter(c => c.kind === kind);
  return list.map((c, i) => ({ c, i, n: count.get(c.id) || 0 })).sort((a, b) => b.n - a.n || a.i - b.i).map(x => x.c);
}

/* ───────────── Recurring entries ───────────── */

function nextOccurrence(iso, day) {
  const mk = addMonths(iso.slice(0, 7), 1);
  return `${mk}-${pad(Math.min(day, daysInMonth(mk)))}`;
}
/** First occurrence of `day` strictly after `iso`. */
function occurrenceAfter(iso, day) {
  const mk = iso.slice(0, 7);
  const here = `${mk}-${pad(Math.min(day, daysInMonth(mk)))}`;
  return here > iso ? here : nextOccurrence(here, day);
}

/** Posts every due occurrence up to today. Returns how many entries were added. */
function postRecurring() {
  const now = today();
  let n = 0;
  for (const r of S.data.recurring) {
    if (!r.active) continue;
    let guard = 0;
    while (r.next <= now && guard++ < 36) {
      S.data.txns.push({
        id: uid(), type: r.type, amount: r.amount, date: r.next, cat: r.cat, acct: r.acct, to: r.to,
        note: r.note, rec: r.id, sample: r.sample, created: Date.now(),
      });
      r.next = nextOccurrence(r.next, r.day);
      n++;
    }
  }
  if (n) changed();
  return n;
}

function upcoming(days = 7) {
  const now = today(), end = isoDate(new Date(Date.now() + days * 864e5));
  return S.data.recurring.filter(r => r.active && r.next >= now && r.next <= end).sort((a, b) => a.next.localeCompare(b.next));
}

/* ───────────── Notes: plain-language observations ───────────── */

function insights(mk) {
  const out = [];
  const s = summary(mk), pos = monthPos(mk), limit = limitsTotal();
  const b = v => `<b class="amt">${esc(money(v, { round: Math.abs(v) >= 100 * SCALE }))}</b>`;

  // 1 · Month-end projection: fixed entries + variable pace + recurring still to come.
  if (pos.state === 'current' && s.exp > 0 && pos.day >= 3 && pos.day < pos.days) {
    const monthEnd = `${mk}-${pad(pos.days)}`;
    const still = S.data.recurring
      .filter(r => r.active && r.type === 'expense' && r.next > today() && r.next <= monthEnd)
      .reduce((a, r) => a + r.amount, 0);
    const variable = s.exp - s.recExp;
    const projected = s.exp + (variable / pos.day) * (pos.days - pos.day) + still;
    let html = `At this pace, ${esc(monthName(mk))} should close near ${b(projected)} spent`;
    let tone = 'info';
    if (limit > 0) {
      const d = limit - projected;
      html += d >= 0 ? `, ${b(d)} inside your limits.` : `, ${b(-d)} over your limits.`;
      tone = d >= 0 ? 'pos' : 'warn';
    } else html += '.';
    out.push({ tone, html });
  }

  // 2 · Categories over their limit, or burning faster than the month.
  const flagged = [];
  for (const c of S.data.categories) {
    if (c.kind !== 'expense' || !c.limit) continue;
    const v = s.byCat.get(c.id) || 0;
    if (v > c.limit) flagged.push({ w: 2 + v / c.limit, tone: 'neg', html: `${esc(c.name)} is ${b(v - c.limit)} over its limit.` });
    else if (pos.state === 'current' && v / c.limit > pos.frac + 0.15 && v / c.limit > 0.5) {
      flagged.push({ w: v / c.limit, tone: 'warn', html: `${esc(c.name)} has used ${Math.round((v / c.limit) * 100)}% of its limit with ${Math.round(pos.frac * 100)}% of the month gone.` });
    }
  }
  flagged.sort((a, b) => b.w - a.w).slice(0, 2).forEach(f => out.push(f));

  // 3 · Biggest departure from the usual (3-month average, pro-rated for the current month).
  if (s.exp > 0 && pos.state !== 'future') {
    let best = null;
    for (const [id, v] of s.byCat) {
      const avg = catAverage(id, mk);
      if (!avg || avg < s.exp * 0.03) continue;
      const expected = avg * (pos.state === 'current' ? pos.frac : 1);
      if (expected <= 0) continue;
      const ratio = v / expected - 1;
      if (Math.abs(ratio) >= 0.3 && (!best || Math.abs(ratio) > Math.abs(best.ratio))) best = { id, ratio };
    }
    if (best && !flagged.some(f => f.html.startsWith(esc(cat(best.id).name)))) {
      const pct = Math.round(Math.abs(best.ratio) * 100);
      const up = best.ratio > 0;
      out.push({
        tone: up ? 'warn' : 'pos',
        html: `${esc(cat(best.id).name)} is running ${pct}% ${up ? 'above' : 'below'} your usual${pos.state === 'current' ? ' pace' : ''}.`,
      });
    }
  }

  // 4 · What you kept.
  if (s.inc > 0) {
    const rate = Math.round((s.net / s.inc) * 100);
    if (s.net < 0) out.push({ tone: 'neg', html: `You’ve spent ${b(-s.net)} more than came in.` });
    else out.push({ tone: rate >= 20 ? 'pos' : 'info', html: `You’ve kept ${rate}% of what came in${rate >= 20 ? ', a healthy margin' : ''}.` });
  }

  // 5 · Bills coming up.
  if (pos.state === 'current') {
    const soon = upcoming(7).filter(r => r.type === 'expense');
    if (soon.length) {
      const total = soon.reduce((a, r) => a + r.amount, 0);
      out.push({ tone: 'info', html: `${soon.length === 1 ? 'One repeating payment' : `${soon.length} repeating payments`} due in the next 7 days, ${b(total)} in all.` });
    }
  }

  // 6 · Largest single expense.
  const biggest = monthTxns(mk).filter(t => t.type === 'expense').sort((a, b2) => b2.amount - a.amount)[0];
  if (biggest && out.length < 5) {
    out.push({
      tone: 'info',
      html: `Largest expense: ${esc(biggest.note || cat(biggest.cat).name)}, ${b(biggest.amount)} on ${esc(fmtDate(biggest.date, { day: 'numeric', month: 'short' }))}.`,
    });
  }
  return out.slice(0, 5);
}

/* ───────────── Sample entries (optional, removable) ───────────── */

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addSampleData(data) {
  setCurrency(data.profile.currency);
  const mult = SAMPLE_SCALE[data.profile.currency] || 1;
  const rnd = mulberry32(930);
  const r = (a, b) => a + rnd() * (b - a);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const amt = v => toUnits(mult >= 10 ? Math.round(v * mult) : Math.round(v * mult * 100) / 100);
  const C = name => data.categories.find(c => c.name === name).id;
  const [main, cash, savings] = data.accounts;
  const now = today(), cur = now.slice(0, 7);

  main.opening = amt(1850); cash.opening = amt(120); savings.opening = amt(5200);
  const rules = { salary: uid(), rent: uid(), stream: uid(), gym: uid(), save: uid() };

  const add = (type, v, date, catName, account, note, extra = {}) => {
    if (date > now) return;
    data.txns.push({
      id: uid(), type, amount: amt(v), date, cat: catName ? C(catName) : '', acct: account.id,
      to: extra.to || '', note, rec: extra.rec || '', sample: true, created: Date.now(),
    });
  };

  for (let m = -3; m <= 0; m++) {
    const mk = addMonths(cur, m), days = daysInMonth(mk);
    const d = n => `${mk}-${pad(clamp(Math.round(n), 1, days))}`;
    add('income', 3200, d(1), 'Salary', main, 'Monthly salary', { rec: rules.salary });
    add('expense', 950, d(1), 'Housing', main, 'Rent', { rec: rules.rent });
    add('transfer', 300, d(2), null, main, 'Monthly saving', { to: savings.id, rec: rules.save });
    add('expense', 29, d(3), 'Health', main, 'Gym membership', { rec: rules.gym });
    add('expense', r(85, 130), d(6), 'Utilities', main, 'Electricity & water');
    add('expense', 39, d(8), 'Utilities', main, 'Internet');
    add('transfer', 200, d(10), null, main, 'Cash withdrawal', { to: cash.id });
    add('expense', 13.99, d(14), 'Subscriptions', main, 'Streaming', { rec: rules.stream });
    for (let day = 2; day <= days; day += r(3, 5.5)) {
      add('expense', r(26, 96), d(day), 'Groceries', rnd() < 0.8 ? main : cash, pick(['Weekly shop', 'Market', 'Bakery & market', 'Supermarket']));
    }
    for (let i = 0; i < 8 + m; i++) {
      add('expense', r(12, 58), d(r(1, days)), 'Dining', rnd() < 0.6 ? main : cash, pick(['Café', 'Lunch out', 'Dinner with friends', 'Brunch', 'Takeaway']));
    }
    for (let i = 0; i < 7; i++) add('expense', r(3, 38), d(r(1, days)), 'Transport', main, pick(['Fuel', 'Taxi', 'Train ticket', 'Parking']));
    for (let i = 0; i < 2 + (m === -1 ? 2 : 0); i++) add('expense', r(30, 160), d(r(1, days)), 'Shopping', main, pick(['Clothes', 'Books', 'Home goods', 'Shoes']));
    for (let i = 0; i < 2; i++) add('expense', r(15, 70), d(r(1, days)), 'Leisure', main, pick(['Cinema', 'Concert', 'Museum', 'Football']));
    if (m === -2) add('income', r(450, 800), d(18), 'Freelance', main, 'Design project');
    if (m === -1) {
      add('expense', r(180, 260), d(20), 'Travel', main, 'Weekend away');
      add('expense', r(40, 70), d(12), 'Gifts', main, 'Birthday gift');
    }
    if (m === 0) add('expense', r(25, 60), d(r(1, days)), 'Health', main, 'Pharmacy');
  }

  const rule = (id, type, v, catName, account, note, day, to = '') => data.recurring.push({
    id, type, amount: amt(v), cat: catName ? C(catName) : '', acct: account.id, to, note, day,
    next: occurrenceAfter(now, day), active: true, sample: true,
  });
  rule(rules.salary, 'income', 3200, 'Salary', main, 'Monthly salary', 1);
  rule(rules.rent, 'expense', 950, 'Housing', main, 'Rent', 1);
  rule(rules.save, 'transfer', 300, null, main, 'Monthly saving', 2, savings.id);
  rule(rules.gym, 'expense', 29, 'Health', main, 'Gym membership', 3);
  rule(rules.stream, 'expense', 13.99, 'Subscriptions', main, 'Streaming', 14);

  const limits = { Housing: 950, Groceries: 520, Dining: 340, Transport: 170, Utilities: 170, Shopping: 220, Leisure: 120, Subscriptions: 25, Health: 90 };
  for (const [n, v] of Object.entries(limits)) data.categories.find(c => c.name === n).limit = amt(v);
  data.sample = true;
  return data;
}

function removeSampleData() {
  const d = S.data;
  d.txns = d.txns.filter(t => !t.sample);
  d.recurring = d.recurring.filter(r => !r.sample);
  for (const c of d.categories) c.limit = 0;
  for (const a of d.accounts) a.opening = 0;
  d.sample = false;
  changed();
}
