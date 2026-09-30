/* ───────────── App shell: gate, rendering, events ───────────── */

function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
}

function hydrate(root) {
  root.querySelectorAll('[data-w]').forEach(el => { el.style.width = clamp(+el.dataset.w || 0, 0, 100) + '%'; });
  root.querySelectorAll('[data-x]').forEach(el => { el.style.left = clamp(+el.dataset.x || 0, 0, 100) + '%'; });
  root.querySelectorAll('[data-c]').forEach(el => { el.style.setProperty('--c', safeColor(el.dataset.c)); });
  const arc = root.querySelector('.arc[data-off]');
  if (arc) {
    if (S.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      arc.getBoundingClientRect();
      requestAnimationFrame(() => requestAnimationFrame(() => { arc.style.strokeDashoffset = arc.dataset.off; }));
    } else {
      arc.style.transition = 'none';
      arc.style.strokeDashoffset = arc.dataset.off;
    }
  }
}

function render() {
  if (!S.data) return;
  const main = $('#main');
  main.innerHTML = VIEWS[S.view]();
  hydrate(main);
  S.animate = false;
  $$('[data-view]').forEach(b => {
    if (b.closest('.nav, .tabbar')) b.toggleAttribute('aria-current', b.dataset.view === S.view);
  });
  document.title = `${NAV.find(n => n[0] === S.view)[1]} · Aurum`;
}

function go(view) {
  S.view = view;
  S.animate = true;
  render();
  $('#main').scrollTo?.(0, 0);
  window.scrollTo(0, 0);
}

function shellNav() {
  const items = NAV.map(([v, l], i) => `<button class="nav-btn" data-act="nav" data-view="${v}" data-tip="${l} (${i + 1})">${icon(v)}<span>${l}</span></button>`).join('');
  $('#nav').innerHTML = items;
  $('#tabbar').innerHTML = NAV.map(([v, l]) => `<button class="tab-btn" data-act="nav" data-view="${v}">${icon(v)}<span>${l}</span></button>`).join('');
  $('#lock-btn').innerHTML = icon('lock');
  $('#fab').innerHTML = icon('plus');
  $('#new-btn').innerHTML = `${icon('plus')}<span>New entry</span>`;
  setDiscreet(false);
}

/** The rail's status line always says where your data is being kept. */
function updateSeal() {
  const seal = $('.seal');
  if (!seal) return;
  let text = 'Encrypted in this browser', tone = '';
  if (FileStore.active) text = `Saved to ${FileStore.name}`;
  else if (FileStore.failed) { text = `Can’t write to ${FileStore.name}`; tone = 'bad'; }
  else if (FileStore.needsPermission) { text = `${FileStore.name} needs permission`; tone = 'warn'; }
  seal.querySelector('span').textContent = text;
  seal.dataset.tone = tone;
  seal.dataset.tip = FileStore.active
    ? 'Every change is encrypted and written to your ledger file and to this browser.'
    : FileStore.linked ? 'Open Settings to fix saving to your ledger file.' : 'Tip: save to a file in Settings so clearing the browser can’t erase your data.';
}

function setDiscreet(on) {
  document.documentElement.classList.toggle('discreet', on);
  const b = $('#discreet-btn');
  if (b) {
    b.innerHTML = icon(on ? 'eyeOff' : 'eye');
    b.setAttribute('aria-pressed', String(on));
    b.dataset.tip = on ? 'Show amounts (H)' : 'Hide amounts (H)';
  }
}

/* ───── Gate: setup & lock screens ───── */

function showGate(html) {
  $('#shell').hidden = true;
  $('#fab').hidden = true;
  const gate = $('#gate');
  gate.hidden = false;
  gate.innerHTML = `${rosetteSVG()}<div class="gate-card">${html}</div>`;
  hydrate(gate);
  gate.querySelector('[autofocus]')?.focus();
}

const hallmark = `<div class="hallmark" aria-hidden="true"><span>Au</span></div>`;

