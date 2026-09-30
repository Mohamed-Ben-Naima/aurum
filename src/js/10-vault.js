/* ───────────── Vault: encryption at rest ─────────────
   • Key: PBKDF2-SHA256 (600,000 rounds, 16-byte random salt) → AES-GCM 256, non-extractable.
   • Every save uses a fresh 12-byte IV; GCM authenticates, so tampering or a wrong
     passcode both fail to decrypt.
   • The key lives only in memory while unlocked. Nothing readable ever touches disk.   */

const Vault = (() => {
  const KEY = 'aurum.vault';
  const GUARD = 'aurum.guard';
  const ITERATIONS = 600000;
  const te = new TextEncoder();
  const td = new TextDecoder();
  const AAD = te.encode('aurum.v1');

  let session = null; // { key, salt, iter }
  let chain = Promise.resolve();

  const b64 = buf => {
    const a = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  function valid(env) {
    return !!env && env.app === 'aurum' && env.v === 1 && !!env.kdf
      && Number.isInteger(env.kdf.iter) && env.kdf.iter >= 100000 && env.kdf.iter <= 5000000
      && typeof env.kdf.salt === 'string' && env.kdf.salt.length >= 20
      && typeof env.iv === 'string' && typeof env.ct === 'string';
  }

  function read() {
    try {
      const env = JSON.parse(localStorage.getItem(KEY));
      return valid(env) ? env : null;
    } catch {
      return null;
    }
  }

  async function derive(pass, salt, iter) {
    const base = await crypto.subtle.importKey('raw', te.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    );
  }

  async function seal(obj, s) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const pt = te.encode(JSON.stringify(obj));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, s.key, pt);
    return { app: 'aurum', v: 1, saved: Date.now(), kdf: { alg: 'PBKDF2-SHA256', iter: s.iter, salt: b64(s.salt) }, iv: b64(iv), ct: b64(ct) };
  }

  async function unseal(env, pass) {
    if (!valid(env)) throw Object.assign(new Error('This file is not an Aurum backup.'), { code: 'format' });
    const salt = unb64(env.kdf.salt);
    const key = await derive(pass, salt, env.kdf.iter);
    let pt;
    try {
      pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv), additionalData: AAD }, key, unb64(env.ct));
    } catch {
      throw Object.assign(new Error('That passcode doesn’t open it.'), { code: 'passcode' });
    }
    return { session: { key, salt, iter: env.kdf.iter }, data: JSON.parse(td.decode(pt)) };
  }

  const newSession = async pass => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return { key: await derive(pass, salt, ITERATIONS), salt, iter: ITERATIONS };
  };

  /** Every save lands in two places: browser storage and, when linked, the ledger file. */
  async function write(env) {
    let stored = false;
    try {
      localStorage.setItem(KEY, JSON.stringify(env));
      stored = true;
    } catch {
      if (!FileStore.active) toast('Couldn’t save: this browser’s storage is full or blocked.');
    }
    await FileStore.write(env);
    if (!stored && !FileStore.active) throw new Error('Nowhere to save');
  }

  return {
    KEY,
    valid,
    unseal,
    exists: () => !!localStorage.getItem(KEY) || FileStore.linked,
    get unlocked() { return !!session; },

    async create(pass, data) {
      session = await newSession(pass);
      await write(await seal(data, session));
    },
    /** Opens whichever copy is newer: browser storage or the ledger file. */
    async unlock(pass) {
      const local = read();
      const file = await FileStore.read();
      const candidates = [local, file].filter(Boolean).sort((a, b) => (b.saved || 0) - (a.saved || 0));
      if (!candidates.length) throw Object.assign(new Error('The stored vault is damaged.'), { code: 'format' });
      let lastErr;
      for (const env of candidates) {
        try {
          const r = await unseal(env, pass);
          session = r.session;
          if (env !== local) { try { localStorage.setItem(KEY, JSON.stringify(env)); } catch { /* file still holds it */ } }
          return r.data;
        } catch (e) {
          lastErr = e;
        }
      }
      throw lastErr;
    },
    /** Saves are queued so writes never interleave. */
    save(data) {
      const s = session;
      if (!s) return Promise.resolve();
      chain = chain.then(async () => write(await seal(data, s))).catch(() => {});
      return chain;
    },
    settle: () => chain,
    async adopt(sessionFromBackup, data) {
      session = sessionFromBackup;
      await write(await seal(data, session));
    },
    async verify(pass) {
      try { await unseal(read(), pass); return true; } catch { return false; }
    },
    async rekey(pass, data) {
      const s = await newSession(pass);
      await chain;
      await write(await seal(data, s));
      session = s;
    },
    exportEnvelope: data => seal(data, session),
    lock() { session = null; },
    erase() {
      session = null;
      localStorage.removeItem(KEY);
      localStorage.removeItem(GUARD);
    },

    /** Soft brake on guessing at the lock screen (the KDF is the real protection). */
    guard: {
      read() {
        try { return JSON.parse(localStorage.getItem(GUARD)) || { fails: 0, until: 0 }; } catch { return { fails: 0, until: 0 }; }
      },
      remaining() { return Math.max(0, (this.read().until || 0) - Date.now()); },
      fail() {
        const g = this.read();
        g.fails = (g.fails || 0) + 1;
        if (g.fails >= 5) g.until = Date.now() + Math.min(15 * 60e3, 30e3 * 2 ** (g.fails - 5));
        localStorage.setItem(GUARD, JSON.stringify(g));
        return g;
      },
      clear() { localStorage.removeItem(GUARD); },
    },
  };
})();
