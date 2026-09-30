# Aurum

A private ledger for your money: where it comes from, where it goes, and whether the month is on pace.
It's a single offline file with no accounts, no servers and no tracking.

![Overview](docs/overview.png)

## Use it

Open **`Aurum.html`** in Chrome, Edge or Firefox (double-click it). The first time, you'll choose a passcode.

- **Overview**: the month as a watch dial. Each tick is a day, and its length is that day's spending. The brass
  hand is today, and the ring is the share of your monthly limits already used. **Keep the ring behind the hand**
  and the month is on pace. Next to it are money in/out compared with the same point last month, balances,
  where the money went, plain-language notes and a six-month trend.
- **Activity**: every entry, grouped by day. You can search, filter by type, category or account, and see a single month or all time.
- **Plan**: monthly limits per category, each with a pace marker, plus entries that repeat every month
  (rent, salary, subscriptions). Repeating entries post themselves on the day. *Suggest from history* sets
  limits from your last three months.
- **Accounts**: balances per account, how your money is spread, and transfers between accounts.
- **Settings**: currency, theme (Vellum / Library), auto-lock, hide amounts, categories, backups.

Amount fields accept sums (`12.50+8`), and both `12,50` and `12.50` work.
Shortcuts: `N` new entry · `/` search · `←` `→` month · `1`–`5` views · `H` hide amounts · `L` lock.

## Where your data lives

Every change is encrypted, then saved to two places:

1. **Your ledger file** (Chrome and Edge): a real file you choose at setup, for example
   `Documents\Aurum\data\ledger.aurum`. Clearing the browser can't touch it, and a OneDrive or USB folder backs it up.
   The browser may ask *"Let Aurum edit ledger.aurum?"* when you unlock. Choose **Allow on every visit**.
2. **Browser storage**: a copy inside the browser, used as a fallback.

When you unlock, Aurum opens whichever copy is newer. If the browser gets wiped, or you move to a new computer,
use **Open my ledger file** on the first screen and enter your passcode. You can switch or stop the file any time in
Settings → Your data.

The file is JSON, but locked JSON: `{ "app": "aurum", "saved": …, "kdf": {…}, "iv": "…", "ct": "…" }`.
Without the passcode, `ct` is noise.

## Security

| | |
|---|---|
| Encryption | AES-256-GCM, fresh random IV on every save, authenticated (tampering fails to decrypt) |
| Key | PBKDF2-SHA256, 600,000 iterations, 16-byte random salt, non-extractable, held in memory only while unlocked |
| At rest | Only ciphertext is stored, in the ledger file and in browser storage. Names, amounts and notes are never stored in the clear. File writes are atomic (temporary copy, then swap), so a crash can't leave half a file |
| Network | None. A strict Content-Security-Policy (`default-src 'none'`, `connect-src 'none'`) pins the one inline script and style by SHA-256, so nothing can be loaded or sent anywhere |
| Dependencies | Zero. There's no third-party code to trust |
| Locking | Auto-lock after inactivity (configurable), optional lock when the window is hidden, and a lock that clears all data from the page |
| Guessing | Escalating pause after 5 wrong passcodes, on top of the slow key derivation |
| Other windows | If the vault changes in another tab, this one locks instead of overwriting it |
| Exports | Encrypted `.aurum` backups. CSV export is plaintext, you're warned first, and it's protected against spreadsheet formula injection |

**There is no passcode recovery.** Keep the ledger file in a backed-up folder, or save encrypted backups
(Settings → Your data). Without a ledger file (for example in Firefox), data lives only in that browser's storage,
and clearing the browser erases it.

## Develop

Sources are in `src/` and get bundled into `Aurum.html` by a zero-dependency build (Node 18+):

```
node build.mjs            # build once
node build.mjs --watch    # rebuild on save
```

```
src/
  index.html        shell
  styles.css        design tokens, light/dark themes, components
  js/00-util.js     escaping, dates, money formatting, safe amount calculator, icons
  js/10-vault.js    encryption at rest, picks the newest copy on unlock
  js/15-filestore.js  ledger file on disk (File System Access API)
  js/20-store.js    data model, derived numbers, repeating entries, notes, sample data
  js/30-charts.js   guilloché, month dial, six-month chart
  js/40-views.js    Overview, Activity, Plan, Accounts, Settings
  js/50-modals.js   entry, account, category and passcode dialogs
  js/60-app.js      lock screen, rendering, events, auto-lock
```
