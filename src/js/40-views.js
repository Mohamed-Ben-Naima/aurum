/* ───────────── Views ───────────── */

const VIEWS = {};
const NAV = [
  ['overview', 'Overview'], ['activity', 'Activity'], ['plan', 'Plan'], ['accounts', 'Accounts'], ['settings', 'Settings'],
];

const greet = () => {
  const h = new Date().getHours();
  return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : 'Good evening';
};

const monoOf = c => `<span class="mono" data-c="${esc(c.color)}" aria-hidden="true">${esc(firstChar(c.name))}</span>`;

function sectionHead(id, title, aside = '') {
  return `<div class="sh"><h2 class="sh-t" id="${id}">${esc(title)}</h2>${aside}</div>`;
}

function emptyState(text, actionLabel, act, extra = '') {
  return `<div class="empty"><p>${esc(text)}</p>${actionLabel ? `<button class="btn ghost sm" data-act="${act}"${extra}>${esc(actionLabel)}</button>` : ''}</div>`;
}

function monthHead(sub) {
  const mk = S.month, isCur = mk === monthKey(today());
  return `<header class="vh">
    <div class="vh-main"><p class="vh-sub">${sub}</p><h1 class="vh-title">${esc(monthName(mk))} <span class="vh-year">${mk.slice(0, 4)}</span></h1></div>
    <div class="mnav" role="group" aria-label="Change month">
      <button class="icon-btn" data-act="month" data-d="-1" aria-label="Previous month" data-tip="Previous month">${icon('chevL')}</button>
      <button class="btn ghost sm" data-act="month-today"${isCur ? ' disabled' : ''}>This month</button>
      <button class="icon-btn" data-act="month" data-d="1" aria-label="Next month" data-tip="Next month">${icon('chevR')}</button>
    </div>
  </header>`;
}

function txRow(t, showDate = false) {
  const a = acct(t.acct);
  let mono, title, meta, amount, cls;
  if (t.type === 'transfer') {
    mono = `<span class="mono tr" aria-hidden="true">${icon('swap')}</span>`;
    title = t.note || 'Transfer';
    meta = `${a?.name ?? 'Deleted account'} to ${acct(t.to)?.name ?? 'deleted account'}`;
    amount = money(t.amount);
    cls = 'tr';
  } else {
    const c = cat(t.cat);
    mono = monoOf(c);
    title = t.note || c.name;
    meta = (t.note ? c.name + ', ' : '') + (a?.name ?? 'Deleted account');
    amount = money(t.type === 'income' ? t.amount : -t.amount, { sign: true });
    cls = t.type === 'income' ? 'pos' : 'neg';
  }
  if (showDate) meta = fmtDate(t.date, { day: 'numeric', month: 'short' }) + ', ' + meta;
  const flags = (t.rec ? `<span class="flag" data-tip="Repeats monthly">${icon('repeat', 'xs')}</span>` : '')
    + (t.date > today() ? '<span class="pill">Scheduled</span>' : '');
  return `<button class="tx" data-act="edit-tx" data-id="${esc(t.id)}">
    ${mono}
    <span class="tx-main"><span class="tx-t">${esc(title)}</span><span class="tx-m">${esc(meta)}${flags}</span></span>
    <span class="tx-a amt ${cls}">${esc(amount)}</span>
  </button>`;
}

/* ───── Overview ───── */

VIEWS.overview = () => {
  const mk = S.month, s = summary(mk), pos = monthPos(mk);
  const prevMk = addMonths(mk, -1);
  const p = pos.state === 'current' ? summary(prevMk, Math.min(pos.day, daysInMonth(prevMk))) : summary(prevMk);
  const name = S.data.profile.name;
  const legend = `<span class="legend"><i class="lg-in"></i>In <i class="lg-out"></i>Out</span>`;
  return `${monthHead(`${greet()}${name ? ', ' + esc(name) : ''}.`)}
  <div class="ov">
    <section class="panel dial-panel" aria-label="The month at a glance">${dialBlock(mk, s, pos)}</section>
    <section class="figs" aria-label="Totals">${figures(s, p, prevMk, pos)}${balanceBlock()}</section>
    <section class="where" aria-labelledby="h-where">
      ${sectionHead('h-where', 'Where it went', s.exp ? `<span class="sh-n amt">${esc(money(s.exp))}</span>` : '')}
      ${whereList(s)}
    </section>
    <section class="notes" aria-labelledby="h-notes">${sectionHead('h-notes', 'Notes')}${notesList(mk)}</section>
    <section class="panel flow" aria-labelledby="h-flow">${sectionHead('h-flow', 'Six months', legend)}${flowSVG(mk)}</section>
    <section class="recent" aria-labelledby="h-recent">
      ${sectionHead('h-recent', 'Latest', monthTxns(mk).length ? `<button class="linkbtn" data-act="nav" data-view="activity">See all ${monthTxns(mk).length}</button>` : '')}
      ${recentList(mk)}
    </section>
  </div>`;
};