function showSetup() {
  const cur = guessCurrency();
  showGate(`${hallmark}
    <h1 class="gate-title">Aurum</h1>
    <p class="gate-sub">A private ledger for your money, encrypted with a passcode only you know. Nothing ever leaves this computer.</p>
    <form id="setup" class="gate-form" novalidate>
      <div class="row2">
        <label class="fld"><span>Your first name</span><input class="in" id="su-name" maxlength="40" autocomplete="given-name" placeholder="Optional" autofocus></label>
        <label class="fld"><span>Currency</span><select class="sel" id="su-cur">${CURRENCIES.map(([c, n]) => `<option value="${c}"${c === cur ? ' selected' : ''}>${c}, ${esc(n)}</option>`).join('')}</select></label>
      </div>
      <label class="fld"><span>Passcode</span><input class="in" type="password" id="su-pass" autocomplete="new-password" minlength="6" placeholder="At least 6 characters"></label>
      <div class="strength" id="su-str" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <label class="fld"><span>Repeat passcode</span><input class="in" type="password" id="su-pass2" autocomplete="new-password"></label>
      ${FileStore.supported ? `<label class="check"><input type="checkbox" id="su-file" checked><span><b>Also save to a file on this computer</b> (recommended). You’ll choose where, for example <i>Documents\\Aurum\\data</i>. Clearing the browser can’t touch it.</span></label>` : ''}
      <label class="check"><input type="checkbox" id="su-sample" checked><span>Add sample entries so you can explore. You can remove them in Settings.</span></label>
      <p class="warn-line">${icon('shield', 'xs')} There’s no reset. If you forget the passcode, the data can’t be recovered, not even by you.</p>
      <p class="err" id="su-err" role="alert"></p>
      <button class="btn primary wide" id="su-ok">Create my vault</button>
    </form>
    <p class="gate-links">${FileStore.supported ? '<button class="linkbtn" data-gate="open-file">Open my ledger file</button>' : ''}<button class="linkbtn" data-gate="restore">Restore from a backup</button></p>`);
  bindStrength($('#su-pass'), $('#su-str'));
  $('#setup').addEventListener('submit', async e => {
    e.preventDefault();
    const p1 = $('#su-pass').value, p2 = $('#su-pass2').value, err = $('#su-err'), btn = $('#su-ok');
    const problem = passProblem(p1, p2);
    if (problem) { err.textContent = problem; return; }
    // The file picker must open straight from the click, before the slow key derivation.
    if ($('#su-file')?.checked && !FileStore.linked) {
      try {
        if (!(await FileStore.create())) { err.textContent = 'Choose where to save the file, or untick “Also save to a file”.'; return; }
      } catch {
        err.textContent = 'The browser wouldn’t open the file picker. Untick “Also save to a file” to continue.';
        return;
      }
    }
    btn.disabled = true; btn.textContent = 'Encrypting…';
    const data = newData({ name: $('#su-name').value.trim(), currency: $('#su-cur').value });
    if ($('#su-sample').checked) addSampleData(data);
    try {
      await Vault.create(p1, data);
      enter(data);
    } catch {
      err.textContent = 'Couldn’t save anywhere. Allow site data for this page, or save to a file, and try again.';
      btn.disabled = false; btn.textContent = 'Create my vault';
    }
  });
}

