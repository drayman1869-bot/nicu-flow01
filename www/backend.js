// Where the data lives. The rest of the app talks to this file exactly as it talks to Firebase.
//   'demo'  — sample babies, kept in memory only (nothing is saved)
//   'local' — Personal: everything stays on this phone (IndexedDB), works without internet
//   'cloud' — Hospital: the hospital's own Firebase project (shared by its team)
//   ''      — not chosen yet → the welcome screen
import * as C from './config.js';

const LS = (() => { try { localStorage.setItem('nf-t', '1'); localStorage.removeItem('nf-t'); return localStorage; } catch (e) { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; } })();
const SS = (() => { try { return sessionStorage; } catch (e) { return LS; } })();
const qs = new URLSearchParams(location.search);
export const IS_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
if (qs.has('demo')) SS.setItem('nf-mode', 'demo');                      // the public demo link: …/?demo
const join = qs.get('join'); if (join) SS.setItem('nf-join', join);        // a hospital's invitation link: …/?join=CODE
export const MODE = C.FORCE_DEMO ? 'demo' : (SS.getItem('nf-mode') || LS.getItem('nf-mode') || '');
export const APP_NAME = C.APP_NAME || 'NICU Flow';
export const LOCAL_EMAIL = 'me@this.device';

export function readHospital() { try { return JSON.parse(LS.getItem('nf-hospital') || 'null'); } catch (e) { return null; } }
export function hasLocalData() { return LS.getItem('nf-local-used') === '1'; }
export function pendingJoin() { return SS.getItem('nf-join') || ''; }

// Switch the data place and reload the app. Data already on this phone is never deleted by switching.
export function chooseMode(mode, extra = {}) {
  SS.removeItem('nf-mode'); SS.removeItem('nf-join');
  if (mode === 'demo') { SS.setItem('nf-mode', 'demo'); }
  else if (mode === 'local') { LS.setItem('nf-mode', 'local'); LS.setItem('nf-local-used', '1'); if (extra.name) LS.setItem('nf-local-name', extra.name); if (extra.unit) LS.setItem('nf-local-unit', extra.unit); }
  else if (mode === 'cloud') { LS.setItem('nf-mode', 'cloud'); LS.setItem('nf-hospital', JSON.stringify(extra.hospital)); }
  else { LS.removeItem('nf-mode'); }
  location.replace(location.pathname + (mode === 'demo' && !IS_APP ? '?demo' : ''));
}

// A hospital's join code = its public Firebase settings + name + admin e-mail(s), so every doctor joins the same project.
export function makeJoinCode(h) { return btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, n: h.name, a: h.admins, f: h.firebase, d: h.drive || '' })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export function readJoinCode(code) {
  try {
    const s = String(code || '').trim().replace(/^.*[?&]join=/, '').replace(/-/g, '+').replace(/_/g, '/');
    const j = JSON.parse(decodeURIComponent(escape(atob(s + '==='.slice((s.length + 3) % 4)))));
    if (!j.f || !j.f.apiKey || !j.f.projectId || !Array.isArray(j.a) || !j.a.length) return null;
    return { name: String(j.n || 'Hospital NICU'), admins: j.a.map(x => String(x).toLowerCase()), firebase: j.f, drive: j.d || '' };
  } catch (e) { return null; }
}

export let firebaseConfig = { apiKey: '' }, ADMIN_EMAILS = [], UNIT_NAME = '';
export const CFG_OVERRIDES = {};
export let initializeApp, getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, updateProfile;
export let initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, getDoc, getDocs, query, where, setDoc, updateDoc, deleteDoc, onSnapshot, Bytes;
export let getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject;
export let exportAll = null, importAll = null;                        // whole-phone backup (Personal only)
export let DEMO_VOICE = '';