function dialBlock(mk, s, pos) {
  const limit = limitsTotal(), spent = s.exp;
  let label, value, vcls = '', sub, cap, status = 'ok', frac;
  const big = v => money(v, { round: Math.abs(v) >= 1000 * SCALE });
  if (limit > 0) {
    frac = spent / limit;
    const left = limit - spent;
    if (left >= 0) {
      label = 'Left to spend'; value = big(left); sub = `of ${money(limit, { round: true })} in limits`;
    } else {
      label = 'Over limits by'; value = big(-left); vcls = 'neg'; sub = `${money(limit, { round: true })} in limits`; status = 'over';
    }
    if (status === 'ok' && pos.state === 'current' && frac > pos.frac + 0.04) status = 'warn';
    if (pos.state === 'current') {
      const daysLeft = pos.days - pos.day + 1;
      cap = left > 0
        ? `About <b class="amt">${esc(money(left / daysLeft, { round: left / daysLeft >= 100 * SCALE }))}</b> a day keeps you within limits for the ${daysLeft === 1 ? 'last day' : `${daysLeft} days left`}.`
        : 'This month’s limits are used up. Everything from here adds to the overrun.';
      if (status === 'warn') cap += ' You’re spending faster than the month is passing.';
    } else if (pos.state === 'past') {
      cap = left >= 0 ? `Closed with <b class="amt">${esc(money(left))}</b> to spare.` : `Closed <b class="amt">${esc(money(-left))}</b> over limits.`;
    } else cap = `Nothing yet. This month starts on ${esc(fmtDate(mk + '-01', { day: 'numeric', month: 'long' }))}.`;
  } else {
    frac = s.inc > 0 ? spent / s.inc : 0;
    label = 'Spent'; value = big(spent); sub = s.inc ? `of ${money(s.inc, { round: true })} that came in` : 'so far this month';
    if (s.inc && spent > s.inc) status = 'over';
    cap = `Set monthly limits in <button class="linkbtn" data-act="nav" data-view="plan">Plan</button> and the dial will show your pace.`;
  }
  const key = `<p class="dial-key"><span><i class="k-arc ${status}"></i>${limit > 0 ? 'Share of limits used' : 'Share of income spent'}</span>${pos.state === 'current' ? '<span><i class="k-hand"></i>Today</span>' : ''}<span><i class="k-tick"></i>Daily spend</span></p>`;
  return `<div class="dial">
      ${dialSVG({ daily: s.daily, pos, frac, status, mk })}
      <div class="dial-c"><p class="dial-l">${label}</p><p class="dial-v amt ${vcls}">${esc(value)}</p><p class="dial-s">${esc(sub)}</p></div>
    </div>
    <p class="dial-cap">${cap}</p>${key}`;
}

