/* ───────────── Dialogs ───────────── */

const Modal = {
  _prev: null,
  _onClose: null,
  open(html, { label = '', onClose = null, wide = false } = {}) {
    this.close(true);
    const root = $('#modal-root');
    root.innerHTML = `<div class="scrim" data-close></div><div class="sheet${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div>`;
    root.hidden = false;
    this._prev = document.activeElement;
    this._onClose = onClose;
    hydrate(root);
    requestAnimationFrame(() => root.classList.add('open'));
    const first = root.querySelector('[autofocus]') || root.querySelector('input:not([type=hidden]),select,textarea,button:not([data-close])');
    first?.focus({ preventScroll: true });
    return root.querySelector('.sheet');
  },
  close(silent = false) {
    const root = $('#modal-root');
    if (root.hidden) return;
    root.classList.remove('open');
    root.hidden = true;
    root.innerHTML = '';
    const cb = this._onClose;
    this._onClose = null;
    if (!silent && cb) cb();
    if (this._prev && document.contains(this._prev)) this._prev.focus({ preventScroll: true });
  },
  /** Close without firing onClose (used when a dialog resolves itself). */
  done() { this._onClose = null; this.close(); },
  get isOpen() { return !$('#modal-root').hidden; },
};

function confirmBox({ title, body = '', ok = 'Confirm', danger = false, typed = '' }) {
  return new Promise(resolve => {
    const sheet = Modal.open(`
      <h2 class="m-title">${esc(title)}</h2>
      ${body ? `<p class="m-body">${body}</p>` : ''}
      ${typed ? `<label class="fld"><span>Type <b>${esc(typed)}</b> to confirm</span><input class="in" id="cf-typed" autocomplete="off" spellcheck="false"></label>` : ''}
      <div class="m-actions"><span class="spacer"></span><button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cf-ok"${typed ? ' disabled' : ''}>${esc(ok)}</button></div>`,
    { label: title, onClose: () => resolve(false) });
    const okBtn = $('#cf-ok', sheet);
    if (typed) $('#cf-typed', sheet).oninput = e => { okBtn.disabled = e.target.value.trim().toLowerCase() !== typed.toLowerCase(); };
    else okBtn.focus();
    okBtn.onclick = () => { Modal.done(); resolve(true); };
  });
}

/** Ask for a passcode; `check` runs while the dialog shows progress and may throw to show an error. */
function passBox({ title, body = '', ok = 'Continue', check }) {
  return new Promise(resolve => {
    const sheet = Modal.open(`
      <form id="pb" novalidate>
        <h2 class="m-title">${esc(title)}</h2>
        ${body ? `<p class="m-body">${body}</p>` : ''}
        <label class="fld"><span>Passcode</span><input class="in" type="password" id="pb-pass" autocomplete="current-password" autofocus></label>
        <p class="err" id="pb-err" role="alert"></p>
        <div class="m-actions"><span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary" id="pb-ok">${esc(ok)}</button></div>
      </form>`, { label: title, onClose: () => resolve(null) });
    $('#pb', sheet).onsubmit = async e => {
      e.preventDefault();
      const pass = $('#pb-pass', sheet).value;
      if (!pass) return;
      const btn = $('#pb-ok', sheet);
      btn.disabled = true;
      btn.textContent = 'Checking…';
      try {
        const result = await check(pass);
        Modal.done();
        resolve(result);
      } catch (err) {
        $('#pb-err', sheet).textContent = err.message || 'That didn’t work.';
        btn.disabled = false;
        btn.textContent = ok;
        $('#pb-pass', sheet).select();
      }
    };
  });
}

/* ───── Entry editor (transactions and repeating rules share it) ───── */

let lastAcct = '';

function defaultDate() {
  const pos = monthPos(S.month);
  if (pos.state === 'current') return today();
  return pos.state === 'past' ? `${S.month}-${pad(pos.days)}` : `${S.month}-01`;
}