const H = MODE === 'cloud' ? readHospital() : null;
if (MODE === 'cloud' && H && H.firebase) {
  // Firebase 10.12.2, bundled with the app (vendor/firebase.js) so a hospital phone opens even without internet
  const F = await import('./vendor/firebase.js');
  ({ initializeApp, getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, updateProfile,
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, getDoc, getDocs, query, where, setDoc, updateDoc, deleteDoc, onSnapshot, Bytes,
    getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject } = F);
  firebaseConfig = H.firebase; ADMIN_EMAILS = (H.admins || []).map(x => String(x).toLowerCase()); UNIT_NAME = H.name || 'Hospital NICU';
  CFG_OVERRIDES.DRIVE_SCRIPT_URL = H.drive || '';
  CFG_OVERRIDES.USE_CLOUD_STORAGE = !!H.storage;
} else if (MODE === 'demo' || MODE === 'local') {
  const L = await makeLocal(MODE === 'local');
  ({ initializeApp, getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, updateProfile,
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, getDoc, getDocs, query, where, setDoc, updateDoc, deleteDoc, onSnapshot, Bytes,
    getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject, exportAll, importAll } = L);
  firebaseConfig = { apiKey: MODE };
  ADMIN_EMAILS = [LOCAL_EMAIL];
  UNIT_NAME = MODE === 'demo' ? 'Demo NICU · sample data, nothing is saved' : (LS.getItem('nf-local-unit') || 'My NICU');
  CFG_OVERRIDES.DRIVE_SCRIPT_URL = ''; CFG_OVERRIDES.USE_CLOUD_STORAGE = false; CFG_OVERRIDES.VAPID_KEY = ''; CFG_OVERRIDES.AI_ENABLED = false;
  if (MODE === 'demo') DEMO_VOICE = (await import('./demo-data.js')).DEMO_VOICE;
}