function figures(s, p, prevMk, pos) {
  const vs = pos.state === 'current' ? `${monthShort(prevMk)} 1–${Math.min(pos.day, daysInMonth(prevMk))}` : monthName(prevMk);
  const delta = (curV, prevV, goodWhenUp) => {
    if (!prevV) return `<span class="fig-d">Nothing to compare in ${esc(monthName(prevMk))}</span>`;
    const ch = (curV - prevV) / prevV, pct = Math.round(Math.abs(ch) * 100);
    if (pct === 0) return `<span class="fig-d">Level with ${esc(vs)}</span>`;
    const up = ch > 0, good = up === goodWhenUp;
    return `<span class="fig-d ${good ? 'good' : 'bad'}"><b>${up ? '↑' : '↓'} ${pct}%</b> vs ${esc(vs)}</span>`;
  };
  const rate = s.inc > 0 ? Math.round((s.net / s.inc) * 100) : null;
  const rateTxt = rate === null ? 'Nothing came in yet' : rate < 0 ? 'More went out than came in' : `${rate}% of what came in`;
  return `<div class="fig"><div class="fig-k"><p class="fig-l">Money in</p>${delta(s.inc, p.inc, true)}</div><p class="fig-v amt pos">${esc(money(s.inc))}</p></div>
    <div class="fig"><div class="fig-k"><p class="fig-l">Money out</p>${delta(s.exp, p.exp, false)}</div><p class="fig-v amt">${esc(money(s.exp))}</p></div>
    <div class="fig"><div class="fig-k"><p class="fig-l">Kept</p><span class="fig-d ${rate === null ? '' : rate >= 20 ? 'good' : rate < 0 ? 'bad' : ''}">${rateTxt}</span></div>
      <p class="fig-v amt ${s.net < 0 ? 'neg' : ''}">${esc(money(s.net))}</p></div>`;
}

function balanceBlock() {
  const b = balances();
  let total = 0;
  for (const v of b.values()) total += v;
  const rows = S.data.accounts.map((a, i) => `<button class="bal-row" data-act="filter-acct" data-id="${esc(a.id)}">
      <span class="bal-n"><i class="dot" data-c="${ACCOUNT_TONES[i % ACCOUNT_TONES.length]}"></i>${esc(a.name)}</span>
      <span class="amt ${b.get(a.id) < 0 ? 'neg' : ''}">${esc(money(b.get(a.id)))}</span></button>`).join('');
  return `<div class="bal">
    <p class="fig-l">Balance today, ${S.data.accounts.length} account${S.data.accounts.length === 1 ? '' : 's'}</p>
    <p class="bal-v amt ${total < 0 ? 'neg' : ''}">${esc(money(total))}</p>
    <div class="bal-rows">${rows}</div>
  </div>`;
}

function whereList(s) {
  const rows = [...s.byCat.entries()].map(([id, v]) => ({ c: cat(id), v })).sort((a, b) => b.v - a.v);
  if (!rows.length) return emptyState('Nothing spent this month yet.', 'Add an expense', 'add');
  const max = Math.max(...rows.map(r => Math.max(r.v, r.c.limit || 0)));
  return `<ul class="cats">${rows.map(({ c, v }) => {
    const share = Math.round((v / s.exp) * 100);
    const over = c.limit && v > c.limit;
    const lim = c.limit ? `<small class="${over ? 'neg' : ''}">${esc(over ? `${money(v - c.limit, { round: true })} over limit` : `of ${money(c.limit, { round: true })}`)}</small>` : '';
    return `<li><button class="cat-row" data-act="filter-cat" data-id="${esc(c.id)}" data-tip="${esc(`${c.name}\n${share}% of this month’s spending${c.limit ? `\nLimit ${money(c.limit)}` : ''}`)}">
      ${monoOf(c)}
      <span class="cat-name">${esc(c.name)}${lim}</span>
      <span class="cat-amt"><span class="amt">${esc(money(v))}</span><small>${share}%</small></span>
      <span class="bar"><i class="fill${over ? ' over' : ''}" data-w="${((v / max) * 100).toFixed(2)}" data-c="${esc(c.color)}"></i>${c.limit ? `<i class="lim" data-x="${((c.limit / max) * 100).toFixed(2)}"></i>` : ''}</span>
    </button></li>`;
  }).join('')}</ul>`;
}

function notesList(mk) {
  const list = insights(mk);
  if (!list.length) return `<p class="muted">Notes appear here as the month fills in.</p>`;
  return `<ul class="note-list">${list.map(n => `<li class="note ${n.tone}"><i class="note-dot" aria-hidden="true"></i><p>${n.html}</p></li>`).join('')}</ul>`;
}

function recentList(mk) {
  const list = monthTxns(mk).slice(0, 6);
  if (!list.length) return emptyState('No entries in this month.', 'Add an entry', 'add');
  return `<div class="tx-list">${list.map(t => txRow(t, true)).join('')}</div>`;
}

/* ───── Activity ───── */