let lockTicker = null;
function showLock(message = '') {
  showGate(`${hallmark}
    <h1 class="gate-title">Aurum</h1>
    <p class="gate-sub">${message ? esc(message) : 'Your ledger is locked.'}</p>
    <form id="unlock" class="gate-form narrow" novalidate>
      <label class="fld"><span class="sr">Passcode</span><input class="in big" type="password" id="ul-pass" autocomplete="current-password" placeholder="Passcode" autofocus></label>
      <p class="err" id="ul-err" role="alert"></p>
      <button class="btn primary wide" id="ul-ok">Unlock</button>
      ${FileStore.linked ? `<p class="file-line">${icon('shield', 'xs')} Saving to <b>${esc(FileStore.name)}</b></p>` : ''}
    </form>
    <p class="gate-links">${FileStore.supported ? '<button class="linkbtn" data-gate="open-file">Open a ledger file</button>' : ''}<button class="linkbtn" data-gate="restore">Restore a backup</button><button class="linkbtn subtle" data-gate="forgot">Forgot passcode</button></p>`);

  const err = $('#ul-err'), btn = $('#ul-ok'), input = $('#ul-pass');
  const tick = () => {
    const ms = Vault.guard.remaining();
    if (ms > 0) {
      const s = Math.ceil(ms / 1000);
      err.textContent = `Too many tries. Try again in ${Math.floor(s / 60)}:${pad(s % 60)}.`;
      btn.disabled = true; input.disabled = true;
    } else if (btn.disabled && input.disabled) {
      err.textContent = ''; btn.disabled = false; input.disabled = false; input.focus();
    }
  };
  clearInterval(lockTicker);
  lockTicker = setInterval(tick, 500);
  tick();

  $('#unlock').addEventListener('submit', async e => {
    e.preventDefault();
    if (Vault.guard.remaining() > 0 || !input.value) return;
    btn.disabled = true; btn.textContent = 'Unlocking…'; err.textContent = '';
    try {
      if (FileStore.linked) await FileStore.ensure(); // asks once per visit if the browser needs it
      const data = await Vault.unlock(input.value);
      Vault.guard.clear();
      clearInterval(lockTicker);
      enter(data);
    } catch (ex) {
      btn.disabled = false; btn.textContent = 'Unlock';
      if (ex.code === 'passcode') {
        const g = Vault.guard.fail();
        const left = 5 - g.fails;
        err.textContent = left > 0 ? `That passcode didn’t open the vault. ${left} ${left === 1 ? 'try' : 'tries'} before a pause.` : '';
        tick();
      } else err.textContent = ex.message;
      $('#unlock').classList.remove('shake');
      void $('#unlock').offsetWidth;
      $('#unlock').classList.add('shake');
      input.select();
    }
  });
}

async function restoreFromGate() {
  const env = await readBackupFile();
  if (!env) return;
  const replacing = Vault.exists();
  if (replacing) {
    const ok = await confirmBox({ title: 'Replace the vault in this browser?', body: 'The current vault will be overwritten by the backup.', ok: 'Continue', danger: true });
    if (!ok) return;
  }
  const res = await passBox({
    title: 'Open backup', body: 'Enter the passcode that was in use when the backup was saved.', ok: 'Restore',
    check: pass => Vault.unseal(env, pass),
  });
  if (!res) return;
  const data = sanitize(res.data);
  await Vault.adopt(res.session, data);
  Vault.guard.clear();
  clearInterval(lockTicker);
  enter(data);
  toast('Backup restored');
}

/** Open a ledger file (e.g. after the browser was cleared, or on a new computer) and keep saving to it. */
async function openLedgerFromGate() {
  let env;
  try {
    env = await FileStore.open();
  } catch (e) {
    toast(e.message || 'Couldn’t open that file.');
    return;
  }
  if (!env) return;
  const res = await passBox({
    title: `Open ${FileStore.name}`, body: 'Enter the passcode for this ledger.', ok: 'Open',
    check: pass => Vault.unseal(env, pass),
  });
  if (!res) return;
  const data = sanitize(res.data);
  await Vault.adopt(res.session, data);
  Vault.guard.clear();
  clearInterval(lockTicker);
  enter(data);
  toast(`Opened ${FileStore.name}. Changes save to it automatically.`);
}

async function readBackupFile() {
  const file = await pickFile('.aurum,.json,application/json');
  if (!file) return null;
  if (file.size > 20e6) { toast('That file is too large to be an Aurum backup.'); return null; }
  try {
    const env = JSON.parse(await file.text());
    if (!Vault.valid(env)) throw new Error();
    return env;
  } catch {
    toast('That file isn’t an Aurum backup.');
    return null;
  }
}