/* ---------------- the on-phone database (a small Firestore look-alike) ---------------- */
async function makeLocal(persist) {
  const store = new Map();                 // path → plain data
  const subs = new Set();
  let changed = new Set(), timer = 0, db = null;

  // --- storage on the phone (IndexedDB) ---
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open('nicuflow-local', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'p' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = (mode, fn) => new Promise((res, rej) => { const t = db.transaction('docs', mode); const os = t.objectStore('docs'); const out = fn(os); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  if (persist) {
    db = await idb();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }   // ask the browser not to clear it
    const all = await new Promise((res, rej) => { const r = db.transaction('docs').objectStore('docs').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    all.forEach(x => store.set(x.p, x.d));
  } else {
    const { DEMO_STORE, DEMO_ANCHOR } = await import('./demo-data.js');
    const shift = Math.round((Date.now() - new Date(DEMO_ANCHOR + 'T12:00').getTime()) / 864e5);
    const mv = v => {
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v)) { const d = new Date(v.length > 10 ? v : v + 'T12:00'); d.setDate(d.getDate() + shift); const z = n => String(n).padStart(2, '0'); const s = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; return v.length > 10 ? `${s}T${z(d.getHours())}:${z(d.getMinutes())}` : s; }
      if (Array.isArray(v)) return v.map(mv);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mv(x)]));
      return v;
    };
    Object.entries(DEMO_STORE).forEach(([p, d]) => store.set(p, mv(d)));
  }
  if (!store.has('members/local')) store.set('members/local', { name: LS.getItem('nf-local-name') || 'Doctor', email: LOCAL_EMAIL, approved: true, role: 'doctor', unit: 'main', created: Date.now() });

  // --- helpers ---
  class LBytes { constructor(u) { this._b = u; } toUint8Array() { return this._b; } }
  const toPlain = v => v instanceof LBytes ? { __b: v._b } : Array.isArray(v) ? v.map(toPlain) : v && typeof v === 'object' && !(v instanceof Uint8Array) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, toPlain(x)])) : v;
  const revive = v => v && typeof v === 'object' && v.__b instanceof Uint8Array ? new LBytes(v.__b) : Array.isArray(v) ? v.map(revive) : v && typeof v === 'object' && !(v instanceof Uint8Array) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)])) : v;
  const clone = v => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));
  const parent = p => p.split('/').slice(0, -1).join('/');
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), b => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[b % 62]).join('').slice(0, 20);
  const mkRef = p => ({ path: p, id: p.split('/').pop(), _p: p, type: 'document' });
  const snapDoc = p => ({ id: p.split('/').pop(), ref: mkRef(p), exists: () => store.has(p), data: () => (store.has(p) ? revive(clone(store.get(p))) : undefined) });
  const inCol = (c, w) => [...store.keys()].filter(k => parent(k) === c).filter(k => (w || []).every(x => { const v = (store.get(k) || {})[x.f]; return x.op === '==' ? v === x.v : x.op === 'in' ? (x.v || []).includes(v) : x.op === '!=' ? v !== x.v : x.op === 'array-contains' ? Array.isArray(v) && v.includes(x.v) : true; }));
  const snapCol = r => { const docs = inCol(r._c, r._w).map(snapDoc); return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f) }; };
  async function write(p, data) {
    if (data === undefined) store.delete(p); else store.set(p, data);
    changed.add(p); if (!timer) timer = setTimeout(flush, 0);
    if (persist) await tx('readwrite', os => (data === undefined ? os.delete(p) : os.put({ p, d: data })));
  }
  function flush() {
    timer = 0; const ch = changed; changed = new Set();
    subs.forEach(s => { if (s.col ? [...ch].some(p => parent(p) === s.col) : ch.has(s.path)) s.fire(); });
  }
  const notFound = () => Object.assign(new Error('No document to update'), { code: 'not-found' });

  // --- the Firestore-shaped API the app uses ---
  const fsObj = { type: 'local' };
  const api = {
    initializeApp: () => ({ name: 'local' }),
    initializeFirestore: () => fsObj, persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
    collection: (f, p) => ({ _c: p, path: p, type: 'collection' }),
    doc: (f, p) => (f && f._c !== undefined && p === undefined ? mkRef(f._c + '/' + newId()) : mkRef(String(p))),
    query: (c, ...w) => ({ _c: c._c, path: c._c, _w: [...(c._w || []), ...w], type: 'query' }),
    where: (f, op, v) => ({ f, op, v }),
    getDoc: async r => snapDoc(r._p),
    getDocs: async r => snapCol(r),
    setDoc: async (r, d, o) => write(r._p, toPlain(o && o.merge && store.has(r._p) ? { ...store.get(r._p), ...clone(toPlain(d)) } : clone(toPlain(d)))),
    updateDoc: async (r, d) => { if (!store.has(r._p)) throw notFound(); const cur = clone(store.get(r._p)); for (const [k, v] of Object.entries(toPlain(d))) { if (k.includes('.')) { const ks = k.split('.'); let o = cur; ks.slice(0, -1).forEach(x => { o[x] = o[x] && typeof o[x] === 'object' ? o[x] : {}; o = o[x]; }); o[ks[ks.length - 1]] = v; } else cur[k] = v; } return write(r._p, cur); },
    deleteDoc: async r => write(r._p, undefined),
    onSnapshot: (r, next, err) => {
      const s = r._c !== undefined ? { col: r._c, fire: () => next(snapCol(r)) } : { path: r._p, fire: () => next(snapDoc(r._p)) };
      subs.add(s); setTimeout(() => subs.has(s) && s.fire(), 0);
      return () => subs.delete(s);
    },
    Bytes: { fromUint8Array: u => new LBytes(u) },
    getStorage: () => null, ref: () => ({}), uploadBytesResumable: () => { throw new Error('no storage'); }, getDownloadURL: async () => '', deleteObject: async () => { }
  };
  // --- a single user: the owner of this phone ---
  const user = { uid: 'local', email: LOCAL_EMAIL, emailVerified: true, displayName: LS.getItem('nf-local-name') || (store.get('members/local') || {}).name || 'Doctor', getIdToken: async () => '' };
  const auth = { currentUser: user };
  Object.assign(api, {
    getAuth: () => auth,
    onAuthStateChanged: (a, cb) => { setTimeout(() => cb(user), 0); return () => { }; },
    signInWithEmailAndPassword: async () => ({ user }), createUserWithEmailAndPassword: async () => ({ user }),
    sendEmailVerification: async () => { }, sendPasswordResetEmail: async () => { },
    updateProfile: async (u, p) => { if (p && p.displayName) { user.displayName = p.displayName; LS.setItem('nf-local-name', p.displayName); } },
    signOut: async () => chooseMode('')            // back to the welcome screen; the data stays on the phone
  });
  // --- whole-phone backup: every record, recordings and photos included ---
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const enc = v => v && typeof v === 'object' && v.__b instanceof Uint8Array ? { __b64: b64(v.__b) } : Array.isArray(v) ? v.map(enc) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) : v;
  const dec = v => v && typeof v === 'object' && typeof v.__b64 === 'string' ? { __b: unb64(v.__b64) } : Array.isArray(v) ? v.map(dec) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x)])) : v;
  api.exportAll = () => ({ app: APP_NAME, kind: 'full-phone-backup', version: 1, at: new Date().toISOString(), docs: Object.fromEntries([...store.entries()].map(([p, d]) => [p, enc(d)])) });
  api.importAll = async (j, replace) => {
    if (!j || j.kind !== 'full-phone-backup' || !j.docs) throw new Error('This is not a full backup file from this app.');
    if (replace) { for (const p of [...store.keys()]) if (!p.startsWith('members/')) await write(p, undefined); }
    for (const [p, d] of Object.entries(j.docs)) if (!p.startsWith('members/')) await write(p, dec(d));
    return Object.keys(j.docs).length;
  };
  return api;
}