VIEWS.activity = () => {
  const f = S.f;
  const head = f.all
    ? `<header class="vh"><div class="vh-main"><p class="vh-sub">Activity</p><h1 class="vh-title">All time</h1></div></header>`
    : monthHead('Activity');
  const catOpts = ['expense', 'income'].map(kind => `<optgroup label="${kind === 'expense' ? 'Spending' : 'Income'}">${S.data.categories.filter(c => c.kind === kind).map(c => `<option value="${esc(c.id)}"${f.cat === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
  const acctOpts = S.data.accounts.map(a => `<option value="${esc(a.id)}"${f.acct === a.id ? ' selected' : ''}>${esc(a.name)}</option>`).join('');
  return `${head}
  <div class="toolbar">
    <label class="search">${icon('search')}<input id="act-q" type="search" placeholder="Search notes, categories, amounts" value="${esc(f.q)}" data-inp="act-q" autocomplete="off" spellcheck="false" aria-label="Search entries"></label>
    <div class="seg" role="group" aria-label="Entry type">${[['all', 'All'], ['expense', 'Out'], ['income', 'In'], ['transfer', 'Moves']].map(([v, l]) => `<button data-act="act-type" data-v="${v}" aria-pressed="${f.type === v}">${l}</button>`).join('')}</div>
    <select class="sel" data-chg="act-cat" aria-label="Category"><option value="">All categories</option>${catOpts}</select>
    <select class="sel" data-chg="act-acct" aria-label="Account"><option value="">All accounts</option>${acctOpts}</select>
    <button class="btn ghost sm" data-act="act-all" aria-pressed="${f.all}">${f.all ? 'One month' : 'All time'}</button>
  </div>
  <div id="act-list" aria-live="polite">${activityList()}</div>`;
};

function filteredTxns() {
  const f = S.f;
  const q = f.q.trim().toLowerCase();
  let list = f.all ? [...S.data.txns].sort(byDateDesc) : monthTxns(S.month);
  return list.filter(t => {
    if (f.type !== 'all' && t.type !== f.type) return false;
    if (f.cat && t.cat !== f.cat) return false;
    if (f.acct && t.acct !== f.acct && t.to !== f.acct) return false;
    if (!q) return true;
    const hay = `${t.note} ${t.type === 'transfer' ? 'transfer' : cat(t.cat).name} ${acct(t.acct)?.name ?? ''} ${acct(t.to)?.name ?? ''} ${plainAmount(t.amount)} ${money(t.amount)}`.toLowerCase();
    return q.split(/\s+/).every(w => hay.includes(w));
  });
}

function activityList() {
  const list = filteredTxns();
  const f = S.f;
  const filtered = f.q || f.type !== 'all' || f.cat || f.acct;
  if (!list.length) {
    return filtered
      ? emptyState('No entries match these filters.', 'Clear filters', 'clear-filters')
      : emptyState(f.all ? 'No entries yet.' : `No entries in ${monthName(S.month)}.`, 'Add an entry', 'add');
  }
  const cap = 300 + f.more;
  let inc = 0, exp = 0;
  for (const t of list) { if (t.type === 'income') inc += t.amount; else if (t.type === 'expense') exp += t.amount; }

  let html = '', day = null, group = [];
  const flush = () => {
    if (!group.length) return;
    const net = group.reduce((a, t) => a + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0);
    html += `<section class="day"><h3 class="day-h"><span>${esc(fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long', ...(f.all ? { year: 'numeric' } : {}) }))}</span><span class="amt ${net > 0 ? 'pos' : ''}">${net ? esc(money(net, { sign: true })) : ''}</span></h3>${group.map(t => txRow(t)).join('')}</section>`;
    group = [];
  };
  for (const t of list.slice(0, cap)) {
    if (t.date !== day) { flush(); day = t.date; }
    group.push(t);
  }
  flush();
  const more = list.length > cap ? `<button class="btn ghost sm more" data-act="act-more">Show ${Math.min(300, list.length - cap)} more</button>` : '';
  const clear = filtered ? ` <button class="linkbtn" data-act="clear-filters">Clear filters</button>` : '';
  return `<p class="act-sum">${list.length} entr${list.length === 1 ? 'y' : 'ies'}, <span class="amt pos">${esc(money(inc))}</span> in, <span class="amt">${esc(money(exp))}</span> out.${clear}</p>
    <div class="tx-list">${html}</div>${more}`;
}

/* ───── Plan: limits & repeating entries ───── */

VIEWS.plan = () => {
  const mk = S.month, s = summary(mk), pos = monthPos(mk);
  const cats = S.data.categories.filter(c => c.kind === 'expense');
  const withLim = cats.filter(c => c.limit > 0).sort((a, b) => (s.byCat.get(b.id) || 0) / b.limit - (s.byCat.get(a.id) || 0) / a.limit);
  const without = cats.filter(c => !c.limit);
  const total = limitsTotal();
  const spentIn = withLim.reduce((a, c) => a + (s.byCat.get(c.id) || 0), 0);
  const unplanned = without.reduce((a, c) => a + (s.byCat.get(c.id) || 0), 0);

  const head = total
    ? `<div class="plan-sum">
        <div><p class="fig-l">Monthly limits</p><p class="fig-v amt">${esc(money(total))}</p></div>
        <div><p class="fig-l">Used</p><p class="fig-v amt ${spentIn > total ? 'neg' : ''}">${Math.round((spentIn / total) * 100)}%</p></div>
        <div><p class="fig-l">${pos.state === 'current' ? 'Month gone' : pos.state === 'past' ? 'Month' : 'Starts'}</p><p class="fig-v">${pos.state === 'current' ? Math.round(pos.frac * 100) + '%' : pos.state === 'past' ? 'Closed' : esc(fmtDate(mk + '-01', { day: 'numeric', month: 'short' }))}</p></div>
        <div><p class="fig-l">Outside limits</p><p class="fig-v amt">${esc(money(unplanned))}</p></div>
      </div>`
    : `<p class="lead">Give each category a monthly limit. Aurum tracks the pace for you, so you know early when a category runs hot.</p>`;

  return `${monthHead('Plan')}
  ${head}
  <section class="limits" aria-labelledby="h-lim">
    ${sectionHead('h-lim', 'Limits', `<button class="btn ghost sm" data-act="suggest-limits">${icon('sparkle', 'xs')} Suggest from history</button>`)}
    ${withLim.length ? `<div class="lim-list">${withLim.map(c => limRow(c, s.byCat.get(c.id) || 0, pos)).join('')}</div>` : ''}
    ${without.length ? `<h3 class="sub-h">${withLim.length ? 'No limit yet' : 'Spending categories'}</h3><div class="lim-list quiet">${without.map(c => limRow(c, s.byCat.get(c.id) || 0, pos)).join('')}</div>` : ''}
  </section>
  <section class="rules" aria-labelledby="h-rules">
    ${sectionHead('h-rules', 'Repeating every month', `<button class="btn ghost sm" data-act="add" data-repeat="1">${icon('plus', 'xs')} Add</button>`)}
    ${rulesList()}
  </section>`;
};

function limRow(c, v, pos) {
  const pct = c.limit ? v / c.limit : 0;
  let st, tone = '';
  if (!c.limit) st = v ? `${money(v)} spent` : 'Nothing spent';
  else if (v > c.limit) { st = `${money(v - c.limit)} over`; tone = 'over'; }
  else if (pos.state === 'current' && pct > pos.frac + 0.1) { st = `Running fast, ${money(c.limit - v)} left`; tone = 'warn'; }
  else { st = `${money(c.limit - v)} left`; tone = 'ok'; }
  const tip = c.limit ? `${Math.round(pct * 100)}% used${pos.state === 'current' ? `\n${Math.round(pos.frac * 100)}% of the month gone` : ''}` : '';
  return `<div class="lim-row ${tone}">
    ${monoOf(c)}
    <div class="lim-main">
      <div class="lim-top"><span class="lim-n">${esc(c.name)}</span><span class="lim-st">${esc(st)}</span></div>
      ${c.limit ? `<div class="meter" data-tip="${esc(tip)}"><i class="fill" data-w="${(Math.min(pct, 1) * 100).toFixed(2)}"></i>${pos.state === 'current' ? `<i class="pace" data-x="${(pos.frac * 100).toFixed(2)}"></i>` : ''}</div>` : ''}
    </div>
    <label class="lim-field"><span class="sr">Monthly limit for ${esc(c.name)}</span><span class="lim-cur" aria-hidden="true">${esc(Money.symbol)}</span><input class="lim-in" inputmode="decimal" autocomplete="off" data-chg="limit" data-id="${esc(c.id)}" value="${c.limit ? esc(plainAmount(c.limit)) : ''}" placeholder="—"></label>
  </div>`;
}

function rulesList() {
  const rules = [...S.data.recurring].sort((a, b) => b.active - a.active || a.day - b.day);
  if (!rules.length) {
    return emptyState('Tick “Repeat every month” on an entry, like rent or a salary, and Aurum posts it for you on the day.', 'Add a repeating entry', 'add', ' data-repeat="1"');
  }
  let outM = 0, inM = 0;
  for (const r of rules) if (r.active) { if (r.type === 'expense') outM += r.amount; else if (r.type === 'income') inM += r.amount; }
  const rows = rules.map(r => {
    const isT = r.type === 'transfer';
    const c = cat(r.cat);
    const title = r.note || (isT ? 'Transfer' : c.name);
    const where = isT ? `${acct(r.acct)?.name ?? '—'} to ${acct(r.to)?.name ?? '—'}` : acct(r.acct)?.name ?? '—';
    const meta = r.active ? `On the ${ordinal(r.day)}, next ${fmtDate(r.next, { day: 'numeric', month: 'short' })}, ${where}` : `Paused, ${where}`;
    const amount = isT ? money(r.amount) : money(r.type === 'income' ? r.amount : -r.amount, { sign: true });
    return `<div class="rule-row${r.active ? '' : ' off'}">
      <button class="tx" data-act="edit-rule" data-id="${esc(r.id)}">
        ${isT ? `<span class="mono tr" aria-hidden="true">${icon('swap')}</span>` : monoOf(c)}
        <span class="tx-main"><span class="tx-t">${esc(title)}</span><span class="tx-m">${esc(meta)}</span></span>
        <span class="tx-a amt ${isT ? 'tr' : r.type === 'income' ? 'pos' : 'neg'}">${esc(amount)}</span>
      </button>
      <button class="btn ghost sm" data-act="toggle-rule" data-id="${esc(r.id)}">${r.active ? 'Pause' : 'Resume'}</button>
    </div>`;
  }).join('');
  return `<p class="act-sum">Each month: <span class="amt pos">${esc(money(inM))}</span> comes in and <span class="amt">${esc(money(outM))}</span> goes out on its own.</p><div class="rule-list">${rows}</div>`;
}

/* ───── Accounts ───── */

VIEWS.accounts = () => {
  const b = balances();
  const mk = monthKey(today());
  let total = 0, positive = 0;
  for (const v of b.values()) { total += v; if (v > 0) positive += v; }
  const flows = new Map(S.data.accounts.map(a => [a.id, { i: 0, o: 0 }]));
  for (const t of monthTxns(mk)) {
    if (t.date > today()) continue;
    const f = flows.get(t.acct), g = flows.get(t.to);
    if (t.type === 'income' && f) f.i += t.amount;
    else if (t.type === 'expense' && f) f.o += t.amount;
    else if (t.type === 'transfer') { if (f) f.o += t.amount; if (g) g.i += t.amount; }
  }
  const tone = i => ACCOUNT_TONES[i % ACCOUNT_TONES.length];
  const stack = positive > 0
    ? `<div class="stack" role="img" aria-label="How your money is spread across accounts">${S.data.accounts.map((a, i) => b.get(a.id) > 0 ? `<i data-w="${((b.get(a.id) / positive) * 100).toFixed(2)}" data-c="${tone(i)}" data-tip="${esc(`${a.name}\n${money(b.get(a.id))}, ${Math.round((b.get(a.id) / positive) * 100)}%`)}"></i>` : '').join('')}</div>`
    : '';
  const cards = S.data.accounts.map((a, i) => {
    const f = flows.get(a.id), v = b.get(a.id);
    return `<article class="acct" data-c="${tone(i)}">
      <div class="acct-top"><span class="acct-k">${esc(ACCOUNT_KINDS[a.kind])}</span>
        <button class="icon-btn sm" data-act="acct-edit" data-id="${esc(a.id)}" aria-label="Edit ${esc(a.name)}" data-tip="Edit">${icon('edit')}</button></div>
      <h2 class="acct-n">${esc(a.name)}</h2>
      <p class="acct-v amt ${v < 0 ? 'neg' : ''}">${esc(money(v))}</p>
      <dl class="acct-m" aria-label="${esc(monthName(mk))}">
        <div><dt>In this month</dt><dd class="amt pos">${esc(money(f.i, { sign: true }))}</dd></div>
        <div><dt>Out this month</dt><dd class="amt">${esc(money(-f.o))}</dd></div>
      </dl>
      <button class="linkbtn" data-act="filter-acct" data-id="${esc(a.id)}">View entries</button>
    </article>`;
  }).join('');
  return `<header class="vh">
      <div class="vh-main"><p class="vh-sub">Balance today, across everything</p><h1 class="vh-title amt ${total < 0 ? 'neg' : ''}">${esc(money(total))}</h1></div>
      <div class="mnav"><button class="btn ghost sm" data-act="add" data-type="transfer">${icon('swap', 'xs')} Move money</button><button class="btn primary sm" data-act="acct-add">${icon('plus', 'xs')} Add account</button></div>
    </header>
    ${stack}
    <div class="acct-grid">${cards}</div>`;
};

/* ───── Settings ───── */

function fileRow() {
  const name = `<b>${esc(FileStore.name)}</b>`;
  let label, detail, actions, tone = '';
  if (!FileStore.supported) {
    label = 'Ledger file';
    detail = 'This browser can’t save straight to a file. Use Chrome or Edge for that, or save backups regularly.';
    actions = '';
  } else if (!FileStore.linked) {
    label = 'Save to a file';
    detail = 'Keep the encrypted vault in a file you choose, for example Documents\\Aurum\\data. Clearing the browser can’t erase it, and a synced folder backs it up.';
    actions = `<button class="btn primary sm" data-act="file-link">${icon('download', 'xs')} Choose file</button>`;
  } else if (FileStore.needsPermission) {
    label = 'Ledger file'; tone = 'warn';
    detail = `Aurum needs your permission to keep writing to ${name}.`;
    actions = `<button class="btn primary sm" data-act="file-allow">Allow</button><button class="btn ghost sm" data-act="file-unlink">Stop</button>`;
  } else if (FileStore.failed) {
    label = 'Ledger file'; tone = 'bad';
    detail = `The last save to ${name} failed. It may have been moved or deleted. Your data is safe in this browser.`;
    actions = `<button class="btn primary sm" data-act="file-link">Save to a new file</button><button class="btn ghost sm" data-act="file-unlink">Stop</button>`;
  } else {
    label = 'Ledger file'; tone = 'good';
    detail = `Every change is encrypted and written to ${name}. Keep it in a folder that’s backed up.`;
    actions = `<button class="btn ghost sm" data-act="file-link">Move to another file</button><button class="btn ghost sm" data-act="file-unlink">Stop</button>`;
  }
  return `<div class="set-row file-row" data-tone="${tone}"><span class="set-l">${label}<small>${detail}</small></span><div class="set-actions">${actions}</div></div>`;
}

VIEWS.settings = () => {
  const d = S.data, st = d.settings;
  const theme = localStorage.getItem('aurum.theme') || 'auto';
  const curOpts = CURRENCIES.map(([c, n]) => `<option value="${c}"${c === d.profile.currency ? ' selected' : ''}>${c}, ${esc(n)}</option>`).join('');
  const lockOpts = [[1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [0, 'Never']].map(([v, l]) => `<option value="${v}"${st.autoLock === v ? ' selected' : ''}>${l}</option>`).join('');
  const catList = kind => d.categories.filter(c => c.kind === kind).map(c => `<button class="chip" data-act="cat-edit" data-id="${esc(c.id)}"><i class="dot" data-c="${esc(c.color)}"></i>${esc(c.name)}</button>`).join('');
  return `<header class="vh"><div class="vh-main"><p class="vh-sub">Settings</p><h1 class="vh-title">Your vault</h1></div></header>
  <div class="set">
    <section class="set-sec" aria-labelledby="s-profile">
      <h2 class="sh-t" id="s-profile">Profile</h2>
      <label class="set-row"><span class="set-l">Name<small>Used in the greeting.</small></span><input class="in" data-chg="name" maxlength="40" value="${esc(d.profile.name)}" placeholder="Your first name" autocomplete="off"></label>
      <label class="set-row"><span class="set-l">Currency<small>Changes the symbol only. Amounts aren’t converted.</small></span><select class="sel" data-chg="currency">${curOpts}</select></label>
    </section>

    <section class="set-sec" aria-labelledby="s-look">
      <h2 class="sh-t" id="s-look">Appearance</h2>
      <div class="set-row"><span class="set-l">Theme<small>Auto follows your system.</small></span>
        <div class="seg" role="group" aria-label="Theme">${[['auto', 'Auto'], ['light', 'Vellum'], ['dark', 'Library']].map(([v, l]) => `<button data-act="theme" data-v="${v}" aria-pressed="${theme === v}">${l}</button>`).join('')}</div></div>
    </section>

    <section class="set-sec" aria-labelledby="s-sec">
      <h2 class="sh-t" id="s-sec">Privacy & security</h2>
      <div class="assure">${icon('shield')}<p>Everything is encrypted with AES-256-GCM before it’s stored, in this browser and in your ledger file. The key comes from your passcode (PBKDF2-SHA256, 600,000 rounds) and exists only while Aurum is unlocked. Nothing is ever sent anywhere, because this page is not allowed to connect to the internet. There’s no passcode recovery, so keep a backup.</p></div>
      <label class="set-row"><span class="set-l">Lock automatically<small>After this long without activity.</small></span><select class="sel" data-chg="autolock">${lockOpts}</select></label>
      <label class="set-row"><span class="set-l">Lock when hidden<small>Locks as soon as you switch tabs or minimise.</small></span><input type="checkbox" class="switch" data-chg="lockhide"${st.lockOnHide ? ' checked' : ''}></label>
      <label class="set-row"><span class="set-l">Hide amounts<small>Blurs figures for screen sharing or public places. Shortcut: H.</small></span><input type="checkbox" class="switch" data-chg="discreet"${st.discreet ? ' checked' : ''}></label>
      <div class="set-row"><span class="set-l">Passcode</span><div class="set-actions"><button class="btn ghost sm" data-act="change-pass">Change passcode</button><button class="btn ghost sm" data-act="lock">${icon('lock', 'xs')} Lock now</button></div></div>
    </section>

    <section class="set-sec" aria-labelledby="s-cats">
      <h2 class="sh-t" id="s-cats">Categories</h2>
      <p class="set-sub">Spending</p><div class="chips">${catList('expense')}<button class="chip add" data-act="cat-add" data-kind="expense">${icon('plus', 'xs')} New</button></div>
      <p class="set-sub">Income</p><div class="chips">${catList('income')}<button class="chip add" data-act="cat-add" data-kind="income">${icon('plus', 'xs')} New</button></div>
    </section>

    <section class="set-sec" aria-labelledby="s-data">
      <h2 class="sh-t" id="s-data">Your data</h2>
      ${fileRow()}
      <div class="set-row"><span class="set-l">Encrypted backup<small>A file only your passcode opens. Keep one somewhere safe.</small></span><div class="set-actions"><button class="btn ghost sm" data-act="backup">${icon('download', 'xs')} Save backup</button><button class="btn ghost sm" data-act="restore">${icon('upload', 'xs')} Restore</button></div></div>
      <div class="set-row"><span class="set-l">Spreadsheet export<small>A readable CSV file. It is not encrypted.</small></span><button class="btn ghost sm" data-act="csv">${icon('download', 'xs')} Export CSV</button></div>
      ${d.sample ? `<div class="set-row"><span class="set-l">Sample entries<small>Clears the example entries, limits and opening balances.</small></span><button class="btn ghost sm" data-act="clear-sample">Remove samples</button></div>` : ''}
      <div class="set-row danger-row"><span class="set-l">Erase everything<small>Deletes the vault from this browser. This can’t be undone.</small></span><button class="btn danger sm" data-act="erase">Erase</button></div>
    </section>

    <section class="set-sec" aria-labelledby="s-keys">
      <h2 class="sh-t" id="s-keys">Shortcuts</h2>
      <dl class="keys">
        <div><dt><kbd>N</kbd></dt><dd>New entry</dd></div>
        <div><dt><kbd>/</kbd></dt><dd>Search</dd></div>
        <div><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Previous or next month</dd></div>
        <div><dt><kbd>1</kbd>–<kbd>5</kbd></dt><dd>Switch views</dd></div>
        <div><dt><kbd>H</kbd></dt><dd>Hide amounts</dd></div>
        <div><dt><kbd>L</kbd></dt><dd>Lock</dd></div>
      </dl>
      <p class="muted small">Amount fields do sums too: type <kbd>12.50+8</kbd>.</p>
    </section>
  </div>`;
};