async function forgotFlow() {
  const ok = await confirmBox({
    title: 'Start over?',
    body: 'Without the passcode the data can’t be decrypted by anyone. Starting over erases the vault in this browser and stops saving to the ledger file (the file itself stays on disk). If you have a backup and remember its passcode, restore that instead.',
    ok: 'Erase and start over', danger: true, typed: 'erase',
  });
  if (!ok) return;
  Vault.erase();
  await FileStore.unlink();
  showSetup();
}

/* ───── Session ───── */

function enter(raw) {
  S.data = sanitize(raw);
  _idx = null;
  setCurrency(S.data.profile.currency);
  S.view = 'overview';
  S.month = monthKey(today());
  S.f = { q: '', type: 'all', cat: '', acct: '', all: false, more: 0 };
  S.animate = true;
  $('#gate').hidden = true;
  $('#gate').innerHTML = '';
  $('#shell').hidden = false;
  $('#fab').hidden = false;
  setDiscreet(S.data.settings.discreet);
  const posted = postRecurring();
  if (FileStore.active) scheduleSave(); // bring the file up to date with whichever copy was newer
  render();
  updateSeal();
  $('#main').focus({ preventScroll: true });
  bumpIdle();
  if (posted) setTimeout(() => toast(`${posted} repeating entr${posted === 1 ? 'y was' : 'ies were'} posted since your last visit.`), 600);
}

async function lock(message = '', { save = true } = {}) {
  if (!S.data) return;
  if (save) await flushSave(); else dropPendingSave();
  await Vault.settle();
  Vault.lock();
  S.data = null;
  _idx = null;
  clearTimeout(idleTimer);
  Modal.close(true);
  $('#main').innerHTML = '';
  $('#tip').classList.remove('show');
  showLock(message);
}

let idleTimer = null;
function bumpIdle() {
  if (!S.data) return;
  clearTimeout(idleTimer);
  const m = S.data.settings.autoLock;
  if (m) idleTimer = setTimeout(() => lock(`Locked after ${m} minute${m === 1 ? '' : 's'} without activity.`), m * 60e3);
}

/* ───── Actions ───── */

