/* ───────────── Ledger file: the encrypted vault mirrored to a real file on disk ─────────────
   Uses the File System Access API (Chrome, Edge). You pick the file once; the browser keeps a
   handle to it (in IndexedDB) and asks your permission again when needed. The file holds exactly
   the same encrypted envelope as browser storage — never readable data.                          */

const FileStore = (() => {
  const supported = typeof window.showSaveFilePicker === 'function' && 'indexedDB' in window;
  const DB = 'aurum', STORE = 'handles', KEY = 'ledger';
  const TYPES = [{ description: 'Aurum ledger', accept: { 'application/json': ['.aurum'] } }];
  let handle = null;
  let ok = false;        // permission granted this session
  let failed = false;    // last write failed

  function idb(mode, fn) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); resolve(req?.result); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    });
  }
  const remember = h => idb('readwrite', s => s.put(h, KEY));
  const notify = () => dispatchEvent(new Event('aurum:file'));

  async function permission(ask) {
    if (!handle) return false;
    const opts = { mode: 'readwrite' };
    try {
      let state = await handle.queryPermission(opts);
      if (state !== 'granted' && ask) state = await handle.requestPermission(opts);
      ok = state === 'granted';
    } catch {
      ok = false;
    }
    notify();
    return ok;
  }

  async function adopt(h) {
    handle = h;
    ok = true;
    failed = false;
    try { await remember(h); } catch { /* still works for this session */ }
    notify();
  }

  return {
    supported,
    get linked() { return !!handle; },
    get active() { return !!handle && ok && !failed; },
    get needsPermission() { return !!handle && !ok; },
    get failed() { return failed; },
    get name() { return handle?.name || ''; },

    async init() {
      if (!supported) return;
      try { handle = (await idb('readonly', s => s.get(KEY))) || null; } catch { handle = null; }
      if (handle) await permission(false);
    },
    /** Ask for access (must run inside a click or key press). */
    ensure: () => permission(true),

    /** Choose where to save a new ledger file. Returns false if the person cancels. */
    async create() {
      try {
        await adopt(await window.showSaveFilePicker({ suggestedName: 'ledger.aurum', startIn: 'documents', types: TYPES }));
        return true;
      } catch (e) {
        if (e?.name === 'AbortError') return false;
        throw e;
      }
    },
    /** Pick an existing ledger file. Returns its envelope, or null if cancelled. */
    async open() {
      let h;
      try {
        [h] = await window.showOpenFilePicker({ startIn: 'documents', types: TYPES, multiple: false });
      } catch (e) {
        if (e?.name === 'AbortError') return null;
        throw e;
      }
      const env = JSON.parse(await (await h.getFile()).text());
      if (!Vault.valid(env)) throw new Error('That file isn’t an Aurum ledger.');
      await adopt(h);
      return env;
    },
    /** Envelope currently in the file, or null if unavailable. */
    async read() {
      if (!handle || !ok) return null;
      try {
        const env = JSON.parse(await (await handle.getFile()).text());
        return Vault.valid(env) ? env : null;
      } catch {
        return null;
      }
    },
    /** createWritable writes to a temporary copy and swaps it in on close, so a crash can't leave half a file. */
    async write(env) {
      if (!handle || !ok) return;
      try {
        const w = await handle.createWritable();
        await w.write(JSON.stringify(env));
        await w.close();
        if (failed) { failed = false; notify(); }
      } catch {
        if (!failed) { failed = true; notify(); }
      }
    },
    async unlink() {
      handle = null;
      ok = false;
      failed = false;
      try { await idb('readwrite', s => s.delete(KEY)); } catch { /* ignore */ }
      notify();
    },
  };
})();