function openTx({ id = '', ruleId = '', preset = {} } = {}) {
  const tx = id ? S.data.txns.find(t => t.id === id) : null;
  const rule = ruleId ? S.data.recurring.find(r => r.id === ruleId) : null;
  if ((id && !tx) || (ruleId && !rule)) return;
  const src = tx || rule || {};
  const accts = S.data.accounts;
  const firstAcct = accts.find(a => a.id === lastAcct) ? lastAcct : accts[0].id;
  const st = {
    type: src.type || preset.type || 'expense',
    cat: src.cat || preset.cat || '',
    acct: src.acct || preset.acct || firstAcct,
    to: src.to || '',
  };
  if (!st.to) st.to = (accts.find(a => a.id !== st.acct && a.kind === 'savings') || accts.find(a => a.id !== st.acct) || accts[0]).id;
  const date = rule ? rule.next : tx ? tx.date : preset.date || defaultDate();
  const mode = rule ? 'rule' : 'tx';
  const title = rule ? 'Repeating entry' : tx ? 'Edit entry' : 'New entry';
  const notes = [...new Set([...S.data.txns].sort(byDateDesc).map(t => t.note).filter(Boolean))].slice(0, 60);
  const acctOpts = sel => accts.map(a => `<option value="${esc(a.id)}"${a.id === sel ? ' selected' : ''}>${esc(a.name)}</option>`).join('');

  const repeatBlock = mode === 'rule'
    ? `<p class="hint">${icon('repeat', 'xs')} Posts itself on this day each month. Changes apply to future entries only.</p>`
    : tx?.rec
      ? `<p class="hint">${icon('repeat', 'xs')} Posted by a repeating entry. Manage it in Plan.</p>`
      : `<label class="check"><input type="checkbox" id="tx-rep"${preset.repeat ? ' checked' : ''}><span>Repeat every month on this day</span></label>`;

  const sheet = Modal.open(`
  <form class="txf" id="txf" novalidate>
    <div class="txf-top">
      <h2 class="m-title">${title}</h2>
      <button type="button" class="icon-btn" data-close aria-label="Close">${icon('close')}</button>
    </div>
    <div class="seg full" role="group" aria-label="Type">
      ${[['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']].map(([v, l]) => `<button type="button" data-type="${v}" aria-pressed="${st.type === v}">${l}</button>`).join('')}
    </div>
    <label class="amt-field">
      <span class="sr">Amount</span>
      <span class="amt-cur" aria-hidden="true">${esc(Money.symbol)}</span>
      <input id="tx-amt" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="0" value="${src.amount ? esc(plainAmount(src.amount)) : ''}" autofocus>
      <output id="tx-calc" class="calc"></output>
    </label>
    <div class="chips pick" id="tx-cats" role="group" aria-label="Category"></div>
    <div class="row3">
      <label class="fld"><span id="tx-acct-l">Account</span><select class="sel" id="tx-acct">${acctOpts(st.acct)}</select></label>
      <label class="fld" id="tx-to-f"><span>To</span><select class="sel" id="tx-to">${acctOpts(st.to)}</select></label>
      <label class="fld"><span>${mode === 'rule' ? 'Next on' : 'Date'}</span><input class="in" type="date" id="tx-date" value="${esc(date)}" required></label>
    </div>
    <label class="fld"><span>Note</span><input class="in" id="tx-note" maxlength="140" list="tx-notes" autocomplete="off" placeholder="What was it for?" value="${esc(src.note || '')}"></label>
    <datalist id="tx-notes">${notes.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    ${repeatBlock}
    <p class="err" id="tx-err" role="alert"></p>
    <div class="m-actions">
      ${tx || rule ? `<button type="button" class="btn ghost danger-text" id="tx-del">Delete</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Cancel</button>
      <button class="btn primary" id="tx-save">Save</button>
    </div>
  </form>`, { label: title });

  const amtIn = $('#tx-amt', sheet), calc = $('#tx-calc', sheet), catsEl = $('#tx-cats', sheet), err = $('#tx-err', sheet);

  function drawCats() {
    if (st.type === 'transfer') { catsEl.hidden = true; return; }
    catsEl.hidden = false;
    const list = categoriesByUse(st.type);
    if (!list.some(c => c.id === st.cat)) st.cat = '';
    catsEl.innerHTML = list.map(c => `<button type="button" class="chip" data-cat="${esc(c.id)}" aria-pressed="${c.id === st.cat}"><i class="dot" data-c="${esc(c.color)}"></i>${esc(c.name)}</button>`).join('');
    hydrate(catsEl);
  }
  function drawType() {
    $$('[data-type]', sheet).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === st.type)));
    $('#tx-to-f', sheet).hidden = st.type !== 'transfer';
    $('#tx-acct-l', sheet).textContent = st.type === 'transfer' ? 'From' : st.type === 'income' ? 'Into' : 'Paid from';
    sheet.dataset.kind = st.type;
    drawCats();
  }
  drawType();

  sheet.addEventListener('click', e => {
    const tb = e.target.closest('button[data-type]');
    if (tb) { st.type = tb.dataset.type; err.textContent = ''; drawType(); return; }
    const cb = e.target.closest('[data-cat]');
    if (cb) {
      st.cat = cb.dataset.cat;
      $$('[data-cat]', catsEl).forEach(b => b.setAttribute('aria-pressed', String(b === cb)));
      err.textContent = '';
    }
  });

  amtIn.addEventListener('input', () => {
    const v = parseAmount(amtIn.value);
    calc.textContent = isExpression(amtIn.value) && Number.isFinite(v) ? '= ' + money(toUnits(v)) : '';
  });

  // Picking a note you've used before also picks its category.
  $('#tx-note', sheet).addEventListener('change', e => {
    if (st.cat || st.type === 'transfer') return;
    const prev = [...S.data.txns].sort(byDateDesc).find(t => t.note === e.target.value && t.type === st.type);
    if (prev) {
      st.cat = prev.cat;
      $$('[data-cat]', catsEl).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === st.cat)));
    }
  });

  $('#tx-del', sheet)?.addEventListener('click', async () => {
    if (rule) {
      const ok = await confirmBox({ title: 'Delete this repeating entry?', body: 'Entries it already posted stay in your history.', ok: 'Delete', danger: true });
      if (!ok) return;
      S.data.recurring = S.data.recurring.filter(r => r.id !== rule.id);
      changed(); render(); toast('Repeating entry deleted');
      return;
    }
    const i = S.data.txns.indexOf(tx);
    S.data.txns.splice(i, 1);
    changed(); Modal.done(); render();
    toast('Entry deleted', { label: 'Undo', fn: () => { S.data.txns.push(tx); changed(); render(); } });
  });

  $('#txf', sheet).addEventListener('submit', e => {
    e.preventDefault();
    const major = parseAmount(amtIn.value);
    const amount = Number.isFinite(major) ? toUnits(Math.abs(major)) : 0;
    const acctId = $('#tx-acct', sheet).value, toId = $('#tx-to', sheet).value;
    const d = $('#tx-date', sheet).value;
    const note = $('#tx-note', sheet).value.trim().slice(0, 140);
    const fail = (msg, el) => { err.textContent = msg; el?.focus(); };
    if (!amount) return fail('Enter an amount above zero.', amtIn);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return fail('Pick a date.', $('#tx-date', sheet));
    if (st.type !== 'transfer' && !st.cat) return fail('Choose a category.', catsEl.querySelector('button'));
    if (st.type === 'transfer' && acctId === toId) return fail('Pick two different accounts.', $('#tx-to', sheet));
    const fields = { type: st.type, amount, cat: st.type === 'transfer' ? '' : st.cat, acct: acctId, to: st.type === 'transfer' ? toId : '', note };
    lastAcct = acctId;

    if (rule) {
      Object.assign(rule, fields, { day: +d.slice(8), next: d, sample: false });
      toast('Repeating entry saved');
    } else if (tx) {
      Object.assign(tx, fields, { date: d, sample: false });
      toast('Entry saved');
    } else {
      const t = { id: uid(), ...fields, date: d, rec: '', sample: false, created: Date.now() };
      if ($('#tx-rep', sheet)?.checked) {
        const r = { id: uid(), ...fields, day: +d.slice(8), next: occurrenceAfter(d, +d.slice(8)), active: true, sample: false };
        S.data.recurring.push(r);
        t.rec = r.id;
      }
      S.data.txns.push(t);
      if (monthKey(d) !== S.month && S.view !== 'accounts') S.month = monthKey(d);
      toast(t.rec ? `Saved. Repeats on the ${ordinal(+d.slice(8))} each month.` : 'Entry saved');
    }
    changed();
    const posted = postRecurring();
    Modal.done();
    render();
    if (posted) toast(`Saved, and ${posted} repeating entr${posted === 1 ? 'y' : 'ies'} posted.`);
  });
}

/* ───── Account editor ───── */

function openAccount(id = '') {
  const a = id ? S.data.accounts.find(x => x.id === id) : null;
  const used = a ? S.data.txns.filter(t => t.acct === a.id || t.to === a.id).length : 0;
  const title = a ? 'Edit account' : 'New account';
  const sheet = Modal.open(`
  <form id="af" novalidate>
    <h2 class="m-title">${title}</h2>
    <label class="fld"><span>Name</span><input class="in" id="af-name" maxlength="40" value="${esc(a?.name || '')}" placeholder="e.g. Current account" autofocus autocomplete="off"></label>
    <div class="row2">
      <label class="fld"><span>Kind</span><select class="sel" id="af-kind">${Object.entries(ACCOUNT_KINDS).map(([k, l]) => `<option value="${k}"${a?.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="fld"><span>Opening balance</span><input class="in num" id="af-open" inputmode="decimal" autocomplete="off" value="${a?.opening ? esc(plainAmount(a.opening)) : ''}" placeholder="0"></label>
    </div>
    <p class="hint">The opening balance is what the account held before your first entry in Aurum. For a card you owe on, enter a negative amount.</p>
    <p class="err" id="af-err" role="alert"></p>
    <div class="m-actions">
      ${a ? `<button type="button" class="btn ghost danger-text" id="af-del">Delete</button>` : ''}
      <span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button>
    </div>
  </form>`, { label: title });

  $('#af-del', sheet)?.addEventListener('click', async () => {
    if (used) { $('#af-err', sheet).textContent = `${used} entr${used === 1 ? 'y uses' : 'ies use'} this account. Move or delete them first.`; return; }
    if (S.data.accounts.length === 1) { $('#af-err', sheet).textContent = 'You need at least one account.'; return; }
    S.data.accounts = S.data.accounts.filter(x => x.id !== a.id);
    S.data.recurring = S.data.recurring.filter(r => r.acct !== a.id && r.to !== a.id);
    changed(); Modal.done(); render(); toast('Account deleted');
  });

  $('#af', sheet).addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#af-name', sheet).value.trim();
    const raw = $('#af-open', sheet).value.trim();
    const open = raw ? parseAmount(raw) : 0;
    if (!name) { $('#af-err', sheet).textContent = 'Give the account a name.'; return; }
    if (!Number.isFinite(open)) { $('#af-err', sheet).textContent = 'The opening balance isn’t a number.'; return; }
    const fields = { name: name.slice(0, 40), kind: $('#af-kind', sheet).value, opening: toUnits(open) };
    if (a) Object.assign(a, fields);
    else S.data.accounts.push({ id: uid(), ...fields });
    changed(); Modal.done(); render(); toast('Account saved');
  });
}

