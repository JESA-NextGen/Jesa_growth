/* ==========================================================
   JESA NextGen Business Tracker — Cloud sync (Firebase, free Spark plan)
   - Google sign-in; only emails allowed in firestore.rules can read/write.
   - Firestore layout:  workspaces/{WORKSPACE_ID}            → { settings, goals, meta }
                        workspaces/{WORKSPACE_ID}/{col}/{id}  → one doc per client/project/payment/invoice/expense
   - The rest of the app keeps using S.data + S.save(). S.save() calls Cloud.push(), which
     writes only the records that changed, so two people editing different records never clash.
   - Works offline: changes are queued by Firestore and sent when the internet is back.
   - If Firebase isn't configured (or the page is opened as a file), the app runs local-only.
   ========================================================== */
const THEME_KEY = 'jesa_theme';

const Cloud = {
  COLS: ['clients', 'projects', 'payments', 'invoices', 'expenses'],
  live: false,        // true once signed in and the first data has arrived
  mode: 'local',      // 'local' | 'cloud' | 'file' (configured, but opened from a file)
  user: null,
  db: null,
  ws: null,
  synced: {},         // what the server has: { col: { id: stableJSON } , __config: stableJSON }
  pending: 0,         // batches being written
  _unsubs: [],

  configured() {
    return typeof firebase !== 'undefined' && typeof FIREBASE_CONFIG === 'object'
      && FIREBASE_CONFIG.apiKey && !String(FIREBASE_CONFIG.apiKey).startsWith('PASTE');
  },

  /* ---------- start-up ---------- */
  start(onReady) {
    if (!this.configured()) { this.mode = 'local'; return onReady(); }
    if (location.protocol === 'file:') { this.mode = 'file'; return onReady(); }
    this.mode = 'cloud';
    this._onReady = onReady;
    firebase.initializeApp(FIREBASE_CONFIG);
    this.db = firebase.firestore();
    this.db.settings({ ignoreUndefinedProperties: true });
    // Offline cache: the app opens fast and keeps working without internet; changes sync when back online
    this.db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    this.gate('loading');
    firebase.auth().onAuthStateChanged(user => {
      if (!user) { this.user = null; return this.gate('signin'); }
      this.user = user;
      this.gate('loading', `Loading data for ${user.email}…`);
      this.connect();
    });
  },

  signIn() {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    firebase.auth().signInWithPopup(provider).catch(err => {
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') return firebase.auth().signInWithRedirect(provider);
      if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') this.gate('signin', this.authError(err));
    });
  },

  async signOut() {
    this._unsubs.forEach(u => u()); this._unsubs = [];
    this.live = false;
    await firebase.auth().signOut();
    // Remove the offline copy so the next person on this computer can't see the data
    try { await this.db.terminate(); await this.db.clearPersistence(); } catch (_) {}
    location.reload();
  },

  authError(err) {
    if (err.code === 'auth/unauthorized-domain') return `This website address (${location.hostname}) is not allowed yet. In Firebase → Authentication → Settings → Authorized domains, add it.`;
    if (err.code === 'auth/operation-not-allowed') return 'Google sign-in is not turned on. In Firebase → Authentication → Sign-in method, enable Google.';
    return err.message || String(err);
  },

  /* ---------- live listeners ---------- */
  connect() {
    this.ws = this.db.collection('workspaces').doc(WORKSPACE_ID);
    const need = this.COLS.length + 1;
    const cloudData = { config: null, cols: {} }, fromCache = {};
    // Start only with server data — or with this device's offline copy if it has synced before.
    // (An empty offline cache must never be mistaken for an empty cloud.)
    const arrived = (key, cached) => {
      fromCache[key] = cached;
      if (this.live || Object.keys(fromCache).length < need) return;
      const fresh = Object.values(fromCache).every(c => !c);
      if (fresh || cloudData.config) this.firstLoad(cloudData);
    };
    const onErr = err => {
      console.error(err);
      if (err.code === 'permission-denied') this.gate('denied');
      else this.gate('error', err.message);
    };
    const meta = { includeMetadataChanges: true };

    this._unsubs.push(this.ws.onSnapshot(meta, snap => {
      const cfg = snap.exists ? snap.data() : null;
      if (!this.live) { cloudData.config = cfg; return arrived('__config', snap.metadata.fromCache); }
      if (!cfg) return;
      const j = stableJSON(this.configOf(cfg));
      if (j === this.synced.__config) return; // nothing new
      if (j === stableJSON(this.configOf(S.data))) { this.synced.__config = j; return; } // our own change
      this.applyConfig(cfg);
      // Count missing fields filled from defaults as already saved, so they aren't written back
      this.synced.__config = stableJSON(this.configOf(S.data));
      this.remoteChanged();
    }, onErr));

    this.COLS.forEach(col => {
      this._unsubs.push(this.ws.collection(col).onSnapshot(meta, snap => {
        const rows = snap.docs.map(d => ({ ...d.data(), id: d.id })).sort(byCreated);
        if (!this.live) { cloudData.cols[col] = rows; return arrived(col, snap.metadata.fromCache); }
        if (!snap.docChanges().length) return; // only sync status changed
        this.synced[col] = Object.fromEntries(rows.map(r => [r.id, stableJSON(r)]));
        S.data[col] = rows;
        if (!snap.metadata.hasPendingWrites) this.remoteChanged();
      }, onErr));
    });
  },

  firstLoad({ config, cols }) {
    const cloudEmpty = !config && this.COLS.every(c => !cols[c].length);
    const local = cloudEmpty ? readLocalBackup() : null;
    const localCount = local ? this.COLS.reduce((n, c) => n + (local[c] || []).length, 0) : 0;

    // What the server holds right now (so push() only sends differences)
    this.synced = { __config: config ? stableJSON(this.configOf(config)) : undefined };
    this.COLS.forEach(c => { this.synced[c] = Object.fromEntries(cols[c].map(r => [r.id, stableJSON(r)])); });

    if (cloudEmpty && localCount && confirm(`The cloud is empty, but this browser has ${localCount} saved records (clients, payments, invoices…).\n\nUpload them to the cloud now?`)) {
      S.data = S.normalize(local);
    } else {
      S.data = { ...DEFAULT_DATA() };
      this.COLS.forEach(c => { S.data[c] = cols[c]; });
      if (config) this.applyConfig(config);
    }
    S.data.settings.theme = localStorage.getItem(THEME_KEY) || S.data.settings.theme;
    this.live = true;
    this.push(); // creates the workspace doc the first time / uploads local data if chosen
    this.gate(null);
    const cb = this._onReady; this._onReady = null;
    if (cb) cb();
  },

  configOf(d) {
    const settings = { ...(d.settings || {}) }; delete settings.theme; // theme is personal, kept per browser
    return { settings, goals: d.goals || {}, meta: d.meta || {} };
  },
  applyConfig(cfg) {
    const base = DEFAULT_DATA(), theme = S.data.settings ? S.data.settings.theme : base.settings.theme;
    S.data.settings = { ...base.settings, ...(cfg.settings || {}), theme };
    S.data.goals = { ...base.goals, ...(cfg.goals || {}) };
    S.data.meta = { ...base.meta, ...(cfg.meta || {}) };
  },

  // Re-render after someone else's change — but never while the user is typing on the page
  remoteChanged() {
    clearTimeout(this._rt);
    this._rt = setTimeout(() => {
      const a = document.activeElement;
      if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest('#content')) return this.remoteChanged();
      if (typeof App !== 'undefined' && App.page) { App.applyTheme(); App.render(); }
    }, 400);
  },

  /* ---------- write only what changed ---------- */
  push() {
    if (!this.live) return;
    const ops = [];
    const cfg = this.configOf(S.data), cfgJSON = stableJSON(cfg);
    if (this.synced.__config !== cfgJSON) { ops.push(b => b.set(this.ws, plain(cfg))); this.synced.__config = cfgJSON; }
    this.COLS.forEach(col => {
      const done = this.synced[col] || (this.synced[col] = {}), seen = new Set();
      (S.data[col] || []).forEach(rec => {
        if (!rec || !rec.id) return;
        const id = String(rec.id);
        seen.add(id);
        const j = stableJSON(rec);
        if (done[id] !== j) { const ref = this.ws.collection(col).doc(id); ops.push(b => b.set(ref, plain(rec))); done[id] = j; }
      });
      Object.keys(done).forEach(id => {
        if (!seen.has(id)) { const ref = this.ws.collection(col).doc(id); ops.push(b => b.delete(ref)); delete done[id]; }
      });
    });
    // Firestore allows up to 500 writes per batch
    for (let i = 0; i < ops.length; i += 450) {
      const batch = this.db.batch();
      ops.slice(i, i + 450).forEach(op => op(batch));
      this.pending++; this.status();
      batch.commit()
        .catch(err => {
          console.error(err);
          if (typeof toast === 'function') toast(err.code === 'permission-denied' ? 'Not allowed to save — your email is not in the allowed list' : 'Cloud save failed: ' + err.message, 'err');
        })
        .finally(() => { this.pending--; this.status(); });
    }
  },

  /* ---------- sidebar status ---------- */
  status() {
    const el = document.getElementById('cloud-note');
    if (!el) return;
    if (this.mode === 'local') { el.innerHTML = ''; return; }
    if (this.mode === 'file') { el.innerHTML = '<span style="color:#ffb86b">⚠ Opened as a file — cloud sync works only on the website link</span>'; return; }
    if (!this.user) { el.innerHTML = ''; return; }
    const state = !navigator.onLine ? '<span style="color:#ffb86b">● Offline — will sync later</span>'
      : this.pending ? '● Saving…' : '<span style="color:#4ade80">● Synced</span>';
    el.innerHTML = `<div>${state}</div><div style="margin-top:4px;opacity:.85;overflow:hidden;text-overflow:ellipsis" title="${esc(this.user.email)}">${esc(this.user.email)}</div>
      <a href="#" data-act="sign-out" style="color:#a5b4fc">Sign out</a>`;
  },

  /* ---------- full-screen sign-in / loading / error ---------- */
  gate(state, msg) {
    const g = document.getElementById('gate');
    if (!state) { g.classList.add('hidden'); return; }
    g.classList.remove('hidden');
    const logo = '<div class="brand-logo" style="width:56px;height:56px;font-size:22px;margin:0 auto 14px">JN</div>';
    const title = `<h2>${esc((S.data && S.data.settings && S.data.settings.companyName) || 'JESA NextGen')}</h2>`;
    const body = {
      loading: `<p>${esc(msg || 'Loading…')}</p><div class="gate-spin"></div>`,
      signin: `<p>Sign in to open the business tracker.</p>
        ${msg ? `<p class="gate-err">${esc(msg)}</p>` : ''}
        <button class="btn primary" id="gate-signin" style="margin:auto">Sign in with Google</button>`,
      denied: `<p class="gate-err"><b>${esc(this.user && this.user.email)}</b> doesn't have access.</p>
        <p>Ask the owner to add this email in the Firestore rules.</p>
        <button class="btn" id="gate-signout" style="margin:auto">Use another account</button>`,
      error: `<p class="gate-err">Couldn't load data: ${esc(msg)}</p>
        <div style="display:flex;gap:8px;justify-content:center"><button class="btn primary" onclick="location.reload()">Try again</button><button class="btn" id="gate-signout">Sign out</button></div>`,
    }[state];
    g.innerHTML = `<div class="gate-card">${logo}${title}${body}</div>`;
    const si = document.getElementById('gate-signin'); if (si) si.onclick = () => this.signIn();
    const so = document.getElementById('gate-signout'); if (so) so.onclick = () => this.signOut();
  },
};

/* ---------- helpers ---------- */
// JSON with sorted keys, so the same record always gives the same string (field order from the server can differ)
function stableJSON(v) {
  if (Array.isArray(v)) return '[' + v.map(x => stableJSON(x === undefined ? null : x)).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stableJSON(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const plain = o => JSON.parse(JSON.stringify(o));
const byCreated = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id));
function readLocalBackup() {
  try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
}
window.addEventListener('online', () => Cloud.status());
window.addEventListener('offline', () => Cloud.status());
