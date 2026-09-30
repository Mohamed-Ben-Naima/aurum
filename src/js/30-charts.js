/* ───────────── Drawings: guilloché, month dial, six-month flow ───────────── */

/** Guilloché band: phase-shifted waves woven around a circle, as engraved on banknotes. */
function guilloche(cx, cy, r, amp, waves, strands, steps = 900) {
  let out = '';
  for (let s = 0; s < strands; s++) {
    const ph = (s / strands) * Math.PI * 2;
    let d = '';
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const rho = r + amp * Math.sin(waves * t + ph) + amp * 0.35 * Math.sin(waves * 2 * t - ph * 2);
      d += (i ? 'L' : 'M') + (cx + rho * Math.cos(t)).toFixed(1) + ' ' + (cy + rho * Math.sin(t)).toFixed(1);
    }
    out += `<path d="${d}Z"/>`;
  }
  return out;
}

let _bezel = null;
const bezel = () => (_bezel ||= guilloche(180, 180, 165, 4.2, 60, 5, 1100));

function rosetteSVG() {
  return `<svg class="rosette" viewBox="0 0 600 600" aria-hidden="true" focusable="false">
    <g>${guilloche(300, 300, 96, 24, 12, 12, 900)}${guilloche(300, 300, 178, 14, 30, 9, 1400)}${guilloche(300, 300, 256, 7, 54, 6, 1800)}</g>
  </svg>`;
}

/** Month dial. One radial tick per day (length ∝ √spend); arc = share of limits used; hand = today. */
function dialSVG({ daily, pos, frac, status, mk }) {
  const C = 180, R = 146, TR = 2 * Math.PI * R;
  const days = daily.length, max = Math.max(1, ...daily), cur = pos.state === 'current';
  const R0 = 108;
  const pt = (deg, r) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
  };
  const line = (cls, deg, r0, r1, extra = '') => {
    const [x1, y1] = pt(deg, r0).split(' '), [x2, y2] = pt(deg, r1).split(' ');
    return `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}/>`;
  };

  let ticks = '', hits = '';
  for (let i = 0; i < days; i++) {
    const deg = ((i + 0.5) / days) * 360, v = daily[i];
    const fut = pos.state === 'future' || (cur && i + 1 > pos.day);
    const len = v > 0 ? 6 + 25 * Math.sqrt(v / max) : 3;
    ticks += line(`tk${v > 0 ? ' on' : ''}${fut ? ' fut' : ''}${cur && i + 1 === pos.day ? ' now' : ''}`, deg, R0, R0 + len);
    const label = fmtDate(`${mk}-${pad(i + 1)}`, { weekday: 'short', day: 'numeric', month: 'short' });
    hits += line('hit', deg, R0 - 6, R - 4, ` data-tip="${esc(`${label}\n${v ? money(v) + ' spent' : fut ? 'Still to come' : 'Nothing spent'}`)}"`);
  }

  const handDeg = pos.frac * 360;
  const hand = cur
    ? `<g class="hand">${line('hand-l', handDeg, R0 - 8, R + 9)}<circle cx="${pt(handDeg, R).split(' ')[0]}" cy="${pt(handDeg, R).split(' ')[1]}" r="4.2"/></g>`
    : '';

  return `<svg class="dial-svg" viewBox="0 0 360 360" role="img" aria-label="Daily spending around the month">
    <g class="bezel">${bezel()}</g>
    <circle class="track" cx="${C}" cy="${C}" r="${R}"/>
    <circle class="arc ${status}" cx="${C}" cy="${C}" r="${R}" transform="rotate(-90 ${C} ${C})"
      stroke-dasharray="${TR.toFixed(1)}" stroke-dashoffset="${TR.toFixed(1)}" data-off="${(TR * (1 - clamp(frac, 0, 1))).toFixed(1)}"/>
    <g class="ticks">${ticks}</g>
    <path class="start" d="M${C} ${C - R - 6}l4.5 6-4.5 6-4.5-6z"/>
    ${hand}
    <g class="hits">${hits}</g>
  </svg>`;
}

function niceMax(v) {
  const e = 10 ** Math.floor(Math.log10(v));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

const barPath = (x, base, w, h) => {
  if (h <= 0) return '';
  const r = Math.min(3, w / 2, h);
  const top = base - h;
  return `M${x.toFixed(1)} ${base}V${(top + r).toFixed(1)}Q${x.toFixed(1)} ${top.toFixed(1)} ${(x + r).toFixed(1)} ${top.toFixed(1)}H${(x + w - r).toFixed(1)}Q${(x + w).toFixed(1)} ${top.toFixed(1)} ${(x + w).toFixed(1)} ${(top + r).toFixed(1)}V${base}Z`;
};

/** Money in vs out for the six months ending at `endMk`. */
function flowSVG(endMk) {
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const mk = addMonths(endMk, -i), s = summary(mk);
    months.push({ mk, inc: s.inc, exp: s.exp });
  }
  // Draw at the container's real width so labels stay at true size on every screen.
  const W = Math.round(clamp((document.getElementById('main')?.clientWidth || 900) - (innerWidth <= 720 ? 66 : 170), 300, 1000));
  const H = 214, top = 20, bot = 30;
  const max = niceMax(Math.max(SCALE, ...months.flatMap(m => [m.inc, m.exp])));
  const base = H - bot;
  const y = v => (base - top) * (v / max);
  const gw = W / 6, bw = Math.min(22, gw * 0.2);

  let grid = '';
  for (const f of [0.5, 1]) {
    const gy = (base - y(max * f)).toFixed(1);
    grid += `<line class="grid" x1="0" x2="${W}" y1="${gy}" y2="${gy}"/><text class="glab" x="0" y="${gy - 5}">${esc(moneyCompact(max * f))}</text>`;
  }
  grid += `<line class="axis" x1="0" x2="${W}" y1="${base}" y2="${base}"/>`;

  let bars = '', labels = '', hits = '';
  months.forEach((m, i) => {
    const cx = gw * (i + 0.5), sel = m.mk === S.month;
    const hIn = m.inc ? Math.max(1.5, y(m.inc)) : 0, hOut = m.exp ? Math.max(1.5, y(m.exp)) : 0;
    bars += `<path class="b-in${sel ? ' sel' : ''}" d="${barPath(cx - bw - 2, base, bw, hIn)}"/>`;
    bars += `<path class="b-out${sel ? ' sel' : ''}" d="${barPath(cx + 2, base, bw, hOut)}"/>`;
    labels += `<text class="mlab${sel ? ' sel' : ''}" x="${cx.toFixed(1)}" y="${H - 8}">${esc(monthShort(m.mk))}</text>`;
    const tip = `${monthName(m.mk)} ${m.mk.slice(0, 4)}\nIn ${money(m.inc)}\nOut ${money(m.exp)}\nKept ${money(m.inc - m.exp)}`;
    hits += `<rect class="hitcol" x="${(gw * i).toFixed(1)}" y="0" width="${gw.toFixed(1)}" height="${H}" data-act="month-set" data-mk="${m.mk}" data-tip="${esc(tip)}"/>`;
  });

  return `<svg class="flow-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and out, last six months">${grid}${bars}${labels}${hits}</svg>`;
}