/* ───── Category editor ───── */

function openCategory(id = '', kind = 'expense') {
  const c = id ? S.data.categories.find(x => x.id === id) : null;
  let color = c?.color || PALETTE.find(p => !S.data.categories.some(x => x.color === p)) || PALETTE[0];
  const k = c?.kind || kind;
  const title = c ? 'Edit category' : k === 'income' ? 'New income category' : 'New spending category';
  const sheet = Modal.open(`
  <form id="cf" novalidate>
    <h2 class="m-title">${title}</h2>
    <label class="fld"><span>Name</span><input class="in" id="cf-name" maxlength="32" value="${esc(c?.name || '')}" autofocus autocomplete="off"></label>
    <div class="fld"><span>Colour</span><div class="swatches" role="radiogroup" aria-label="Colour">${PALETTE.map(p => `<button type="button" class="swatch" role="radio" data-color="${p}" data-c="${p}" aria-checked="${p === color}" aria-label="Colour ${p}"></button>`).join('')}</div></div>
    <p class="err" id="cf-err" role="alert"></p>
    <div class="m-actions">
      ${c ? `<button type="button" class="btn ghost danger-text" id="cf-del">Delete</button>` : ''}
      <span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button>
    </div>
  </form>`, { label: title });

  sheet.addEventListener('click', e => {
    const sw = e.target.closest('[data-color]');
    if (!sw) return;
    color = sw.dataset.color;
    $$('[data-color]', sheet).forEach(b => b.setAttribute('aria-checked', String(b === sw)));
  });

  $('#cf-del', sheet)?.addEventListener('click', async () => {
    const same = S.data.categories.filter(x => x.kind === c.kind && x.id !== c.id);
    if (!same.length) { $('#cf-err', sheet).textContent = 'Keep at least one category of this kind.'; return; }
    const fallback = same.find(x => /^other/i.test(x.name)) || same[same.length - 1];
    const n = S.data.txns.filter(t => t.cat === c.id).length;
    const ok = await confirmBox({
      title: `Delete ${c.name}?`,
      body: n ? `Its ${n} entr${n === 1 ? 'y moves' : 'ies move'} to ${esc(fallback.name)}.` : 'No entries use it.',
      ok: 'Delete', danger: true,
    });
    if (!ok) return;
    for (const t of S.data.txns) if (t.cat === c.id) t.cat = fallback.id;
    for (const r of S.data.recurring) if (r.cat === c.id) r.cat = fallback.id;
    S.data.categories = S.data.categories.filter(x => x.id !== c.id);
    changed(); render(); toast('Category deleted');
  });

  $('#cf', sheet).addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#cf-name', sheet).value.trim();
    if (!name) { $('#cf-err', sheet).textContent = 'Give it a name.'; return; }
    if (S.data.categories.some(x => x !== c && x.kind === k && x.name.toLowerCase() === name.toLowerCase())) {
      $('#cf-err', sheet).textContent = 'That name is already taken.'; return;
    }
    if (c) Object.assign(c, { name: name.slice(0, 32), color });
    else S.data.categories.push({ id: uid(), name: name.slice(0, 32), kind: k, color, limit: 0 });
    changed(); Modal.done(); render(); toast('Category saved');
  });
}

