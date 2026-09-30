'use strict';

/* ───────────── DOM & safety helpers ───────────── */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
/** Escape any value for safe interpolation into HTML text or attributes. */
const esc = v => String(v ?? '').replace(/[&<>"'`]/g, c => ESC[c]);

const HEX = /^#[0-9a-f]{6}$/i;
const safeColor = (c, fallback = '#8E8E86') => (HEX.test(c) ? c : fallback);

function uid() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, b => (b % 36).toString(36)).join('');
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const firstChar = s => ([...String(s).trim()][0] || '?').toUpperCase();

/* ───────────── Dates (local, ISO "YYYY-MM-DD") ───────────── */

const LOCALE = navigator.language || 'en-US';   // numbers & currency follow the system
const DATE_LOCALE = 'en-GB';                     // dates match the interface language
const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoDate(new Date());
const monthKey = iso => iso.slice(0, 7);
const parseISO = iso => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d || 1);
};
const daysInMonth = mk => {
  const [y, m] = mk.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
const addMonths = (mk, n) => {
  const [y, m] = mk.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const fmtDate = (iso, opts) => parseISO(iso).toLocaleDateString(DATE_LOCALE, opts);
const monthName = mk => fmtDate(mk + '-01', { month: 'long' });
const monthShort = mk => fmtDate(mk + '-01', { month: 'short' });
const ordinal = n => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/* ───────────── Money ─────────────
   Amounts are stored as integers in thousandths of the currency unit,
   so sums are exact and 0-, 2- and 3-decimal currencies all fit.        */

const SCALE = 1000;
const Money = { cur: 'USD', digits: 2, symbol: '$' };

function setCurrency(cur) {
  const make = o => new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, ...o });
  Money.cur = cur;
  Money.nf = make({});
  Money.digits = Money.nf.resolvedOptions().maximumFractionDigits;
  Money.nf0 = make({ maximumFractionDigits: 0, minimumFractionDigits: 0 });
  Money.compact = make({ notation: 'compact', maximumFractionDigits: 1 });
  Money.plain = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: 0, maximumFractionDigits: Money.digits, useGrouping: false,
  });
  Money.symbol = (Money.nf.formatToParts(0).find(p => p.type === 'currency') || {}).value || cur;
}

function money(v, { sign = false, round = false } = {}) {
  const f = round ? Money.nf0 : Money.nf;
  const s = f.format(Math.abs(v) / SCALE);
  if (v < 0 && s !== f.format(0)) return '−' + s;
  if (sign && v > 0) return '+' + s;
  return s;
}
const moneyCompact = v => (v < 0 ? '−' : '') + Money.compact.format(Math.abs(v) / SCALE);
/** Major units (e.g. 12.5) → stored units, rounded to the currency's minor unit. */
const toUnits = major => {
  const minor = 10 ** Money.digits;
  return Math.round(major * minor) * (SCALE / minor);
};
/** Stored units → plain editable number, e.g. "12.5" / "12,5". */
const plainAmount = v => Money.plain.format(v / SCALE);

/* ───────────── Amount input: tolerant parser with a tiny calculator ─────────────
   Accepts "12,50", "1 234.5", "€12", "12+8.5", "3*4.99". Never uses eval.         */

function normNumber(tok) {
  const lc = tok.lastIndexOf(','), ld = tok.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) {
    const dec = lc > ld ? ',' : '.', th = dec === ',' ? '.' : ',';
    return tok.split(th).join('').replace(dec, '.');
  }
  if (lc >= 0) {
    const parts = tok.split(',');
    return parts.length === 2 && parts[1].length !== 3 ? parts.join('.') : parts.join('');
  }
  if (ld >= 0 && tok.split('.').length > 2) return tok.split('.').join('');
  return tok;
}

function evalExpr(s) {
  let i = 0;
  const peek = () => s[i];
  const num = () => {
    const m = /^(\d*\.?\d+|\d+\.?)/.exec(s.slice(i));
    if (!m) throw new Error('num');
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const factor = () => {
    if (peek() === '-') { i++; return -factor(); }
    if (peek() === '+') { i++; return factor(); }
    if (peek() === '(') {
      i++;
      const v = expr();
      if (s[i++] !== ')') throw new Error('paren');
      return v;
    }
    return num();
  };
  const term = () => {
    let v = factor();
    while (peek() === '*' || peek() === '/') {
      const op = s[i++], r = factor();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = s[i++], r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const v = expr();
  if (i !== s.length) throw new Error('trailing');
  return v;
}

function parseAmount(input) {
  let s = String(input).replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/[^\d.,+\-*/()]/g, '');
  if (!s) return NaN;
  s = s.replace(/[\d.,]+/g, normNumber);
  try {
    const v = evalExpr(s);
    return Number.isFinite(v) ? v : NaN;
  } catch {
    return NaN;
  }
}
const isExpression = input => /\d\s*[+\-*/×÷]\s*[\d(]/.test(String(input));

/* ───────────── Icons (hand-drawn, 24px grid) ───────────── */

const ICONS = {
  overview: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12V6.8M12 12l3.6 2.1"/>',
  activity: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  plan: '<path d="M5 19v-7M12 19V5M19 19v-4"/><path d="M3.5 19.5h17"/>',
  accounts: '<rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M3.5 10.2h17M15.5 14.6h2"/>',
  settings: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.7"/>',
  eyeOff: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.7"/><path d="M4.5 4.5l15 15"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevL: '<path d="M14.5 6 8.5 12l6 6"/>',
  chevR: '<path d="m9.5 6 6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.6-4.6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  repeat: '<path d="M16.5 4 19.5 7l-3 3M4.5 11V10a3 3 0 0 1 3-3h12M7.5 20l-3-3 3-3M19.5 13v1a3 3 0 0 1-3 3h-12"/>',
  swap: '<path d="M7 8h12l-3.5-3.5M17 16H5l3.5 3.5"/>',
  shield: '<path d="M12 3.5 5 6.2v5.3c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6.2Z"/><path d="m9.2 12 2 2 3.8-4"/>',
  download: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15.5V4.5m-4.5 4.5L12 4.5 16.5 9M5 19.5h14"/>',
  edit: '<path d="M4.5 19.5h4L19 9a2.1 2.1 0 0 0-3-3L5.5 16.5Z"/>',
  sparkle: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.8 6.8l2.3 2.3M14.9 14.9l2.3 2.3M17.2 6.8l-2.3 2.3M9.1 14.9l-2.3 2.3"/>',
};
const icon = (name, cls = '') =>
  `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;

/* ───────────── Toast ───────────── */

let toastTimer;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="toast-btn" type="button">${esc(action.label)}</button>` : ''}`;
  el.classList.add('show');
  const hide = () => el.classList.remove('show');
  if (action) el.querySelector('button').onclick = () => { hide(); action.fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, action ? 6500 : 3200);
}

/* ───────────── Files ───────────── */

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function pickFile(accept) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}