const ACT = {
  nav: el => go(el.dataset.view),
  month: el => { S.month = addMonths(S.month, +el.dataset.d); S.animate = true; S.f.more = 0; render(); },
  'month-today': () => { S.month = monthKey(today()); S.animate = true; render(); },
  'month-set': el => { if (el.dataset.mk !== S.month) { S.month = el.dataset.mk; S.animate = true; render(); } },
  add: el => openTx({ preset: { type: el.dataset.type, repeat: !!el.dataset.repeat } }),
  'edit-tx': el => openTx({ id: el.dataset.id }),
  'edit-rule': el => openTx({ ruleId: el.dataset.id }),
  'toggle-rule': el => {
    const r = S.data.recurring.find(x => x.id === el.dataset.id);
    if (!r) return;
    r.active = !r.active;
    if (r.active && r.next <= today()) r.next = occurrenceAfter(today(), r.day);
    changed(); render();
    toast(r.active ? `Resumed. Next on ${fmtDate(r.next, { day: 'numeric', month: 'long' })}.` : 'Paused');
  },
  'filter-cat': el => { S.f = { q: '', type: 'all', cat: el.dataset.id, acct: '', all: S.f.all, more: 0 }; go('activity'); },
  'filter-acct': el => { S.f = { q: '', type: 'all', cat: '', acct: el.dataset.id, all: S.f.all, more: 0 }; go('activity'); },
  'act-type': el => { S.f.type = el.dataset.v; S.f.more = 0; render(); },
  'act-all': () => { S.f.all = !S.f.all; S.f.more = 0; render(); },
  'act-more': () => { S.f.more += 300; refreshList(); },
  'clear-filters': () => { S.f = { q: '', type: 'all', cat: '', acct: '', all: S.f.all, more: 0 }; render(); },
  discreet: () => {
    S.data.settings.discreet = !S.data.settings.discreet;
    setDiscreet(S.data.settings.discreet);
    changed();
    if (S.view === 'settings') render();
  },
  lock: () => lock(),
  theme: el => { localStorage.setItem('aurum.theme', el.dataset.v); applyTheme(el.dataset.v); render(); },
  'acct-add': () => openAccount(),
  'acct-edit': el => openAccount(el.dataset.id),
  'cat-add': el => openCategory('', el.dataset.kind),
  'cat-edit': el => openCategory(el.dataset.id),
  'change-pass': () => openChangePass(),
  'suggest-limits': async () => {
    const cur = monthKey(today());
    const proposals = [];
    for (const c of S.data.categories) {
      if (c.kind !== 'expense') continue;
      const avg = catAverage(c.id, cur, 3);
      if (avg && avg > 0) proposals.push([c, niceRound(avg * 1.05)]);
    }
    if (!proposals.length) { toast('Not enough history yet. Suggestions need at least one full month.'); return; }
    const has = S.data.categories.some(c => c.limit > 0);
    const ok = await confirmBox({
      title: 'Suggest limits from your history?',
      body: `Each category gets its average from the last three months, plus 5%, rounded up. ${proposals.length} categor${proposals.length === 1 ? 'y has' : 'ies have'} enough history.${has ? ' Existing limits for those categories are replaced.' : ''}`,
      ok: 'Apply suggestions',
    });
    if (!ok) return;
    for (const [c, v] of proposals) c.limit = v;
    changed(); render(); toast('Limits set from your last three months');
  },
  backup: async () => {
    await flushSave();
    const env = await Vault.exportEnvelope(S.data);
    download(`aurum-backup-${today()}.aurum`, JSON.stringify(env), 'application/json');
    toast('Backup saved. It opens with your current passcode.');
  },
  restore: async () => {
    const env = await readBackupFile();
    if (!env) return;
    const res = await passBox({
      title: 'Open backup', body: 'Enter the passcode that was in use when the backup was saved.', ok: 'Open',
      check: pass => Vault.unseal(env, pass),
    });
    if (!res) return;
    let data;
    try { data = sanitize(res.data); } catch (e) { toast(e.message); return; }
    const ok = await confirmBox({
      title: 'Replace everything with this backup?',
      body: `The backup holds ${data.txns.length} entries. Your current ${S.data.txns.length} entries will be replaced. The vault keeps your current passcode.`,
      ok: 'Replace', danger: true,
    });
    if (!ok) return;
    S.data = data;
    setCurrency(data.profile.currency);
    setDiscreet(data.settings.discreet);
    changed(); postRecurring(); render();
    toast('Backup restored');
  },
  csv: async () => {
    const ok = await confirmBox({ title: 'Export a readable copy?', body: 'The CSV file is not encrypted. Anyone who opens it can read your entries.', ok: 'Export CSV' });
    if (!ok) return;
    const cell = v => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep spreadsheets from running formulas
      return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [['Date', 'Type', 'Amount', 'Currency', 'Category', 'Account', 'To account', 'Note']];
    for (const t of [...S.data.txns].sort((a, b) => a.date.localeCompare(b.date))) {
      const sign = t.type === 'expense' ? -1 : 1;
      rows.push([t.date, t.type, ((sign * t.amount) / SCALE).toFixed(Money.digits), Money.cur,
        t.type === 'transfer' ? '' : cat(t.cat).name, acct(t.acct)?.name ?? '', acct(t.to)?.name ?? '', t.note].map(cell));
    }
    download(`aurum-${today()}.csv`, '﻿' + rows.map(r => r.join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    toast('CSV exported');
  },
  'file-link': async () => {
    let picked;
    try { picked = await FileStore.create(); } catch { toast('The browser wouldn’t open the file picker.'); return; }
    if (!picked) return;
    await flushSave();
    await Vault.save(S.data);
    render();
    toast(FileStore.active ? `Saving to ${FileStore.name}` : 'Couldn’t write to that file. Try another folder.');
  },
  'file-allow': async () => {
    if (await FileStore.ensure()) { await Vault.save(S.data); render(); toast(`Saving to ${FileStore.name} again`); }
    else toast('Permission not given. Changes are only saved in this browser.');
  },
  'file-unlink': async () => {
    const ok = await confirmBox({ title: `Stop saving to ${FileStore.name}?`, body: 'The file stays on disk but stops receiving changes. Your data stays in this browser.', ok: 'Stop saving to file' });
    if (!ok) return;
    await FileStore.unlink();
    render();
    toast('Stopped saving to the file');
  },
  'clear-sample': async () => {
    const ok = await confirmBox({ title: 'Remove the sample entries?', body: 'Sample entries and repeating entries are deleted. All limits and opening balances are reset to zero. Anything you added yourself stays.', ok: 'Remove samples', danger: true });
    if (!ok) return;
    removeSampleData(); render(); toast('Samples removed. The ledger is yours.');
  },
  erase: async () => {
    const ok = await confirmBox({ title: 'Erase everything?', body: 'The vault and all its entries are permanently deleted from this browser, and Aurum stops saving to the ledger file. Files already on disk (the ledger file and backups) are not deleted; remove them yourself if you want them gone.', ok: 'Erase everything', danger: true, typed: 'erase' });
    if (!ok) return;
    dropPendingSave();
    Vault.erase();
    await FileStore.unlink();
    S.data = null;
    $('#main').innerHTML = '';
    showSetup();
  },
};

const CHG = {
  'act-cat': el => { S.f.cat = el.value; S.f.more = 0; refreshList(); },
  'act-acct': el => { S.f.acct = el.value; S.f.more = 0; refreshList(); },
  limit: el => {
    const c = S.data.categories.find(x => x.id === el.dataset.id);
    if (!c) return;
    const raw = el.value.trim();
    const v = raw ? parseAmount(raw) : 0;
    if (!Number.isFinite(v) || v < 0) { el.value = c.limit ? plainAmount(c.limit) : ''; toast('Enter a limit as a plain amount, like 250.'); return; }
    c.limit = toUnits(v);
    changed(); render();
    toast(c.limit ? `${c.name}: limit set to ${money(c.limit)}` : `${c.name}: limit removed`);
  },
  name: el => { S.data.profile.name = el.value.trim().slice(0, 40); changed(); toast('Name saved'); },
  currency: el => { S.data.profile.currency = el.value; setCurrency(el.value); changed(); render(); toast(`Showing amounts in ${el.value}`); },
  autolock: el => { S.data.settings.autoLock = +el.value; changed(); bumpIdle(); toast(+el.value ? `Locks after ${el.value} min without activity` : 'Auto-lock is off'); },
  lockhide: el => { S.data.settings.lockOnHide = el.checked; changed(); },
  discreet: el => { S.data.settings.discreet = el.checked; setDiscreet(el.checked); changed(); },
};

const INP = {
  'act-q': el => { S.f.q = el.value; S.f.more = 0; refreshList(); },
};

function refreshList() {
  const list = $('#act-list');
  if (!list) return render();
  list.innerHTML = activityList();
  hydrate(list);
}

/* ───── Tooltip ───── */

const tip = {
  el: null,
  show(text, e) {
    this.el.textContent = text;
    this.el.classList.add('show');
    this.move(e);
  },
  move(e) {
    const r = this.el.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY + 16;
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 12;
    this.el.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
  },
  hide() { this.el.classList.remove('show'); },
};

/* ───── Wiring ───── */

function wire() {
  tip.el = $('#tip');

  document.addEventListener('click', e => {
    if (e.target.closest('#modal-root [data-close]')) { Modal.close(); return; }
    const g = e.target.closest('[data-gate]');
    if (g) {
      const k = g.dataset.gate;
      if (k === 'restore') restoreFromGate(); else if (k === 'open-file') openLedgerFromGate(); else forgotFlow();
      return;
    }
    const el = e.target.closest('[data-act]');
    if (!el || !S.data || el.closest('#modal-root')) return;
    const fn = ACT[el.dataset.act];
    if (fn) { e.preventDefault(); tip.hide(); fn(el, e); }
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-chg]');
    if (el && S.data) CHG[el.dataset.chg]?.(el, e);
  });
  document.addEventListener('input', e => {
    const el = e.target.closest('[data-inp]');
    if (el && S.data) INP[el.dataset.inp]?.(el, e);
  });
  document.addEventListener('keydown', e => {
    // Enter in a limit field commits it.
    if (e.key === 'Enter' && e.target.matches?.('.lim-in')) { e.target.blur(); return; }
  });

  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest?.('[data-tip]');
    if (el) tip.show(el.dataset.tip, e); else tip.hide();
  });
  document.addEventListener('pointermove', e => { if (tip.el.classList.contains('show')) tip.move(e); }, { passive: true });
  document.addEventListener('scroll', () => tip.hide(), { passive: true, capture: true });

  document.addEventListener('keydown', e => {
    if (Modal.isOpen) {
      if (e.key === 'Escape') { e.preventDefault(); Modal.close(); return; }
      if (e.key === 'Tab') {
        const f = $$('#modal-root .sheet :is(button, input, select, textarea, [tabindex="0"])').filter(x => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
      return;
    }
    if (!S.data || e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = e.target.closest?.('input, select, textarea, [contenteditable]');
    if (typing) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'n') { e.preventDefault(); openTx(); }
    else if (k === '/') { e.preventDefault(); if (S.view !== 'activity') go('activity'); $('#act-q')?.focus(); }
    else if (k === 'h') ACT.discreet();
    else if (k === 'l') lock();
    else if (/^[1-5]$/.test(k)) go(NAV[+k - 1][0]);
    else if ((k === 'arrowleft' || k === 'arrowright') && ['overview', 'activity', 'plan'].includes(S.view) && !S.f.all) {
      S.month = addMonths(S.month, k === 'arrowleft' ? -1 : 1); S.animate = true; render();
    }
  });

  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, bumpIdle, { passive: true }));

  document.addEventListener('visibilitychange', () => {
    if (!S.data) return;
    if (document.hidden) {
      flushSave();
      if (S.data.settings.lockOnHide) lock('Locked when the window was hidden.');
    }
  });
  addEventListener('pagehide', () => { if (S.data) flushSave(); });

  // Another tab changed the vault: never overwrite it, lock and reload from storage.
  addEventListener('storage', e => {
    if (e.key === Vault.KEY && S.data) lock('Aurum was changed in another window. Unlock to see the latest.', { save: false });
    if (e.key === 'aurum.theme') applyTheme(e.newValue || 'auto');
  });

  $('#fab').addEventListener('click', () => S.data && openTx());
  $('#new-btn').addEventListener('click', () => S.data && openTx());

  // Charts are drawn at true pixel size; redraw when the window size changes.
  let resizeT, lastW = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      if (S.data && S.view === 'overview' && Math.abs(innerWidth - lastW) > 24 && !Modal.isOpen) { lastW = innerWidth; render(); }
    }, 200);
  });
  $('#discreet-btn').addEventListener('click', () => S.data && ACT.discreet());
  $('#lock-btn').addEventListener('click', () => S.data && lock());

  let fileWarned = false;
  addEventListener('aurum:file', () => {
    updateSeal();
    if (S.data && FileStore.failed && !fileWarned) {
      fileWarned = true;
      toast(`Couldn’t write to ${FileStore.name}. Your data is still saved in this browser.`);
    }
    if (FileStore.active) fileWarned = false;
  });

  // Midnight rollover: post repeating entries and refresh "today" markers.
  let day = today();
  setInterval(() => {
    if (today() === day) return;
    day = today();
    if (S.data) { postRecurring(); render(); }
  }, 60e3);
}

async function boot() {
  applyTheme(localStorage.getItem('aurum.theme') || 'auto');
  if (!window.isSecureContext || !window.crypto?.subtle) {
    showGate(`${hallmark}<h1 class="gate-title">Aurum</h1><p class="gate-sub">This browser won’t allow encryption on this page, so Aurum won’t open here. Open Aurum.html directly in Chrome, Edge or Firefox.</p>`);
    return;
  }
  setCurrency('USD');
  shellNav();
  wire();
  await FileStore.init();
  updateSeal();
  if (Vault.exists()) showLock(); else showSetup();
}

boot();