/* ───── Change passcode ───── */

function openChangePass() {
  const sheet = Modal.open(`
  <form id="cp" novalidate>
    <h2 class="m-title">Change passcode</h2>
    <label class="fld"><span>Current passcode</span><input class="in" type="password" id="cp-old" autocomplete="current-password" autofocus></label>
    <label class="fld"><span>New passcode</span><input class="in" type="password" id="cp-new" autocomplete="new-password" minlength="6"></label>
    <div class="strength" id="cp-str" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <label class="fld"><span>Repeat new passcode</span><input class="in" type="password" id="cp-new2" autocomplete="new-password"></label>
    <p class="err" id="cp-err" role="alert"></p>
    <div class="m-actions"><span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary" id="cp-ok">Change passcode</button></div>
  </form>`, { label: 'Change passcode' });
  bindStrength($('#cp-new', sheet), $('#cp-str', sheet));
  $('#cp', sheet).addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#cp-err', sheet), btn = $('#cp-ok', sheet);
    const oldP = $('#cp-old', sheet).value, p1 = $('#cp-new', sheet).value, p2 = $('#cp-new2', sheet).value;
    const problem = passProblem(p1, p2);
    if (problem) { err.textContent = problem; return; }
    btn.disabled = true; btn.textContent = 'Re-encrypting…';
    await flushSave();
    if (!(await Vault.verify(oldP))) {
      err.textContent = 'The current passcode isn’t right.';
      btn.disabled = false; btn.textContent = 'Change passcode';
      return;
    }
    await Vault.rekey(p1, S.data);
    Modal.done();
    toast('Passcode changed. Older backups still open with the old one.');
  });
}

/* ───── Passcode rules & strength meter ───── */

function passScore(p) {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[a-z]/i.test(p) && /\d/.test(p)) s++;
  if (/[^a-z0-9]/i.test(p) || p.length >= 16) s++;
  if (/^(\d)\1+$|^(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|pass)/i.test(p)) s = Math.min(s, 1);
  return s;
}
function passProblem(p1, p2) {
  if (p1.length < 6) return 'Use at least 6 characters.';
  if (passScore(p1) < 2) return 'That’s too easy to guess. Try something longer, or mix in numbers and letters.';
  if (p1 !== p2) return 'The two passcodes don’t match.';
  return '';
}
function bindStrength(input, meter) {
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  input.addEventListener('input', () => {
    const s = passScore(input.value);
    meter.dataset.s = s;
    meter.title = labels[s];
  });
}
