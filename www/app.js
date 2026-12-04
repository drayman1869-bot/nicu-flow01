import * as BK from "./backend.js";
import * as CFG0 from "./config.js";
const { initializeApp, getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, updateProfile,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, getDoc, getDocs, query, where, setDoc, updateDoc, deleteDoc, onSnapshot, Bytes,
  getStorage, ref: sref, uploadBytesResumable, getDownloadURL, deleteObject } = BK;
const CFG = { ...CFG0, ...BK.CFG_OVERRIDES };
const MODE = BK.MODE, APP_NAME = BK.APP_NAME;
import { fluidCalc, quickGir, STOCKS } from "./calc.js";
import { SCORES, sarnatStage, DIONNE, dionneRow, bpFlag, schwartz, ballardPic, BALLARD_PICS } from "./scores.js";
import { RANGE_DEFAULTS, RANGE_SRC } from "./ranges.js";
import { ph } from "./icons.js";
import { thresholds, biliLevel, baLimit, followUp, fastRise, MG_TO_UMOL } from "./bili.js";
const { firebaseConfig, ADMIN_EMAILS, UNIT_NAME } = BK;

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), sheet = $('#sheet'), shBody = $('#shBody'), shTitle = $('#shTitle');
const configured = !!MODE && !!String(firebaseConfig.apiKey || '');

/* ---------- Firebase + a small wrapper ---------- */
let fs = null, auth = null, storage = null, fbApp = null;
// Google Drive (NICU Gmail) through the Apps Script bridge — used first when its URL is set in config.js
const DRIVE_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(String(CFG.DRIVE_SCRIPT_URL || '').trim()) ? String(CFG.DRIVE_SCRIPT_URL).trim() : '';
if (configured) {
  const fb = initializeApp(firebaseConfig); fbApp = fb;
  auth = getAuth(fb);
  if (CFG.USE_CLOUD_STORAGE !== false && firebaseConfig.storageBucket && !String(firebaseConfig.storageBucket).includes('PASTE')) {
    try { storage = getStorage(fb); storage.maxUploadRetryTime = 30000; } catch (e) { storage = null; }
  }
  try { fs = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
  catch (e) { fs = initializeFirestore(fb, {}); }
}
const snapOf = s => ({ id: s.id, exists: s.exists(), data: () => s.data() });
const DB = {
  doc: p => { const r = doc(fs, p); return { id: r.id, get: async () => snapOf(await getDoc(r)), set: d => setDoc(r, d), update: d => updateDoc(r, d), delete: () => deleteDoc(r), onSnapshot: (n, e) => onSnapshot(r, s => n(snapOf(s)), e) }; },
  collection: p => { const c = collection(fs, p); return { doc: id => DB.doc(id ? p + '/' + id : doc(c).path), onSnapshot: (n, e) => onSnapshot(c, s => n({ docs: s.docs.map(snapOf) }), e) }; }
};
// Firestore applies writes on the phone at once and syncs later; don't keep the doctor waiting when offline.
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function commit(p) {
  const r = await Promise.race([p.then(() => 'ok'), sleep(5000).then(() => 'wait')]);
  if (r === 'wait') { toast('Saved on this phone — will sync when the connection is back.'); p.catch(() => toast('A change could not sync. Check it again later.')); }
}

/* ---------- state + constants ---------- */
const S = { abbrev: {}, acc: 'editor', pages: {}, brand: {}, brandSet: false, archF: 'all', archM: '', alerts: {}, backup: {}, bkLoaded: false, fsel: null, u: null, me: '', myName: '', isAdmin: false, approved: false, started: false, authReady: false, names: {}, members: [], cases: [], loading: true, err: '', view: 'home', caseId: undefined, caseDoc: null, caseLoaded: false, entries: [], tab: 'history', filter: 'active', q: '', audio: {}, busy: {}, showEmpty: false, authMode: 'in', installEvt: null, ret: { archivedDays: 0, voiceDays: 0, lastRun: 0 }, report: false, rep: { from: '', to: '', off: {} }, ranges: {}, form: { drugs: [], refs: [] }, stock: {}, unit: 'main', base: '', unitName: '', isSuper: false, units: [], todoLocal: {}, todoAsk: {}, tdOnly: (() => { try { return localStorage.getItem('nicu-tdonly') === '1'; } catch (x) { return false; } })(), consSet: null, cons: '', allCases: false };
// the first unit keeps its data at the top level; every other NICU lives under units/<code>/
const U = p => S.base + p;
const setUnit = u => { S.unit = u || 'main'; S.base = S.unit === 'main' ? '' : `units/${S.unit}/`; };
try { S.tab = 'summary'; S.biliU = localStorage.getItem('nicu-biliu') || 'mg'; S.sort = localStorage.getItem('nicu-sort') || 'bed'; S.hdrOpen = localStorage.getItem('nicu-hdr') === '1'; } catch (e) { }
const LABS = [['hb', 'Hb'], ['hct', 'HCT'], ['plt', 'PLT'], ['retic', 'Retics'], ['tlc', 'TLC'], ['neut', 'Neut'], ['lymph', 'Lymph'], ['pt', 'PT'], ['ptt', 'PTT'], ['inr', 'INR'], ['alt', 'ALT'], ['ast', 'AST'], ['tsb', 'TSB'], ['dsb', 'DSB'], ['alb', 'Albumin'], ['tprn', 'T.prn'], ['urea', 'Urea'], ['creat', 'Creat'], ['na', 'Na'], ['k', 'K'], ['cat', 'Ca - total'], ['cai', 'Ca - ionized'], ['po4', 'Po4'], ['mg', 'Mg'], ['procal', 'Procal'], ['crp', 'CRP'], ['tsh', 'TSH'], ['ft4', 'F.T4'], ['ft3', 'F.T3']];
const IMG = ['X-ray', 'Echo', 'Cranial U/S', 'Abd. U/S', 'Others'];
const GASK = [['ph', 'pH'], ['pco2', 'pCO₂'], ['hco3', 'HCO₃'], ['be', 'BE']];
const BGS = ['', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];
const VPH = { hr: '140 or 130–160', bp: '65/40 (48)', sat: '92–96%', rr: '40–60', rbs: '65, 80, 92', crt: '< 3 s', temp: '36.8–37.2', uop: '3 mL/kg/h', stool: '2, yellow' };   // vitals accept ranges and several readings
const VITALS = [['hr', 'HR'], ['bp', 'BP'], ['sat', 'Sat'], ['rr', 'RR'], ['rbs', 'RBS'], ['crt', 'CRT'], ['temp', 'Temp'], ['uop', 'UOP'], ['stool', 'Stool']];
// Event significance: colour scale used in History, the summary and the handover
const SIGS = [['Routine', 's0'], ['Notable', 's1'], ['Important', 's2'], ['Critical', 's3']];
const sigCls = e => (SIGS.find(x => x[0] === e.sig) || SIGS[0])[1];
const TABS = [['summary', 'Summary'], ['history', 'History'], ['rounds', 'Rounds'], ['handover', 'Handover'], ['labs', 'Labs'], ['bili', 'Bilirubin'], ['imaging', 'Imaging'], ['rx', 'Rx & Ventilation'], ['voice', 'Voice']];
const O2_MODES = ['Room air', 'Incubator O₂', 'Headbox', 'Nasal cannula', 'HFNC', 'CPAP', 'NIPPV', 'SIMV / A-C', 'HFOV', 'Other'];
const DEF = {
  event: { t: 'event', f: [['at', 'Date & time', 'dt'], ['sig', 'Significance', 'sel', SIGS.map(x => x[0])], ['text', 'Event', 'ta', 4]] },
  gas: { t: 'blood gas', f: [['at', 'Date & time', 'dt'], ['ph', 'pH', 'n'], ['pco2', 'pCO₂', 'n'], ['hco3', 'HCO₃', 'n'], ['be', 'BE', 'tx'], ['action', 'Action', 'ta', 2]] },
  img: { t: 'imaging', f: [['type', 'Type', 'sel', IMG], ['at', 'Date & time', 'dt'], ['perf', 'Performed by', 'tx', 'Dr … (cardiology / radiology)'], ['other', 'If others, which study', 'tx', 'CXR, AXR, MRI…'], ['findings', 'Findings', 'ta', 4]] },
  cul: { t: 'culture', f: [['type', 'Type', 'tx', 'Blood, CSF, urine…'], ['date', 'Date', 'd'], ['result', 'Result', 'ta', 2]] },
  bp: { t: 'blood product', f: [['product', 'Product', 'sel', ['PRBCs', 'Plasma', 'Plt', 'Cryo', 'Albumin']], ['date', 'Date', 'd'], ['dose', 'Volume / dose', 'tx']] },
  abx: { t: 'antibiotic', f: [['drug', 'Drug', 'tx'], ['start', 'Started', 'd'], ['stop', 'Stopped', 'd']] },
  resp: { t: 'respiratory support', f: [['mode', 'O₂ support', 'sel', O2_MODES], ['start', 'Started', 'dt'], ['stop', 'Stopped', 'dt'], ['note', 'Settings', 'tx', 'FiO₂, PEEP, rate…']] },
  voice: { t: 'voice record', f: [['at', 'Date & time', 'dt'], ['shift', 'Shift', 'sel', ['Day', 'Night']], ['note', 'Note', 'ta', 2]] },
  task: { t: 'task', f: [['text', 'Task', 'ta', 2], ['due', 'Due by (optional)', 'dt']] }
};
/* small line icons */
const ICONS = {
  summary: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  handover: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  rounds: '<path d="M6 3v6a4 4 0 0 0 8 0V3"/><path d="M10 13v3a4 4 0 0 0 8 0v-2"/><circle cx="18" cy="12" r="2"/>',
  labs: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>',
  gases: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  rx: '<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="M10.3 8.6l3.9 5.7"/>',
  imaging: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>',
  voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  bili: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'
};
const ICOMAP = { summary: 'squares-four', history: 'clock-counter-clockwise', handover: 'arrows-left-right', rounds: 'stethoscope', labs: 'flask', gases: 'drop', rx: 'pill', imaging: 'image', voice: 'microphone', bili: 'sun' };
const ico = k => ph(ICOMAP[k] || 'squares-four', 'ico');
const FEET = '<svg class="feet" viewBox="0 0 120 90" aria-hidden="true"><g fill="currentColor"><ellipse cx="36" cy="54" rx="13" ry="20"/><circle cx="25" cy="27" r="4.2"/><circle cx="33" cy="23" r="4"/><circle cx="41" cy="23.5" r="3.6"/><circle cx="48" cy="27" r="3.2"/><circle cx="53" cy="32" r="2.8"/></g><g fill="currentColor" transform="rotate(14 84 44)"><ellipse cx="84" cy="48" rx="13" ry="20"/><circle cx="96" cy="21" r="4.2"/><circle cx="88" cy="17" r="4"/><circle cx="80" cy="17.5" r="3.6"/><circle cx="73" cy="21" r="3.2"/><circle cx="68" cy="26" r="2.8"/></g></svg>';
const MARK = '<svg class="mark" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="var(--tint)"/><g fill="var(--acc)"><ellipse cx="21" cy="28" rx="5" ry="8"/><circle cx="17" cy="17" r="1.8"/><circle cx="20.5" cy="15.5" r="1.7"/><circle cx="24" cy="15.8" r="1.5"/><circle cx="27" cy="17.4" r="1.3"/></g></svg>';

/* display preferences — saved on this device only */
const P = { theme: 'system', accent: 'green', bg: 'mint', nbg: 'forest', size: 'normal', density: 'comfortable', font: 'modern', sound: 'on' };
try { Object.assign(P, JSON.parse(localStorage.getItem('nicu-prefs') || '{}')); } catch (e) { }
const ACCENTS = { green: ['#2f7d5b', '#7fd3a8', 'Green'], emerald: ['#0b7a55', '#5fd6a6', 'Emerald'], teal: ['#0f766e', '#6fd6c9', 'Teal'], ocean: ['#0b5f8a', '#7cc3ea', 'Ocean'], sky: ['#1f6fb2', '#8cc4f2', 'Sky blue'], navy: ['#1e3a6e', '#9db4e6', 'Navy'], indigo: ['#4338ca', '#a5b4fc', 'Indigo'], lavender: ['#6d4fb0', '#c3b1ef', 'Lavender'], plum: ['#7a2e6b', '#e0a2d2', 'Plum'], rose: ['#b83b6b', '#f2a3c2', 'Rose'], coral: ['#c2513a', '#f3a58f', 'Coral'], amber: ['#a35d00', '#f5c46b', 'Amber'], gold: ['#8a6d1d', '#e6cd7a', 'Gold'], graphite: ['#374151', '#c3cad5', 'Graphite'] };
const BGS2 = { white: ['#ffffff', '#f1f6f3', '#dde5e0', 'White'], pearl: ['#fafaf8', '#f0efea', '#e1dfd7', 'Pearl'], mint: ['#f2f9f5', '#e2f1e9', '#cfe3d8', 'Mint'], sage: ['#f1f5ef', '#e1e9dc', '#cdd9c6', 'Sage'], sky: ['#f3f8fd', '#e2edf8', '#d0deed', 'Sky'], ice: ['#f2f7f9', '#e0ecf1', '#cadbe3', 'Ice blue'], cream: ['#fdf9f2', '#f4ecdc', '#e6dcc7', 'Cream'], sand: ['#faf6ef', '#efe6d6', '#e0d3bc', 'Sand'], blush: ['#fdf6f6', '#f6e6e7', '#ebd3d5', 'Blush'], lavender: ['#f8f6fd', '#ebe6f7', '#dbd3ee', 'Lavender'], grey: ['#f4f5f7', '#e8ebee', '#d7dce1', 'Soft grey'], slate: ['#eef1f5', '#dfe4eb', '#c9d1dc', 'Slate'] };
// night backgrounds: page, soft panel, lines, cards, name, text
const NBGS = { forest: ['#0d1418', '#16211f', '#263631', '#121c1f', 'Forest'], midnight: ['#0a0f1c', '#131a2c', '#232d46', '#111829', 'Midnight'], charcoal: ['#111214', '#1b1c1f', '#2c2e33', '#18191c', 'Charcoal'], teal: ['#061719', '#0d2427', '#1b3a3d', '#0b2023', 'Deep teal'], warm: ['#15110d', '#201a14', '#352c22', '#1c1712', 'Warm dim', '#eee4d6'], black: ['#000000', '#0d0d0d', '#232323', '#0a0a0a', 'True black'] };
const isNight = () => { const h = new Date().getHours(); return h >= 19 || h < 7; };
// font pairs: body, headings (Arabic names fall back to an Arabic family)
const FONTS = { modern: ['"Inter"', '"Plus Jakarta Sans"', '"IBM Plex Sans Arabic"', 'Modern'], elegant: ['"Manrope"', '"Manrope"', '"IBM Plex Sans Arabic"', 'Elegant'], clinical: ['"IBM Plex Sans"', '"IBM Plex Sans"', '"IBM Plex Sans Arabic"', 'Clinical'], soft: ['"Nunito"', '"Nunito"', '"Cairo"', 'Rounded'], readex: ['"Readex Pro"', '"Readex Pro"', '"Readex Pro"', 'Readex'], system: ['system-ui', 'system-ui', 'system-ui', 'Phone default'] };
if (P.accent === 'main') P.accent = 'green';
function applyPrefs() {
  const r = document.documentElement;
  const th = P.theme === 'shift' ? (isNight() ? 'dark' : 'light') : P.theme;
  if (th === 'system') delete r.dataset.theme; else r.dataset.theme = th;
  const a = ACCENTS[P.accent] || ACCENTS.green; r.style.setProperty('--acc', `light-dark(${a[0]},${a[1]})`);
  const g = BGS2[P.bg] || BGS2.mint, d = NBGS[P.nbg] || NBGS.forest;
  r.style.setProperty('--bg', `light-dark(${g[0]},${d[0]})`); r.style.setProperty('--soft', `light-dark(${g[1]},${d[1]})`); r.style.setProperty('--line', `light-dark(${g[2]},${d[2]})`); r.style.setProperty('--card', `light-dark(#ffffff,${d[3]})`);
  r.style.setProperty('--ink', `light-dark(#101820,${d[5] || '#e6edf2'})`);
  r.style.setProperty('--tint', `light-dark(color-mix(in srgb,${a[0]} 12%,${g[0]}),color-mix(in srgb,${a[1]} 14%,${d[0]}))`);
  const dark = th === 'dark' || (th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const f = FONTS[P.font] || FONTS.modern;
  r.style.setProperty('--ff', `${f[0]},${f[2]},system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`);
  r.style.setProperty('--fh', `${f[1]},${f[2]},system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`);
  r.dataset.font = P.font || 'modern';
  r.style.zoom = P.size === 'large' ? '1.12' : P.size === 'small' ? '0.92' : '';
  document.body.classList.toggle('compact', P.density === 'compact');
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? d[3] : a[0];
}
setInterval(() => { if (P.theme === 'shift') { const was = document.documentElement.dataset.theme; applyPrefs(); if (was !== document.documentElement.dataset.theme) render(); } }, 60000);
function savePrefs() { try { localStorage.setItem('nicu-prefs', JSON.stringify(P)); } catch (e) { } applyPrefs(); render(); }
function viewDisplay() {
  const seg = (k, list, def) => `<div class="seg">${list.map(([v, l]) => `<button class="${(P[k] || def) === v ? 'on' : ''}" data-act="pref" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const ini = String(S.myName || '?').replace(/^dr\.?\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const role = S.isSuper ? 'Owner' : ACC_L[accOf()] || 'Editor';
  const dots = (k, obj, cur, col, lab) => `<div class="dots">${Object.entries(obj).map(([key, v]) => `<button class="dot${cur === key ? ' on' : ''}" data-act="pref" data-k="${k}" data-v="${key}" style="${col(v)}" aria-label="${esc(lab(v))}" title="${esc(lab(v))}"></button>`).join('')}</div>`;
  const acc = ACCENTS[P.accent] || ACCENTS.green, bg = BGS2[P.bg] || BGS2.mint, nb = NBGS[P.nbg || 'forest'] || NBGS.forest, fnt = FONTS[P.font || 'modern'] || FONTS.modern;
  return `${topBar()}<section class="band settings"><div class="wrap"><button class="back" data-act="home">← All cases</button><h1>Settings</h1>
  <div class="setc prof"><span class="av">${esc(ini)}</span><div class="pn"><b>${esc(S.myName || '')}</b><small>${esc((S.u && S.u.email) || '')}</small><span class="role">${esc(role)}${accOf() === 'consultant' && S.cons ? ' · ' + esc(S.cons) : ''}</span></div><button class="btn ghost sm" data-act="editname">✎ Edit name</button></div>
  ${dataSection()}
  <div class="setc"><h3>Notifications & sounds</h3>${pushSection()}<div class="prow"><span>Sounds & vibration</span>${seg('sound', [['on', 'On'], ['off', 'Off']], 'on')}</div><div class="prow"><span>Kind words on opening</span>${seg('cheer', [['on', 'On'], ['off', 'Off']], 'on')}</div></div>
  <div class="setc"><h3>Security</h3><div class="prow"><span>${ph('lock')} App lock <small class="mut">this phone</small></span><div class="lkrow">${lkOn() ? `<span class="pill">On · ${LK.min || 5} min${LK.cred ? ' · fingerprint' : ''}</span><button class="btn ghost sm" data-act="lknow">Lock now</button><button class="btn ghost sm" data-act="lkset">Change PIN</button><button class="btn ghost sm" data-act="lkoff">Turn off</button>` : `<button class="btn ghost sm" data-act="lkset">Set up PIN</button>`}</div></div></div>
  <div class="setc"><h3>Appearance <small class="mut">saved on this phone only</small></h3>
  <div class="sprev"><span class="avatar"><small>Bed</small>3</span><span><b>Baby of Mona · 1420 g</b><small>12:45 · PMA 31+6 · <span dir="rtl">ابن تيسير عصام</span></small></span></div>
  <div class="themes t4">${[['system', 'squares-four', 'Auto'], ['light', 'sun-dim', 'Light'], ['dark', 'moon', 'Dark'], ['shift', 'clock-counter-clockwise', 'Shift']].map(([v, i, l]) => `<button class="thb${P.theme === v ? ' on' : ''}" data-act="pref" data-k="theme" data-v="${v}">${ph(i)}<span>${l}</span></button>`).join('')}</div>
  ${P.theme === 'shift' ? `<p class="hint">Dark from 7 PM to 7 AM, light during the day — switches by itself.</p>` : ''}
  <div class="slab">Colour <small>${esc(acc[2])}</small></div>${dots('accent', ACCENTS, P.accent || 'green', v => `--c:${v[0]}`, v => v[2])}
  <div class="slab">Day background <small>${esc(bg[3])}</small></div>${dots('bg', BGS2, P.bg || 'mint', v => `--c:${v[1]}`, v => v[3])}
  <div class="slab">Night background <small>${esc(nb[4])}</small></div>${dots('nbg', NBGS, P.nbg || 'forest', v => `--c:${v[3]};--e:${v[2]}`, v => v[4])}
  <div class="slab">Font <small>${esc(fnt[3])}</small></div><div class="fchips">${Object.entries(FONTS).map(([k, v]) => `<button class="fchip${(P.font || 'modern') === k ? ' on' : ''}" data-act="pref" data-k="font" data-v="${k}" style="font-family:${esc(v[1] + ',' + v[2])},system-ui">${v[3] === 'Phone default' ? 'Phone' : v[3]}</button>`).join('')}</div>
  <div class="prow"><span>Text size</span>${seg('size', [['small', 'S'], ['normal', 'M'], ['large', 'L']], 'normal')}</div>
  <div class="prow"><span>Spacing</span>${seg('density', [['comfortable', 'Comfy'], ['compact', 'Compact']], 'comfortable')}</div></div>
  </div></section>`;
}
function openName() {
  openSheet('Your name', `<label class="f full"><span>Name shown to the team</span><input name="name" value="${esc(S.myName || '')}" required minlength="2" maxlength="60" autocomplete="name" placeholder="Dr …"></label><p class="hint">It changes everywhere your name shows — header, Team, “Updated by”, To Do and notifications. Entries already written keep the name they were saved with, so the record stays as it was.</p>`, async vals => {
    const name = String(vals.name || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2) throw userErr('Write your name.');
    await updateDoc(doc(fs, 'members/' + S.me), { name });
    try { await updateProfile(auth.currentUser, { displayName: name }); } catch (e) { }
    S.myName = name; S.names[S.me] = name; toast('Name saved'); setTimeout(render, 0);
  });
}
const CH = 900000, MAXV = 15e6, MAXS = 50e6; // database fallback: ~0.9 MB pieces, up to 15 MB; Cloud Storage: up to 50 MB per recording

const pad = n => String(n).padStart(2, '0');
const nowL = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const today = () => nowL().slice(0, 10);
const shiftNow = () => { const h = new Date().getHours(); return h >= 8 && h < 20 ? 'Day' : 'Night'; };
const parseL = s => { if (!s) return null; const d = new Date(s.length === 10 ? s + 'T00:00' : s); return isNaN(d) ? null : d; };
const fD = s => { const d = parseL(s); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}` : ''; };
const fT = s => s && s.length > 10 ? s.slice(11, 16) : '';
const fDT = s => [fD(s), fT(s)].filter(Boolean).join(' ');
const days = (a, b) => { const x = parseL(a), y = parseL(b); return x && y ? Math.round((y - x) / 864e5) : null; };
const ago = ms => { if (!ms) return ''; const m = Math.round((Date.now() - ms) / 6e4); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; if (m < 1440) return Math.round(m / 60) + ' h ago'; const d = new Date(ms); return fD(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`); };
// "5 days 4 hours" (no minutes); under a day: "18 hours"
const dh = hours => { const H = Math.floor(hours), d = Math.floor(H / 24), h = H % 24, pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; return d ? pl(d, 'day') + (h ? ' ' + pl(h, 'hour') : '') : h ? pl(h, 'hour') : 'under 1 hour'; };
const ageH = dob => { const d = parseL(dob); if (!d) return null; const h = (Date.now() - d) / 36e5; return h < 0 ? null : h; };
const dhS = hours => { const H = Math.floor(hours), d = Math.floor(H / 24), h = H % 24; return d ? `${d}d ${h}h` : `${h}h`; };
const ageStr = dob => { const h = ageH(dob); return h == null ? '' : dh(h); };
// time in the NICU from the date of admission (to discharge/archive for archived cases)
const stayH = c => { const a = parseL(c.doa); if (!a) return null; const end = (c.status || 'Active') === 'Active' ? Date.now() : (c.archivedAt || c.upd || Date.now()); const h = (end - a) / 36e5; return h < 0 ? null : h; };
const stayStr = c => { const h = stayH(c); return h == null ? '' : dh(h); };
const pma = (ga, dob) => { const m = /^(\d{2})(?:\s*\+\s*(\d))?/.exec(ga || ''); const d = parseL(dob); if (!m || !d) return ''; const t = (+m[1]) * 7 + (+(m[2] || 0)) + Math.floor((Date.now() - d) / 864e5); return Math.floor(t / 7) + '+' + (t % 7); };
const when = e => e.at || e.date || e.start || '';
const sorted = a => a.slice().sort((x, y) => when(y).localeCompare(when(x)) || (y.ts || 0) - (x.ts || 0));
const E = k => S.entries.filter(e => e.k === k);
const who = (id, fallback) => S.names[id] || fallback || (id && id === S.me ? 'You' : 'Colleague');
const link = id => location.origin + location.pathname + '#' + id;
const waHref = c => 'https://wa.me/?text=' + encodeURIComponent(`${APP_NAME} · Bed ${c.bed || '—'} · ${c.name || ''}\n${link(c.id)}`);
const userErr = m => Object.assign(new Error(m), { user: true });
const clean = o => JSON.parse(JSON.stringify(o));
const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function toast(m, ms = 3000) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, ms); }

/* ---------- top bar + auth views ---------- */
function topBar() {
  const b = brand(), logo = b.logo ? `<img src="${esc(b.logo)}" alt="">` : MARK, onHome = !location.hash || S.view === 'home' && !S.caseId;
  return `<header class="top"><button class="brandb" data-act="home" aria-label="Home">${logo}<span class="unit">${APP_NAME}<small>${esc(unitLabel())}</small></span></button><span class="sp"></span>${onHome ? '' : `<button class="homeb ab" data-act="home" aria-label="Home" title="Home">${atile('home')}</button>`}${S.installEvt ? '<button class="btn ghost" data-act="install">Install app</button>' : ''}${S.isAdmin && S.started ? (() => { const n = S.members.filter(m => !m.approved).length; return `<button class="btn ghost teamb" data-act="team"${n ? ` aria-label="Team, ${n} waiting for approval"` : ''}>${MODE === 'local' ? 'Unit' : 'Team'}${n ? `<span class="nbadge">${n}</span>` : ''}</button>`; })() : ''}${S.u && MODE !== 'local' ? `<button class="link" data-act="${MODE === 'demo' ? 'datamode' : 'signout'}">${MODE === 'demo' ? 'Exit demo' : 'Sign out'}</button>` : ''}</header>${MODE === 'demo' ? '<div class="demob">Demo — sample babies. Nothing you type is saved. <button class="link" data-act="datamode">Start for real</button></div>' : ''}${iosHint()}`;
}
function iosHint() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let dismissed = false; try { dismissed = localStorage.getItem('nicu-ios') === '1'; } catch (e) { }
  return ios && !standalone && !dismissed ? `<div class="banner">To install on iPhone: tap Share, then “Add to Home Screen”.<span class="sp"></span><button class="link" data-act="ioshide">OK</button></div>` : '';
}
function viewAuth() {
  const up = S.authMode === 'up';
  return `<div class="auth"><div class="alogo">${MARK}</div><p class="aname">${APP_NAME}</p><h1>${up ? 'Create account' : 'Sign in'}</h1><p class="mut" style="text-align:center">NICU physicians only. Every new account waits for ${esc(UNIT_NAME)}’s admin to approve it.</p>
  <form id="authForm">${up ? '<label class="f"><span>Full name</span><input name="name" id="aName" required autocomplete="name" placeholder="Dr. …"></label><label class="f"><span>NICU code <small>leave empty for the main unit</small></span><input name="unit" id="aUnit" autocomplete="off" autocapitalize="none" placeholder="e.g. city-nicu"></label>' : ''}
  <label class="f"><span>Email</span><input name="email" id="aEmail" type="email" required autocomplete="email"></label>
  <label class="f"><span>Password</span><input name="pass" id="aPass" type="password" required minlength="6" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
  <button class="btn" type="submit">${up ? 'Create account' : 'Sign in'}</button></form>
  <p style="text-align:center;margin-top:12px"><button class="link" data-act="authmode">${up ? 'I already have an account' : 'New doctor? Create an account'}</button>${up ? '' : '<br><button class="link" data-act="forgot">Forgot password</button>'}</p><p class="mut" style="text-align:center;font-size:13px">${esc(UNIT_NAME)} · <button class="link" data-act="datamode">Not your hospital? Change</button></p></div>`;
}
function viewPending() {
  const verify = S.isAdminEmail && !S.u.emailVerified;
  return `${topBar()}<section class="band"><div class="wrap"><h1>${verify ? 'Verify your email' : 'Waiting for approval'}</h1>
  <p class="mut">${verify ? 'You are the app owner. Open the verification link we emailed you, then tap “I’ve verified”.' : `Signed in as ${esc(S.u.email)}. The app owner needs to approve your account before you can see patients. This page opens by itself once you’re approved.`}</p>
  <div class="vact">${verify ? '<button class="btn" data-act="verified">I’ve verified</button><button class="btn ghost" data-act="resend">Resend link</button>' : ''}</div></div></section>`;
}
const unitLabel = () => (S.brand && S.brand.unitName) || (S.unit === 'main' ? UNIT_NAME : (S.unitName || S.unit));
function viewUnits() {
  const all = [{ id: 'main', name: UNIT_NAME, builtIn: true }, ...S.units.filter(u => u.id !== 'main')];
  return `${topBar()}<section class="band"><div class="wrap"><button class="back" data-act="home">← All cases</button><h1>NICUs</h1>
  <p class="mut">Each NICU is a separate team with its own cases, doctors, ranges and drug list. Doctors join by typing the NICU code when they create their account. Only you, the owner, see this page.</p>
  <div class="sec">${all.map(u => `<article class="rcard"><div class="sh"><div><b>${esc(u.name || u.id)}</b><br><small class="mut">Code: <b>${esc(u.id)}</b>${u.city ? ' · ' + esc(u.city) : ''}</small></div><div class="vact">${u.id === S.unit ? '<span class="pill">Open now</span>' : `<button class="btn ghost" data-act="openunit" data-id="${esc(u.id)}">Open</button>`}</div></div></article>`).join('')}</div>
  <form id="unitForm" class="sec"><h2 class="lbl">Add a NICU</h2><div class="g3" style="margin-top:10px"><label class="f"><span>Name</span><input name="name" required placeholder="NICU · Hospital name"></label><label class="f"><span>City</span><input name="city"></label><label class="f"><span>Code (doctors type this)</span><input name="code" required placeholder="e.g. alnour-nicu" autocapitalize="none"></label></div>
  <p class="hint">Code: 3–24 lowercase letters, numbers or dashes. It can’t be changed later.</p><button class="btn" type="submit">Create NICU</button></form>
  <p class="hint">You approve every doctor in every NICU: open the NICU, then Team. Nobody can see any patient without your approval, and removing access takes effect at once.</p></div></section>`;
}
function viewTeam() {
  const pend = S.members.filter(m => !m.approved), ok = S.members.filter(m => m.approved);
  const li = (m, acts) => `<li><span class="who"><b>${esc(m.name || '—')}</b><br><small class="mut">${esc(m.email || '')}</small></span>${acts}</li>`;
  return `${topBar()}<section class="band team"><div class="wrap"><button class="back" data-act="home">← All cases</button><h1>Team <small class="mut">· ${esc(unitLabel())}</small></h1>${S.isSuper ? '<p class="vact"><button class="btn ghost" data-act="nav" data-h="units">NICUs (units) →</button><button class="btn ghost" data-act="nav" data-h="formset">Forms →</button></p>' : ''}
  <div class="sec">${secHead('Waiting for approval', false, '')}${pend.length ? `<ul>${pend.map(m => li(m, `<button class="btn" data-act="approve" data-id="${esc(m.id)}">Approve…</button><button class="btn danger" data-act="reject" data-id="${esc(m.id)}">Reject</button>`)).join('')}</ul>` : '<p class="empty">No one is waiting.</p>'}</div>
  <div class="sec">${secHead('Approved doctors', false, '')}${ok.length ? `<ul>${ok.map(m => li(m, m.id === S.me ? '<span class="pill">You · owner</span>' : `<button class="pill accb" data-act="access" data-id="${esc(m.id)}" title="Change access">${ph('user-gear')}${ACC_L[m.access || 'editor']}${m.access === 'custom' ? ' · ' + Object.keys(m.pages || {}).length + ' pages' : ''}${m.access === 'consultant' ? ' · ' + esc(m.cons || '?') + (m.allCases ? ' · all cases' : '') : ''}</button><button class="btn ghost" data-act="revoke" data-id="${esc(m.id)}">Remove access</button>`)).join('')}</ul>` : '<p class="empty">No approved doctors yet.</p>'}</div>
  <div class="sec">${secHead('Storage & auto-delete', false, '')}
  <p class="hint">New recordings are saved to <b>${DRIVE_URL ? 'Google Drive (NICU account)' : storage ? 'Firebase Cloud Storage' : 'the database (no Drive or Cloud Storage set up)'}</b>.</p>
  <form id="retForm"><div class="g2"><label class="f"><span>Delete archived cases after (days)</span><input name="archivedDays" id="rA" type="number" min="0" step="1" inputmode="numeric" value="${esc(S.ret.archivedDays || 0)}"></label><label class="f"><span>Delete voice recordings after (days)</span><input name="voiceDays" id="rV" type="number" min="0" step="1" inputmode="numeric" value="${esc(S.ret.voiceDays || 0)}"></label></div>
  <p class="hint">0 means never. If you set a number for archived cases it must be at least 365 days (one year). Active cases are never deleted — only archived ones (discharged, DAMA, transferred, moved, died, other), counted from the day they were archived. Old recordings are removed from all cases. The cleanup runs by itself once a day when you open the app.</p>
  <div class="vact"><button class="btn" type="submit">Save settings</button><button class="btn ghost" type="button" data-act="checkdue">Check what’s due</button></div></form>
  <p class="mut"><small>Last cleanup: ${S.ret.lastRun ? esc(fMs(S.ret.lastRun)) : 'never'}</small></p></div>
  ${S.isSuper ? consSection() + brandSection() + abbrSection() : ''}
  ${S.isSuper ? `<div class="sec">${secHead('Central line day alerts', false, '')}<form id="alertForm"><div class="g3">${[['uvc', 'UVC'], ['cvl', 'CVL'], ['picc', 'PICC']].map(([k, l]) => `<label class="f"><span>${l} — alert from day</span><input name="${k}" type="number" min="0" step="1" inputmode="numeric" value="${esc((S.alerts || {})[k] || 0)}"></label>`).join('')}</div>
  <p class="hint">Day 1 is the insertion day written in the handover. From this day the case shows an alert on its home card and summary. 0 = no alert. For reference, the CDC NICU guideline (2022) advises removing umbilical catheters as soon as they are no longer needed and considering a PICC at or before 7 days of UVC dwell when long-term access is needed. Enter the limits your unit uses.</p><button class="btn" type="submit">Save alerts</button></form></div>
  <div class="sec">${secHead('Backup', false, '')}<p class="hint">One file with every case — sheets, events, handovers, change logs — and the unit settings. Recordings and photos already live in Drive and are not copied into it. ${DRIVE_URL ? 'A copy is saved to the NICU Google Drive automatically once a week, the first time you open the app after 7 days.' : 'Google Drive isn’t set up, so download the file regularly and keep it safe.'}</p>
  <p class="mut"><small>Last backup: ${S.backup.last ? esc(fMs(S.backup.last)) + (S.backup.size ? ` · ${Math.round(S.backup.size / 1024)} KB` : '') : 'never'}</small></p><div class="vact">${DRIVE_URL ? `<button class="btn" data-act="bkdrive">${ph('cloud-arrow-up')}Back up to Drive now</button>` : ''}<button class="btn ghost" data-act="bkdl">${ph('download-simple')}Download backup file</button></div></div>` : ''}</div></section>`;
}

/* ---------- main views ---------- */
function msg(t, b, back) { return `<section class="band"><div class="wrap">${back ? '<button class="back" data-act="home">← All cases</button>' : ''}<h1>${t}</h1><p class="mut">${b}</p></div></section>`; }
const ACU = { Stable: 'ok', Watch: 'watch', Critical: 'cr' };
const acuity = c => c.critOpen ? 'cr' : ACU[c.acuity] || '';
function card(c) {
  const sub = [ageStr(c.dob) && 'Age ' + ageStr(c.dob), stayStr(c) && 'In NICU ' + stayStr(c), pma(c.ga, c.dob) ? 'PMA ' + pma(c.ga, c.dob) : (c.ga ? 'GA ' + c.ga : ''), c.lastWt ? 'Wt ' + c.lastWt + ' g' : (c.bw ? 'BW ' + c.bw + ' g' : '')].filter(Boolean).map(x => x.replace(/ /g, ' ')).join(' · ');
  const ac = acuity(c), acL = c.acuity || '';
  return `<article class="case${c.critOpen ? ' is-crit' : ''}${ac ? ' ac-' + ac : ''}"><button class="case-main" data-act="open" data-id="${esc(c.id)}"><span class="avatar"><small>Bed</small>${esc(c.bed || '—')}</span><span class="cm"><b>${esc(c.name || 'Unnamed')}</b><span class="cchips">${c.mrn ? `<small class="cmrn">MRN ${esc(c.mrn)}</small>` : '<small class="cmrn red">No MRN</small>'}${acL ? `<small class="acchip ${ACU[c.acuity] || ''}">${esc(acL)}</small>` : ''}${lineAlerts(c.lines, c.lineDates).map(x => `<small class="acchip ${x.over ? 'cr' : 'watch'}">${esc(x.x)} day ${x.n}</small>`).join('')}${c.consultant ? `<small class="cchip">${ph('stethoscope')}${esc(c.consultant)}</small>` : ''}</span>${c.critOpen ? `<small class="critb">${ph('warning')}Critical result to acknowledge</small>` : ''}${outcomeTxt(c) ? `<small class="outl st-${esc((ST_SHORT[stOf(c)] || '').toLowerCase())}">${esc(outcomeTxt(c))}</small>` : ''}<small class="csub">${esc(sub)}</small>${c.diagnosis ? `<small class="dx">${esc(c.diagnosis)}</small>` : ''}<small class="mut cupd">Updated ${esc(ago(c.upd))}${c.updBy ? ' · ' + esc(who(c.updBy, c.updByName)) : ''}</small>${deleteOn(c) ? `<small class="err">Deletes automatically ${esc(fMs(deleteOn(c)))}</small>` : ''}</span></button><a class="share" href="${esc(waHref(c))}" target="_blank" rel="noopener" aria-label="Share on WhatsApp">${ph("whatsapp-logo")}</a></article>`;
}
// skeleton placeholders while data loads
const SK = (n = 3) => `<div class="cases" aria-busy="true" aria-label="Loading">${Array.from({ length: n }, () => `<div class="case skc"><span class="sk sk-av"></span><span class="sk-col"><i class="sk" style="width:62%"></i><i class="sk" style="width:38%"></i><i class="sk" style="width:86%"></i><i class="sk" style="width:54%"></i></span></div>`).join('')}</div>`;
const SKCASE = () => `<section class="band"><div class="wrap" aria-busy="true" aria-label="Opening case"><i class="sk" style="width:46%;height:28px"></i><i class="sk" style="width:70%"></i><div class="skgrid">${'<i class="sk"></i>'.repeat(6)}</div><i class="sk" style="height:120px;border-radius:18px"></i><i class="sk" style="height:90px;border-radius:18px"></i></div></section>`;
function viewHome() {
  const arch = S.filter !== 'active', q = S.q.toLowerCase();
  const isAct = c => stOf(c) === 'Active';
  const byBed = (a, b) => String(a.bed || '~').localeCompare(String(b.bed || '~'), undefined, { numeric: true });
  const so = ['bed', 'mrn', 'cons', 'name'].includes(S.sort) ? S.sort : 'bed';
  const cmp = {
    bed: byBed,
    mrn: (a, b) => String(a.mrn || '~').localeCompare(String(b.mrn || '~'), undefined, { numeric: true }) || byBed(a, b),
    cons: (a, b) => String(a.consultant || '~').localeCompare(String(b.consultant || '~'), undefined, { sensitivity: 'base' }) || byBed(a, b),
    name: (a, b) => String(a.name || '~').trim().localeCompare(String(b.name || '~').trim(), ['en', 'ar'], { sensitivity: 'base' }) || byBed(a, b)
  }[so] || byBed;
  const outM = c => (c.outAt || (c.archivedAt ? msL(c.archivedAt) : '')).slice(0, 7);
  const archAll = S.cases.filter(c => !isAct(c)), months = [...new Set(archAll.map(outM).filter(Boolean))].sort().reverse();
  const archOK = c => !arch || ((S.archF === 'all' || stOf(c) === S.archF) && (!S.archM || outM(c) === S.archM));
  const list = S.cases.filter(c => isAct(c) !== arch).filter(archOK).filter(c => !q || [c.name, c.bed, c.mrn, c.consultant, c.diagnosis, c.txTo, c.moveTo].join(' ').toLowerCase().includes(q)).sort(cmp);
  const grouped = () => { let cur = null, out = ''; list.forEach(c => { const g = (c.consultant || '').trim() || 'No consultant'; if (g !== cur) { out += `${cur === null ? '' : '</div>'}<h3 class="grp">${esc(g)}</h3><div class="cases">`; cur = g; } out += card(c); }); return out + (cur === null ? '' : '</div>'); };
  const n = S.cases.filter(isAct).length, pend = S.isAdmin ? S.members.filter(m => !m.approved).length : 0;
  const body = S.loading ? SK(3) : S.err ? `<p class="err">${esc(S.err)}</p>` : list.length ? (so === 'cons' ? grouped() : `<div class="cases">${list.map(card).join('')}</div>`) : `<p class="empty">${arch ? 'No archived cases.' : q ? 'No case matches that search.' : 'No cases yet. Tap New case to open the first flow sheet.'}</p>`;
  const hr = new Date().getHours(), hi = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const crit = S.cases.filter(c => isAct(c) && c.critOpen).length, archN = S.cases.length - n;
  return `${topBar()}${pend ? `<div class="banner">${pend} doctor${pend > 1 ? 's are' : ' is'} waiting for approval.<span class="sp"></span><button class="link" data-act="team">Review</button></div>` : ''}<section class="band hero"><div class="wrap"><div class="ht"><div><p class="hello">${hi}, ${esc(S.myName || '')}</p><h1>${n} ${n === 1 ? 'baby' : 'babies'} <span class="h1s">in the unit</span></h1>${cheerLine()}
  ${crit ? `<p class="critsum">${ph('warning')} ${crit} critical result${crit > 1 ? 's' : ''} to acknowledge</p>` : ''}</div>${FEET}</div>
  ${pushBanner()}${S.loading ? '' : todoBtn()}
  <div class="hrow"><label class="search">${ph('magnifying-glass-b')}<input id="q" type="search" placeholder="Search name, bed, MRN" value="${esc(S.q)}" autocomplete="off" aria-label="Search"></label>${S.loading ? '' : `<button class="btn newcase" data-act="newcase">${ph('plus-b')}<span>New case</span></button>`}</div>
  <div class="hrow"><div class="seg"><button data-act="filter" data-f="active" class="${arch ? '' : 'on'}">Active <b>${n}</b></button><button data-act="filter" data-f="arch" class="${arch ? 'on' : ''}">Archived <b>${archN}</b></button></div><label class="sortby" title="Sort patients">${ph('sort')}<select id="sortBy" aria-label="Sort patients by">${[['bed', 'Bed number'], ['name', 'Name A–Z'], ['mrn', 'MRN'], ['cons', 'Consultant']].map(([k, l]) => `<option value="${k}"${so === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
  ${arch && archAll.length ? `<div class="archf"><div class="chips">${['all', ...STATUSES.slice(1)].map(s => { const n2 = s === 'all' ? archAll.filter(c => !S.archM || outM(c) === S.archM).length : archAll.filter(c => stOf(c) === s && (!S.archM || outM(c) === S.archM)).length; return `<button data-act="archf" data-v="${esc(s)}" class="chip${S.archF === s ? ' on' : ''}">${s === 'all' ? 'All' : ST_SHORT[s]} <b>${n2}</b></button>`; }).join('')}</div><label class="sortby mon">${ph('clock-counter-clockwise')}<select id="archM" aria-label="Month"><option value="">All months</option>${months.map(m => `<option value="${m}"${S.archM === m ? ' selected' : ''}>${new Date(m + '-01T12:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</option>`).join('')}</select></label></div>` : ''}
  ${body}
  <nav class="tools"><button class="link" data-act="tools">Scores & calculators</button><button class="link" data-act="nav" data-h="drugs">Drug list</button><button class="link" data-act="nav" data-h="ranges">Lab ranges</button><button class="link" data-act="nav" data-h="display">Settings</button></nav></div></section>`;
}
function tbl(rows, cols) { return `<div class="scroll"><table class="tb"><thead><tr>${cols.map(c => `<th${c[2] ? ' class="n"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(e => `<tr data-act="edit" data-id="${esc(e.id)}">${cols.map((c, ci) => `<td${c[2] ? ' class="n"' : ''}>${c[3] ? (c[1](e) ?? '') : esc(c[1](e) ?? '')}${ci === 0 ? cfLine(e, e.k) : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
const attBtn = e => (e.att || []).length ? `<button class="attb" data-act="viewatt" data-id="${esc(e.id)}">${e.att.length} ${e.att.length === 1 ? 'file' : 'files'}</button>` : '';
function secHead(title, w, btn) { const k = SECT[String(title).replace(/<[^>]+>/g, '').trim()]; return `<div class="sh"><h2 class="lbl${k ? ' lt' : ''}">${k ? tile(k, 'sm') : ''}${title}</h2>${w ? btn : ''}</div>`; }
function T(k, title, cols, emptyMsg, label) { const rows = sorted(E(k)); return `<div class="sec">${secHead(title, true, `<button class="add" data-act="add" data-k="${k}">+ ${label}</button>`)}${rows.length ? tbl(rows, cols) : `<p class="empty">${emptyMsg}</p>`}</div>`; }
function tabHistory(c) {
  const ev = sorted(E('event')).reverse(), t = lastHoAt();   // oldest first, newest at the bottom
  const legend = `<p class="siglg">${SIGS.map(([l, k]) => `<span class="sg ${k}">${l}</span>`).join('')}</p>`;
  return `<div class="sec">${secHead('History', true, '<button class="add" data-act="edithist">Edit history</button>')}<div class="ruled">${c.history ? esc(c.history) : '<span class="mut">No history written yet.</span>'}</div></div>
  <div class="sec">${secHead('Events', true, '<button class="add" data-act="audit">Change log</button> <button class="add" data-act="add" data-k="event">+ Add event</button>')}${ev.length ? `${legend}<ol class="log">${ev.map(e => `<li class="ev ${sigCls(e)}" data-act="edit" data-id="${esc(e.id)}"><time><b>${fD(e.at)}</b><small class="mut">${fT(e.at)}</small></time><div><p>${e.sig && e.sig !== 'Routine' ? `<span class="sg ${sigCls(e)}">${esc(e.sig)}</span> ` : ''}${t && (e.at || '') > t ? '<span class="newb">New since handover</span> ' : ''}${esc(e.text)}</p>${cfLine(e, 'event')}<small class="mut">${esc(who(e.by, e.byName))}</small></div></li>`).join('')}</ol>` : '<p class="empty">No events yet.</p>'}</div>`;
}
function tabLabs(c) {
  const cols = E('lab').sort((a, b) => (a.at || '').localeCompare(b.at || ''));
  const xn = [...new Set(cols.flatMap(e => (e.x || []).map(x => x.n)))];
  const rows = [...LABS.map(([k, l]) => [l, e => (e.v || {})[k], k]), ...xn.map(n => [n, e => ((e.x || []).find(x => x.n === n) || {}).v])];
  const vis = S.showEmpty ? rows.filter(r => !r[2] || !labHidden(r[2]) || cols.some(e => r[1](e))) : rows.filter(r => cols.some(e => r[1](e)));
  return `<div class="sec">${secHead('Lab sheet', true, '<button class="add" data-act="add" data-k="lab">+ Add results</button>')}
  <p class="bgp">Mother blood group <b>${esc(c.motherBg || '—')}</b> · Baby blood group <b>${esc(c.babyBg || '—')}</b></p>
  ${cols.length ? `<div class="labscroll scroll"><table class="tb grid"><thead><tr><th class="stick">Type / date</th>${cols.map(e => `<th class="n"><button class="colh" data-act="edit" data-id="${esc(e.id)}">${fD(e.at)}<small>${fT(e.at)}</small>${byLine(e)}</button>${attBtn(e)}</th>`).join('')}</tr></thead><tbody>${vis.map(r => `<tr><th class="stick">${esc(r[0])}</th>${cols.map(e => `<td class="n">${r[2] ? fv(r[2], r[1](e)) : esc(r[1](e) ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="link" data-act="empty">${S.showEmpty ? 'Hide empty rows' : 'Show all rows'}</button>` : '<p class="empty">No lab results yet. Each set you add becomes a dated column, like the paper sheet.</p>'}</div>`;
}
// Labs tab: lab sheet, then blood gases, cultures and blood products
function tabLabExtras() {
  return T('gas', 'Blood gases', [['Date & time', e => `${esc(fDT(e.at))}${byLine(e)}`, 0, 1], ['pH', e => fv('ph', e.ph), 1, 1], ['CO₂', e => fv('pco2', e.pco2), 1, 1], ['HCO₃', e => fv('hco3', e.hco3), 1, 1], ['BE', e => fv('be', e.be), 1, 1], ['Action', e => e.action]], 'No gases recorded yet.', 'Add gas')
    + `<div class="two">${T('cul', 'Cultures', [['Type', e => e.type], ['Date', e => fD(e.date)], ['Results', e => e.result]], 'No cultures.', 'Add')}${T('bp', 'Blood products', [['Product', e => e.product], ['Date', e => fD(e.date)], ['Volume / dose', e => e.dose]], 'None given.', 'Add')}</div>`;
}
// Rx & Ventilation tab: antibiotics and respiratory support
function tabRx() {
  return `${careAlerts(S.caseDoc)}<div class="two">${T('abx', 'Antibiotics', [['Drug', e => e.drug], ['Started · day · review', abxCell, 0, 1]], 'No antibiotics.', 'Add')}${T('resp', 'Ventilation & respiratory support', [['O₂ support', e => e.mode + (e.note ? ' — ' + e.note : '')], ['Started', e => fDT(e.start)], ['Stopped', e => fDT(e.stop) || 'Ongoing']], 'None recorded.', 'Add')}</div><p class="mut src"><small>Antibiotic review: NICE NG195 / QS75 — reassess IV antibiotics at 36 h for early-onset (started in the first 72 h of life) and at 48 h for late-onset infection; consider stopping if the blood culture is negative, the initial suspicion was not strong, the baby is well and CRP is reassuring. Day 1 = the start date.</small></p>`;
}
function tabImaging() { return IMG.map(t => { const rows = sorted(E('img').filter(e => (e.type || 'Others') === t)); return `<div class="sec">${secHead(t, true, `<button class="add" data-act="add" data-k="img" data-p="${esc(t)}">+ Add</button>`)}${rows.length ? tbl(rows, [['Date / time', e => `${esc(fDT(e.at))}${e.perf ? `<small class="byn">${esc(e.perf)}</small>` : ''}`, 0, 1], ['Findings', e => (t === 'Others' && e.other ? e.other + ': ' : '') + (e.findings || '')], ['Files', attBtn, 0, 1]]) : '<p class="empty">None recorded.</p>'}</div>`; }).join(''); }
// events after the most recent handover are "new" — they go into the next handover automatically
function lastHoAt() { const h = hoList()[0]; if (!h) return ''; return `${h.date}T${/^\d\d:\d\d$/.test(h.time || '') ? h.time : (h.shift === 'Night' ? '20:00' : '08:00')}`; }
function newEvents() { const t = lastHoAt(); return sorted(E('event')).reverse().filter(e => !t || (e.at || '') > t); }
function hoList() { return E('ho').sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.ts || 0) - (a.ts || 0)); }
function tabHandover() {
  const hs = hoList(), vs = E('voice');
  const vc = d => { const n = vs.filter(v => (v.at || '').slice(0, 10) === d).length; return n ? `<small class="mut">${n} voice ${n === 1 ? 'record' : 'records'} that day</small>` : ''; };
  return `<div class="sec">${secHead('Physician handover', true, '<button class="btn" data-act="newho">+ New handover</button>')}${hs.length ? `<div class="hos">${hs.map(h => `<button class="ho" data-act="edit" data-id="${esc(h.id)}"><span><b>${fD(h.date)}</b> · ${esc(h.shift || '')} shift${h.time ? ' · ' + esc(h.time) : ''}</span><span>${esc(h.from || who(h.by, h.byName))}${h.to ? ' → ' + esc(h.to) : ''}</span><span class="mut clip">${esc([h.wt ? 'Wt ' + h.wt + ' g' + (h.change ? ' (' + h.change + ')' : '') : '', h.o2, h.events].filter(Boolean).join(' · '))}</span>${vc(h.date)}</button>`).join('')}</div>` : '<p class="empty">No handovers yet. The first sheet starts blank; each new one carries the last sheet forward for you to review.</p>'}</div>`;
}
function player(e) {
  const cur = PL.id === e.id, playing = cur && !PL.au.paused;
  return `<div class="vplay"><button class="btn ${playing ? '' : 'ghost'} vpb" data-act="vplay" data-id="${esc(e.id)}"${S.busy[e.id] ? ' disabled' : ''}>${S.busy[e.id] ? 'Loading…' : playing ? '❚❚ Pause' : cur ? '▶ Resume' : '▶ Play'}</button>${e.size ? `<small class="mut">${((e.size || 0) / 1048576).toFixed(1)} MB</small>` : ''}${playing ? '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}</div>`;
}
/* ---------- voice player: one bar at the bottom that keeps playing while you browse ---------- */
const SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75];
const PL = { au: new Audio(), id: null, label: '', caseId: null, rate: +(localStorage.getItem('nicu-rate') || 1) || 1, ctx: null, an: null, raf: 0 };
PL.au.preload = 'auto';
async function playVoice(id) {
  if (PL.id === id) { PL.au.paused ? PL.au.play().catch(() => { }) : PL.au.pause(); return; }
  const e = S.entries.find(x => x.id === id); if (!e) return;
  if (!S.audio[id]) { await loadAudio(id); if (!S.audio[id]) return; }
  PL.id = id; PL.caseId = S.caseId; PL.label = `${S.caseDoc ? S.caseDoc.name || 'Case' : 'Case'} · ${fD(e.at)} ${fT(e.at)}${e.shift ? ' · ' + e.shift : ''}`;
  PL.au.src = S.audio[id]; PL.au.playbackRate = PL.rate; try { PL.au.preservesPitch = true; } catch (x) { }
  waveInit();
  PL.au.play().catch(() => toast('Tap ▶ again to start playing.'));
  playerBar();
}
function waveInit() {
  if (PL.ctx || !(window.AudioContext || window.webkitAudioContext)) return;
  try { PL.ctx = new (window.AudioContext || window.webkitAudioContext)(); const src = PL.ctx.createMediaElementSource(PL.au); PL.an = PL.ctx.createAnalyser(); PL.an.fftSize = 64; src.connect(PL.an); PL.an.connect(PL.ctx.destination); }
  catch (x) { PL.ctx = null; PL.an = null; }
}
function waveLoop() {
  cancelAnimationFrame(PL.raf);
  const cv = document.getElementById('plWave'); if (!cv) return;
  const g = cv.getContext('2d'), W = cv.width = cv.clientWidth * 2, H = cv.height = cv.clientHeight * 2, n = 28, data = PL.an ? new Uint8Array(PL.an.frequencyBinCount) : null;
  const col = getComputedStyle(document.body).getPropertyValue('--acc').trim() || '#2f7d5b';
  const draw = t => {
    g.clearRect(0, 0, W, H); if (PL.an && !PL.au.paused) PL.an.getByteFrequencyData(data);
    const bw = W / n;
    for (let i = 0; i < n; i++) {
      let v = PL.au.paused ? 0.12 : data ? data[Math.floor(i * data.length / n)] / 255 : 0.35 + 0.3 * Math.sin(t / 180 + i * 0.7);
      v = Math.max(0.08, Math.min(1, v)); const h = v * H * 0.9;
      g.fillStyle = col; g.globalAlpha = (i / n) <= (PL.au.currentTime / (PL.au.duration || 1)) ? 1 : 0.35;
      g.fillRect(i * bw + bw * 0.2, (H - h) / 2, bw * 0.6, h);
    }
    if (!PL.au.paused) PL.raf = requestAnimationFrame(draw);
  };
  PL.raf = requestAnimationFrame(draw);
}
function playerBar() {
  let el = document.getElementById('plBar');
  if (!PL.id) { if (el) el.remove(); document.body.classList.remove('playing'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'plBar'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Voice player'); document.body.appendChild(el); document.body.classList.add('playing'); }
  const d = PL.au.duration || 0, t = PL.au.currentTime || 0;
  el.innerHTML = `<div class="plt"><button class="pll" data-pl="go" title="Open the voice tab">${esc(PL.label)}</button><button class="plx" data-pl="close" aria-label="Close player">${ph("x-b")}</button></div>
  <div class="plm"><button data-pl="back" aria-label="Back 10 seconds">${ph("arrow-counter-clockwise-b")}<small>10</small></button><button class="plp" data-pl="toggle" aria-label="${PL.au.paused ? 'Play' : 'Pause'}">${ph(PL.au.paused ? "play-f" : "pause-f")}</button><button data-pl="fwd" aria-label="Forward 10 seconds"><small>10</small>${ph("arrow-clockwise-b")}</button>
  <div class="plw"><canvas id="plWave"></canvas><input type="range" id="plSeek" min="0" max="${Math.max(1, d).toFixed(1)}" step="0.1" value="${t.toFixed(1)}" aria-label="Position"></div>
  <span class="pltime" id="plTime">${mmss(Math.floor(t))} / ${d ? mmss(Math.floor(d)) : '--:--'}</span><button class="plr" data-pl="rate" aria-label="Playback speed">${PL.rate}×</button></div>`;
  waveLoop();
}
['play', 'pause', 'ended', 'loadedmetadata'].forEach(ev => PL.au.addEventListener(ev, () => { if (ev === 'play' && PL.ctx && PL.ctx.state === 'suspended') PL.ctx.resume(); playerBar(); if (document.getElementById('app') && S.tab === 'voice') render(); }));
PL.au.addEventListener('timeupdate', () => { const s1 = document.getElementById('plSeek'), tm = document.getElementById('plTime'); if (s1 && !PL.seeking) s1.value = PL.au.currentTime.toFixed(1); if (tm) tm.textContent = `${mmss(Math.floor(PL.au.currentTime))} / ${PL.au.duration ? mmss(Math.floor(PL.au.duration)) : '--:--'}`; });
document.addEventListener('click', e => {
  const b = e.target.closest('#plBar [data-pl]'); if (!b) return; const a = b.dataset.pl;
  if (a === 'toggle') PL.au.paused ? PL.au.play().catch(() => { }) : PL.au.pause();
  else if (a === 'back') PL.au.currentTime = Math.max(0, PL.au.currentTime - 10);
  else if (a === 'fwd') PL.au.currentTime = Math.min(PL.au.duration || 0, PL.au.currentTime + 10);
  else if (a === 'rate') { PL.rate = SPEEDS[(SPEEDS.indexOf(PL.rate) + 1) % SPEEDS.length]; PL.au.playbackRate = PL.rate; try { localStorage.setItem('nicu-rate', PL.rate); } catch (x) { } b.textContent = PL.rate + '×'; }
  else if (a === 'close') { PL.au.pause(); PL.id = null; playerBar(); if (S.tab === 'voice') render(); }
  else if (a === 'go' && PL.caseId) { S.tab = 'voice'; if (S.caseId !== PL.caseId) location.hash = PL.caseId; else render(); }
});
document.addEventListener('input', e => { if (e.target.id === 'plSeek') { PL.seeking = true; PL.au.currentTime = +e.target.value; } });
document.addEventListener('change', e => { if (e.target.id === 'plSeek') PL.seeking = false; });
function tabVoice() {
  const vs = sorted(E('voice')); const g = {}; vs.forEach(v => { const d = (v.at || '').slice(0, 10); (g[d] = g[d] || []).push(v); });
  return `<div class="sec">${secHead('Voice handovers', false, '')}<div class="vact"><button class="btn recgo" data-act="rec"${rec ? ' disabled' : ''}><span class="rdot" aria-hidden="true"></span>${rec ? 'Recording…' : 'Record handover'}</button><button class="btn ghost" data-act="upl">Upload audio file</button></div><p class="hint">Recording runs in a red bar at the top, so you can keep reading the case while you talk. Keep the app open on screen; locking the phone or switching apps can pause the microphone. Upload also takes a WhatsApp voice note or a file from your phone’s recorder.</p>
  ${vs.length ? Object.keys(g).map(d => `<h3 class="vday">${fD(d)}</h3>${g[d].map(e => `<div class="vrow"><div class="vh"><b>${fT(e.at)}</b><span>${esc(e.shift || '')} shift</span><span class="mut">· ${esc(who(e.by, e.byName))}</span><button class="link" data-act="edit" data-id="${esc(e.id)}">Edit</button></div>${e.note ? `<p>${esc(e.note)}</p>` : ''}${player(e)}</div>`).join('')}`).join('') : '<p class="empty">No voice handovers yet.</p>'}</div>`;
}
function viewCase() {
  if (!S.caseLoaded) return `${topBar()}${SKCASE()}`;
  const c = S.caseDoc; if (!c) return topBar() + msg('Case not found', 'It may have been deleted, or the link is incomplete.', true);
  const chips = [['Dx', c.diagnosis], ['Consultant', c.consultant], ['Age', ageStr(c.dob)], ['In NICU', stayStr(c)], ['PMA', pma(c.ga, c.dob)], ['B.Wt', c.bw ? c.bw + ' g' : ''], ['GA', c.ga], ['DOB', fDT(c.dob)], ['DOA', fDT(c.doa)], ['Sex', c.sex], ['MRN', c.mrn], ['Outcome', outcomeTxt(c)]].filter(x => x[1]);
  const cnt = { history: E('event').length, handover: E('ho').length, rounds: openRecs().length, labs: E('lab').length + E('gas').length + E('cul').length + E('bp').length, rx: E('abx').filter(e => !e.stop).length + E('resp').filter(e => !e.stop).length, imaging: E('img').length, voice: E('voice').length };
  const tabs = TABS;
  // red badges = things that need attention, not totals
  const att = { summary: lineAlerts(...caseLines(c)).length, history: newEvents().length, handover: E('ho').filter(h => h.date === today()).length, rounds: openRecs().length, labs: openCrits().length, rx: E('abx').filter(abxDue).length };
  const body = { summary: () => tabSummary(c), history: () => tabHistory(c), handover: tabHandover, rounds: tabRounds, labs: () => tabLabs(c) + tabLabExtras(), bili: () => tabBili(c), rx: tabRx, gases: () => tabLabs(c) + tabLabExtras(), imaging: tabImaging, voice: tabVoice }[S.tab] || (() => tabSummary(c));
  const wl = wtList(), ah = ageH(c.dob), sh = stayH(c), cw = (wl[0] && wl[0].w) || numOf(c.lastWt), bw = numOf(c.bw);
  const wtHtml = cw ? `${esc(cw)} g${wtDeltaHtml(wtDelta(cw, wl[0] && wl[0].w === cw ? wl[1] : wl[0]))}` : '';
  const sexS = /^f/i.test(c.sex || '') ? 'Female' : /^m/i.test(c.sex || '') ? 'Male' : (c.sex || '');
  const quick = [sexS, c.ga && 'GA ' + c.ga, pma(c.ga, c.dob) && 'PMA ' + pma(c.ga, c.dob), ah != null && dhS(ah), cw && cw + ' g'].filter(Boolean).join(' · ');
  const cell = (l, v, cls = '', raw) => v ? `<div class="hc${cls}"><small>${l}</small><b>${raw ? v : esc(v)}</b></div>` : '';
  const dt = v => v ? fD(v) + ' · ' + fT(v) : '';
  const grid = `<div class="hgrid">${cell('Sex', sexS)}${cell('GA', c.ga ? (/^\d+$/.test(c.ga) ? c.ga + ' wk' : c.ga) : '')}${cell('PMA', pma(c.ga, c.dob))}${cell('Age', ah != null ? dhS(ah) : '')}${cell('In NICU', sh != null ? dhS(sh) : '')}${cw ? cell(`Wt${bw ? ' · BW ' + esc(bw) : ''}`, wtHtml, '', 1) : cell('Birth wt', bw ? bw + ' g' : '')}${cell('DOB', dt(c.dob), ' half')}${cell('DOA', dt(c.doa), ' half')}${cell('Outcome', outcomeTxt(c), ' wide')}${c.acuity ? cell('Condition', `<span class="acchip ${ACU[c.acuity]}">${esc(c.acuity)}</span>`, '', 1) : ''}${cell('Diagnosis', c.diagnosis, ' wide')}${cell('Consultant', c.consultant, ' wide')}${cfPairs(c, 'case').map(([l, x]) => cell(esc(l), x)).join('')}</div>`;
  const I = { mic: ph('microphone'), wa: ph('whatsapp-logo'), link: ph('link'), edit: ph('pencil-simple'), rep: ph('file-text') };
  const open = S.hdrOpen;
  return `${topBar()}<section class="band phead"><div class="wrap">
  <div class="ptop"><button class="back" data-act="home" aria-label="All cases">${ph("arrow-left-b")}</button><span class="bed${acuity(c) ? ' ac-' + acuity(c) : ''}"${c.acuity ? ` title="${esc(c.acuity)}"` : ''}>Bed ${esc(c.bed || '—')}</span>
  <div class="pname"><h1>${esc(c.name || 'Unnamed')}</h1>${c.mrn ? `<span class="mrnp">MRN ${esc(c.mrn)}</span>` : '<button class="mrnp no" data-act="editcase">No MRN — add</button>'}</div>
  <button class="hdtog" data-act="hdr" aria-expanded="${open}" aria-label="${open ? 'Hide details' : 'Show details'}">${ph(open ? "caret-up-b" : "caret-down-b")}</button></div>
  ${open ? grid : `<button class="hquick" data-act="hdr">${esc(quick || 'Details')}${c.diagnosis ? ` <span class="hdx">· ${esc(c.diagnosis)}</span>` : ''}</button>`}
  ${deleteOn(c) ? `<p class="notice">Archived. This case and everything in it will be deleted automatically on ${esc(fMs(deleteOn(c)))}. Set the status back to Active to keep it.</p>` : ''}
  <div class="pact2 tiles"><button class="ab icrec${rec ? ' on' : ''}" data-act="rec"${rec ? ' disabled' : ''} title="Record handover" aria-label="Record handover">${atile('rec')}</button><a class="ab" href="${esc(waHref(c))}" target="_blank" rel="noopener" title="Share on WhatsApp" aria-label="Share on WhatsApp">${atile('wa')}</a><button class="ab" data-act="copylink" title="Copy link" aria-label="Copy link">${atile('link')}</button><button class="ab" data-act="editcase" title="Edit details" aria-label="Edit details">${atile('edit')}</button><button class="ab" data-act="forms" title="Print paper forms" aria-label="Print paper forms">${atile('print')}</button><button class="repb" data-act="report" title="Medical report">${atile('rep', 'sm')}Report</button></div>
  ${S.tab !== 'summary' ? critBanner() : ''}</div></section>
  <div class="tabhead"><nav class="htabs" id="htabs" aria-label="Sheets">${tabs.filter(x => canSee(x[0])).map(([k, l]) => `<button data-act="tab" data-t="${k}" class="ht${S.tab === k ? ' on' : ''}"${S.tab === k ? ' aria-current="page"' : ''}${att[k] ? ` aria-label="${esc(l)}, ${att[k]} need attention"` : ''}>${tile(k)}<span>${esc(SHORT[k] || l)}</span><i class="hdot"></i>${att[k] ? `<b class="hb">${att[k]}</b>` : ''}</button>`).join('')}</nav></div>
  <section class="band${S.swipe ? ' ' + S.swipe : ''}" id="tabBody"><div class="wrap">${body()}</div></section>
  <div id="fabMenu" hidden></div><button id="fab" data-act="fab" aria-label="Add to ${esc((TABS.find(t => t[0] === S.tab) || TABS[0])[1])}" aria-haspopup="true">${ph("plus-b")}</button>`;
}



/* ---------- problem list (stored on the case) ---------- */
const PSTAT = [['Active', 'pa'], ['Monitoring', 'pm'], ['Improving', 'pi'], ['Resolved', 'pr']];
const probs = c => (c.problems || []).slice();
const probsActive = c => probs(c).filter(p => p.status !== 'Resolved');
function probCard(c) {
  const ps = probs(c), act = ps.filter(p => p.status !== 'Resolved'), res = ps.filter(p => p.status === 'Resolved');
  const n = k => ps.filter(p => (p.status || 'Active') === k).length;
  const counts = [['Active', 'active'], ['Monitoring', 'monitoring'], ['Improving', 'improving'], ['Resolved', 'resolved']].map(([k, l]) => n(k) ? `${n(k)} ${l}` : '').filter(Boolean).join(' · ');
  const cls = p => (PSTAT.find(x => x[0] === (p.status || 'Active')) || PSTAT[0])[1];
  const row = p => `<li class="prob ${cls(p)}"><button class="ptx" data-act="probedit" data-id="${esc(p.id)}"><b>${esc(p.p)}</b><small>${p.since ? 'since ' + esc(fD(p.since).slice(0, 5)) : ''}${p.status === 'Resolved' && p.resolved ? ' · resolved ' + esc(fD(p.resolved).slice(0, 5)) : ''}${p.note ? ' · ' + esc(p.note) : ''}</small></button>
    <button class="ppill" data-act="probtog" data-id="${esc(p.id)}" title="Tap to change status" aria-label="${esc(p.p)}: ${esc(p.status || 'Active')}. Tap to change">${esc(p.status || 'Active')}</button></li>`;
  return `<section class="scard probc"><div class="sh"><h3>Problem list</h3><span class="pcount mut">${counts}</span><button class="link" data-act="probadd">+ Add</button></div>
  ${ps.length ? `<ul class="plist">${act.map(row).join('')}</ul>${res.length ? `<details class="pres"><summary>${res.length} resolved</summary><ul class="plist">${res.map(row).join('')}</ul></details>` : ''}` : '<p class="empty">No problems listed. Add RDS, sepsis, jaundice…</p>'}</section>`;
}
function saveProbs(list) { audit(S.caseId, 'edit', 'problems', '', audDiff({ problems: probTxt(S.caseDoc.problems) }, { problems: probTxt(list) }), 'Problem list'); S.caseDoc.problems = list; render(); return commit(DB.doc(U('cases/') + S.caseId).update({ problems: list, ...stamp() })).catch(() => toast('Couldn’t save the problem list.')); }
function openProb(id) {
  const p = probs(S.caseDoc).find(x => x.id === id) || { status: 'Active', since: today() };
  openSheet(id ? 'Edit problem' : 'Add problem', `<div class="g2"><label class="f full"><span>Problem</span><input name="p" value="${esc(p.p)}" placeholder="e.g. RDS, suspected sepsis, hyperbilirubinemia" list="plist"></label>
  <datalist id="plist">${['RDS', 'TTN', 'Apnea of prematurity', 'Suspected sepsis', 'Proven sepsis', 'Hyperbilirubinemia', 'Hypoglycemia', 'Feeding intolerance', 'NEC', 'PDA', 'IVH', 'HIE', 'BPD', 'Anemia of prematurity', 'Thrombocytopenia', 'Electrolyte imbalance', 'ROP screening', 'Congenital anomaly'].map(x => `<option value="${x}">`).join('')}</datalist>
  <label class="f"><span>Status</span><select name="status">${PSTAT.map(([x]) => `<option${x === p.status ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
  <label class="f"><span>Since</span><input type="date" name="since" value="${esc(p.since || '')}"></label>
  <label class="f full"><span>Note <small class="mut">optional</small></span><input name="note" value="${esc(p.note)}" placeholder="plan, current treatment…"></label></div>`,
    async vals => {
      if (!String(vals.p || '').trim()) throw userErr('Write the problem.');
      const list = probs(S.caseDoc), item = { id: id || newId(), p: vals.p.trim(), status: vals.status, since: vals.since || '', note: vals.note || '', resolved: vals.status === 'Resolved' ? (p.resolved || today()) : '' };
      const i = list.findIndex(x => x.id === item.id); if (i >= 0) list[i] = item; else list.push(item);
      await saveProbs(list);
    }, id ? { del: async () => saveProbs(probs(S.caseDoc).filter(x => x.id !== id)) } : {});
}


/* ---------- floating + : adds to the sheet you are on ---------- */
const FAB = {
  summary: [['add', 'task', 'Task'], ['probadd', '', 'Problem'], ['add', 'event', 'Event'], ['newho', '', 'Handover']],
  history: [['add', 'event', 'Event']],
  handover: [['newho', '', 'Handover']],
  rounds: [['add', 'round', 'Consultant round']],
  labs: [['add', 'lab', 'Lab results'], ['add', 'gas', 'Blood gas'], ['add', 'cul', 'Culture'], ['add', 'bp', 'Blood product']],
  bili: [['add', 'lab', 'TSB / lab results']],
  rx: [['add', 'abx', 'Antibiotic'], ['add', 'resp', 'Ventilation / O₂ support'], ['dosecalc', '', 'Dose calculator']],
  imaging: IMG.map(t => ['add', 'img', t]),
  voice: [['rec', '', 'Record handover'], ['upl', '', 'Upload audio file']]
};
function fabItems() {
  if (!canEditTab(S.tab)) return [];
  const base = (FAB[S.tab] || FAB.summary).slice();
  if (!base.some(x => x[1] === 'event')) base.push(['add', 'event', 'Event']);
  if (!base.some(x => x[1] === 'img')) base.push(['add', 'img', 'Image', 'Others']);
  const ok = ([a, k]) => a === 'dosecalc' || (a === 'add' ? canKind(k) : a === 'newho' ? canKind('ho') : a === 'probadd' ? canCase() : a === 'rec' || a === 'upl' ? canKind('voice') : true);
  return base.filter(ok);
}
function fabOpen() {
  fx('tick');
  const opts = fabItems(), m = document.getElementById('fabMenu'); if (!m || !opts.length) return;
  if (opts.length === 1) { const [a, k] = opts[0]; /* single choice: open it straight away */ const b = document.createElement('button'); b.dataset.act = a; if (k) b.dataset.k = k; b.hidden = true; app.appendChild(b); b.click(); b.remove(); return; }
  m.innerHTML = `<div class="fabbk" data-act="fabx"></div><div class="fabl" role="menu">${opts.map(([a, k, l, p2]) => `<button role="menuitem" data-act="${a}"${k ? ` data-k="${k}"` : ''}${a === 'add' && k === 'img' ? ` data-p="${esc(p2 || l)}"` : ''}>${tile(a === 'newho' ? 'handover' : a === 'probadd' ? 'summary' : a === 'rec' || a === 'upl' ? 'voice' : a === 'dosecalc' ? 'rx' : KIND_TAB[k] || S.tab, 'sm')}<span>${esc(l)}</span></button>`).join('')}</div>`;
  m.hidden = false; document.getElementById('fab').classList.add('on');
}
function fabClose() { const m = document.getElementById('fabMenu'); if (m) { m.hidden = true; m.innerHTML = ''; } const f = document.getElementById('fab'); if (f) f.classList.remove('on'); }
app.addEventListener('click', e => { const b = e.target.closest('#fabMenu .fabl button'); if (b) setTimeout(fabClose, 0); }, true);

/* ---------- hide the top bar while scrolling down, show it when scrolling up ---------- */
(() => {
  let y0 = window.scrollY, acc = 0;
  window.addEventListener('scroll', () => {
    const y = window.scrollY, d = y - y0; y0 = y;
    if (y < 80) { document.body.classList.remove('tophide'); acc = 0; return; }
    acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;
    if (acc > 24) document.body.classList.add('tophide'); else if (acc < -24) document.body.classList.remove('tophide');
  }, { passive: true });
})();

/* ---------- soft sounds + haptics (Display settings → Sounds & vibration) ---------- */
const FX = { ctx: null };
function fx(kind) {
  if (P.sound === 'off') return;
  try { if (navigator.vibrate) navigator.vibrate(kind === 'page' ? 8 : 5); } catch (x) { }
  try {
    const C = FX.ctx || (FX.ctx = new (window.AudioContext || window.webkitAudioContext)()); if (C.state === 'suspended') C.resume();
    const t = C.currentTime, g = C.createGain(); g.connect(C.destination);
    if (kind === 'page') {                // soft "whoosh": filtered noise that sweeps up
      const n = C.createBuffer(1, C.sampleRate * 0.16, C.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = C.createBufferSource(), bp = C.createBiquadFilter(); src.buffer = n; bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(900, t); bp.frequency.exponentialRampToValueAtTime(2600, t + 0.14);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      src.connect(bp); bp.connect(g); src.start(t); src.stop(t + 0.17);
    } else {                              // soft "tick" for panels and menus
      const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.05);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g); o.start(t); o.stop(t + 0.08);
    }
  } catch (x) { }
}
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- moving between sheets: tap (slide) or swipe (follows the finger) ---------- */
function setTab(k) { S.tab = k; S.railOpen = false; }
function keepTabInView() { const tb = app.querySelector('.tabhead'); if (tb && window.scrollY > tb.offsetTop) window.scrollTo(0, tb.offsetTop); }
function slideIn(fromRight) {
  const n = document.getElementById('tabBody'); if (!n || reduceMotion()) return;
  n.style.transition = 'none'; n.style.transform = `translate3d(${fromRight ? 38 : -38}%,0,0)`; n.style.opacity = '0';
  requestAnimationFrame(() => requestAnimationFrame(() => { n.style.transition = 'transform .36s cubic-bezier(.16,1,.3,1), opacity .3s ease'; n.style.transform = ''; n.style.opacity = ''; }));
}
function goTab(k) {
  if (!k || k === S.tab) { if (S.railOpen) { railSet(false); } return; }
  const i0 = TABS.findIndex(t => t[0] === S.tab), i1 = TABS.findIndex(t => t[0] === k), fwd = i1 > i0;
  const cur = document.getElementById('tabBody');
  fx('page'); setTab(k);
  if (!cur || reduceMotion()) { render(); keepTabInView(); return; }
  cur.style.transition = 'transform .16s cubic-bezier(.4,0,1,1), opacity .16s ease'; cur.style.transform = `translate3d(${fwd ? -22 : 22}%,0,0)`; cur.style.opacity = '0';
  setTimeout(() => { render(); keepTabInView(); slideIn(fwd); }, 150);
}
(() => {
  let x0 = null, y0 = 0, t0 = 0, ok = false, mode = null, el = null, dx = 0;
  const W = () => window.innerWidth;
  document.addEventListener('touchstart', e => {
    const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); mode = null; dx = 0; el = document.getElementById('tabBody');
    ok = !!el && x0 > 28 && !S.railOpen && sheet.hidden && !e.target.closest('.scroll, .htabs, .tabhead, .pact2, input, textarea, select, canvas, #plBar, #recBar, table, .bchart') && !hScrollIn(e.target);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!ok || x0 == null) return; const t = e.touches[0]; dx = t.clientX - x0; const dy = t.clientY - y0;
    if (!mode) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) mode = 'h'; else if (Math.abs(dy) > 12) mode = 'v'; }
    if (mode !== 'h' || reduceMotion()) return;
    const i = TABS.findIndex(x => x[0] === S.tab), edge = (dx > 0 && i <= 0) || (dx < 0 && i >= TABS.length - 1), d = edge ? dx * 0.22 : dx;
    el.style.transition = 'none'; el.style.transform = `translate3d(${d}px,0,0)`; el.style.opacity = String(1 - Math.min(0.4, Math.abs(d) / W() * 0.7));
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!ok || x0 == null) return; x0 = null; if (mode !== 'h') return;
    const i = TABS.findIndex(x => x[0] === S.tab), j = i + (dx < 0 ? 1 : -1), v = Math.abs(dx) / Math.max(1, Date.now() - t0);
    const go = j >= 0 && j < TABS.length && (Math.abs(dx) > W() * 0.25 || (v > 0.45 && Math.abs(dx) > 40));
    if (!go) { el.style.transition = 'transform .32s cubic-bezier(.16,1,.3,1), opacity .25s'; el.style.transform = ''; el.style.opacity = ''; return; }
    fx('page'); setTab(TABS[j][0]);
    el.style.transition = 'transform .17s cubic-bezier(.4,0,1,1), opacity .17s'; el.style.transform = `translate3d(${dx < 0 ? -W() : W()}px,0,0)`; el.style.opacity = '0';
    setTimeout(() => { render(); keepTabInView(); slideIn(dx < 0); }, 160);
  }, { passive: true });
})();

/* ---------- side sheet rail: slides in from the left edge ---------- */
function railSet(open) {
  if (!!open !== !!S.railOpen) fx('tick');
  S.railOpen = !!open;
  const r = document.getElementById('rail'), bk = document.getElementById('railBk'), h = document.getElementById('railH');
  if (r) r.classList.toggle('open', S.railOpen); if (bk) bk.hidden = !S.railOpen; if (h) h.setAttribute('aria-expanded', S.railOpen);
}
// touch: swipe right from the left edge opens, swipe left closes
(() => {
  let x0 = null, y0 = 0, fromEdge = false;
  document.addEventListener('touchstart', e => { if (!document.getElementById('rail')) return; const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; fromEdge = x0 < 24; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
    if (dy < 50) { if (fromEdge && dx > 40 && !S.railOpen) railSet(true); else if (S.railOpen && dx < -40) railSet(false); }
    x0 = null;
  }, { passive: true });
  // mouse / trackpad: moving to the left edge opens, moving away closes
  let tm = null;
  document.addEventListener('mousemove', e => {
    if (!document.getElementById('rail') || !matchMedia('(pointer:fine)').matches) return;
    if (e.clientX < 14 && !S.railOpen) { clearTimeout(tm); tm = setTimeout(() => railSet(true), 120); }
    else if (S.railOpen && e.clientX > 160) { clearTimeout(tm); tm = setTimeout(() => railSet(false), 250); }
    else if (e.clientX >= 14 && !S.railOpen) clearTimeout(tm);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.railOpen) railSet(false); });
})();

/* ---------- bilirubin: AAP 2022 (≥ 35 wk) and Maisels 2012 (< 35 wk) ---------- */
const gaWk = c => { const m = /^(\d{2})(?:\s*\+\s*(\d))?/.exec((c && c.ga) || ''); return m ? +m[1] + (+(m[2] || 0)) / 7 : null; };
const mgdl = v => v == null ? null : v > 40 ? v / MG_TO_UMOL : v;          // a lab value above 40 is taken as µmol/L
const gdl = v => v == null ? null : v > 10 ? v / 10 : v;                     // albumin above 10 is taken as g/L
const bu = v => v == null ? '—' : S.biliU === 'umol' ? String(Math.round(v * MG_TO_UMOL)) : (Math.round(v * 10) / 10).toFixed(1);
const buL = () => S.biliU === 'umol' ? 'µmol/L' : 'mg/dL';
function biliPoints(c) {
  const dob = parseL(c.dob); if (!dob) return [];
  return E('lab').filter(e => e.at && numOf((e.v || {}).tsb) != null).map(e => ({ id: e.id, at: e.at, h: (parseL(e.at) - dob) / 36e5, tsb: mgdl(numOf(e.v.tsb)), dsb: mgdl(numOf(e.v.dsb)) }))
    .filter(p => p.h >= 0).sort((a, b) => a.h - b.h);
}
function latestAlb() { const l = E('lab').filter(e => numOf((e.v || {}).alb) != null).sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0]; return l ? { v: gdl(numOf(l.v.alb)), at: l.at } : null; }
function biliRisk(c) {
  const r = c.biliRisk || {}, alb = latestAlb(), albLow = !!(alb && alb.v < 3);
  return { r, alb, albLow, any: !!(r.alb || albLow || r.hem || r.sep || r.inst) };
}
const LV = { exch: ['crit', 'At or above the exchange transfusion threshold'], esc: ['crit', 'Escalation of care'], photo: ['warn', 'At or above the phototherapy threshold'], range: ['warn', 'Within the phototherapy range'], below: ['ok', 'Below the phototherapy threshold'] };
function biliAdvice(c, ga, rk, tsb, h, dsb, prev) {
  const t = thresholds(ga, rk.any, h, c.biliStd), lv = biliLevel(tsb, t), L = [];
  if (t.kind === 'aap') {
    if (lv === 'exch') L.push('Urgent exchange transfusion. If a repeat TSB taken while preparing is below the exchange threshold and there are no signs of intermediate or advanced ABE, the exchange may be deferred while intensive phototherapy continues with TSB every 2 h (KAS 23).');
    if (lv === 'exch' || lv === 'esc') L.push('Escalation of care: STAT total and direct bilirubin, CBC, albumin, serum chemistries, type and crossmatch (KAS 18). IV hydration and emergent intensive phototherapy; neonatologist / NICU able to do an exchange (KAS 19). TSB at least every 2 h until below the escalation threshold (KAS 20).', 'Isoimmune hemolysis (DAT positive): IVIG 0.5–1 g/kg over 2 h is an option, may repeat in 12 h (KAS 21).');
    if (lv === 'photo') L.push('Intensive phototherapy (KAS 10). Measure TSB within 12 h of starting (KAS 12) and Hb / Hct or CBC (KAS 14).');
    if (lv === 'below') { const f = followUp(t.photo - tsb, h); if (f) L.push(`${bu(t.photo - tsb)} ${buL()} below the threshold. If discharge is being considered: ${f}`); }
  } else if (t.kind === 'nice') {
    if (lv === 'exch') L.push('At or above the NICE exchange transfusion threshold: perform an exchange transfusion unless the bilirubin falls below the threshold while it is being prepared.');
    else if (lv === 'photo') L.push('At or above the NICE phototherapy threshold: start phototherapy.');
    L.push(`NICE graph for ${t.G} weeks: phototherapy ${t.photoU}, exchange ${t.exchU} µmol/L at this age. Keep using the graph for the baby's gestation at birth until 14 days.`);
  } else {
    if (lv === 'exch') L.push('At or above the exchange level for this postmenstrual age.');
    else if (lv === 'photo') L.push('Start phototherapy.');
    else if (lv === 'range') L.push(`Inside the phototherapy range (${t.photoRange.join('–')} mg/dL). The lower end applies to infants at greater risk of bilirubin toxicity.`);
    if (t.beyond) L.push('PMA is now 35 weeks or more; the Maisels table ends at 34+6, so its last row is shown. Use clinical judgment.');
  }
  if (lv !== 'below' && lv !== 'range') L.push('Signs of intermediate or advanced acute bilirubin encephalopathy (hypertonia, arching, retrocollis, opisthotonos, high-pitched cry, recurrent apnea) call for an urgent exchange (KAS 22) — use the BIND score.');
  if (dsb != null && tsb > 0 && dsb / tsb > 0.5) L.push('Direct bilirubin is more than 50% of the total: consult an expert. Use the total bilirubin — do not subtract the direct.');
  if (prev && h > prev.h) { const rate = (tsb - prev.tsb) / (h - prev.h); if (fastRise(rate, h)) L.push(`Rising ${(Math.round(rate * 100) / 100)} mg/dL per hour — a rapid rise suggests hemolysis; do a DAT if not done.`); }
  if (rk.alb && t.kind === 'aap') { const ba = tsb / rk.alb.v, lim = baLimit(ga, rk.any); L.push(`Bilirubin/albumin ratio ${Math.round(ba * 10) / 10} (albumin ${rk.alb.v} g/dL)${ba >= lim ? ` — at or above ${lim.toFixed(1)}: exchange may be considered` : ` · exchange may be considered at ≥ ${lim.toFixed(1)}`}.`); }
  if (t.kind === 'aap' && c.photoStart) { const dob = parseL(c.dob), ps = parseL(c.photoStart); if (dob && ps && ps > dob) { const t0 = thresholds(ga, rk.any, (ps - dob) / 36e5, c.biliStd); L.push(`Phototherapy started at ${Math.floor((ps - dob) / 36e5)} h (threshold then ${bu(t0.photo)}). Stopping is an option once TSB is ≤ ${bu(t0.photo - 2)} ${buL()} (KAS 15); consider longer if GA < 38 wk, started before 48 h, or hemolysis.`); } }
  return { t, lv, L };
}
// Fritsch–Carlson monotone cubic: smooth, passes through every point, never overshoots
function smoothPath(p) {
  const n = p.length; if (n < 3) return 'M' + p.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L');
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = dx[i] ? (p[i + 1][1] - p[i][1]) / dx[i] : 0; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (!m[i]) { t[i] = 0; t[i + 1] = 0; continue; } const a = t[i] / m[i], b = t[i + 1] / m[i], q = a * a + b * b; if (q > 9) { const k = 3 / Math.sqrt(q); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; } }
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += `C${(p[i][0] + h).toFixed(1)},${(p[i][1] + t[i] * h).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)},${(p[i + 1][1] - t[i + 1] * h).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`; }
  return d;
}
function biliChart(c, ga, risk, pts) {
  const aap = ga >= 35, dob = parseL(c.dob), last = Math.max(pts.length ? pts[pts.length - 1].h : 0, dob ? (Date.now() - dob) / 36e5 : 0);
  const nice = !aap && (c.biliStd || 'nice') !== 'maisels';
  const X = aap || nice ? Math.min(336, Math.max(96, Math.ceil((last + 24) / 24) * 24)) : Math.max(168, Math.ceil((last + 48) / 168) * 168);
  const step = Math.max(1, Math.round(X / 160)), hs = []; for (let h = aap ? 1 : 0; h <= X; h += step) hs.push(h);
  const th = hs.map(h => [h, thresholds(ga, risk, h, c.biliStd)]);
  const Y = Math.ceil(Math.max(20, ...th.map(x => x[1].exch), ...pts.map(p => p.tsb)) / 5) * 5 + 2;
  const W = 640, H = 300, l = 40, r = 12, tp = 12, bt = 34, px = h => l + (W - l - r) * h / X, py = v => tp + (H - tp - bt) * (1 - v / Y);
  // AAP: smooth monotone curve through the table values (every 6 h); Maisels: the published thresholds step with PMA, so they are drawn as steps
  const line = (k, cls) => {
    if (!aap && (c.biliStd || 'nice') !== 'maisels') { const T = h => thresholds(ga, risk, h, c.biliStd)[k]; return `<path class="${cls}" d="M${px(0).toFixed(1)},${py(T(0)).toFixed(1)}L${px(Math.min(72, X)).toFixed(1)},${py(T(Math.min(72, X))).toFixed(1)}L${px(X).toFixed(1)},${py(T(X)).toFixed(1)}"/>`; }
    if (aap) { const pts = []; for (let h = 1; h <= X; h += h < 12 ? 2 : 6) pts.push([px(h), py(thresholds(ga, risk, h, c.biliStd)[k])]); pts.push([px(X), py(thresholds(ga, risk, X, c.biliStd)[k])]); return `<path class="${cls}" d="${smoothPath(pts)}"/>`; }
    let d = '', prev = null; th.forEach(([h, t]) => { const x = px(h).toFixed(1), y = py(t[k]).toFixed(1); d += prev == null ? `M${x},${y}` : prev !== y ? `H${x}V${y}` : ''; prev = y; }); d += `H${px(X).toFixed(1)}`;
    return `<path class="${cls}" d="${d}"/>`;
  };
  const dayStep = X <= 336 ? 24 : 168, xt = []; for (let h = 0; h <= X; h += dayStep) xt.push(h);
  const yt = []; for (let v = 0; v <= Y; v += 5) yt.push(v);
  const yl = v => S.biliU === 'umol' ? Math.round(v * MG_TO_UMOL) : v;
  return `<svg class="bchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bilirubin chart">
  ${yt.map(v => `<line class="gl" x1="${l}" x2="${W - r}" y1="${py(v)}" y2="${py(v)}"/><text class="ax" x="${l - 6}" y="${py(v) + 4}" text-anchor="end">${yl(v)}</text>`).join('')}
  ${xt.map(h => `<line class="gl" x1="${px(h)}" x2="${px(h)}" y1="${tp}" y2="${H - bt}"/><text class="ax" x="${px(h)}" y="${H - bt + 16}" text-anchor="middle">${dayStep === 24 ? h / 24 : 'wk ' + h / 168}</text>`).join('')}
  <text class="ax" x="${(W + l) / 2}" y="${H - 4}" text-anchor="middle">${dayStep === 24 ? 'Age (days)' : 'Age (weeks)'} · TSB ${buL()}</text>
  ${line('exch', 'l-ex')}${aap ? line('esc', 'l-es') : ''}${line('photo', 'l-pt')}
  ${pts.map(p => `<circle class="pt" cx="${px(Math.min(p.h, X))}" cy="${py(p.tsb)}" r="5"/><text class="pv" x="${px(Math.min(p.h, X))}" y="${py(p.tsb) - 9}" text-anchor="middle">${bu(p.tsb)}</text>`).join('')}
  </svg><p class="legend"><span class="li"><span class="k pt"></span>Phototherapy</span>${aap ? '<span class="li"><span class="k es"></span>Escalation of care</span>' : ''}<span class="li"><span class="k ex"></span>Exchange</span><span class="li"><span class="k dot"></span>TSB</span></p>`;
}
function tabBili(c) {
  const ga = gaWk(c);
  if (ga == null || !parseL(c.dob)) return `<div class="sec">${secHead('Bilirubin', true, '')}<p class="empty">Enter the gestational age and the date & time of birth in the case details to use the bilirubin charts.</p><button class="btn" data-act="editcase">Edit case details</button></div>`;
  const rk = biliRisk(c), pts = biliPoints(c), p = pts[pts.length - 1], dob = parseL(c.dob);
  const cb = (k, l, extra = '') => `<label class="chk"><input type="checkbox" data-brisk="${k}"${rk.r[k] ? ' checked' : ''}> ${l}${extra}</label>`;
  const res = p ? biliAdvice(c, ga, rk, p.tsb, p.h, p.dsb, pts[pts.length - 2]) : null;
  const card = res ? `<div class="bres ${LV[res.lv][0]}"><p class="big">${bu(p.tsb)} <small>${buL()} at ${Math.floor(p.h)} h</small></p><p><b>${LV[res.lv][1]}</b></p>
    <div class="kv"><span>Phototherapy</span><b>${res.t.kind === 'maisels' ? `${res.t.photoRange.join('–')} mg/dL · using ${bu(res.t.photo)}` : bu(res.t.photo)}</b></div>${res.t.kind === 'aap' ? `<div class="kv"><span>Escalation of care</span><b>${bu(res.t.esc)}</b></div>` : ''}<div class="kv"><span>Exchange</span><b>${res.t.kind === 'maisels' ? `${res.t.exchRange.join('–')} mg/dL · using ${bu(res.t.exch)}` : bu(res.t.exch)}</b></div>
    <ul class="adv">${res.L.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '<p class="empty">No TSB in the lab sheet yet. Add one, or try a value below.</p>';
  return `<div class="sec">${secHead('Bilirubin', true, `<button class="add" data-act="add" data-k="lab">+ Add TSB</button>`)}
  ${ga < 35 ? `<div class="hrow stdsw"><span class="mut">Chart for &lt; 35 weeks</span><div class="seg"><button data-act="bstd" data-v="nice" class="${(c.biliStd || 'nice') !== 'maisels' ? 'on' : ''}">NICE curves</button><button data-act="bstd" data-v="maisels" class="${c.biliStd === 'maisels' ? 'on' : ''}">Maisels table</button></div></div>` : ''}
  <p class="hint">${ga >= 35 ? `GA ${esc(c.ga)} — AAP 2022 hour-specific thresholds.` : (c.biliStd || 'nice') !== 'maisels' ? `GA ${esc(c.ga)} (&lt; 35 weeks) — NICE CG98 treatment threshold graph for ${Math.max(23, Math.floor(ga))} weeks.` : `GA ${esc(c.ga)} (&lt; 35 weeks) — Maisels 2012, by postmenstrual age (now ${esc(pma(c.ga, c.dob))}).`} Use total bilirubin; values come from the TSB / DSB rows of the lab sheet.</p>
  <div class="g2"><label class="f"><span>Units</span><select id="biliU"><option value="mg"${S.biliU === 'mg' ? ' selected' : ''}>mg/dL</option><option value="umol"${S.biliU === 'umol' ? ' selected' : ''}>µmol/L</option></select></label>
  ${ga >= 35 ? `<label class="f"><span>Phototherapy started</span><input type="datetime-local" id="photoStart" value="${esc(c.photoStart || '')}"></label>` : ''}</div>
  <fieldset class="box"><legend>${ga >= 35 ? 'Neurotoxicity risk factors (besides GA)' : 'Greater risk of bilirubin toxicity — use the lower end'}</legend>
  ${cb('alb', 'Albumin &lt; 3.0 g/dL', rk.albLow && !rk.r.alb ? ` <small class="mut">— ticked from the lab sheet (${esc(rk.alb.v)} g/dL)</small>` : '')}${cb('hem', 'Isoimmune hemolysis (DAT +), G6PD deficiency or other hemolysis')}${cb('sep', 'Sepsis')}${cb('inst', 'Significant clinical instability in the last 24 h')}
  <p class="mut"><small>${rk.any ? 'Risk factor present — using the lower thresholds.' : 'No risk factor ticked.'}</small></p></fieldset>
  ${card}
  ${biliChart(c, ga, rk.any, pts)}
  <details class="sec"><summary>Try a value</summary><div class="g2"><label class="f"><span>TSB (${buL()})</span><input id="bTsb" inputmode="decimal"></label><label class="f"><span>Age (hours)</span><input id="bH" inputmode="decimal" value="${Math.floor((Date.now() - dob) / 36e5)}"></label></div><div id="bOut"></div></details>
  ${pts.length ? `<div class="scroll"><table class="tb"><thead><tr><th>Date</th><th>Age h</th><th>TSB</th><th>Photo</th><th>Gap</th></tr></thead><tbody>${pts.slice().reverse().map(q => { const t = thresholds(ga, rk.any, q.h, c.biliStd); return `<tr><td>${esc(fDT(q.at))}</td><td class="n">${Math.floor(q.h)}</td><td class="n"><b>${bu(q.tsb)}</b></td><td class="n">${bu(t.photo)}</td><td class="n">${q.tsb >= t.photo ? '<b class="red">above</b>' : bu(t.photo - q.tsb) + ' below'}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
  <p class="vact"><button class="btn ghost" data-act="tools">BIND score & other tools</button></p>
  <p class="mut"><small>${ga < 35 && (c.biliStd || 'nice') !== 'maisels' ? 'NICE CG98 Jaundice in newborn babies under 28 days — treatment threshold graphs for babies born at 23–37 weeks (phototherapy 40 µmol/L at birth rising to 10 × GA − 100 at 72 h; exchange 80 rising to 10 × GA at 72 h). NICE notes bilirubin assays from different manufacturers can differ.' : ga >= 35 ? 'Kemper AR et al. Clinical practice guideline revision: management of hyperbilirubinemia in the newborn infant 35 or more weeks of gestation. Pediatrics 2022;150(3):e2022058859 — Supplemental Tables 1–4. The thresholds are expert opinion; the guideline is for infants ≥ 35 weeks.' : 'Maisels MJ, Watchko JF, Bhutani VK, Stevenson DK. J Perinatol 2012;32:660–4 — consensus-based operational thresholds for infants &lt; 35 weeks, applied by postmenstrual age.'}</small></p></div>`;
}
function drawBiliTry() {
  const out = $('#bOut'), c = S.caseDoc; if (!out || !c) return;
  let v = numOf($('#bTsb').value); const h = numOf($('#bH').value);
  if (v == null || h == null) { out.innerHTML = ''; return; }
  if (S.biliU === 'umol') v = v / MG_TO_UMOL;
  const r = biliAdvice(c, gaWk(c), biliRisk(c), v, h, null, null);
  out.innerHTML = `<div class="bres ${LV[r.lv][0]}"><p><b>${LV[r.lv][1]}</b> · phototherapy ${bu(r.t.photo)}${r.t.esc != null ? ` · escalation ${bu(r.t.esc)}` : ''} · exchange ${bu(r.t.exch)} ${buL()}</p><ul class="adv">${r.L.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
}

/* ---------- medical report ---------- */
const RSECS = [['id', 'Identification'], ['probs', 'Problem list'], ['hist', 'History'], ['course', 'Hospital course'], ['ho', 'Current status'], ['rounds', 'Consultant rounds'], ['resp', 'Respiratory support'], ['abx', 'Antibiotics & cultures'], ['bp', 'Blood products'], ['labs', 'Labs'], ['gas', 'Blood gases'], ['img', 'Imaging'], ['voice', 'Voice handovers']];
function repData() {
  const c = S.caseDoc, { from, to } = S.rep;
  const inRange = d => { const x = (d || '').slice(0, 10); return (!from || !x || x >= from) && (!to || !x || x <= to); };
  const asc = k => E(k).filter(e => inRange(when(e))).sort((a, b) => when(a).localeCompare(when(b)) || (a.ts || 0) - (b.ts || 0));
  const end = isActive(c) ? Date.now() : (c.archivedAt || c.upd || Date.now()), doa = parseL(c.doa);
  return { c, on: k => !S.rep.off[k], events: asc('event'), labs: asc('lab'), gases: asc('gas'), imgs: asc('img'), cul: asc('cul'), abx: asc('abx'), resp: asc('resp'), bp: asc('bp'), voice: asc('voice'), ho: hoList().filter(h => inRange(h.date))[0], los: doa ? Math.max(0, Math.floor((end - doa) / DAY)) : null };
}
function viewReport() {
  if (!S.caseLoaded) return `${topBar()}${SKCASE()}`;
  const R = (S.caseDoc ? repData() : null); if (!R) return topBar() + msg('Case not found', 'It may have been deleted, or the link is incomplete.', true);
  const { c, on } = R, rs = (k, t, body) => on(k) && body ? `<section class="rsec"><h2>${t}</h2>${body}</section>` : '';
  const kv = (l, v) => v ? `<div><span>${l}</span><b>${esc(v)}</b></div>` : '';
  const tb = (head, rows, cls = '') => rows.length ? `<table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td>${esc(x ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
  const labRows = cols => { const xn = [...new Set(cols.flatMap(e => (e.x || []).map(x => x.n)))]; return [...LABS.map(([k, l]) => [l, e => (e.v || {})[k]]), ...xn.map(n => [n, e => ((e.x || []).find(x => x.n === n) || {}).v])].filter(r => cols.some(e => r[1](e))); };
  const labsHtml = () => { if (!R.labs.length) return ''; let h = ''; for (let i = 0; i < R.labs.length; i += 7) { const cols = R.labs.slice(i, i + 7); h += `<table class="rlabs"><thead><tr><th>Test</th>${cols.map(e => `<th>${fD(e.at)}<br><small>${fT(e.at)}</small></th>`).join('')}</tr></thead><tbody>${labRows(cols).map(r => `<tr><th>${esc(r[0])}</th>${cols.map(e => `<td>${esc(r[1](e) ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`; } return h; };
  const h = R.ho;
  const hoHtml = h ? `<p class="rsub">From the ${esc(h.shift || '')} shift handover of ${fD(h.date)}${h.from ? ' · ' + esc(h.from) : ''}</p><div class="rkv">${kv('Weight', h.wt ? h.wt + ' g' + (h.change ? ' (' + h.change + ')' : '') : '')}${VITALS.map(([n, l]) => kv(l, h[n])).join('')}${kv('O₂ support', h.o2)}${kv('Inotropes', h.inotropes)}${kv('Feeding', [h.fAmt, h.fInc && 'incr ' + h.fInc, h.fRoute, h.fType].filter(Boolean).join(', '))}${kv('IV fluids', [h.ivTotal, h.ivType, h.ivRate].filter(Boolean).join(', '))}${kv('TPN', [h.aa && 'AA ' + h.aa, h.lipids && 'lipids ' + h.lipids, h.tpnOther].filter(Boolean).join(', '))}${kv('Lines', linesTxt(h))}${cfPairs(h, 'ho').map(([l, x]) => kv(esc(l), x)).join('')}</div>${[['CNS', h.cns], ['Chest', h.chest], ['CXR', h.cxr ? h.cxr + (h.cxrDate ? ' (' + fD(h.cxrDate) + ')' : '') : ''], ['Abdomen', h.abd], ['CVS', h.cvs]].filter(x => x[1]).map(([l, v]) => `<p><b>${l}:</b> ${esc(v)}</p>`).join('')}${(h.meds || []).length ? `<h3>Medications</h3>${tb(['D.', 'Drug', 'Dose'], h.meds.map(m => [m.d, m.drug, m.dose]))}` : ''}${h.plan ? `<h3>Plan</h3><p class="pre">${esc(h.plan)}</p>` : ''}` : '';
  const period = S.rep.from || S.rep.to ? `${S.rep.from ? fD(S.rep.from) : 'admission'} → ${S.rep.to ? fD(S.rep.to) : 'today'}` : 'Whole admission';
  return `${topBar()}<section class="band noprint"><div class="wrap"><button class="back" data-act="backcase">← Back to case</button><h1>Medical report</h1>
  <div class="g2"><label class="f"><span>From</span><input type="date" id="repFrom" value="${esc(S.rep.from)}"></label><label class="f"><span>To</span><input type="date" id="repTo" value="${esc(S.rep.to)}"></label></div>
  <p class="hint">Sections to include</p><div class="checks">${RSECS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-sec="${k}"${on(k) ? ' checked' : ''}>${l}</label>`).join('')}</div>
  <div id="repChk"></div><div class="vact"><button class="btn" data-act="print">Print / Save as PDF</button><button class="btn ghost" data-act="repword">${ph('file-doc')}Save as Word</button><button class="btn ghost" data-act="reptext">Copy as text</button>${navigator.share ? '<button class="btn ghost" data-act="repshare">Share</button>' : ''}</div></div></section>
  <article class="report">
   <header class="rhead">${brand().logo ? `<img src="${esc(brand().logo)}" alt="">` : ''}<div><h1>NICU medical report</h1><p>${esc(unitLabel())}</p></div><p class="rmeta">Printed ${esc(fDT(nowL()))}<br>by ${esc(S.myName || '')}<br>${esc(period)}</p></header>
   ${rs('id', 'Patient identification', `<div class="rkv">${kv('Name', c.name)}${kv('Diagnosis', c.diagnosis)}${kv('Consultant', c.consultant)}${kv('MRN', c.mrn)}${kv('Bed', c.bed)}${kv('Sex', c.sex)}${kv('Date & time of birth', fDT(c.dob))}${kv('GA at birth', c.ga)}${kv('Birth weight', c.bw ? c.bw + ' g' : '')}${kv('Date of admission', fDT(c.doa))}${kv('Age', ageStr(c.dob))}${kv('PMA', pma(c.ga, c.dob))}${kv('Length of stay', R.los != null ? R.los + ' days' : '')}${kv('Status', c.status || 'Active')}${kv('Mother blood group', c.motherBg)}${kv('Baby blood group', c.babyBg)}${cfPairs(c, 'case').map(([l, x]) => kv(esc(l), x)).join('')}</div>`)}
   ${rs('probs', 'Problem list', probs(c).length ? `<ul class="rprob">${probs(c).map(p => `<li><b>${esc(p.p)}</b> — ${esc(p.status || 'Active')}${p.since ? ', since ' + esc(fD(p.since)) : ''}${p.resolved ? ', resolved ' + esc(fD(p.resolved)) : ''}${p.note ? '. ' + esc(p.note) : ''}</li>`).join('')}</ul>` : '')}
   ${rs('hist', 'History', c.history ? `<p class="pre">${esc(c.history)}</p>` : '')}
   ${rs('course', 'Hospital course', R.events.length ? `<table class="rlog"><tbody>${R.events.map(e => `<tr><td>${esc(fDT(e.at))}</td><td class="pre">${esc(e.text)}${cfTxt(e, 'event') ? '\n' + esc(cfTxt(e, 'event')) : ''}</td></tr>`).join('')}</tbody></table>` : '')}
   ${rs('ho', 'Current status', hoHtml)}
   ${rs('rounds', 'Consultant rounds', sorted(E('round')).filter(r => { const x = (r.at || '').slice(0, 10); return (!S.rep.from || x >= S.rep.from) && (!S.rep.to || x <= S.rep.to); }).reverse().map(r => `<h3>${esc(fDT(r.at))} · ${esc(r.consultant || '')}</h3>${r.notes ? `<p class="pre">${esc(r.notes)}</p>` : ''}${(r.recs || []).length ? `<ul>${r.recs.map(x => `<li>${x.done ? '✓ ' : ''}${esc(x.text)}</li>`).join('')}</ul>` : ''}`).join(''))}
   ${rs('resp', 'Respiratory support', tb(['Support', 'Settings', 'Started', 'Stopped'], R.resp.map(e => [e.mode, e.note, fDT(e.start), fDT(e.stop) || 'Ongoing'])))}
   ${rs('abx', 'Antibiotics & cultures', tb(['Antibiotic', 'Started', 'Stopped', 'Days'], R.abx.map(e => [e.drug, fD(e.start), fD(e.stop) || 'Ongoing', e.start ? (days(e.start, e.stop || today()) || 0) + 1 : ''])) + tb(['Culture', 'Date', 'Result'], R.cul.map(e => [e.type, fD(e.date), e.result])))}
   ${rs('bp', 'Blood products', tb(['Product', 'Date', 'Volume / dose'], R.bp.map(e => [e.product, fD(e.date), e.dose])))}
   ${rs('labs', 'Laboratory results', labsHtml())}
   ${rs('gas', 'Blood gases', tb(['Date & time', 'pH', 'pCO₂', 'HCO₃', 'BE', 'Action'], R.gases.map(e => [fDT(e.at), e.ph, e.pco2, e.hco3, e.be, e.action]), 'rgas'))}
   ${rs('img', 'Imaging', tb(['Type', 'Date', 'Performed by', 'Findings'], R.imgs.map(e => [e.type === 'Others' && e.other ? e.other : e.type, fDT(e.at), e.perf || '', (e.findings || '') + (cfTxt(e, 'img') ? ' · ' + cfTxt(e, 'img') : '') + ((e.att || []).length ? ` [${e.att.length} attached file(s) in the app]` : '')])))}
   ${rs('voice', 'Voice handovers', tb(['Date & time', 'Shift', 'By', 'Note'], R.voice.map(e => [fDT(e.at), e.shift, who(e.by, e.byName), e.note])))}
   <footer class="rsign"><div>Physician name: ______________________</div><div>Signature: ______________________</div></footer>
  </article>`;
}
function reportText() {
  const R = repData(), { c, on } = R, L = [], j = a => a.filter(Boolean).join(' · ');
  L.push(`NICU medical report — ${c.name || ''}`, j([c.mrn && 'MRN ' + c.mrn, c.bed && 'Bed ' + c.bed, c.sex]));
  if (on('id')) L.push(j([c.dob && 'DOB ' + fDT(c.dob), c.ga && 'GA ' + c.ga, c.bw && 'BW ' + c.bw + ' g', c.doa && 'DOA ' + fD(c.doa), R.los != null && 'LOS ' + R.los + ' d', pma(c.ga, c.dob) && 'PMA ' + pma(c.ga, c.dob)]));
  if (on('probs') && probs(c).length) L.push('', 'PROBLEM LIST', ...probs(c).map(p => `- ${p.p}: ${p.status || 'Active'}${p.since ? ', since ' + fD(p.since) : ''}${p.resolved ? ', resolved ' + fD(p.resolved) : ''}${p.note ? '. ' + p.note : ''}`));
  if (on('hist') && c.history) L.push('', 'HISTORY', c.history);
  if (on('course') && R.events.length) L.push('', 'HOSPITAL COURSE', ...R.events.map(e => `${fDT(e.at)} — ${e.text}`));
  if (on('ho') && R.ho) L.push('', 'CURRENT STATUS (' + fD(R.ho.date) + ' ' + (R.ho.shift || '') + ')', hoText(R.ho).split('\n').slice(1).join('\n'));
  if (on('resp') && R.resp.length) L.push('', 'RESPIRATORY SUPPORT', ...R.resp.map(e => `${e.mode}${e.note ? ' (' + e.note + ')' : ''}: ${fD(e.start)} → ${fD(e.stop) || 'ongoing'}`));
  if (on('abx') && (R.abx.length || R.cul.length)) L.push('', 'ANTIBIOTICS & CULTURES', ...R.abx.map(e => `${e.drug}: ${fD(e.start)} → ${fD(e.stop) || 'ongoing'}`), ...R.cul.map(e => `${e.type} culture ${fD(e.date)}: ${e.result || 'pending'}`));
  if (on('bp') && R.bp.length) L.push('', 'BLOOD PRODUCTS', ...R.bp.map(e => `${e.product} ${fD(e.date)} ${e.dose || ''}`));
  if (on('labs') && R.labs.length) { const last = R.labs[R.labs.length - 1]; L.push('', 'LATEST LABS (' + fDT(last.at) + ')', LABS.filter(([k]) => (last.v || {})[k]).map(([k, l]) => `${l} ${last.v[k]}`).concat((last.x || []).map(x => `${x.n} ${x.v}`)).join(', ')); }
  if (on('gas') && R.gases.length) { const g = R.gases[R.gases.length - 1]; L.push('', 'LATEST GAS (' + fDT(g.at) + ')', j([g.ph && 'pH ' + g.ph, g.pco2 && 'pCO2 ' + g.pco2, g.hco3 && 'HCO3 ' + g.hco3, g.be && 'BE ' + g.be])); }
  if (on('img') && R.imgs.length) L.push('', 'IMAGING', ...R.imgs.map(e => `${e.type === 'Others' && e.other ? e.other : e.type} ${fD(e.at)}${e.perf ? ' (' + e.perf + ')' : ''}: ${e.findings || ''}`));
  return L.join('\n');
}

/* ---------- AI: fill lab / gas values from a photo (photo not kept unless asked) ---------- */
const aiBar = (kind, canKeep) => !CFG.AI_ENABLED ? '' : `<div class="aibar">${DRIVE_URL ? `<button type="button" class="btn" data-sact="aicam">Read report photo with AI</button><button type="button" class="btn ghost" data-sact="aipick">From gallery</button>${canKeep ? '<label class="chk"><input type="checkbox" id="aiKeep"> Keep the photo</label>' : ''}<p class="hint">Values are filled in for you to check against the report. The photo isn’t saved${canKeep ? ' unless you tick “Keep”' : ''}.</p>` : '<p class="hint">AI reading needs the Google script set up (README step 6).</p>'}<input type="file" id="aiCam" accept="image/*" capture="environment" hidden><input type="file" id="aiPick" accept="image/*" hidden></div>`;
async function toJpeg(file, max = 1800) {
  try {
    const bmp = await createImageBitmap(file), sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const out = await new Promise(r => cv.toBlob(b => r(b), 'image/jpeg', 0.85));
    return out ? Object.assign(out, { name: 'report.jpg' }) : file;
  } catch (e) { return file; }
}
async function aiRead(file) {
  const kind = ctx.aiKind, bar = $('.aibar'), btn = bar && bar.querySelector('.btn'), old = btn && btn.innerHTML;
  if (btn) { btn.disabled = true; btn.textContent = 'Reading the report…'; }
  try {
    const img = await toJpeg(file);
    if (!/^image\/(jpeg|png|webp)$/.test(img.type)) throw userErr('This photo format can’t be read here. Take the photo with the camera button instead.');
    if (kind === 'img') {   // echo / ultrasound report: the conclusion is typed into Findings
      const j = await driveCall({ action: 'readImg', mime: img.type, data: await toB64(img) }), txt = String(j.text || '').trim();
      const put = (name, val, onlyEmpty) => { const el = shBody.querySelector(`[name="${name}"]`); if (!el || !val || (onlyEmpty && el.value.trim())) return; el.value = val; el.classList.add('ai-on'); el.dispatchEvent(new Event('input', { bubbles: true })); };
      const f = shBody.querySelector('[name="findings"]');
      if (txt && f) put('findings', f.value.trim() ? f.value.trim() + '\n' + txt : txt);
      put('perf', j.by, true); if (j.at) put('at', j.at); if (j.type && IMG.includes(j.type)) put('type', j.type);
      toast(txt ? 'Text added to Findings (highlighted) — check it against the report before saving' : 'No text could be read. Try a closer, straight photo of the conclusion.');
      if (btn) { btn.disabled = false; btn.innerHTML = old; } return;
    }
    const j = await driveCall({ action: 'readLab', kind, mime: img.type, data: await toB64(img) });
    let n = 0;
    const set = (name, v) => { const el = shBody.querySelector(`[name="${name}"]`); if (el && v != null && v !== '') { el.value = v; el.classList.add('ai-on'); n++; } };
    if (kind === 'lab') {
      Object.entries(j.values || {}).forEach(([k, v]) => set('v_' + k, v));
      const xn = [...shBody.querySelectorAll('[name="xn[]"]')], xv = [...shBody.querySelectorAll('[name="xv[]"]')]; let i = 0;
      for (const o of j.other || []) { const cl = LABS.find(([k, l]) => /^cx/.test(k) && l.toLowerCase() === String(o.name || '').toLowerCase()); if (cl) { set('v_' + cl[0], o.value); continue; } while (i < xn.length && xn[i].value) i++; if (i >= xn.length) break; xn[i].value = o.name; xv[i].value = o.value; xn[i].classList.add('ai-on'); xv[i].classList.add('ai-on'); i++; n++; }
    } else Object.entries(j.values || {}).forEach(([k, v]) => set(k, v));
    if (j.at) { const el = shBody.querySelector('[name="at"]'); if (el) { el.value = j.at; el.classList.add('ai-on'); } }
    if ($('#aiKeep') && $('#aiKeep').checked && ctx.att) { ctx.att.add.push({ file: img, url: URL.createObjectURL(img) }); drawAtts(); }
    toast(n ? `${n} values filled (highlighted) — check each against the report before saving` : 'No values could be read. Try a clearer, straight photo.');
  } catch (e) {
    toast(e.user ? e.message : e.code === 'drive/ai_not_set_up' ? 'AI reading isn’t set up yet — the API key is missing in the Google script.' : e.code === 'drive/not_approved' ? 'Your account isn’t approved.' : 'AI reading failed. Try again, or type the values.');
  }
  if (btn) { btn.disabled = false; btn.innerHTML = old; }
}

/* ---------- ranges & critical results ---------- */
const numOf = v => { const m = String(v ?? '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; };
const thr = q => (q === '' || q == null || isNaN(+q) ? null : +q);
function flag(k, v) {
  const r = S.ranges[k] || {}, x = numOf(v); if (x == null) return '';
  if (thr(r.cl) != null && x < thr(r.cl)) return 'cl';
  if (thr(r.ch) != null && x > thr(r.ch)) return 'ch';
  if (thr(r.lo) != null && x < thr(r.lo)) return 'lo';
  if (thr(r.hi) != null && x > thr(r.hi)) return 'hi';
  return '';
}
const isCrit = f => f === 'cl' || f === 'ch';
const fv = (k, v) => { const f = flag(k, v); return `<span class="${f ? 'fv f-' + f : ''}">${esc(v ?? '')}${f === 'lo' || f === 'cl' ? ' ↓' : f ? ' ↑' : ''}</span>`; };
function crits(e) {
  if (e.k === 'lab') return LABS.filter(([k]) => isCrit(flag(k, (e.v || {})[k]))).map(([k, l]) => ({ l, v: e.v[k] }));
  if (e.k === 'gas') return GASK.filter(([k]) => isCrit(flag(k, e[k]))).map(([k, l]) => ({ l, v: e[k] }));
  return [];
}
const openCrits = () => S.entries.filter(e => (e.k === 'lab' || e.k === 'gas') && !e.ack && crits(e).length);
// Full box the first time a critical result is seen on this phone; afterwards one red line (tap to open).
const critSeen = () => { try { return JSON.parse(localStorage.getItem('nicu-critseen') || '[]'); } catch (x) { return []; } };
function critBanner() {
  const oc = openCrits(); if (!oc.length) return '';
  const seen = critSeen(), fresh = oc.some(e => !seen.includes(e.id)), txt = oc.map(e => crits(e).map(c => c.l + ' ' + c.v).join(', ')).join(' · ');
  if (fresh) { try { localStorage.setItem('nicu-critseen', JSON.stringify([...new Set([...seen, ...oc.map(e => e.id)])].slice(-300))); } catch (x) { } }
  if (!fresh && !S.critOpenBox) return `<button class="critline" data-act="critbox"><span class="cdot" aria-hidden="true"></span><b>Critical: ${esc(txt)}</b><span class="mut"> · not acknowledged</span><span class="cgo">Review ›</span></button>`;
  return `<div class="crit"><b>Critical result${oc.length > 1 ? 's' : ''} not yet acknowledged</b><ul>${oc.map(e => `<li>${esc(crits(e).map(c => c.l + ' ' + c.v).join(', '))} <small>· ${esc(fDT(e.at))}</small></li>`).join('')}</ul><button class="btn" data-act="ackcrit">Acknowledge & record action</button></div>`;
}
function openAck() {
  const oc = openCrits();
  openSheet('Acknowledge critical results', `<ul>${oc.map(e => `<li><b>${esc(crits(e).map(c => c.l + ' ' + c.v).join(', '))}</b> · ${esc(fDT(e.at))}</li>`).join('')}</ul>
  <label class="f full"><span>Action taken / who was informed</span><textarea name="note" rows="3" required placeholder="e.g. Repeated sample, informed Dr …, started …"></textarea></label>`, async vals => {
    if (!vals.note) throw userErr('Write the action taken or who was informed.');
    for (const e of oc) await saveEntry(e.k, { ack: { by: S.me, byName: S.myName, at: Date.now(), note: vals.note } }, e.id);
    await saveEntry('event', { at: nowL(), sig: 'Critical', text: `Critical result ${oc.map(e => crits(e).map(c => c.l + ' ' + c.v).join(', ') + ' (' + fDT(e.at) + ')').join('; ')} — action: ${vals.note}` }).catch(() => { });
    await DB.doc(U('cases/') + S.caseId).update({ critOpen: false }).catch(() => { });
  });
}
// Keep the Home-screen flag (case.critOpen) in step with the real results: it clears itself once every
// critical lab/gas is acknowledged, edited to a normal value or deleted, and comes back if a new one appears.
function syncCrit() {
  const c = S.caseDoc; if (!c || !S.caseId || !S.entLoaded || !S.caseLoaded || !S.rangesLoaded || accOf() === 'viewer') return;
  const td = todoFrom(S.entries, c), want = td.crit.length > 0, js = stab(td);
  delete S.todoLocal[S.caseId];
  if (!!c.critOpen === want && stab(c.todo || null) === js) return;
  if (S.critSync === js) return; S.critSync = js;
  DB.doc(U('cases/') + S.caseId).update({ critOpen: want, todo: td }).catch(() => { S.critSync = null; });
}
// after saving a lab or gas: alert + mark the case
async function afterResult(kind, body) {
  const c = crits({ k: kind, ...body });
  if (c.length) { notifyTeam('crit', S.caseId, c.map(x => x.l + ' ' + x.v).join(', ')); await DB.doc(U('cases/') + S.caseId).update({ critOpen: true }).catch(() => { }); toast('⚠ Critical: ' + c.map(x => x.l + ' ' + x.v).join(', ') + ' — acknowledge and inform the consultant'); }
}

/* ---------- consultant rounds ---------- */
const recRow = (r = {}) => `<div class="rec"><input type="hidden" name="recd[]" value="${r.done ? '1' : ''}"><input name="rec[]" value="${esc(r.text)}" placeholder="Recommendation" aria-label="Recommendation"><button type="button" class="x" data-sact="rmrec" aria-label="Remove">×</button></div>`;
function openRound(id) {
  const cur = id ? S.entries.find(e => e.id === id) : null, v = cur ? { ...cur } : { at: nowL(), consultant: accOf() === 'consultant' ? S.cons : ((S.caseDoc || {}).consultant || '') };
  openSheet(cur ? 'Edit consultant round' : 'Consultant round', `<div class="g2">${field(['at', 'Date & time', 'dt'], v)}${consField(v, 'consultant', 'Consultant')}</div>${field(['notes', 'Assessment / comment', 'ta', 3], v)}
  <fieldset class="box"><legend>Orders & recommendations <small>each one goes to the To Do list until it is ticked off</small></legend><div id="recs">${((v.recs && v.recs.length) ? v.recs : [{}]).map(recRow).join('')}</div><p><button type="button" class="add" data-sact="addrec">+ Add recommendation</button></p></fieldset>`,
    vals => {
      consVal(vals); const t = vals['rec[]'] || [], d = vals['recd[]'] || [], old = (cur && cur.recs) || [];
      const recs = t.map((x, i) => ({ text: x, done: d[i] === '1', ...(old.find(o => o.text === x && o.done) ? { doneBy: old.find(o => o.text === x).doneBy, doneAt: old.find(o => o.text === x).doneAt } : {}) })).filter(r => r.text);
      return saveEntry('round', { at: vals.at, consultant: vals.consultant, notes: vals.notes, recs, ...cfPick(vals) }, id);
    }, { ...(cur ? { del: () => delEntry(id) } : {}), fk: 'round', fv: v });
}
const openRecs = () => sorted(E('round')).flatMap(r => (r.recs || []).map((x, i) => ({ ...x, i, rid: r.id, at: r.at, consultant: r.consultant }))).filter(x => !x.done);
async function toggleRecom(rid, i) {
  const r = S.entries.find(e => e.id === rid); if (!r) return;
  const recs = (r.recs || []).map((x, j) => j === i ? (x.done ? { text: x.text, done: false } : { ...x, done: true, doneBy: S.myName, doneAt: Date.now() }) : x);
  await saveEntry('round', { recs }, rid);
}
const recLi = x => `<li class="${x.done ? 'done' : ''}"><label class="chk"><input type="checkbox" data-act="togglerec" data-id="${esc(x.rid)}" data-i="${x.i}"${x.done ? ' checked' : ''}><span>${esc(x.text)}${x.done && x.doneBy ? ` <small class="mut">· done by ${esc(x.doneBy)}</small>` : ''}</span></label></li>`;
function tabRounds() {
  const rs = sorted(E('round'));
  return `<div class="sec">${secHead('Consultant rounds', true, '<button class="btn" data-act="add" data-k="round">+ New round</button>')}${rs.length ? rs.map(r => `<article class="rcard"><div class="sh"><div><b>${esc(fDT(r.at))}</b> · ${esc(r.consultant || 'Consultant')}</div><button class="link" data-act="edit" data-id="${esc(r.id)}">Edit</button></div>${r.notes ? `<p class="pre">${esc(r.notes)}</p>` : ''}${cfLine(r, 'round')}${(r.recs || []).length ? `<ul class="recs">${r.recs.map((x, i) => recLi({ ...x, i, rid: r.id })).join('')}</ul>` : ''}</article>`).join('') : '<p class="empty">No rounds recorded yet. Each recommendation can be ticked off when it’s done, and open ones show on the summary and in the handover.</p>'}</div>`;
}

/* ---------- unit drug list & dose calculator ---------- */
function latestWt() { const c = S.caseDoc || {}, h = hoList().find(x => numOf(x.wt)); return numOf(c.lastWt) || (h ? numOf(h.wt) : 0) || numOf(c.bw); }
function openDose() {
  const drugs = S.form.drugs || [], wt = latestWt() || '';
  openSheet('Dose calculator', `<div class="g2"><label class="f"><span>Weight (g)</span><input id="doseWt" inputmode="decimal" value="${esc(wt)}"></label><label class="f"><span>Drug</span><select id="doseDrug"><option value="">Choose…</option>${drugs.map((d, i) => `<option value="${i}">${esc(d.name)}</option>`).join('')}</select></label></div>
  <div id="doseOut" class="doseout">${drugs.length ? '<p class="mut">Choose a drug.</p>' : '<p class="empty">The unit drug list is empty. The app owner adds drugs from the Drug list page.</p>'}</div>
  ${refLinks()}<p class="hint">The calculator only multiplies the unit’s dose by the weight. Check the dose, interval and adjustments for age in your reference before prescribing.</p>`, null, { actions: '<span class="sp"></span><button type="button" class="btn" data-sact="close">Close</button>' });
}
function drawDose() {
  const out = $('#doseOut'); if (!out) return;
  const d = (S.form.drugs || [])[+$('#doseDrug').value], g = numOf($('#doseWt').value);
  if (!d || $('#doseDrug').value === '') { out.innerHTML = '<p class="mut">Choose a drug.</p>'; return; }
  const per = numOf(d.perKg), dose = per != null && g ? Math.round(per * g / 1000 * 1000) / 1000 : null;
  out.innerHTML = `<p class="big">${dose != null ? esc(dose) + ' ' + esc(d.unit || '') : '—'}</p><p>${esc(d.perKg)} ${esc(d.unit || '')}/kg × ${esc(g ? g / 1000 : '?')} kg${d.interval ? ' · ' + esc(d.interval) : ''}${d.route ? ' · ' + esc(d.route) : ''}</p>${d.notes ? `<p class="pre">${esc(d.notes)}</p>` : ''}${d.src ? `<p class="mut"><small>Source: ${esc(d.src)}</small></p>` : ''}${lookup(d.name)}`;
}
// Look-up links: open the drug in the original sources (nothing is copied into the app)
const ANMF_URL = 'https://www.seslhd.health.nsw.gov.au/services-clinics/directory/newborn-care-centre-nicu/australasian-neonatal-medicines-formulary-anmf';
const lookup = name => { const q = encodeURIComponent(String(name || '').trim()); if (!q) return ''; return `<p class="lkp"><span class="mut">Look up:</span><a href="https://www.drugs.com/search.php?searchterm=${q}" target="_blank" rel="noopener">Drugs.com</a><a href="https://search.medscape.com/search/?q=${q}" target="_blank" rel="noopener">Medscape</a><a href="${ANMF_URL}" target="_blank" rel="noopener" title="Australasian Neonatal Medicines Formulary — A–Z list">ANMF (A–Z)</a></p>`; };
const refLinks = () => (S.form.refs || []).filter(r => /^https:\/\//.test(r.url || '')).length ? `<p class="refs">${(S.form.refs || []).filter(r => /^https:\/\//.test(r.url || '')).map(r => `<a class="btn ghost" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name || 'Reference')}</a>`).join('')}</p>` : '';
const drugRow = (d = {}) => `<div class="drow"><input name="dn[]" value="${esc(d.name)}" placeholder="Drug" aria-label="Drug"><input name="dp[]" value="${esc(d.perKg)}" placeholder="Dose/kg" inputmode="decimal" aria-label="Dose per kg"><select name="du[]" aria-label="Unit">${['mg', 'mcg', 'units', 'mL', 'mmol', 'mEq'].map(u => `<option${u === (d.unit || 'mg') ? ' selected' : ''}>${u}</option>`).join('')}</select><input name="di[]" value="${esc(d.interval)}" placeholder="Interval (q12h…)" aria-label="Interval"><input name="dr[]" value="${esc(d.route)}" placeholder="Route" aria-label="Route"><input name="dt[]" value="${esc(d.notes)}" placeholder="Notes (adjust by PMA/PNA…)" aria-label="Notes"><input name="ds[]" value="${esc(d.src)}" placeholder="Source" aria-label="Source"><button type="button" class="x" data-act="rmrow" aria-label="Remove">×</button></div>`;
const refRow = (r = {}) => `<div class="g2 rrow"><input name="rn[]" value="${esc(r.name)}" placeholder="Name (e.g. NeoFax)" aria-label="Reference name"><input name="ru[]" value="${esc(r.url)}" placeholder="https://…" aria-label="Link"></div>`;
function viewDrugs() {
  const ad = S.isAdmin, ds = S.form.drugs || [];
  return `${topBar()}<section class="band"><div class="wrap"><button class="back" data-act="home">← All cases</button><h1>Unit drug list</h1><div class="notice"><label class="f"><span>Look up any drug in the original references</span><input id="lkName" placeholder="Drug name, e.g. caffeine citrate" autocomplete="off"></label><div id="lkOut"><p class="mut"><small>Opens Drugs.com, Medscape or the ANMF neonatal formulary. NeoFax and Lexicomp: use your own subscription app.</small></p></div></div>
  <p class="mut">The doses your unit uses, so the dose calculator works from them. ${ad ? 'Enter each dose per kg per dose, with its source.' : 'Only the app owner can change this list.'}</p>
  ${ad ? `<form id="drugForm"><div id="drows">${(ds.length ? ds : [{}]).map(drugRow).join('')}</div><p><button type="button" class="add" data-act="adddrug">+ Add drug</button></p>
  <h2 class="lbl" style="margin-top:18px">Reference links</h2><p class="hint">Links open in the browser; a subscription reference still needs its own sign-in.</p><div id="rrows">${((S.form.refs || []).length ? S.form.refs : [{}, {}]).map(refRow).join('')}</div><p><button type="button" class="add" data-act="addref">+ Add link</button></p>
  <div class="vact"><button class="btn" type="submit">Save list</button></div></form>`
      : (ds.length ? tbl(ds.map((d, i) => ({ ...d, id: 'd' + i })), [['Drug', d => d.name], ['Dose', d => `${d.perKg ?? ''} ${d.unit || ''}/kg`], ['Interval', d => d.interval], ['Route', d => d.route], ['Notes', d => d.notes], ['Source', d => d.src]]) : '<p class="empty">No drugs added yet.</p>') + refLinks()}
  </div></section>`;
}
function viewRanges() {
  const ad = S.isAdmin, all = [...LABS, ...GASK], D = RANGE_DEFAULTS;
  const inp = (k, f) => { const d = (D[k] || {})[f]; return `<input name="${f}_${k}" value="${esc((S.ranges[k] || {})[f] ?? '')}" inputmode="decimal" aria-label="${f}"${d != null ? ` placeholder="${d}" data-def="${d}"` : ''}${ad ? '' : ' disabled'}>`; };
  const src = k => { const d = D[k] || {}; return [d.n && `N: ${d.n}`, d.c && `C: ${d.c}`].filter(Boolean).join(' · '); };
  const empty = all.every(([k]) => !S.ranges[k] || Object.values(S.ranges[k]).every(v => v === '' || v == null));
  return `${topBar()}<section class="band"><div class="wrap"><button class="back" data-act="home">← All cases</button><h1>Normal & critical ranges</h1>
  <p class="mut">Values outside normal show in orange; outside critical show in red and raise an alert that someone must acknowledge. Leave a box empty to skip that check. ${ad ? '' : 'Only the app owner can change these.'}</p>
  ${ad ? `<div class="notice"><p><b>Guideline values</b> are shown in grey inside empty boxes. They come from published neonatal guidelines and children’s hospital lab lists (sources below) and are a starting point only — your hospital lab’s ranges and critical value list should replace them, as each analyser differs.</p><div class="vact"><button type="button" class="btn ghost" data-act="rangedef">Fill empty boxes with guideline values</button></div>${empty ? '<p class="mut"><small>Nothing is saved yet: the alerts work only after you press Save ranges.</small></p>' : ''}</div>` : ''}
  <form id="rangeForm"><div class="scroll"><table class="tb rtab"><thead><tr><th>Test</th><th>Critical low</th><th>Low</th><th>High</th><th>Critical high</th><th>Source</th></tr></thead><tbody>${all.map(([k, l]) => `<tr><th>${esc(l)}${(D[k] || {}).u ? ` <small class="mut">${esc(D[k].u)}</small>` : ''}${(D[k] || {}).note ? `<br><small class="mut rnote">${esc(D[k].note)}</small>` : ''}</th><td>${inp(k, 'cl')}</td><td>${inp(k, 'lo')}</td><td>${inp(k, 'hi')}</td><td>${inp(k, 'ch')}</td><td><small class="mut">${esc(src(k))}</small></td></tr>`).join('')}</tbody></table></div>
  ${ad ? '<div class="vact" style="margin-top:12px"><button class="btn" type="submit">Save ranges</button></div>' : ''}</form>
  <h3 style="margin-top:22px">Sources</h3><p class="mut"><small>N = normal range source · C = critical value source. Converted to the units shown with standard factors.</small></p>
  <ul class="plain srcs">${Object.entries(RANGE_SRC).map(([k, [t, u]]) => `<li><b>${k}</b> — <a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul></div></section>`;
}

/* ---------- scores & bedside calculators ---------- */
const TOOLS = [['apgar', 'APGAR', 'Birth · 1, 5, 10 min'], ['ballard', 'New Ballard', 'Gestational age'], ['bind', 'BIND', 'Bilirubin encephalopathy'], ['thompson', 'Thompson', 'HIE score'], ['sarnat', 'Modified Sarnat', 'HIE stage'], ['bp', 'Blood pressure', 'Normal range for PMA'], ['gfr', 'eGFR', 'Renal dosing']];
const closeOnly = '<span class="sp"></span><button type="button" class="btn ghost" data-sact="close">Close</button>';
const inCase = () => !!(S.caseId && S.caseDoc);
function openTools() {
  openSheet('Scores & calculators', `<div class="toolgrid">${TOOLS.map(([k, l, d]) => `<button type="button" class="tool" data-sact="tool" data-k="${k}"><b>${l}</b><small>${d}</small></button>`).join('')}</div>
  <p class="hint">${inCase() ? `Results can be saved to ${esc(S.caseDoc.name || 'this case')}’s events.` : 'Open a case first to save a result to it.'}</p>`, null, { actions: closeOnly });
}
function openScore(key) {
  const d = SCORES[key], c = S.caseDoc || {}, sex = /^f/i.test(c.sex || '') ? 'f' : 'm';
  const opt = (it, o) => { const txt = it[4] === 'sexed' ? (ctx.sex === 'f' ? o[2] : o[1]) : o[1]; if (key === 'ballard' && BALLARD_PICS.includes(it[0])) return `<label class="opt pic"><input type="radio" name="s_${it[0]}" value="${o[0]}"><b class="sn">${o[0]}</b>${ballardPic(it[0], o[0])}<span>${esc(txt)}</span></label>`; return `<label class="opt"><input type="radio" name="s_${it[0]}" value="${o[0]}"><span>${esc(txt)}</span><b>${o[0]}</b></label>`; };
  const group = (title, its) => `${title ? `<h4 class="lbl">${title}</h4>` : ''}${its.map(it => `<fieldset class="sc${key === 'ballard' && BALLARD_PICS.includes(it[0]) ? ' pics' : ''}"><legend>${esc(it[1])}</legend>${it[2].map(o => opt(it, o)).join('')}</fieldset>`).join('')}`;
  ctx = {}; ctx.sex = sex;
  const body = key === 'ballard'
    ? `<div class="g2"><label class="f"><span>Sex (for genitals)</span><select id="scSex"><option value="m"${sex === 'm' ? ' selected' : ''}>Male</option><option value="f"${sex === 'f' ? ' selected' : ''}>Female</option></select></label></div><div id="scItems">${group('Neuromuscular maturity', d.items.filter(i => i[3] === 'nm'))}${group('Physical maturity', d.items.filter(i => i[3] !== 'nm'))}</div>`
    : `${d.extra ? `<div class="g2"><label class="f"><span>${d.extra.label}</span><select name="minute">${d.extra.opts.map(o => `<option>${o}</option>`).join('')}</select></label></div>` : ''}${group('', d.items)}${d.seizure ? '<label class="chk"><input type="checkbox" id="scSz" name="sz"> Clinical seizures (or event concerning for seizure)</label>' : ''}`;
  openSheet(d.t, `${d.note ? `<p class="hint">${esc(d.note)}</p>` : ''}${body}<div id="scOut" class="doseout scout"></div><p class="mut"><small>Source: ${esc(d.src)}</small></p>`,
    inCase() ? async vals => { const r = scoreResult(key); if (!r.done) { const er = new Error('Answer every item before saving.'); er.user = true; throw er; } await saveEntry('event', { at: nowL(), text: r.text, score: { tool: key, total: r.total, v: r.v } }); toast('Saved to events'); } : null,
    inCase() ? {} : { actions: closeOnly });
  ctx.score = key; ctx.sex = sex; drawScore();
  const sb = shBody.querySelector('[type=submit]'); if (sb) sb.textContent = 'Save to events';
}
function scoreResult(key) {
  const d = SCORES[key], v = {};
  d.items.forEach(it => { const r = shBody.querySelector(`input[name="s_${it[0]}"]:checked`); if (r) v[it[0]] = +r.value; });
  const n = Object.keys(v).length, done = n === d.items.length, total = Object.values(v).reduce((a, b) => a + b, 0);
  const label = it => { const o = it[2].find(x => x[0] === v[it[0]]); return o ? (it[4] === 'sexed' ? (ctx.sex === 'f' ? o[2] : o[1]) : o[1]) : ''; };
  let head, line, sub = '';
  if (key === 'sarnat') {
    const sz = !!(shBody.querySelector('#scSz') || {}).checked, st = sarnatStage(v, sz);
    head = st.stage + (st.stage === 'Normal' ? '' : ' encephalopathy'); line = st.detail;
    sub = `Categories — consciousness ${st.cats.loc}, activity ${st.cats.act}, posture ${st.cats.posture}, tone ${st.cats.tone}, primitive reflexes ${st.cats.prim}, autonomic ${st.cats.auto}`;
  } else {
    head = `${total}${key === 'apgar' ? ' / 10' : key === 'bind' ? ' / 9' : ''}`; line = d.interp(total);
    if (key === 'ballard') { const nm = d.items.filter(i => i[3] === 'nm').reduce((a, i) => a + (v[i[0]] || 0), 0); sub = `Neuromuscular ${nm} · Physical ${total - nm}`; }
  }
  const minute = key === 'apgar' ? (shBody.querySelector('[name=minute]') || {}).value : '';
  const items = d.items.filter(it => v[it[0]] != null).map(it => `${it[1]} ${v[it[0]]} (${label(it)})`).join('; ');
  const text = `${d.t}${minute ? ` at ${minute} min` : ''}: ${key === 'sarnat' ? head : head + ' — ' + line}${key === 'sarnat' ? ' — ' + line : ''}${sub ? '. ' + sub : ''}.\n${items}`;
  return { v, n, done, total, head, line, sub, text };
}
function drawScore() {
  const out = $('#scOut'); if (!out || !ctx.score) return;
  const r = scoreResult(ctx.score), all = SCORES[ctx.score].items.length;
  out.innerHTML = `<p class="big">${esc(r.head)}</p><p>${esc(r.line)}</p>${r.sub ? `<p class="mut"><small>${esc(r.sub)}</small></p>` : ''}<p class="mut"><small>${r.done ? 'All items answered' : `${r.n} of ${all} items answered`}</small></p>`;
}
function caseGaWk() { const m = /^(\d{2})(?:\s*\+\s*(\d))?/.exec((S.caseDoc || {}).ga || ''); return m ? +m[1] + (+(m[2] || 0)) / 7 : null; }
function casePmaWk() { const p = pma((S.caseDoc || {}).ga, (S.caseDoc || {}).dob); const m = /^(\d+)\+(\d)/.exec(p || ''); return m ? +m[1] + (+m[2]) / 7 : null; }
function openBP() {
  const p = casePmaWk(), pna = (S.caseDoc && parseL(S.caseDoc.dob)) ? Math.floor((Date.now() - parseL(S.caseDoc.dob)) / 864e5) : null;
  const tbl = `<div class="scroll"><table class="tb bpt"><thead><tr><th>PMA</th><th>SBP 50/95/99</th><th>DBP 50/95/99</th><th>MAP 50/95/99</th></tr></thead><tbody>${Object.entries(DIONNE).map(([w, r]) => `<tr data-wk="${w}"><th>${w} wk</th><td>${r.sbp.join(' / ')}</td><td>${r.dbp.join(' / ')}</td><td>${r.map.join(' / ')}</td></tr>`).join('')}</tbody></table></div>`;
  ctx = {};
  openSheet('Blood pressure for PMA', `<div class="g2"><label class="f"><span>PMA (weeks)</span><input id="bpP" inputmode="decimal" value="${p ? Math.floor(p) : ''}"></label><label class="f"><span>Systolic</span><input id="bpS" inputmode="numeric"></label><label class="f"><span>Diastolic</span><input id="bpD" inputmode="numeric"></label><label class="f"><span>Mean</span><input id="bpM" inputmode="numeric" placeholder="auto from S/D"></label></div>
  ${pna != null && pna < 14 ? `<p class="warn">This baby is ${pna} day${pna === 1 ? '' : 's'} old. The table is for infants after 2 weeks of age; in the first 2 weeks BP rises day by day and depends on GA and birth weight.</p>` : ''}
  <div id="bpOut" class="doseout"></div>${tbl}
  <p class="hint">Hypertension: SBP and/or DBP persistently ≥ 95th percentile (on 3 separate readings); ≥ 99th suggests severe hypertension needing evaluation and treatment. The table gives no lower limit — judge low BP on perfusion, lactate, urine output and echo.</p>
  <p class="mut"><small>Source: Dionne JM, Abitbol CL, Flynn JT. Pediatr Nephrol 2012;27:17–32 (values after 2 weeks of age, mmHg).</small></p>`, null, { actions: closeOnly });
  ctx.bp = true; drawBP();
}
function drawBP() {
  const out = $('#bpOut'); if (!out) return;
  const p = numOf($('#bpP').value), sb = numOf($('#bpS').value), db = numOf($('#bpD').value); let mp = numOf($('#bpM').value);
  shBody.querySelectorAll('.bpt tr.on').forEach(t => t.classList.remove('on'));
  if (!p) { out.innerHTML = '<p class="mut">Enter the PMA.</p>'; return; }
  if (p < 26 || p > 44) { out.innerHTML = '<p class="warn">The table covers 26–44 weeks PMA only.</p>'; return; }
  const wk = Math.floor(p / 2) * 2, row = DIONNE[wk], auto = mp == null && sb != null && db != null;
  if (auto) mp = Math.round(db + (sb - db) / 3);
  const tr = shBody.querySelector(`.bpt tr[data-wk="${wk}"]`); if (tr) tr.classList.add('on');
  const line = (l, v, r) => `<div class="kv"><span>${l}</span><b>${v != null ? esc(v) + ' · ' + bpFlag(v, r) : `<span class="mut">50th ${r[0]} · 95th ${r[1]} · 99th ${r[2]}</span>`}</b></div>`;
  const sev = [[sb, row.sbp], [db, row.dbp]].some(([v, r]) => v != null && v >= r[2]), hi = [[sb, row.sbp], [db, row.dbp]].some(([v, r]) => v != null && v >= r[1]);
  out.innerHTML = `<p class="mut"><small>Row used: ${wk} weeks${wk !== Math.floor(p) ? ` (table steps every 2 weeks; ${Math.floor(p)} wk uses the row below)` : ''}</small></p>${line('Systolic', sb, row.sbp)}${line('Diastolic', db, row.dbp)}${line('Mean' + (auto ? ' (calculated)' : ''), mp, row.map)}${sev ? '<p class="crit">At or above the 99th percentile.</p>' : hi ? '<p class="warn">At or above the 95th percentile — repeat on 3 separate readings.</p>' : ''}`;
}
function openGFR() {
  const c = S.caseDoc || {}, ga = caseGaWk(), labs = E('lab').sort((a, b) => (b.at || '').localeCompare(a.at || '')), cr = labs.find(e => (e.v || {}).creat);
  const crv = cr ? numOf(cr.v.creat) : null, unit = crv != null && crv > 15 ? 'umol' : 'mg';
  const pna = parseL(c.dob) ? Math.floor((Date.now() - parseL(c.dob)) / 864e5) : null;
  ctx = {};
  openSheet('eGFR · renal dosing', `<div class="g2"><label class="f"><span>Length (cm)</span><input id="gL" inputmode="decimal"></label>
  <label class="f"><span>Serum creatinine${cr ? ` <small>from ${esc(fD(cr.at))}</small>` : ''}</span><input id="gC" inputmode="decimal" value="${crv != null ? esc(crv) : ''}"></label>
  <label class="f"><span>Creatinine unit</span><select id="gU"><option value="mg"${unit === 'mg' ? ' selected' : ''}>mg/dL</option><option value="umol"${unit === 'umol' ? ' selected' : ''}>µmol/L</option></select></label>
  <label class="f"><span>k constant</span><select id="gK"><option value="0.33"${ga != null && ga < 37 ? ' selected' : ''}>0.33 — preterm / low birth weight</option><option value="0.45"${ga == null || ga >= 37 ? ' selected' : ''}>0.45 — term infant</option></select></label></div>
  ${pna != null && pna < 7 ? `<p class="warn">Day ${pna} of life: creatinine still reflects the mother’s level, so eGFR is not reliable yet. Follow the trend.</p>` : ''}
  <div id="gOut" class="doseout"></div>
  <h4 class="lbl">Renal adjustment — unit drug list</h4><div id="gDrugs">${renalDrugs()}</div>
  <p class="hint">eGFR (mL/min/1.73 m²) = k × length (cm) ÷ creatinine (mg/dL). The neonatal k values were derived with the Jaffe creatinine method. The app does not change doses by itself: aminoglycosides and vancomycin are adjusted by drug levels and the interval tables in your reference.</p>
  ${refLinks()}<p class="mut"><small>Source: Schwartz GJ et al. 1976 / 1984; Brion LP et al. 1986.</small></p>`, null, { actions: closeOnly });
  ctx.gfr = true; drawGFR();
}
const renalDrugs = () => { const ds = (S.form.drugs || []).filter(d => /renal|gfr|creat|kidney|level|trough|interval/i.test(d.notes || '')); return ds.length ? `<ul class="plain">${ds.map(d => `<li><b>${esc(d.name)}</b> ${esc(d.perKg ?? '')} ${esc(d.unit || '')}/kg ${esc(d.interval || '')}<br><span class="mut">${esc(d.notes)}</span></li>`).join('')}</ul>` : `<p class="empty">No renal notes in the drug list yet. ${S.isAdmin ? 'Add them in the Notes of each drug on the Drug list page (words like “renal”, “GFR” or “levels” make them show here).' : 'The app owner can add them on the Drug list page.'}</p>`; };
function drawGFR() {
  const out = $('#gOut'); if (!out) return;
  const L = numOf($('#gL').value), raw = numOf($('#gC').value), k = +$('#gK').value, u = $('#gU').value;
  const mg = raw == null ? null : u === 'umol' ? raw / 88.4 : raw, g = schwartz(k, L, mg);
  out.innerHTML = g == null ? '<p class="mut">Enter length and creatinine.</p>' : `<p class="big">${Math.round(g * 10) / 10} <small>mL/min/1.73 m²</small></p><p class="mut"><small>${k} × ${L} cm ÷ ${Math.round(mg * 100) / 100} mg/dL${u === 'umol' ? ` (${raw} µmol/L ÷ 88.4)` : ''}</small></p>`;
}

/* ---------- fluids, TPN & GIR ---------- */
const stockSel = (name, list, val) => `<label class="f"><span>${{ sAa: 'Amino acid stock', sLip: 'Lipid stock', sNa: 'Sodium stock', sK: 'Potassium stock', dHi: 'High dextrose', dLo: 'Low dextrose' }[name]}</span><select name="${name}">${list.map(([l, v]) => `<option value="${v}"${+val === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
function openFluids(base) {
  const ho = hoList()[0], last = sorted(E('fluid'))[0], p = { ...(base || (last && last.p) || {}) };
  const d = { kg: (latestWt() || 0) / 1000 || '', tf: '', feed: '', feedsPerDay: 8, feedKcal: 0.67, other: 0, lipInTf: true, gir: '', aa: '', lip: '', na: '', k: '', ca: '', sAa: 0.1, sLip: 0.2, sNa: 0.513, sK: 2, dHi: 50, dLo: 10, ...S.stock, ...p };
  if (!base) d.kg = (latestWt() || 0) / 1000 || d.kg;
  const n = (k, l, ph = '') => `<label class="f"><span>${l}</span><input name="${k}" inputmode="decimal" value="${esc(d[k])}" placeholder="${ph}"></label>`;
  openSheet('Fluids, TPN & GIR', `<p class="hint">Weight from the last handover${ho && ho.wt ? ` (${esc(ho.wt)} g, ${esc(fD(ho.date))})` : ''}. Change anything; results update as you type.</p>
  <fieldset class="box"><legend>Patient & fluids</legend><div class="g3">${n('kg', 'Weight (kg)')}${n('tf', 'Total fluids (mL/kg/day)')}${n('feed', 'Feeds (mL/kg/day)')}${n('feedsPerDay', 'Feeds per day')}${n('feedKcal', 'Feed kcal/mL', '0.67')}${n('other', 'Other infusions (mL/day)', 'drugs, flushes')}</div>
  <label class="chk"><input type="checkbox" name="lipInTf"${d.lipInTf ? ' checked' : ''}> Count lipids inside total fluids</label></fieldset>
  <fieldset class="box"><legend>Targets per kg per day</legend><div class="g3">${n('gir', 'GIR (mg/kg/min)')}${n('aa', 'Amino acids (g)')}${n('lip', 'Lipids (g)')}${n('na', 'Sodium (mmol)')}${n('k', 'Potassium (mmol)')}${n('ca', 'Ca gluconate 10% (mL)')}</div></fieldset>
  <fieldset class="box"><legend>Stock solutions</legend><div class="g3">${stockSel('sAa', STOCKS.aa, d.sAa)}${stockSel('sLip', STOCKS.lip, d.sLip)}${stockSel('sNa', STOCKS.na, d.sNa)}${stockSel('sK', STOCKS.k, d.sK)}${stockSel('dHi', STOCKS.dHi, d.dHi)}${stockSel('dLo', STOCKS.dLo, d.dLo)}</div></fieldset>
  <div id="flOut" class="flout"></div>
  <fieldset class="box"><legend>Quick GIR check</legend><div class="g3"><label class="f"><span>Dextrose %</span><input id="qgD" inputmode="decimal"></label><label class="f"><span>Rate (mL/h)</span><input id="qgR" inputmode="decimal"></label><label class="f"><span>GIR</span><output id="qgO" class="big">—</output></label></div><p class="hint">GIR = dextrose % × mL/h ÷ (6 × kg)</p></fieldset>
  <p class="hint">This does the arithmetic only. A second person should check the order before it’s prepared.</p>`,
    async vals => { const p = readFluid(vals), r = fluidCalc(p); if (r.err && r.err.length) throw userErr(r.err[0]); await saveEntry('fluid', { at: nowL(), p, r }); toast('Fluid order saved — it fills the next handover'); },
    { fluid: true });
  drawFluids();
}
function readFluid(v) {
  const f = k => { const x = numOf(v[k]); return x == null ? 0 : x; };
  return { kg: f('kg'), tf: f('tf'), feed: f('feed'), feedsPerDay: f('feedsPerDay'), feedKcal: f('feedKcal'), other: f('other'), lipInTf: v.lipInTf === 'on', gir: f('gir'), aa: f('aa'), lip: f('lip'), na: f('na'), k: f('k'), ca: f('ca'), sAa: f('sAa'), sLip: f('sLip'), sNa: f('sNa'), sK: f('sK'), dHi: f('dHi'), dLo: f('dLo') };
}
const nm = (list, v) => (list.find(x => x[1] === v) || [''])[0];
function fluidRows(p, r) {
  const D = (l, day, h) => `<tr><th>${l}</th><td>${esc(day)}</td><td>${h != null ? esc(h) : ''}</td></tr>`;
  return `<table class="tb ftab"><thead><tr><th></th><th>mL/day</th><th>mL/h</th></tr></thead><tbody>
  ${D('Total fluids', r.tfDay, '')}${D('Feeds' + (r.perFeed ? ` (${r.perFeed} mL × ${p.feedsPerDay})` : ''), r.feedDay, '')}${r.other ? D('Other infusions', r.other, '') : ''}
  ${D(`Lipid ${nm(STOCKS.lip, p.sLip)}`, r.lipVol, r.lipRate)}
  <tr class="sub"><th>PN bag (aqueous)</th><td><b>${esc(r.bag)}</b></td><td><b>${esc(r.bagRate)}</b></td></tr>
  ${D(`· Amino acids ${nm(STOCKS.aa, p.sAa)}`, r.aaVol)}${D(`· ${nm(STOCKS.na, p.sNa)}`, r.naVol)}${D(`· ${nm(STOCKS.k, p.sK)}`, r.kVol)}${D('· Ca gluconate 10%', r.caVol)}
  ${D(`· ${nm(STOCKS.dHi, p.dHi)}`, r.hiVol)}${D(`· ${nm(STOCKS.dLo, p.dLo)}`, r.loVol)}
  </tbody></table>
  <div class="kvs"><div class="kv"><span>GIR</span><b>${esc(r.gir)} mg/kg/min</b></div><div class="kv"><span>Dextrose in bag</span><b>${esc(r.bagPct)}%</b></div><div class="kv"><span>IV fluids</span><b>${esc(r.ivTotalKg)} mL/kg/day</b></div><div class="kv"><span>Energy (approx.)</span><b>${esc(r.kcalKg)} kcal/kg/day</b></div></div>
  <p class="hint">kcal/kg: dextrose ${esc(r.kcalParts.dex)} · amino acids ${esc(r.kcalParts.aa)} · lipid ${esc(r.kcalParts.lip)} · feeds ${esc(r.kcalParts.feed)}</p>`;
}
function drawFluids() {
  const out = $('#flOut'); if (!out) return;
  const fd = new FormData(shBody), v = {}; for (const [k, x] of fd) v[k] = x;
  const p = readFluid(v), r = fluidCalc(p);
  if (r.err && r.err.length) { out.innerHTML = `<p class="err">${esc(r.err[0])}</p>`; return; }
  out.innerHTML = (r.warn.length ? `<div class="warnbox">${r.warn.map(w => `<p>⚠ ${esc(w)}</p>`).join('')}</div>` : '') + fluidRows(p, r);
}
function drawQuickGir() { const o = $('#qgO'); if (!o) return; const kg = numOf((shBody.querySelector('[name=kg]') || {}).value), g = quickGir(numOf($('#qgD').value), numOf($('#qgR').value), kg); o.textContent = g != null && isFinite(g) && g > 0 ? (Math.round(g * 100) / 100) + ' mg/kg/min' : '—'; }
const fluidText = (p, r) => `Fluids/TPN for ${p.kg} kg: TF ${p.tf} mL/kg/d (${r.tfDay} mL/d); feeds ${r.feedDay} mL/d${r.perFeed ? ` (${r.perFeed} mL × ${p.feedsPerDay})` : ''}; PN bag ${r.bag} mL/d at ${r.bagRate} mL/h = ${nm(STOCKS.aa, p.sAa)} AA ${r.aaVol} + ${nm(STOCKS.na, p.sNa)} ${r.naVol} + ${nm(STOCKS.k, p.sK)} ${r.kVol} + Ca gluc 10% ${r.caVol} + ${nm(STOCKS.dHi, p.dHi)} ${r.hiVol} + ${nm(STOCKS.dLo, p.dLo)} ${r.loVol} mL (dextrose ${r.bagPct}%); lipid ${nm(STOCKS.lip, p.sLip)} ${r.lipVol} mL/d at ${r.lipRate} mL/h; GIR ${r.gir} mg/kg/min; ~${r.kcalKg} kcal/kg/d.`;
function viewFluid(id) {
  const e = S.entries.find(x => x.id === id); if (!e) return;
  openSheet(`Fluid order ${fDT(e.at)}`, `<p class="mut">By ${esc(who(e.by, e.byName))} · weight ${esc(e.p.kg)} kg · TF ${esc(e.p.tf)} mL/kg/day · GIR target ${esc(e.p.gir)}</p>${fluidRows(e.p, e.r)}`, null,
    { entry: e, actions: `<button type="button" class="btn danger" data-sact="del">Delete</button><span class="sp"></span><button type="button" class="btn ghost" data-sact="copyfl">Copy</button><button type="button" class="btn ghost" data-sact="reusefl">New from this</button><button type="button" class="btn" data-sact="close">Close</button>`, del: () => delEntry(id) });
}

/* ---------- one screen per case ---------- */
function tabSummary(c) {
  const ho = hoList()[0], card = (t, tab, body) => body ? `<section class="scard"><div class="sh"><h3>${t}</h3>${tab ? `<button class="link" data-act="tab" data-t="${tab}">Open</button>` : ''}</div>${body}</section>` : '';
  const kv = (l, v) => v ? `<div class="kv"><span>${l}</span><b>${esc(v)}</b></div>` : '';
  const labsAsc = E('lab').sort((a, b) => (a.at || '').localeCompare(b.at || ''));
  const latest = LABS.map(([k, l]) => { let last = null, prev = null; for (const e of labsAsc) { const v = (e.v || {})[k]; if (v !== undefined && v !== '') { prev = last; last = { v, at: e.at }; } } return last ? { k, l, last, prev } : null; }).filter(Boolean);
  const trend = x => { if (!x.prev) return ''; const a = numOf(x.prev.v), b = numOf(x.last.v); return a == null || b == null || a === b ? '' : b > a ? '▲' : '▼'; };
  const gas = sorted(E('gas'))[0], resp = E('resp').filter(e => !e.stop), abx = E('abx').filter(e => !e.stop), cul = sorted(E('cul')).slice(0, 3);
  const img = IMG.map(t => sorted(E('img').filter(e => (e.type || 'Others') === t))[0]).filter(Boolean);
  const recs = openRecs(), ev = sorted(E('event')).slice(0, 3), fl = sorted(E('fluid'))[0];
  const bw = numOf(c.bw), w = ho && numOf(ho.wt), wl = wtList(), wi = ho ? wl.findIndex(x => x.id === ho.id) : -1;
  const wtTxt = w ? `${bw ? `<small class="mut wbw">BW ${esc(bw)} g</small>` : ''}${esc(w)} g${wtDelta(w, wi >= 0 ? wl[wi + 1] : wl[0]) ? wtDeltaHtml(wtDelta(w, wi >= 0 ? wl[wi + 1] : wl[0])) : ''}` : '';
  const kvr = (l, v) => v ? `<div class="kv"><span>${l}</span><b>${v}</b></div>` : '';
  return `${critBanner()}${careAlerts(c)}${probCard(c)}<div class="sumgrid">
  ${card('Now' + (ho ? ` <small class="mut">from ${esc(fD(ho.date))} ${esc(ho.shift || '')} handover</small>` : ''), 'handover', ho ? `<div class="kvs">${kvr('Weight', wtTxt)}${kv('O₂ support', resp.map(r => r.mode + (r.note ? ' ' + r.note : '')).join(', ') || ho.o2)}${kv('Feeding', [ho.fAmt, ho.fRoute, ho.fType].filter(Boolean).join(', '))}${kv('IV fluids', [ho.ivTotal, ho.ivType, ho.ivRate].filter(Boolean).join(', '))}${kv('TPN', [ho.aa && 'AA ' + ho.aa, ho.lipids && 'lipids ' + ho.lipids, ho.tpnOther].filter(Boolean).join(', '))}${kv('Lines', linesTxt(ho))}${kv('Inotropes', ho.inotropes)}</div><p class="mut"><small>${VITALS.filter(([n]) => ho[n]).map(([n, l]) => l + ' ' + esc(ho[n])).join(' · ')}</small></p>` : '<p class="empty">No handover yet.</p>')}
  ${tasksCard()}
  ${card('Consultant recommendations', 'rounds', recs.length ? `<ul class="recs">${recs.map(recLi).join('')}</ul>` : '')}
  ${card('Medications', 'handover', `${ho && (ho.meds || []).length ? `<ul class="plain">${ho.meds.map(m => `<li>${m.d ? `<b>D${esc(m.d)}</b> ` : ''}${esc(m.drug)} <span class="mut">${esc(m.dose)}</span></li>`).join('')}</ul>` : '<p class="mut">None listed in the last handover.</p>'}<button class="btn ghost" data-act="dosecalc">Dose calculator</button> <button class="btn ghost" data-act="tools">Scores & calculators</button>`)}
  ${(() => { const ga = gaWk(c), pts = ga != null ? biliPoints(c) : [], q = pts[pts.length - 1]; if (!q) return ''; const r = biliAdvice(c, ga, biliRisk(c), q.tsb, q.h, q.dsb, pts[pts.length - 2]); return card('Bilirubin', 'bili', `<p><b>${bu(q.tsb)} ${buL()}</b> at ${Math.floor(q.h)} h · <span class="${LV[r.lv][0] === 'crit' ? 'red' : ''}">${LV[r.lv][1]}</span></p><p class="mut"><small>Phototherapy ${bu(r.t.photo)} · exchange ${bu(r.t.exch)} ${buL()}</small></p>`); })()}
  ${card('Fluids & TPN', '', `${fl ? `<p><b>${esc(fDT(fl.at))}</b> · GIR ${esc(fl.r.gir)} · bag ${esc(fl.r.bagRate)} mL/h (D${esc(fl.r.bagPct)}%) · lipid ${esc(fl.r.lipRate)} mL/h · ${esc(fl.r.kcalKg)} kcal/kg</p><button class="link" data-act="viewfluid" data-id="${esc(fl.id)}">View order</button> ` : '<p class="mut">No order calculated yet.</p>'}<button class="btn ghost" data-act="fluids">Calculate fluids & GIR</button>`)}
  ${card('Antibiotics & cultures', 'rx', (abx.length || cul.length) ? `<ul class="plain">${abx.map(e => `<li><b>${esc(e.drug)}</b> day ${(days(e.start, today()) || 0) + 1}</li>`).join('')}${cul.map(e => `<li>${esc(e.type)} culture ${esc(fD(e.date))}: ${esc(e.result || 'pending')}</li>`).join('')}</ul>` : '')}
  ${card('Latest labs', 'labs', latest.length ? `<table class="tb mini"><tbody>${latest.map(x => `<tr><th>${esc(x.l)}</th><td class="n">${fv(x.k, x.last.v)} <small class="mut">${trend(x)}</small></td><td class="mut"><small>${esc(fD(x.last.at))}${x.prev ? ' · was ' + esc(x.prev.v) : ''}</small></td></tr>`).join('')}</tbody></table>` : '')}
  ${card('Latest gas', 'labs', gas ? `<p><b>${esc(fDT(gas.at))}</b> · pH ${fv('ph', gas.ph)} · pCO₂ ${fv('pco2', gas.pco2)} · HCO₃ ${fv('hco3', gas.hco3)} · BE ${fv('be', gas.be)}</p>${gas.action ? `<p class="mut">${esc(gas.action)}</p>` : ''}` : '')}
  ${card('Imaging', 'imaging', img.length ? `<ul class="plain">${img.map(e => `<li><b>${esc(e.type === 'Others' && e.other ? e.other : e.type)}</b> ${esc(fD(e.at))}${e.perf ? ` <small class="mut">· ${esc(e.perf)}</small>` : ''}: ${esc(e.findings || '')} ${attBtn(e)}</li>`).join('')}</ul>` : '')}
  ${card('Plan', 'handover', ho && ho.plan ? `<p class="pre">${esc(ho.plan)}</p>` : '')}
  ${(() => { const ne = newEvents(), list = ne.length ? ne : ev.slice().reverse(); return card(ne.length ? `New events since last handover <small class="mut">${ne.length}</small>` : 'Recent events', 'history', list.length ? `<ul class="plain evl">${list.map(e => `<li class="ev ${sigCls(e)}"><b>${esc(fDT(e.at))}</b> ${e.sig && e.sig !== 'Routine' ? `<span class="sg ${sigCls(e)}">${esc(e.sig)}</span> ` : ''}${esc(e.text)}</li>`).join('')}</ul>` : ''); })()}
  </div>`;
}


/* ---------- change log (audit): every add, edit and delete is recorded; nobody can edit these lines ---------- */
const AUD_SKIP = new Set(['upd', 'updBy', 'updByName', 'ts', 'by', 'byName', 'k', 'att', 'r', 'p', 'id']);
const audShort = v => { if (v == null || v === '') return ''; const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 160 ? s.slice(0, 157) + '…' : s; };
function audDiff(a, b) { const out = []; a = a || {}; b = b || {}; new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => { if (AUD_SKIP.has(k)) return; const x = audShort(a[k]), y = audShort(b[k]); if (x !== y) out.push({ f: k, from: x, to: y }); }); return out.slice(0, 40); }
const KLBL = { ho: 'Handover', lab: 'Lab results', gas: 'Blood gas', cul: 'Culture', bp: 'Blood product', abx: 'Antibiotic', resp: 'Respiratory support', img: 'Imaging', event: 'Event', round: 'Consultant round', voice: 'Voice record', fluid: 'Fluids order', task: 'Task', case: 'Case details', problems: 'Problem list', history: 'History' };
const entLabel = (k, v = {}) => [KLBL[k] || k, v.drug || v.product || v.type || v.mode || (v.text ? String(v.text).slice(0, 40) : '') || (v.date ? fD(v.date) : v.at ? fDT(v.at) : '')].filter(Boolean).join(' · ');
function audit(cid, act, kind, id, changes, label) {
  if (!cid || !S.me) return;
  try { DB.collection(`${S.base}cases/${cid}/audit`).doc().set(clean({ at: Date.now(), by: S.me, byName: S.myName || '', act, kind, id: id || '', label: label || '', changes: changes || [] })).catch(() => { }); } catch (e) { }
}
const msL = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const probTxt = l => (l || []).map(p => `${p.p} (${p.status || 'Active'})`).join('; ');
async function openAudit() {
  openSheet('Change log', '<p class="mut">Loading…</p>', null, { actions: closeOnly });
  let list = [];
  try { const qs = await getDocs(collection(fs, `${S.base}cases/${S.caseId}/audit`)); list = qs.docs.map(d => d.data()).sort((a, b) => (b.at || 0) - (a.at || 0)); }
  catch (e) { shBody.innerHTML = `<p class="err">Couldn’t load the change log.</p><div class="sh-actions">${closeOnly}</div>`; return; }
  const ACT = { add: ['Added', 'ok'], edit: ['Edited', 'watch'], delete: ['Deleted', 'cr'] };
  shBody.innerHTML = `<p class="hint">Every add, edit and delete in this case, newest first. Nobody can change or remove these lines.</p>${list.length ? `<ol class="audl">${list.map(x => `<li><div class="audh"><span class="acchip ${(ACT[x.act] || [])[1] || ''}">${(ACT[x.act] || [x.act])[0]}</span> <b>${esc(x.label || KLBL[x.kind] || x.kind)}</b></div><small class="mut">${esc(fDT(msL(x.at)))} · ${esc(who(x.by, x.byName))}</small>${(x.changes || []).length ? `<ul class="audc">${x.changes.map(c => `<li><code>${esc(c.f)}</code> ${c.from ? `<s>${esc(c.from)}</s> → ` : ''}${esc(c.to || '(cleared)')}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>` : '<p class="empty">No changes recorded yet — recording started with this version.</p>'}<div class="sh-actions">${closeOnly}</div>`;
}

/* ---------- antibiotic day count and review (NICE NG195 / QS75: 36 h early-onset, 48 h late-onset) ---------- */
const abxDayN = e => e.start ? (days(e.start, e.stop || today()) || 0) + 1 : null;
const abxEOS = e => { const a = parseL(e.start), b = parseL((S.caseDoc || {}).dob); return a && b ? a - b < 72 * 36e5 : false; };
const abxDue = e => e.start && !e.stop && !e.reviewed && abxDayN(e) >= 2;
const abxRevTxt = e => abxEOS(e) ? '36 h (early-onset)' : '48 h (late-onset)';
function abxCell(e) { return `<small class="mut">Started ${esc(fD(e.start) || '—')}</small><br>` + abxStat(e); }
function abxStat(e) {
  if (e.stop) return `Stopped ${esc(fD(e.stop))}<br><small class="mut">${abxDayN(e)} days in total</small>`;
  if (e.reviewed) return `<b>Day ${abxDayN(e)}</b><br><small class="mut">Reviewed ${esc(fD(e.reviewed))}${e.reviewedBy ? ' · ' + esc(e.reviewedBy) : ''}</small>`;
  if (abxDue(e)) return `<b>Day ${abxDayN(e)}</b><br><button class="btn sm warnb" data-act="abxrev" data-id="${esc(e.id)}">Review due · mark done</button>`;
  return `<b>Day ${abxDayN(e) || '—'}</b><br><small class="mut">Review at ${abxRevTxt(e)}</small>`;
}

/* ---------- central line day alerts (limits set by the unit owner) ---------- */
function lineAlerts(lines, dates) {
  const out = [];
  (lines || []).forEach(x => { const lim = +((S.alerts || {})[String(x).toLowerCase()] || 0), d = (dates || {})[x]; if (!lim || !d) return; const n = (days(d, today()) || 0) + 1; if (n >= lim) out.push({ x, n, lim, over: n > lim }); });
  return out;
}
const caseLines = c => { const h = hoList()[0]; return h ? [h.lines, { UVC: h.uvcDate, CVL: h.cvlDate, PICC: h.piccDate }] : [c.lines, c.lineDates]; };
function careAlerts(c) {
  const la = lineAlerts(...caseLines(c)), ad = E('abx').filter(abxDue);
  if (!la.length && !ad.length) return '';
  return `<div class="carel">${la.map(x => `<div class="cal ${x.over ? 'cr' : 'watch'}">${ph('warning')}<span><b>${esc(x.x)} day ${x.n}</b> — the unit limit is ${x.lim} days. Review whether this line is still needed.</span></div>`).join('')}${ad.map(e => `<div class="cal watch">${ph('syringe')}<span><b>${esc(e.drug)} · day ${abxDayN(e)}</b> — antibiotic review due at ${abxRevTxt(e)}. <button class="link" data-act="abxrev" data-id="${esc(e.id)}">Mark reviewed</button></span></div>`).join('')}</div>`;
}

/* ---------- printable paper forms: the unit's sheets, filled from the app ---------- */
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o.length ? o : [[]]; };
const padRows = (rows, n, cols) => rows.concat(Array.from({ length: Math.max(0, n - rows.length) }, () => `<tr class="blank">${'<td></td>'.repeat(cols)}</tr>`)).join('');
const sigName = e => e ? `<small class="fsig">${esc(who(e.by, e.byName))}</small>` : '';
function fHead(title) {
  const c = S.caseDoc || {};
  return `<header class="fh"><div class="flogo">${brand().logo ? `<img src="${esc(brand().logo)}" alt="">` : ''}${brand().hospital ? `<small>${esc(brand().hospital)}</small>` : ''}</div><div class="ftitle">${title}</div><div class="fid"><small>Patient Identification</small><b>${esc(c.name || '')}</b><span>MRN ${esc(c.mrn || '—')} · Bed ${esc(c.bed || '—')}</span><span>DOB ${esc(fDT(c.dob))}</span></div></header>`;
}
const fPage = (inner, code, page, cls = '') => `<section class="fpage ${cls}">${inner}<footer class="ff"><span>${esc(code || '')}</span><span>Printed ${esc(fDT(msL(Date.now())))} · ${esc(S.myName || '')}</span><span>${page ? 'Page ' + page : ''}</span></footer></section>`;
function fHist() {
  const c = S.caseDoc, ev = sorted(E('event')).reverse();
  const line = e => `<tr><td class="fdt">${esc(fD(e.at))} <small>${esc(fT(e.at))}</small></td><td>${e.sig && e.sig !== 'Routine' ? `<b>[${esc(e.sig)}]</b> ` : ''}${esc(e.text)}</td><td>${sigName(e)}</td></tr>`;
  const meta = `<div class="fmeta"><span>Name: <b>${esc(c.name)}</b></span><span>B. Wt: <b>${esc(c.bw ? c.bw + ' g' : '')}</b></span><span>DOB: <b>${esc(fDT(c.dob))}</b></span><span>DOA: <b>${esc(fDT(c.doa))}</b></span></div>`;
  const lines = e => .6 + Math.max(1, Math.ceil(String(e.text || '').length / 78) + (String(e.text || '').match(/\n/g) || []).length), pages = [[]];
  let room = 30 - Math.min(18, Math.ceil(String(c.history || '').length / 105) + (String(c.history || '').match(/\n/g) || []).length);
  const left = [];
  ev.forEach(e => { const n = lines(e); if (n > room && pages[pages.length - 1].length) { left.push(room); pages.push([]); room = 41; } pages[pages.length - 1].push(e); room -= n; }); left.push(room);
  return pages.map((ch, i) => fPage(`${fHead('Physician NICU Flow Sheet<br>History')}${meta}${i === 0 ? `<div class="fbox"><h4>History:</h4><p class="fpre">${esc(c.history || '')}</p></div>` : ''}<div class="fbox grow"><h4>Events:${i ? ' <small>(continued)</small>' : ''}</h4><table class="ft"><colgroup><col style="width:21%"><col><col style="width:19%"></colgroup><thead><tr><th>Date / time</th><th>Event</th><th>Physician</th></tr></thead><tbody>${padRows(ch.map(line), ch.length + Math.max(0, Math.floor(left[i] / 1.7)), 3)}</tbody></table></div>`, brand().flowCode, '01' + (pages.length > 1 ? ` (${i + 1}/${pages.length})` : ''))).join('');
}
function fLab() {
  const c = S.caseDoc, cols = E('lab').sort((a, b) => (a.at || '').localeCompare(b.at || ''));
  const xn = [...new Set(cols.flatMap(e => (e.x || []).map(x => x.n)))];
  const rows = [...LABS.filter(([k]) => !labHidden(k) || cols.some(e => (e.v || {})[k])).map(([k, l]) => [l, e => (e.v || {})[k]]), ...xn.map(n => [n, e => ((e.x || []).find(x => x.n === n) || {}).v])];
  return chunk(cols, 10).map(ch => { const cs = ch.concat(Array(10 - ch.length).fill(null));
    return fPage(`${fHead('Lab Sheet')}<p class="fbg">Mother Bl. gp: <b>${esc(c.motherBg || '')}</b> &nbsp;·&nbsp; Baby Blood gp: <b>${esc(c.babyBg || '')}</b></p><table class="ft lab"><colgroup><col style="width:16%">${'<col>'.repeat(10)}</colgroup><thead><tr><th class="fl">Type / Date</th>${cs.map(e => `<th>${e ? `${esc(fD(e.at))}<br><small>${esc(fT(e.at))}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th class="fl">${esc(r[0])}</th>${cs.map(e => `<td>${e ? esc(r[1](e) ?? '') : ''}</td>`).join('')}</tr>`).join('')}<tr class="fsgr"><th class="fl">Physician Signature</th>${cs.map(e => `<td>${sigName(e)}</td>`).join('')}</tr></tbody></table>`, brand().flowCode, '02'); }).join('');
}
function fGas() {
  const g = sorted(E('gas')).reverse(), cu = sorted(E('cul')).reverse(), ab = sorted(E('abx')).reverse(), rs = sorted(E('resp')).reverse(), bps = E('bp');
  const gl = e => `<tr><td class="fdt">${esc(fDT(e.at))}</td><td>${esc(e.ph ?? '')}</td><td>${esc(e.pco2 ?? '')}</td><td>${esc(e.hco3 ?? '')}</td><td>${esc(e.be ?? '')}</td><td>${esc(e.action || '')}</td><td>${sigName(e)}</td></tr>`;
  const gasT = (rows, n) => `<h4 class="fsub">Blood Gases</h4><table class="ft"><colgroup><col style="width:17%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col><col style="width:16%"></colgroup><thead><tr><th>Date &amp; time</th><th>pH</th><th>CO₂</th><th>HCO₃</th><th>BE</th><th>Action</th><th>Physician Signature</th></tr></thead><tbody>${padRows(rows.map(gl), n, 7)}</tbody></table>`;
  const parts = chunk(g, 16), extra = parts.slice(1).map(ch => fPage(`${fHead('Blood Gases')}${gasT(ch, 30)}`, brand().flowCode, '03'));
  const prod = ['PRBCs', 'Plasma', 'Plt', 'Cryo', 'Albumin'].map(p => `<tr><th class="fl">${p}</th><td>${esc(bps.filter(e => e.product === p).sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(e => fD(e.date) + (e.dose ? ' (' + e.dose + ')' : '')).join(' · '))}</td></tr>`).join('');
  const first = fPage(`${fHead('Blood Gases')}${gasT(parts[0], 16)}
    <div class="fcols"><div><h4 class="fsub">Cultures</h4><table class="ft"><colgroup><col style="width:28%"><col style="width:22%"><col></colgroup><thead><tr><th>Type</th><th>Date</th><th>Results</th></tr></thead><tbody>${padRows(cu.slice(0, 6).map(e => `<tr><td>${esc(e.type || '')}</td><td>${esc(fD(e.date))}</td><td>${esc(e.result || '')}</td></tr>`), 6, 3)}</tbody></table></div>
    <div><h4 class="fsub">Blood Products</h4><table class="ft"><colgroup><col style="width:28%"><col></colgroup><tbody>${prod}</tbody></table></div></div>
    <div class="fcols"><div><h4 class="fsub">Antibiotics History</h4><table class="ft"><colgroup><col><col style="width:26%"><col style="width:26%"></colgroup><thead><tr><th>Drug</th><th>Started</th><th>Stopped</th></tr></thead><tbody>${padRows(ab.slice(0, 8).map(e => `<tr><td>${esc(e.drug || '')}</td><td>${esc(fD(e.start))}</td><td>${esc(fD(e.stop))}</td></tr>`), 8, 3)}</tbody></table></div>
    <div><h4 class="fsub">Respiratory Support</h4><table class="ft"><colgroup><col><col style="width:28%"><col style="width:28%"></colgroup><thead><tr><th>O₂ support</th><th>Started</th><th>Stopped</th></tr></thead><tbody>${padRows(rs.slice(0, 8).map(e => `<tr><td>${esc(e.mode || '')}${e.note ? ` <small>${esc(e.note)}</small>` : ''}</td><td>${esc(fDT(e.start))}</td><td>${esc(fDT(e.stop))}</td></tr>`), 8, 3)}</tbody></table></div></div>`, brand().flowCode, '03');
  return first + extra.join('');
}
function fImg() {
  const groups = [['Echo', ['Echo']], ['Cranial U.S', ['Cranial U/S']], ['Abd. U.S', ['Abd. U/S']], ['Others', ['X-ray', 'Others']]];
  const body = groups.map(([lbl, types]) => { const rows = sorted(E('img').filter(e => types.includes(e.type || 'Others'))).reverse(), n = Math.max(6, rows.length);
    return Array.from({ length: n }, (_, i) => { const e = rows[i]; return `<tr${e ? '' : ' class="blank"'}>${i === 0 ? `<th class="fl ty" rowspan="${n}">${lbl}</th>` : ''}<td class="fdt">${e ? esc(fDT(e.at)) + (e.perf ? `<br><small>${esc(e.perf)}</small>` : '') : ''}</td><td>${e ? esc((e.type === 'X-ray' ? 'X-ray: ' : e.other ? e.other + ': ' : '') + (e.findings || '')) : ''}</td><td>${sigName(e)}</td></tr>`; }).join(''); }).join('');
  return fPage(`${fHead('Imaging')}<table class="ft img"><colgroup><col style="width:12%"><col style="width:17%"><col><col style="width:17%"></colgroup><thead><tr><th>Type</th><th>Date / Time</th><th>Findings</th><th>Physician Signature</th></tr></thead><tbody>${body}</tbody></table>`, brand().flowCode, '04');
}
function fHo(e) {
  const c = S.caseDoc, v = (l, x, w) => `<span class="fv"${w ? ` style="flex:${w}"` : ''}>${l} <b>${esc(x || '')}</b></span>`;
  const meds = (e.meds || []).slice(0, 20), half = Math.max(5, Math.ceil(meds.length / 2)), mrow = m => m ? `<td>${esc(m.d || '')}</td><td>${esc(m.drug || '')}</td><td>${esc(m.dose || '')}</td>` : '<td></td><td></td><td></td>';
  const ln = e.lines || [], box = (k, l) => `<span class="fcb">${ln.includes(k) ? '☑' : '☐'} ${l}</span>`;
  return fPage(`${fHead('NICU Physician Handover')}
  <div class="frow">${v('Name:', c.name, 3)}${v('Date:', fD(e.date) + (e.shift ? ' · ' + e.shift : ''), 2)}</div>
  <div class="frow">${v('Age:', e.age)}${v('Wt:', e.wt ? e.wt + ' g' : '')}${v('Change:', e.change)}</div>
  <div class="fbox"><h4>Brief History <small>(background)</small></h4><p class="fpre">${esc(e.hist || '')}</p></div>
  <div class="fbox"><h4>New Events <small>(situation)</small></h4><p class="fpre">${esc(e.events || '')}</p></div>
  <h4 class="fsub">Vital Signs <small>(Assessment)</small></h4><table class="ft vit"><tbody><tr><td>HR: <b>${esc(e.hr || '')}</b></td><td>BP: <b>${esc(e.bp || '')}</b></td><td>Sat: <b>${esc(e.sat || '')}</b></td></tr><tr><td>RR: <b>${esc(e.rr || '')}</b></td><td>RBS: <b>${esc(e.rbs || '')}</b></td><td>CRT: <b>${esc(e.crt || '')}</b></td></tr><tr><td>TEMP: <b>${esc(e.temp || '')}</b></td><td>UOP: <b>${esc(e.uop || '')}</b></td><td>STOOL: <b>${esc(e.stool || '')}</b></td></tr></tbody></table>
  <h4 class="fsub">Examinations <small>(Assessment)</small></h4><div class="fex"><div class="fexl">
   <p><u>CNS:</u> ${esc(e.cns || '')}</p><p class="frow">${v('OFC:', e.ofc)}${v('AF:', e.af)}${v('Fits:', e.fits)}${v('Apnea:', e.apnea)}</p>
   <p><u>Chest:</u> ${esc(e.chest || '')}</p><p><u>O₂ Support:</u> ${esc(e.o2 || '')}</p><p class="frow">${v('<u>CXR:</u>', e.cxr, 3)}${v('date:', fD(e.cxrDate), 1)}</p>
   <p><u>Abdomen:</u> ${esc(e.abd || '')}</p><p class="frow">${v('<u>CVS:</u>', e.cvs, 2)}${v('Inotropes:', e.inotropes, 2)}</p></div>
   <table class="ft fexr"><tbody><tr><th>Feeding</th><td>Amount: <b>${esc(e.fAmt || '')}</b><br>Increment: <b>${esc(e.fInc || '')}</b><br>Route: <b>${esc(e.fRoute || '')}</b><br>Type: <b>${esc(e.fType || '')}</b></td></tr>
   <tr><th>IV fluids</th><td>Total: <b>${esc(e.ivTotal || '')}</b><br>Type: <b>${esc(e.ivType || '')}</b><br>Rate: <b>${esc(e.ivRate || '')}</b></td></tr>
   <tr><th>TPN</th><td>Amino acids: <b>${esc(e.aa || '')}</b><br>Lipids: <b>${esc(e.lipids || '')}</b><br>Others: <b>${esc(e.tpnOther || '')}</b></td></tr>
   <tr><th>Venous Line</th><td>${box('CVL', 'CVL')} ${box('UVC', 'UVC')}<br>${box('PICC', 'PICC')} ${box('PC', 'PC')}${ln.includes('None') ? '<br><b>No IV line</b>' : ''}${linesTxt(e) && !ln.includes('None') ? `<br><small>${esc(linesTxt(e))}</small>` : ''}</td></tr></tbody></table></div>
  <h4 class="fsub">Medications</h4><table class="ft meds"><colgroup><col style="width:5%"><col style="width:22%"><col style="width:23%"><col style="width:5%"><col style="width:22%"><col style="width:23%"></colgroup><thead><tr><th>D.</th><th>Drug</th><th>Dose</th><th>D.</th><th>Drug</th><th>Dose</th></tr></thead><tbody>${Array.from({ length: half }, (_, i) => `<tr>${mrow(meds[i])}${mrow(meds[i + half])}</tr>`).join('')}</tbody></table>
  ${cfTxt(e, 'ho') ? `<div class="fbox"><h4>Other</h4><p class="fpre">${esc(cfTxt(e, 'ho', '\n'))}</p></div>` : ''}
  <div class="fbox"><h4>Plan <small>(Recommendations)</small></h4><p class="fpre">${esc(e.plan || '')}</p></div>
  <div class="fsigs" dir="rtl"><span>الأخصائي المسلِّم: <b>${esc(e.from || '')}</b></span><span>الأخصائي المستلم: <b>${esc(e.to || '')}</b></span><span>الوقت: <b>${esc(e.time || '')}</b></span></div>`, brand().hoCode, '', 'ho');
}
function viewForms() {
  if (!S.caseLoaded) return `${topBar()}${SKCASE()}`;
  if (!S.caseDoc) return topBar() + msg('Case not found', 'It may have been deleted, or the link is incomplete.', true);
  const sel = S.fsel = S.fsel || { hist: 1, lab: 1, gas: 1, img: 1, ho: 'last' }, hos = hoList();
  const hoPick = sel.ho === 'none' ? [] : sel.ho === 'all' ? hos.slice().reverse() : sel.ho === 'last' ? hos.slice(0, 1) : hos.filter(h => h.id === sel.ho);
  const chk = (k, l) => `<label class="chk"><input type="checkbox" data-fsel="${k}"${sel[k] ? ' checked' : ''}> ${l}</label>`;
  const pages = [sel.hist && fHist(), sel.lab && fLab(), sel.gas && fGas(), sel.img && fImg(), ...hoPick.map(fHo)].filter(Boolean).join('');
  return `<div class="fbar noprint"><button class="back" data-act="backcase">← Back to case</button><h1>Print paper forms</h1><p class="hint">The unit’s paper sheets, filled from the app for <b>${esc(S.caseDoc.name || '')}</b>. Sign each page by hand after printing. On a phone, choose “Save as PDF” in the print screen to keep a copy.</p>
  <div class="fchk">${chk('hist', 'History &amp; events · p.01')}${chk('lab', 'Lab sheet · p.02')}${chk('gas', 'Gases, cultures, blood products, antibiotics, respiratory · p.03')}${chk('img', 'Imaging · p.04')}</div>
  <label class="f"><span>Handover sheet</span><select id="fHo"><option value="none"${sel.ho === 'none' ? ' selected' : ''}>None</option><option value="last"${sel.ho === 'last' ? ' selected' : ''}>Latest handover</option><option value="all"${sel.ho === 'all' ? ' selected' : ''}>All handovers (${hos.length})</option>${hos.map(h => `<option value="${esc(h.id)}"${sel.ho === h.id ? ' selected' : ''}>${esc(fD(h.date))} ${esc(h.shift || '')}</option>`).join('')}</select></label>
  <button class="btn pbtn" data-act="print">${ph('printer')}Print / save as PDF</button></div><div class="fpages" id="fpages">${pages || '<p class="empty noprint">Choose at least one form.</p>'}</div>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (!S.forms) return;
  if (t.dataset && t.dataset.fsel) { S.fsel[t.dataset.fsel] = t.checked ? 1 : 0; render(); }
  else if (t.id === 'fHo') { S.fsel.ho = t.value; render(); }
});
function fitForms() { const f = document.getElementById('fpages'); if (f) f.style.setProperty('--z', Math.min(1, (innerWidth - 12) / 760).toFixed(3)); }
addEventListener('resize', fitForms);

/* ---------- backup: one file with every case, sheet, handover and change log ---------- */
async function buildBackup() {
  const out = { app: APP_NAME, version: 1, unit: S.unit || 'main', at: new Date().toISOString(), by: S.myName || '', cases: [] };
  for (const c of S.cases) {
    const qs = await getDocs(collection(fs, `${S.base}cases/${c.id}/entries`));
    let au = { docs: [] }; try { au = await getDocs(collection(fs, `${S.base}cases/${c.id}/audit`)); } catch (e) { }
    out.cases.push({ ...c, entries: qs.docs.map(d => ({ id: d.id, ...d.data() })), audit: au.docs.map(d => d.data()) });
  }
  out.settings = { formulary: S.form, labRanges: S.ranges, retention: S.ret, alerts: S.alerts };
  return out;
}
const bkName = () => `nicu-backup-${S.unit || 'main'}-${today()}`;
async function backupDownload(btn) {
  const old = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Preparing…'; }
  try { const blob = new Blob([JSON.stringify(await buildBackup(), null, 1)], { type: 'application/json' }); await saveFile(bkName() + '.json', blob, 'Backup file downloaded — keep it somewhere safe.'); }
  catch (e) { toast('Couldn’t make the backup. Check the connection and try again.'); }
  finally { if (btn) { btn.disabled = false; btn.textContent = old; } }
}
async function backupDrive(btn) {
  if (!DRIVE_URL) throw userErr('Google Drive is not set up.');
  const old = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Backing up…'; }
  try {
    const blob = new Blob([JSON.stringify(await buildBackup())], { type: 'application/json' });
    await driveCall({ action: 'upload', caseId: '_backup', entryId: bkName(), mime: 'application/json', ext: 'json', data: await toB64(blob) });
    S.backup = { last: Date.now(), by: S.myName || '', size: blob.size, where: 'drive' };
    await setDoc(doc(fs, U('settings/backup')), S.backup);
  } finally { if (btn) { btn.disabled = false; btn.textContent = old; } render(); }
}
async function autoBackup() {
  if (!S.isSuper || autoBackup.done || !S.bkLoaded || S.loading || !DRIVE_URL || Date.now() - (S.backup.last || 0) < 7 * DAY) return;
  autoBackup.done = true;
  try { await backupDrive(); toast('Weekly backup saved to Google Drive'); } catch (e) { toast('The weekly backup didn’t finish — open Team → Backup to try again.'); }
}

/* ---------- app lock: PIN, and fingerprint / face where the phone supports it ---------- */
const LK = (() => { try { return JSON.parse(localStorage.getItem('nicu-lock') || '{}'); } catch (e) { return {}; } })();
const lkSave = () => { try { localStorage.setItem('nicu-lock', JSON.stringify(LK)); } catch (e) { } };
let lkLast = +(localStorage.getItem('nicu-lastact') || Date.now()), lkFails = 0, lkUntil = 0, lkPin = '';
const lkOn = () => !!(LK.on && LK.hash);
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
function lkTouch() { lkLast = Date.now(); try { localStorage.setItem('nicu-lastact', String(lkLast)); } catch (e) { } }
['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(t => document.addEventListener(t, () => { if (!document.getElementById('lock')) lkTouch(); }, { passive: true, capture: true }));
function lkCheck() { if (!lkOn() || !S.u || document.getElementById('lock')) return; if (Date.now() - lkLast > (LK.min || 5) * 60000) lockNow(); }
setInterval(lkCheck, 15000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lkCheck(); });
const bioOK = async () => { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; } };
function lockNow() {
  if (!lkOn() || document.getElementById('lock')) return;
  try { fabClose(); } catch (e) { }
  const d = document.createElement('div'); d.id = 'lock'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'App locked');
  d.innerHTML = `<div class="lkc"><div class="lki">${ph('lock')}</div><h2>${APP_NAME} is locked</h2><p class="mut">Enter your PIN${LK.cred ? ' or use fingerprint / face' : ''}</p><div class="lkdots" id="lkDots">${'<i></i>'.repeat(LK.len || 4)}</div><p class="err" id="lkErr" aria-live="assertive"></p>
  <div class="lkpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'bio', 0, 'del'].map(k => k === 'bio' ? (LK.cred ? `<button data-lk="bio" aria-label="Fingerprint or face">${ph('fingerprint')}</button>` : '<span></span>') : k === 'del' ? '<button data-lk="del" aria-label="Delete">⌫</button>' : `<button data-lk="${k}">${k}</button>`).join('')}</div><button class="link" data-lk="out">Forgot the PIN? Sign out</button></div>`;
  document.body.appendChild(d); document.body.classList.add('locked'); lkPin = ''; if (document.activeElement) document.activeElement.blur();
  if (LK.cred) setTimeout(lkBio, 350);
}
function lkUnlock() { const d = document.getElementById('lock'); if (d) d.remove(); document.body.classList.remove('locked'); lkFails = 0; lkPin = ''; lkTouch(); }
function lkDots(err) { const ds = document.querySelectorAll('#lkDots i'); ds.forEach((x, i) => x.classList.toggle('on', i < lkPin.length)); const er = document.getElementById('lkErr'); if (er) er.textContent = err || ''; }
async function lkBio() {
  if (!LK.cred) return;
  try { await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64u(LK.cred) }], userVerification: 'required', timeout: 60000 } }); lkUnlock(); }
  catch (e) { lkDots(''); }
}
async function lkKey(k) {
  if (k === 'bio') return lkBio();
  if (k === 'out' && MODE === 'local') { if (confirm('Forgot the PIN? On a personal phone the only way back in is to ERASE the data on this phone, then restore it from your backup file (Settings → Restore). Erase now?') && confirm('Erase every case on this phone? This cannot be undone.')) { for (const x in LK) delete LK[x]; lkSave(); await new Promise(r => { const q = indexedDB.deleteDatabase('nicuflow-local'); q.onsuccess = q.onerror = q.onblocked = () => r(); }); location.reload(); } return; }
  if (k === 'out') { if (confirm('Sign out? You will need to sign in with your email and password again, then set a new PIN.')) { for (const x in LK) delete LK[x]; lkSave(); try { await signOut(auth); } catch (e) { } location.reload(); } return; }
  if (Date.now() < lkUntil) return lkDots(`Too many tries — wait ${Math.ceil((lkUntil - Date.now()) / 1000)} s`);
  if (k === 'del') { lkPin = lkPin.slice(0, -1); return lkDots(); }
  if (lkPin.length >= (LK.len || 4)) return;
  lkPin += k; lkDots();
  if (lkPin.length === (LK.len || 4)) {
    if (await sha(LK.salt + lkPin) === LK.hash) return lkUnlock();
    lkFails++; lkPin = ''; if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
    if (lkFails >= 5) { lkUntil = Date.now() + 30000 * (lkFails - 4); lkDots('Too many tries — wait 30 s'); } else lkDots('Wrong PIN');
  }
}
document.addEventListener('click', e => { const b = e.target.closest('#lock [data-lk]'); if (b) lkKey(b.dataset.lk); });
document.addEventListener('keydown', e => { if (!document.getElementById('lock')) return; if (/^\d$/.test(e.key)) lkKey(e.key); else if (e.key === 'Backspace') lkKey('del'); e.stopPropagation(); }, true);
async function openLockSetup() {
  const canBio = await bioOK();
  openSheet(lkOn() ? 'Change app lock' : 'Set up app lock', `<p class="hint">Locks the app on <b>this phone</b> after a few minutes without use, so patient data stays private if the phone is left on a desk or shared.</p>
  <div class="g2"><label class="f"><span>New PIN (4–6 digits)</span><input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="new-password" required></label><label class="f"><span>Repeat the PIN</span><input name="pin2" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="new-password" required></label>
  <label class="f"><span>Lock after</span><select name="min">${[1, 2, 5, 10, 15, 30].map(m => `<option value="${m}"${(LK.min || 5) === m ? ' selected' : ''}>${m} minute${m > 1 ? 's' : ''} without use</option>`).join('')}</select></label></div>
  ${canBio ? `<label class="chk"><input type="checkbox" name="bio"${LK.cred || !lkOn() ? ' checked' : ''}> Also unlock with fingerprint / face</label>` : '<p class="mut"><small>Fingerprint / face unlock isn’t available in this browser — the PIN works on its own.</small></p>'}
  <p class="mut"><small>If you forget the PIN, sign out from the lock screen and sign in again.</small></p>`, async vals => {
    const pin = String(vals.pin || ''), pin2 = String(vals.pin2 || '');
    if (!/^\d{4,6}$/.test(pin)) throw userErr('Use 4 to 6 digits.');
    if (pin !== pin2) throw userErr('The two PINs don’t match.');
    const salt = b64u(crypto.getRandomValues(new Uint8Array(16)));
    let cred = '';
    if (vals.bio) {
      try { const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: APP_NAME }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: S.email || 'nicu', displayName: S.myName || 'NICU doctor' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } }); cred = b64u(c.rawId); }
      catch (e) { toast('Fingerprint / face wasn’t set up — the PIN still works.'); }
    }
    Object.assign(LK, { on: true, hash: await sha(salt + pin), salt, len: pin.length, min: +vals.min || 5, cred }); lkSave(); lkTouch();
    toast('App lock is on'); setTimeout(render, 0);
  });
}
function openLockOff() {
  openSheet('Turn off app lock', `<label class="f"><span>Current PIN</span><input name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" required></label>`, async vals => {
    if (await sha(LK.salt + String(vals.pin || '')) !== LK.hash) throw userErr('Wrong PIN.');
    for (const x in LK) delete LK[x]; lkSave(); toast('App lock is off'); setTimeout(render, 0);
  });
}

/* ---------- v14: access levels (Editor / Viewer / Custom), set by the owner when approving ---------- */
const TAB_KINDS = { summary: ['task'], history: ['event'], rounds: ['round'], handover: ['ho', 'img'], labs: ['lab', 'gas', 'cul', 'bp', 'event'], bili: ['lab', 'event'], imaging: ['img'], rx: ['abx', 'resp', 'fluid'], voice: ['voice'] };   // lab editors may acknowledge criticals (saved as an event); handover may attach the X-ray
const accOf = () => S.isSuper ? 'editor' : (S.acc || 'editor');
const canSee = t => t === 'summary' || accOf() !== 'custom' || !!(S.pages || {})[t];
const canEditTab = t => accOf() === 'editor' || (accOf() === 'custom' && (S.pages || {})[t] === 'edit') || (accOf() === 'consultant' && t === 'rounds');
const canKind = k => accOf() === 'editor' || (accOf() === 'custom' && Object.keys(TAB_KINDS).some(t => (S.pages || {})[t] === 'edit' && TAB_KINDS[t].includes(k))) || (accOf() === 'consultant' && k === 'round');
const canCase = () => canEditTab('summary');
const kindsFor = pages => [...new Set(Object.keys(TAB_KINDS).filter(t => pages[t] === 'edit').flatMap(t => TAB_KINDS[t]))];
const ACC_L = { editor: 'Editor', viewer: 'Viewer', custom: 'Custom', consultant: 'Consultant' };
const roNote = () => toast('View-only here. Ask the app owner if you need to edit.');
// which buttons need which permission
const PERM = {
  add: b => canKind(b.dataset.k) && (!S.caseId || canEditTab(S.tab)), newho: () => canKind('ho'), probadd: canCase, probtog: canCase, probedit: canCase, editcase: canCase, newcase: canCase,
  rec: () => canKind('voice'), upl: () => canKind('voice'), abxrev: () => canKind('abx'), ackcrit: () => canKind('event'),
  togglerec: () => canKind('round'), fluids: () => canKind('fluid'), edithist: () => canEditTab('history') || canCase(), fab: () => fabItems().length > 0
};
function applyPerms() {
  if (accOf() === 'editor') return;
  app.querySelectorAll('[data-act]').forEach(b => { const f = PERM[b.dataset.act]; if (f && !f(b)) { if (b.matches('.add, #fab, .icb, .ab, .newcase, .btn, .link')) b.remove(); else b.disabled = true; } });
}
function lockSheet() {
  shBody.querySelectorAll('input, select, textarea').forEach(x => x.disabled = true);
  shBody.querySelectorAll('[type=submit], .danger').forEach(x => x.remove());
  const n = document.createElement('p'); n.className = 'notice'; n.textContent = 'View only'; shBody.prepend(n);
}
function openAccess(m, approving) {
  const cur = m.access || (approving ? '' : 'editor'), pg = m.pages || {};
  const rows = TABS.map(([k, l]) => `<tr><td><span class="accp">${tile(k, 'xs')}${esc(l)}</span></td>${['', 'view', 'edit'].map(v => `<td><input type="radio" name="pg_${k}" value="${v}" aria-label="${esc(l)}: ${v || 'hidden'}"${(pg[k] || (k === 'summary' ? 'view' : '')) === v ? ' checked' : ''}${k === 'summary' && !v ? ' disabled' : ''}></td>`).join('')}</tr>`).join('');
  openSheet(approving ? `Approve ${m.name || m.email || ''}` : `Access · ${m.name || m.email || ''}`, `<p class="hint">Choose what ${esc(m.name || 'this doctor')} can do. You can change it later from Team.</p>
  <div class="accs">${[['editor', 'Editor', 'Sees and edits everything'], ['viewer', 'Viewer', 'Sees everything, changes nothing'], ['custom', 'Custom', 'You choose the pages: view or edit'], ['consultant', 'Consultant', 'Sees their own cases; writes orders and comments in Rounds']].map(([v, l, d]) => `<label class="accopt"><input type="radio" name="access" value="${v}"${cur === v ? ' checked' : ''}><span><b>${l}</b><small>${d}</small></span></label>`).join('')}</div>
  <div id="accCustom"${cur === 'custom' ? '' : ' hidden'}><table class="acct"><thead><tr><th>Page</th><th>Hidden</th><th>View</th><th>Edit</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="hint">Summary is always visible. Editing is also checked on the server, so a view-only doctor can’t change records even from another device.</p></div>
  <div id="accCons"${cur === 'consultant' ? '' : ' hidden'}><label class="f full"><span>Which consultant is this?</span><select name="cons"><option value="">Choose…</option>${consList().map(x => `<option${x === m.cons ? ' selected' : ''}>${esc(x)}</option>`).join('')}${m.cons && !consList().includes(m.cons) ? `<option selected>${esc(m.cons)}</option>` : ''}</select></label>
  <label class="chk"><input type="checkbox" name="allCases" value="1"${m.allCases ? ' checked' : ''}> Head of department — sees every case</label>
  <p class="hint">They see the cases whose “Responsible consultant” is this name, can read every page of those cases, and can write only in Rounds (orders, recommendations and comments). Orders appear in the team’s To Do list. Add or rename consultants in Team → Consultants.</p></div>`, async vals => {
    const acc = vals.access; if (!acc) throw userErr('Choose Editor, Viewer, Custom or Consultant.');
    if (acc === 'consultant' && !vals.cons) throw userErr('Choose which consultant this is.');
    const pages = {}; if (acc === 'custom') TABS.forEach(([k]) => { const v = vals['pg_' + k] || (k === 'summary' ? 'view' : ''); if (v) pages[k] = v; });
    await updateDoc(doc(fs, 'members/' + m.id), { ...(approving ? { approved: true } : {}), access: acc, pages, kinds: acc === 'custom' ? kindsFor(pages) : [], cons: acc === 'consultant' ? vals.cons : '', allCases: acc === 'consultant' && !!vals.allCases });
    toast(approving ? `Approved as ${ACC_L[acc]}` : 'Access updated');
  });
}
document.addEventListener('change', e => { if (e.target.name === 'access') { const c = document.getElementById('accCustom'), k = document.getElementById('accCons'); if (c) c.hidden = e.target.value !== 'custom'; if (k) k.hidden = e.target.value !== 'consultant'; } });

/* ---------- v14: case outcome (status) with its own details ---------- */
const STATUSES = ['Active', 'Discharged home', 'DAMA', 'Transferred out', 'Moved within hospital', 'Died', 'Other'];
const ST_OLD = { Discharged: 'Discharged home', Transferred: 'Transferred out' };
const stOf = c => ST_OLD[c.status] || c.status || 'Active';
const OUTF = {
  'Discharged home': [['dcWt', 'Discharge weight (g)', 'n']],
  DAMA: [['damaBy', 'Form signed by', 'tx', 'Father / mother …']],
  'Transferred out': [['txTo', 'Transferred to (مكان التحويل) *', 'tx', 'Hospital name'], ['txWhy', 'Reason for transfer', 'tx']],
  'Moved within hospital': [['moveTo', 'Moved to', 'tx', 'Ward / PICU / with mother']],
  Died: [['deathCause', 'Cause of death', 'tx']],
  Other: [['outNote', 'Details', 'tx']]
};
const OUT_KEYS = ['outAt', ...Object.values(OUTF).flat().map(f => f[0])];
const ST_SHORT = { 'Discharged home': 'Discharged', DAMA: 'DAMA', 'Transferred out': 'Transferred', 'Moved within hospital': 'Moved', Died: 'Died', Other: 'Other' };
function outcomeTxt(c) {
  const s = stOf(c); if (s === 'Active') return '';
  const d = c.outAt ? fD(c.outAt) : c.archivedAt ? fD(msL(c.archivedAt)) : '';
  const to = s === 'Transferred out' ? c.txTo : s === 'Moved within hospital' ? c.moveTo : '';
  const head = (s === 'Discharged home' ? 'Discharged home' : ST_SHORT[s] || s) + (to ? ' → ' + to : '');
  return [head, s === 'Discharged home' && c.dcWt ? c.dcWt + ' g' : '', d].filter(Boolean).join(' · ');
}
function outcomeFields(v) {
  const st = stOf(v);
  return `<div class="outc"><div class="g2" data-oc-any${st === 'Active' ? ' hidden' : ''}>${field(['outAt', 'Date & time', 'dt'], v)}</div>${Object.entries(OUTF).map(([s, fs2]) => `<div class="g2" data-oc="${esc(s)}"${st === s ? '' : ' hidden'}>${fs2.map(x => field(x, v)).join('')}</div>`).join('')}</div>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (t.name !== 'status' || !t.closest('#shBody')) return;
  const box = t.closest('#shBody'); box.querySelectorAll('[data-oc]').forEach(d => d.hidden = d.dataset.oc !== t.value);
  const any = box.querySelector('[data-oc-any]'); if (any) { any.hidden = t.value === 'Active'; const i = any.querySelector('input'); if (i && !i.value && t.value !== 'Active') i.value = nowL(); }
});

/* ---------- v14: unit branding (logo, names, form codes) — set by the owner per NICU ---------- */

function brand() {
  if (S.brandSet) return S.brand || {};
  return {};
}
function logoData(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, 360 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/png')); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(userErr('That file isn’t an image.')); };
    img.src = url;
  });
}
function brandSection() {
  const b = brand();
  return `<div class="sec">${secHead('Unit branding', false, '')}<form id="brandForm">
  <div class="brow"><div class="blogo">${b.logo ? `<img src="${esc(b.logo)}" alt="Unit logo">` : `<span class="mut">No logo</span>`}</div><div class="vact"><label class="btn ghost sm">${ph('upload-simple')}Upload logo<input type="file" id="brandLogo" accept="image/*" hidden></label>${b.logo ? '<button class="btn ghost sm" type="button" data-act="brandnologo">Remove logo</button>' : ''}</div></div>
  <div class="g2"><label class="f"><span>Unit name (top bar)</span><input name="unitName" value="${esc(b.unitName || '')}" placeholder="${esc(unitLabel())}"></label><label class="f"><span>Hospital name (printed forms)</span><input name="hospital" value="${esc(b.hospital || '')}"></label>
  <label class="f"><span>Flow-sheet form code</span><input name="flowCode" value="${esc(b.flowCode || '')}" placeholder="e.g. FRM-PHY-093"></label><label class="f"><span>Handover form code</span><input name="hoCode" value="${esc(b.hoCode || '')}" placeholder="e.g. FRM-PHY-092"></label></div>
  <p class="hint">Shown only to this NICU: in the top bar and on printed forms. Other NICUs and the sign-in screen stay unbranded.</p><button class="btn" type="submit">Save branding</button></form></div>`;
}
async function saveBrand(patch) {
  const b = { ...brand(), ...patch }; await setDoc(doc(fs, U('settings/branding')), b); S.brand = b; S.brandSet = true; render();
}

/* ---------- v14: page tiles (C+ style) ---------- */
const SQ = 'M32 0C7.5 0 0 7.5 0 32s7.5 32 32 32 32-7.5 32-32S56.5 0 32 0z';
const tile = (k, cls = '') => `<span class="tile t-${k} ${cls}" aria-hidden="true"><svg class="sq" viewBox="0 0 64 64"><path d="${SQ}" fill="url(#tg-${k})"/><path d="M32 1.2C9 1.2 2.4 7.8 2.4 30c8-6 18-8.5 29.6-8.5S53.6 24 61.6 30C61.6 7.8 55 1.2 32 1.2z" fill="url(#tg-shine)"/><path d="${SQ}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1"/></svg>${ph('tab-' + k, 'tg')}</span>`;
const SHORT = { rx: 'Rx' };
const SECT = { 'Lab sheet': 'labs', 'Blood gases': 'labs', 'Cultures': 'labs', 'Blood products': 'labs', 'Antibiotics': 'rx', 'Ventilation & respiratory support': 'rx', 'Events': 'history', 'History': 'history', 'Physician handover': 'handover', 'Voice handovers': 'voice', 'Bilirubin': 'bili', 'Echo': 'imaging', 'Cranial U/S': 'imaging', 'Abd. U/S': 'imaging', 'X-ray': 'imaging', 'Others': 'imaging', 'Consultant rounds': 'rounds', 'Recommendations': 'rounds' };
const KIND_TAB = { task: 'summary', event: 'history', round: 'rounds', ho: 'handover', lab: 'labs', gas: 'labs', cul: 'labs', bp: 'labs', img: 'imaging', abx: 'rx', resp: 'rx', fluid: 'rx', voice: 'voice' };
const byLine = e => e && (e.by || e.byName) ? `<small class="byn">${esc(who(e.by, e.byName))}</small>` : '';

/* ---------- v14: back to Home after the app has been in the background a while ---------- */
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  const away = hiddenAt && Date.now() - hiddenAt > 5 * 60000; hiddenAt = 0;
  if (away && location.hash && sheet.hidden && !rec && !document.getElementById('lock')) location.hash = '';
});

/* ---------- v15: text check — unapproved abbreviations, dose format, punctuation (warns; saving still allowed) ---------- */
const DOSE_U = '(?:mg\\/kg\\/day|mL\\/kg\\/day|mcg\\/kg\\/min|mg\\/kg|mcg\\/kg|mL\\/kg|mL\\/hr?|mg|mcg|g|kg|mL|ml|mmol|mEq|units?)';
const TC_SKIP = new Set(['name', 'mrn', 'bed', 'consultant', 'consultant_other', 'perf', 'cons', 'from', 'to', 'time', 'damaBy', 'txTo', 'moveTo', 'motherBg', 'babyBg', 'pin', 'pin2', 'email', 'wt', 'ofc', 'age', 'change', 'unitName', 'hospital', 'flowCode', 'hoCode', 'md', 'banned', 'allowed', 'shift', 'af', ...VITALS.map(v => v[0])]);
const tcName = el => String(el.name || '').replace(/\[\]$/, '');
// Joint Commission official "Do Not Use" list, plus two ISMP unit forms (cc, µg)
const TC_JC = [
  [/\b(\d+(?:\.\d+)?)\s?[Uu]\b/g, (m, n) => `${n} units`, '“U” for unit can be read as 0, 4 or cc'],
  [/\bI\.?U\.?(?=\s|$|[,;:)])/g, () => 'units', '“IU” can be read as IV or 10'],
  [/\b[Qq]\.?[Oo]\.?[Dd]\.?(?![A-Za-z])/g, () => 'every other day', '“QOD” can be read as QD or QID'],
  [/\b[Qq]\.?[Dd]\.?(?![A-Za-z])/g, () => 'daily', '“QD” can be read as QID'],
  [/\bMgSO4\b/gi, () => 'magnesium sulfate', '“MgSO4” can be confused with MSO4'],
  [/\bMSO4\b/gi, () => 'morphine sulfate', '“MSO4” can be confused with MgSO4'],
  [/\bMS\b/g, null, '“MS” can mean morphine or magnesium sulfate — write the full name'],
  [new RegExp('\\b(\\d+)\\.0+(?=\\s?' + DOSE_U + '\\b)', 'g'), (m, n) => n, 'Trailing zero in a dose: 1.0 mg can be read as 10 mg'],
  [/(^|[\s(=:x×])\.(\d)/g, (m, a, d) => `${a}0.${d}`, 'Missing leading zero: .5 can be read as 5'],
  [/\b(\d+(?:\.\d+)?)\s?cc\b/g, (m, n) => `${n} mL`, '“cc” can be read as U — write mL (ISMP)'],
  [/\b(\d+(?:\.\d+)?)\s?(?:µg|ug)\b/g, (m, n) => `${n} mcg`, '“µg” can be read as mg — write mcg (ISMP)']
];
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function tcUnitRules() {
  // matched as written and capitalised (pt, Pt) — not ALL CAPS, so “PT” the lab test is left alone
  return ((S.abbrev || {}).banned || []).filter(x => x.a).map(x => { const a = x.a.trim(), forms = [...new Set([a, a[0].toUpperCase() + a.slice(1)])].map(reEsc).join('|');
    return [new RegExp('(^|[^\\w])(' + forms + ')(?![\\w])', 'g'), x.use ? (m, pre) => pre + x.use : null, x.use ? `Not approved in this unit — write “${x.use}”` : 'Not approved in this unit', 'u']; });
}
const x2 = s => s.replace(/^[^\w]+/, '');   // shown text without the leading space/punctuation
const UNIT_WORDS = new Set(['mg', 'mcg', 'g', 'kg', 'ml', 'mmol', 'meq', 'units', 'unit', 'ph', 'iv', 'po', 'ng', 'og']);
function tcTidy(s, long) {
  let t = s.replace(new RegExp('(\\d)(' + DOSE_U + ')\\b', 'g'), '$1 $2').replace(/\bml\b/g, 'mL')
    .replace(/[ \t]{2,}/g, ' ').replace(/ +([,;:!?])/g, '$1').replace(/ +\.(?!\d)/g, '.')
    .replace(/([,;:])(?=[A-Za-z])/g, '$1 ').replace(/\.(?=[A-Z][a-z])/g, '. ').replace(/([a-z]{2,})\.([a-z]{2,})/g, '$1. $2')
    .replace(/\.{2,}/g, m => m.length === 3 ? m : '.').replace(/([,;:!?])\1+/g, '$1');
  if (long) t = t.replace(/(^|[.!?]\s+|\n\s*)([a-z]+)\b/g, (m, a, w, off, all) => UNIT_WORDS.has(w.toLowerCase()) || w.length < 2 || /\b(e\.g|i\.e|vs|approx|Dr)\.\s*$/i.test(all.slice(Math.max(0, off - 8), off + a.length)) ? m : a + w[0].toUpperCase() + w.slice(1));
  return t;
}
function tcScan(el) {
  const v = el.value || '', out = [];
  if (!v.trim()) return out;
  for (const [re, fix, why, kind] of [...TC_JC, ...tcUnitRules()]) {
    re.lastIndex = 0; let m;
    while ((m = re.exec(v))) { if (!m[0]) { re.lastIndex++; continue; } out.push({ el, i: m.index, len: m[0].length, txt: kind === 'u' ? m[2] : m[0].trim(), to: fix ? (kind === 'u' ? x2(fix(...m)) : fix(...m)) : null, why, jc: kind !== 'u' }); }
  }
  return out;
}
const tcOK = x => !TC_SKIP.has(tcName(x)) && !/^v_/.test(x.name) && x.inputMode !== 'decimal' && x.inputMode !== 'numeric';
const tcFields = () => [...shBody.querySelectorAll('textarea, input[type=text]')].filter(x => !x.disabled && !x.readOnly && tcOK(x));
function tcApply(it) {
  const el = it.el;
  if (it.tidy != null) el.value = tcTidy(el.value, el.tagName === 'TEXTAREA');
  else if (it.to != null) { const v = el.value, piece = v.substr(it.i, it.len), k = piece.indexOf(it.txt), keep = k > 0 ? piece.slice(0, k) : (piece.match(/^\s*/) || [''])[0]; el.value = v.slice(0, it.i) + (it.to.startsWith(keep) ? '' : keep) + it.to + v.slice(it.i + it.len); }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
function tcDraw(el) {
  const host = el.closest('label, td, .f') || el.parentNode; let box = host.querySelector(':scope > .tc');
  const iss = tcScan(el);
  if (!iss.length) { if (box) box.remove(); el.classList.remove('tcw'); return; }
  if (!box) { box = document.createElement('div'); box.className = 'tc'; host.appendChild(box); }
  el.classList.add('tcw');
  const sig = iss.map(x => x.txt + '>' + (x.to || x.tidy || '')).join('|'); if (box._sig === sig) { box._iss = iss; return; } box._sig = sig;
  box.innerHTML = iss.map((x, k) => x.tidy != null ? `<button type="button" class="tcb tid" data-k="${k}">${ph('check')}Fix spacing &amp; punctuation</button>` : x.to != null ? `<button type="button" class="tcb" data-k="${k}" title="${esc(x.why)}"><s>${esc(x.txt)}</s> → <b>${esc(String(x.to).trim())}</b></button>` : `<span class="tcb no" title="${esc(x.why)}"><s>${esc(x.txt)}</s> ${esc(x.why.split(' — ')[1] || 'write it in full')}</span>`).join('') + `<small class="tcy">${esc(iss.find(x => x.why && x.tidy == null)?.why || '')}</small>`;
  box._iss = iss;
}
let tcT = 0;
shBody.addEventListener('input', e => { const el = e.target; if (!el.matches('textarea, input[type=text]') || !tcOK(el)) return; clearTimeout(tcT); tcT = setTimeout(() => tcDraw(el), 600); });
shBody.addEventListener('focusout', e => { const el = e.target; if (el.matches && el.matches('textarea, input[type=text]') && tcOK(el)) tcDraw(el); });
shBody.addEventListener('click', e => {
  const b = e.target.closest('.tcb[data-k]'); if (b) { const box = b.closest('.tc'), it = box._iss[+b.dataset.k]; tcApply(it); tcDraw(it.el); return; }
  const p = e.target.closest('[data-tc]'); if (!p) return;
  if (p.dataset.tc === 'fix') { tcFields().forEach(el => { let guard = 0, iss; while ((iss = tcScan(el).filter(x => x.to != null || x.tidy != null)).length && guard++ < 30) tcApply(iss[iss.length - 1]); tcDraw(el); }); }
  shBody.dataset.tcok = '1'; const pn = shBody.querySelector('.tcpanel'); if (pn) pn.remove();
  shBody.requestSubmit();
});
function tcGate() {
  if (shBody.dataset.tcok) return true;
  const iss = tcFields().flatMap(tcScan).filter(x => x.tidy == null);
  if (!iss.length) return true;
  let pn = shBody.querySelector('.tcpanel'); if (!pn) { pn = document.createElement('div'); pn.className = 'tcpanel'; shBody.prepend(pn); }
  const names = [...new Set(iss.map(x => x.txt))].slice(0, 6);
  pn.innerHTML = `<b>${ph('warning')}Check before saving</b><p>${iss.length} item${iss.length > 1 ? 's' : ''} not approved for the medical record: ${names.map(n => `<code>${esc(n)}</code>`).join(' ')}</p><div class="vact"><button type="button" class="btn sm" data-tc="fix">Fix all &amp; save</button><button type="button" class="btn ghost sm" data-tc="keep">Save as it is</button><button type="button" class="link" data-act="abbrlist">Approved list</button></div>`;
  tcFields().forEach(tcDraw); sheet.querySelector('.sh-card').scrollTop = 0;
  return false;
}
// prepare text fields whenever a sheet opens
new MutationObserver(() => { if (sheet.hidden) return; delete shBody.dataset.tcok; tcFields().forEach(x => { x.spellcheck = true; x.removeAttribute('lang'); }); }).observe(shBody, { childList: true });
function reportIssues() {
  const box = document.querySelector('.report'); if (!box) return [];
  const fake = { value: box.innerText, tagName: 'DIV' };
  return [...new Set(tcScan(fake).filter(x => x.tidy == null && (x.jc ? !/leading zero|Trailing zero/.test(x.why) : true)).map(x => x.txt))];
}
function openAbbrList() {
  const a = S.abbrev || {}, jc = ['U, u → unit', 'IU → units', 'QD, q.d. → daily', 'QOD, q.o.d. → every other day', 'MS, MSO4 → morphine sulfate', 'MgSO4 → magnesium sulfate', 'Trailing zero (1.0 mg) → 1 mg', 'No leading zero (.5 mg) → 0.5 mg', 'cc → mL · µg → mcg (ISMP)'];
  openSheet('Abbreviations', `<h3 class="lbl">Approved in this unit</h3><p>${(a.allowed || []).length ? (a.allowed || []).map(x => `<span class="pill">${esc(x)}</span>`).join(' ') : '<span class="mut">The owner hasn’t added a list yet.</span>'}</p>
  <h3 class="lbl">Not approved in this unit</h3>${(a.banned || []).length ? `<ul class="abl">${a.banned.map(x => `<li><s>${esc(x.a)}</s>${x.use ? ' → <b>' + esc(x.use) + '</b>' : ''}</li>`).join('')}</ul>` : '<p class="mut">None added yet.</p>'}
  <h3 class="lbl">Never use (Joint Commission “Do Not Use” list)</h3><ul class="abl">${jc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, null, { actions: closeOnly });
}
function abbrSection() {
  const a = S.abbrev || {};
  return `<div class="sec">${secHead('Abbreviations', false, '')}<form id="abbrForm"><label class="f full"><span>Not approved in this unit — one per line, “abbreviation = write instead”</span><textarea name="banned" rows="5" placeholder="abx = antibiotics&#10;sz = seizure">${esc((a.banned || []).map(x => x.a + (x.use ? ' = ' + x.use : '')).join('\n'))}</textarea></label>
  <label class="f full"><span>Approved abbreviations — separated by commas</span><textarea name="allowed" rows="3" placeholder="RDS, TTN, NEC, PDA, CPAP, HFOV">${esc((a.allowed || []).join(', '))}</textarea></label>
  <p class="hint">Doctors see a gentle warning (and a one-tap fix) when they write a word from the first list or from the Joint Commission “Do Not Use” list, and again before saving and printing the report. They can still save. Paste your hospital’s approved list here.</p><div class="vact"><button class="btn" type="submit">Save abbreviations</button><button class="btn ghost" type="button" data-act="abbrlist">Preview the list</button></div></form></div>`;
}

/* ---------- v15: C+ tiles for the case action buttons ---------- */
const atile = (k, cls = '') => `<span class="tile a-${k} ${cls}" aria-hidden="true"><svg class="sq" viewBox="0 0 64 64"><path d="${SQ}" fill="url(#ag-${k})"/><path d="M32 1.2C9 1.2 2.4 7.8 2.4 30c8-6 18-8.5 29.6-8.5S53.6 24 61.6 30C61.6 7.8 55 1.2 32 1.2z" fill="url(#tg-shine)"/><path d="${SQ}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1"/></svg>${ph('act-' + k, 'tg')}</span>`;

function render() {
  if (lkOn() && S.u && !document.getElementById('lock') && Date.now() - lkLast > (LK.min || 5) * 60000) lockNow();
  if ([...app.querySelectorAll('audio')].some(a => !a.paused)) { S.deferred = true; return; }
  const ae = document.activeElement, fid = ae && app.contains(ae) ? ae.id : null, sel = fid ? ae.selectionStart : null;
  const ls = app.querySelector('.labscroll'), lsl = ls ? ls.scrollLeft : null, hso = document.getElementById('htabs'), hsl = hso ? hso.scrollLeft : null;
  let html;
  if (!configured) html = viewWelcome();
  else if (!S.authReady) html = `<section class="band"><div class="wrap">${SK(3)}</div></section>`;
  else if (!S.u) html = viewAuth();
  else if (!S.approved) html = viewPending();
  else if (S.view === 'team' && S.isAdmin) html = viewTeam();
  else if (S.view === 'drugs') html = viewDrugs();
  else if (S.view === 'ranges') html = viewRanges();
  else if (S.view === 'display') html = viewDisplay();
  else if (S.view === 'units' && S.isSuper) html = viewUnits();
  else if (S.view === 'todo') html = viewTodo();
  else if (S.view === 'formset') html = viewFormSet();
  else html = S.caseId ? (S.report ? viewReport() : S.forms ? viewForms() : viewCase()) : viewHome();
  app.innerHTML = html;
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); try { el.setSelectionRange(sel, sel); } catch (e) { } } }
  const nl = app.querySelector('.labscroll'); if (nl) nl.scrollLeft = lsl == null ? nl.scrollWidth : lsl;
  if (S.forms) fitForms();
  if (S.report) { const rc = document.getElementById('repChk'), iss = reportIssues(); if (rc) rc.innerHTML = iss.length ? `<div class="tcpanel"><b>${ph('warning')}Unapproved abbreviations in this report</b><p>${iss.map(n => `<code>${esc(n)}</code>`).join(' ')} — open the entries and correct them before printing.</p><button class="link" data-act="abbrlist">Approved list</button></div>` : ''; }
  applyPerms();
  const hs = document.getElementById('htabs');
  if (hs) { const on = hs.querySelector('.on'); if (S.htCentered !== S.tab && on) { hs.scrollLeft = on.offsetLeft - (hs.clientWidth - on.clientWidth) / 2; S.htCentered = S.tab; } else if (hsl != null) hs.scrollLeft = hsl; }
}

/* ---------- sheet ---------- */
let onSave = null, ctx = {};
function openSheet(title, html, save, c = {}) {
  if (ctx.onClose) ctx.onClose();
  shTitle.textContent = title; ctx = c; onSave = save;
  const acts = c.actions != null ? c.actions : `${c.del ? '<button type="button" class="btn danger" data-sact="del">Delete</button>' : ''}<span class="sp"></span><button type="button" class="btn ghost" data-sact="close">Cancel</button>${save ? '<button class="btn" type="submit">Save</button>' : ''}`;
  shBody.innerHTML = html + `<div class="sh-actions">${acts}</div>`;
  if (c.fk) { try { formTweak(c.fk, c.fv || {}); } catch (e) { } }
  if (c.att) { ctx.att = { keep: c.att.map(a => ({ ...a })), add: [], drop: [] }; drawAtts(); }
  sheet.hidden = false; document.body.classList.add('lock'); sheet.querySelector('.sh-card').scrollTop = 0;
}
function closeSheet() { if (ctx.onClose) ctx.onClose(); sheet.hidden = true; shBody.innerHTML = ''; onSave = null; ctx = {}; document.body.classList.remove('lock'); }
function field([n, l, t, o], v) {
  const val = v[n] ?? '', req = n === 'name' ? ' required' : '';
  if (t === 'ta') return `<label class="f full"><span>${l}</span><textarea name="${n}" rows="${o || 3}">${esc(val)}</textarea></label>`;
  if (t === 'sel') return `<label class="f"><span>${l}</span><select name="${n}">${o.map(x => `<option${x === val ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  const type = t === 'dt' ? 'datetime-local' : t === 'd' ? 'date' : 'text';
  return `<label class="f"><span>${l}</span><input name="${n}" type="${type}"${t === 'n' ? ' inputmode="decimal"' : ''} value="${esc(val)}"${t === 'tx' && o ? ` placeholder="${esc(o)}"` : ''} autocomplete="off"${req}></label>`;
}
const stamp = () => ({ upd: Date.now(), updBy: S.me, updByName: S.myName });
function touchCase() { DB.doc(U('cases/') + S.caseId).update(stamp()).catch(() => { }); }
async function saveEntry(kind, vals, id, pre) {
  if (!canKind(kind)) throw userErr('You have view-only access for this sheet.');
  const ref = pre || (id ? DB.doc(`${S.base}cases/${S.caseId}/entries/${id}`) : DB.collection(`${S.base}cases/${S.caseId}/entries`).doc());
  const prev = id ? S.entries.find(e => e.id === id) : null;
  const body = clean({ ...(prev || {}), ...vals, k: kind, by: (prev && prev.by) || S.me, byName: (prev && prev.byName) || S.myName, ts: (prev && prev.ts) || Date.now(), ...stamp() });
  delete body.id;
  await commit(ref.set(body)); touchCase();
  audit(S.caseId, prev ? 'edit' : 'add', kind, ref.id, prev ? audDiff(prev, body) : [], entLabel(kind, body));
  if (accOf() === 'consultant' && kind === 'round') { const [k2, txt] = roundNote(prev, body); notifyTeam(k2, S.caseId, txt); }
}
// Remove an entry's files wherever they live (voice audio and attached photos/PDFs)
async function dropAudio(caseId, e) {
  if (e.k === 'voice' || e.src) await dropBlob(caseId, e);
  for (const a of e.att || []) await dropBlob(caseId, a);
}
async function delEntry(id) {
  const e = S.entries.find(x => x.id === id); if (!e) return;
  dropAudio(S.caseId, e);
  await commit(DB.doc(`${S.base}cases/${S.caseId}/entries/${id}`).delete()); touchCase();
  audit(S.caseId, 'delete', e.k, id, audDiff(e, {}), entLabel(e.k, e));
  if (accOf() === 'consultant') notifyTeam('del', S.caseId, entLabel(e.k, e));
}
function openEntry(kind, id, preset = {}) {
  if (kind === 'lab') return openLab(id);
  if (kind === 'round') return openRound(id);
  if (kind === 'ho') return openHo(id);
  const d = DEF[kind]; if (!d) return; const cur = id ? S.entries.find(e => e.id === id) : null;
  const v = cur ? { ...cur } : { at: nowL(), date: today(), start: kind === 'resp' ? nowL() : today(), ...preset };
  const files = kind === 'img';
  openSheet((cur ? 'Edit ' : 'Add ') + d.t, `${kind === 'gas' ? aiBar('gas', false) : ''}${files ? scanBar() : ''}<div class="g2">${d.f.map(f => f[0] === 'perf' ? field(f, v).replace('name="perf"', 'name="perf" list="perfList"') + `<datalist id="perfList">${perfNames().map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : field(f, v)).join('')}</div>${kind === 'abx' ? `<div id="abxLk">${lookup(v.drug)}</div>` : ''}${files ? attBlock() : ''}`, async (vals, btn) => {
    if (!files) { await saveEntry(kind, vals, id); if (kind === 'gas') await afterResult('gas', vals); return; }
    const ref = id ? null : DB.collection(`${S.base}cases/${S.caseId}/entries`).doc();
    vals.att = await commitAtts(id || ref.id, btn); perfRemember(vals.perf);
    return saveEntry(kind, vals, id, ref || undefined);
  }, { ...(cur ? { del: () => delEntry(id) } : {}), ...(files ? { att: (cur && cur.att) || [], aiKind: 'img' } : {}), ...(kind === 'gas' ? { aiKind: 'gas' } : {}), fk: kind, fv: v });
}
function openLab(id) {
  const cur = id ? S.entries.find(e => e.id === id) : null, v = (cur && cur.v) || {}, xs = ((cur && cur.x) || []).concat([{}, {}, {}]);
  openSheet(cur ? 'Edit lab results' : 'Add lab results', `${aiBar('lab', true)}<div class="g2">${field(['at', 'Date & time', 'dt'], { at: cur ? cur.at : nowL() })}</div>${attBlock()}<p class="hint">Type the values you want on the lab sheet — or just attach the photo. Empty boxes stay blank.</p><div class="g3">${LABS.map(([k, l]) => `<label class="f"><span>${l}${(RANGE_DEFAULTS[k] || {}).u ? ` <small class="mut">${RANGE_DEFAULTS[k].u}</small>` : ''}</span><input name="v_${k}" inputmode="decimal" value="${esc(v[k])}" autocomplete="off"></label>`).join('')}</div><p class="hint">Other tests</p>${xs.map(x => `<div class="g2"><input name="xn[]" placeholder="Test" value="${esc(x.n)}" aria-label="Test name"><input name="xv[]" placeholder="Result" value="${esc(x.v)}" aria-label="Result"></div>`).join('')}`, async (vals, btn) => {
    const out = { at: vals.at, v: {}, x: [] }; LABS.forEach(([k]) => { if (vals['v_' + k]) out.v[k] = vals['v_' + k]; });
    (vals['xn[]'] || []).forEach((n, i) => { const r = (vals['xv[]'] || [])[i]; if (n && r) out.x.push({ n, v: r }); });
    if (!Object.keys(out.v).length && !out.x.length && !ctx.att.keep.length && !ctx.att.add.length) throw userErr('Enter at least one result, or attach a photo of the report.');
    const ref = id ? null : DB.collection(`${S.base}cases/${S.caseId}/entries`).doc();
    out.att = await commitAtts(id || ref.id, btn);
    await saveEntry('lab', out, id, ref || undefined); await afterResult('lab', out);
  }, { ...(cur ? { del: () => delEntry(id) } : {}), att: (cur && cur.att) || [], aiKind: 'lab', fk: 'lab', fv: cur || {} });
}
function openCase(c) {
  const v = c ? { ...c, status: stOf(c) } : { status: 'Active', doa: nowL() };
  const f = [['name', 'Name / ID', 'tx', 'Baby of …'], ['bed', 'Bed', 'tx'], ['diagnosis', 'Diagnosis', 'tx', 'Preterm 30 wk, RDS…'], ['consultant', 'Responsible consultant', 'tx', 'Dr …'], ['acuity', 'Condition', 'sel', ['', 'Stable', 'Watch', 'Critical']], ['mrn', 'MRN / file no. *', 'tx'], ['sex', 'Sex', 'sel', ['', 'Male', 'Female']], ['bw', 'Birth weight (g)', 'n'], ['ga', 'GA at birth (wk+d)', 'tx', '32+4'], ['dob', 'Date & time of birth', 'dt'], ['doa', 'Date of admission', 'dt'], ['motherBg', 'Mother blood group', 'sel', BGS], ['babyBg', 'Baby blood group', 'sel', BGS], ['status', 'Status', 'sel', STATUSES]];
  if (!c) f.push(['history', 'History', 'ta', 4]);
  openSheet(c ? 'Edit case details' : 'New case', `<div class="g2">${f.map(x => x[0] === 'consultant' ? consField(v) : field(x, v)).join('')}</div>${outcomeFields(v)}`, async vals => {
    consVal(vals);
    if (!vals.name) throw userErr('Add a name or ID.');
    vals.mrn = String(vals.mrn || '').trim();
    if (!vals.mrn) throw userErr('The MRN (medical record number) is required — it is what everyone searches by.');
    const dup = S.cases.find(x => x.id !== (c && c.id) && String(x.mrn || '').trim() === vals.mrn);
    if (dup && !confirm(`MRN ${vals.mrn} is already used by ${dup.name || 'another case'} (bed ${dup.bed || '—'}). Save anyway?`)) throw userErr('Check the MRN.');
    if (vals.status === 'Transferred out' && !vals.txTo) throw userErr('Write where the baby was transferred to.');
    OUT_KEYS.forEach(k => { const keep = k === 'outAt' ? vals.status !== 'Active' : (OUTF[vals.status] || []).some(f => f[0] === k); if (!keep) vals[k] = ''; });
    const wasActive = !c || stOf(c) === 'Active', nowActive = vals.status === 'Active';
    if (wasActive && !nowActive) vals.archivedAt = Date.now();
    if (nowActive) vals.archivedAt = null;
    if (c) { await commit(DB.doc(U('cases/') + c.id).update({ ...vals, ...stamp() })); audit(c.id, 'edit', 'case', c.id, audDiff(c, { ...c, ...vals }), 'Case details'); }
    else { const id = newId(); await commit(DB.doc(U('cases/') + id).set(clean({ ...vals, by: S.me, created: Date.now(), ...stamp() }))); audit(id, 'add', 'case', id, [], 'Case created'); S.tab = 'history'; location.hash = id; }
  }, c ? { del: async () => { audit(c.id, 'delete', 'case', c.id, [], 'Case deleted'); for (const e of S.entries) await delEntry(e.id).catch(() => { }); await commit(DB.doc(U('cases/') + c.id).delete()); location.hash = ''; }, fk: 'case', fv: v } : { fk: 'case', fv: v });
}
function openHist() { openSheet('Edit history', `<label class="f full"><span>History</span><textarea name="history" rows="12">${esc(S.caseDoc.history)}</textarea></label>`, vals => { audit(S.caseId, 'edit', 'history', '', audDiff({ history: S.caseDoc.history || '' }, { history: vals.history || '' }), 'History'); return commit(DB.doc(U('cases/') + S.caseId).update({ history: vals.history || '', ...stamp() })); }); }

/* ---------- handover ---------- */
const medRow = (m = {}) => `<div class="med"><input name="md[]" value="${esc(m.d)}" placeholder="D." inputmode="numeric" aria-label="Day"><input name="mdrug[]" value="${esc(m.drug)}" placeholder="Drug" aria-label="Drug"><input name="mdose[]" value="${esc(m.dose)}" placeholder="Dose" aria-label="Dose"><button type="button" class="x" data-sact="rmmed" aria-label="Remove drug">×</button></div>`;
function hoForm(v, note) {
  const i = (n, l, a = '') => `<label class="f"><span>${l}</span><input name="${n}" value="${esc(v[n])}" ${a} autocomplete="off"></label>`;
  const ta = (n, l, r = 2) => `<label class="f full"><span>${l}</span><textarea name="${n}" rows="${r}">${esc(v[n])}</textarea></label>`;
  const box = (t, x) => `<fieldset class="box"><legend>${t}</legend>${x}</fieldset>`;
  const ap = S.caseDoc ? probsActive(S.caseDoc) : [];
  return `${note ? `<p class="notice">${esc(note)}</p>` : ''}${ap.length ? `<div class="hoprob"><b>Active problems</b> ${ap.map(p => `<span class="pchip ${(PSTAT.find(x => x[0] === p.status) || PSTAT[0])[1]}">${esc(p.p)}${p.status === 'Improving' ? ' ↗' : ''}</span>`).join('')}</div>` : ''}
  <div class="g2">${i('date', 'Date', 'type="date"')}<label class="f"><span>Shift</span><select name="shift">${['Day', 'Night'].map(s => `<option${s === v.shift ? ' selected' : ''}>${s}</option>`).join('')}</select></label></div>
  <div class="g3">${i('age', 'Age')}${i('wt', 'Wt (g)', 'inputmode="decimal" id="hoWt"')}${i('change', v.prevWt ? `Change vs ${esc(v.prevWt)} g${v.prevWtAt ? ' (' + esc(fD(v.prevWtAt).slice(0, 5)) + ')' : ''}` : 'Change (auto)', 'id="hoCh" readonly tabindex="-1"')}</div><input type="hidden" name="prevWt" id="hoPrev" value="${esc(v.prevWt)}"><input type="hidden" name="prevWtAt" value="${esc(v.prevWtAt)}">
  <div class="g2">${ta('hist', 'Brief history (background)', 3)}${ta('events', 'New events (situation)', 3)}</div>
  ${box('Vital signs <small>assessment</small>', `<div class="g3">${VITALS.map(([n, l]) => i(n, l, `placeholder="${esc(VPH[n] || '')}" enterkeyhint="next"`)).join('')}</div>`)}
  ${box('Examinations <small>assessment</small>', `<div class="g2">${ta('cns', 'CNS', 1)}</div><div class="g4">${i('ofc', 'OFC')}${i('af', 'AF')}${i('fits', 'Fits')}${i('apnea', 'Apnea')}</div><div class="g2">${ta('chest', 'Chest', 1)}${i('o2', 'O₂ support', 'list="o2list"')}<datalist id="o2list">${O2_MODES.filter(x => x !== 'Other').map(x => `<option value="${x}">`).join('')}</datalist>${''}${i('cxr', 'CXR')}${i('cxrDate', 'CXR date', 'type="date"')}${attMini('X-ray photo')}${ta('abd', 'Abdomen', 1)}${i('cvs', 'CVS')}${i('inotropes', 'Inotropes')}</div>`)}
  ${box('Feeding', `<div class="g4">${i('fAmt', 'Amount')}${i('fInc', 'Increment')}${i('fRoute', 'Route')}${i('fType', 'Type')}</div>`)}
  ${box('IV fluids', `<div class="g3">${i('ivTotal', 'Total')}${i('ivType', 'Type')}${i('ivRate', 'Rate')}</div>`)}
  ${box('TPN', `<div class="g3">${i('aa', 'Amino acids')}${i('lipids', 'Lipids')}${i('tpnOther', 'Others')}</div>`)}
  ${box('Venous line', lineBox(v, i))}
  ${box('Medications', `<div id="meds">${(v.meds && v.meds.length ? v.meds : [{}]).map(medRow).join('')}</div><p><button type="button" class="add" data-sact="addmed">+ Add drug</button></p>`)}
  <div class="g2">${ta('plan', 'Plan (recommendations)', 3)}</div>
  <div class="g3">${i('from', 'Handing over')}${i('to', 'Receiving')}${i('time', 'Time', 'type="time"')}</div>`;
}
const LINES = [['None', 'No IV line'], ['PC', 'Peripheral (PC)'], ['UVC', 'UVC'], ['CVL', 'CVL'], ['PICC', 'PICC']];
function lineBox(v, i) {
  const on = x => (v.lines || []).includes(x), d = (x, h) => `<div class="lnx" data-ln="${x}"${on(x) ? '' : ' hidden'}>${h}</div>`;
  return `<div class="checks">${LINES.map(([x, l]) => `<label class="chk"><input type="checkbox" name="lines[]" value="${x}" data-line="${x}"${on(x) ? ' checked' : ''}>${l}</label>`).join('')}</div>
  ${d('UVC', `<div class="g3">${i('uvcSize', 'UVC size (Fr)', 'inputmode="decimal"')}${i('uvcFixed', 'Fixed at (cm)', 'inputmode="decimal"')}${i('uvcDate', 'UVC inserted', 'type="date"')}</div>`)}
  ${d('CVL', `<div class="g3">${i('cvlDate', 'CVL inserted', 'type="date"')}</div>`)}${d('PICC', `<div class="g3">${i('piccDate', 'PICC inserted', 'type="date"')}</div>`)}`;
}
// "UVC 5 Fr at 8 cm (day 4) · PICC (day 2)" — line day counts from the insertion date as day 1
function linesTxt(e) {
  const ls = e.lines || []; if (ls.includes('None')) return 'No IV line'; if (!ls.length) return '';
  const dy = dt => dt ? ` · inserted ${fD(dt)}, day ${(days(dt, e.date || today()) || 0) + 1}` : '';
  return ls.map(x => x === 'UVC' ? `UVC${e.uvcSize ? ' ' + e.uvcSize + ' Fr' : ''}${e.uvcFixed ? ' fixed at ' + e.uvcFixed + ' cm' : ''}${dy(e.uvcDate)}` : x === 'CVL' ? 'CVL' + dy(e.cvlDate) : x === 'PICC' ? 'PICC' + dy(e.piccDate) : x === 'PC' ? 'Peripheral cannula' : x).join('; ');
}
const wtChange = (w, p) => { const a = numOf(w), b = numOf(p); if (!a || !b) return ''; const d = Math.round(a - b); return `${d > 0 ? '+' : ''}${d} g (${d > 0 ? '+' : ''}${Math.round(d / b * 1000) / 10}%)`; };
function packHo(vals) {
  const md = vals['md[]'] || [], dr = vals['mdrug[]'] || [], ds = vals['mdose[]'] || [];
  const out = { ...vals, meds: dr.map((d, i) => ({ d: md[i] || '', drug: d, dose: ds[i] || '' })).filter(m => m.drug), lines: vals['lines[]'] || [] };
  ['md[]', 'mdrug[]', 'mdose[]', 'lines[]'].forEach(k => delete out[k]);
  if (out.lines.includes('None')) out.lines = ['None'];
  if (!out.lines.includes('UVC')) ['uvcSize', 'uvcFixed', 'uvcDate'].forEach(k => delete out[k]);
  if (!out.lines.includes('CVL')) delete out.cvlDate; if (!out.lines.includes('PICC')) delete out.piccDate;
  out.change = wtChange(out.wt, out.prevWt);
  return out;
}
function openHo(id) {
  const hs = hoList(), cur = id ? hs.find(h => h.id === id) : null; let v, note = '';
  if (cur) { v = { ...cur }; const before = hs.slice(hs.indexOf(cur) + 1).find(h => numOf(h.wt)); v.prevWt = before ? before.wt : ''; v.prevWtAt = before ? before.date : ''; }
  else {
    const last = hs[0]; v = last ? clean(last) : {};
    ['id', 'k', 'by', 'byName', 'ts', 'upd', 'updBy', 'updByName', 'events', 'from', 'to', 'time', 'wt', 'change', ...VITALS.map(x => x[0])].forEach(k => delete v[k]);
    const t = today(), gap = last ? Math.max(0, days(last.date, t) || 0) : 0;
    if (Array.isArray(v.meds)) v.meds = v.meds.map(m => ({ ...m, d: /^\d+$/.test(m.d || '') ? String(+m.d + gap) : m.d }));
    Object.assign(v, { date: t, shift: shiftNow(), hist: v.hist || S.caseDoc.history || '', from: S.myName || '', age: ageStr(S.caseDoc.dob), prevWt: (hs.find(h => numOf(h.wt)) || {}).wt || '', prevWtAt: (hs.find(h => numOf(h.wt)) || {}).date || '' });
    const ne = newEvents();
    if (ne.length) v.events = ne.map(e => `${fD(e.at)} ${fT(e.at)}${e.sig && e.sig !== 'Routine' ? ' [' + e.sig + ']' : ''} ${e.text}`).join('\n');
    if (last) note = `Carried forward from ${fD(last.date)} ${last.shift || ''} shift. Vitals and weight are cleared${ne.length ? `; ${ne.length} event${ne.length > 1 ? 's' : ''} since then ${ne.length > 1 ? 'were' : 'was'} added to New events` : ''} — review every field before saving.`;
    const xr = sorted(E('img').filter(e => e.type === 'X-ray'))[0];
    if (xr && (!v.cxrDate || (xr.at || '').slice(0, 10) >= v.cxrDate)) { v.cxr = xr.findings || v.cxr; v.cxrDate = (xr.at || '').slice(0, 10); }
    const fl = sorted(E('fluid'))[0];
    if (fl && (!last || (fl.at || '').slice(0, 10) >= last.date)) Object.assign(v, { ivTotal: `${fl.p.tf} mL/kg/d (IV ${fl.r.ivTotalKg})`, ivType: `PN D${fl.r.bagPct}%`, ivRate: `${fl.r.bagRate} mL/h`, aa: `${fl.p.aa} g/kg/d`, lipids: `${fl.p.lip} g/kg/d (${fl.r.lipRate} mL/h)`, tpnOther: `GIR ${fl.r.gir}; Na ${fl.p.na}, K ${fl.p.k} mmol/kg; Ca gluc ${fl.p.ca} mL/kg` });
  }
  const recs = cur ? [] : openRecs();
  const recBox = recs.length ? `<div class="notice"><b>Open consultant recommendations</b><ul>${recs.map(x => `<li>${esc(x.text)} <small class="mut">· ${esc(x.consultant || '')} ${esc(fD(x.at))}</small></li>`).join('')}</ul></div>` : '';
  openSheet(cur ? 'Edit handover' : 'New handover', recBox + hoForm(v, note), async (vals, btn) => {
    const packed = packHo(vals);
    if (ctx.att && ctx.att.add.length) {
      const ref = DB.collection(`${S.base}cases/${S.caseId}/entries`).doc(), att = await commitAtts(ref.id, btn);
      await saveEntry('img', { type: 'X-ray', at: packed.cxrDate && packed.cxrDate !== today() ? packed.cxrDate + 'T00:00' : nowL(), findings: packed.cxr || '', att }, null, ref);
    }
    await saveEntry('ho', packed, id);
    const w = numOf(packed.wt), newest = hoList()[0];
    if (!newest || (packed.date || '') >= (newest.date || '')) DB.doc(U('cases/') + S.caseId).update(clean({ ...(w ? { lastWt: w, lastWtDate: packed.date || today() } : {}), lines: packed.lines || [], lineDates: { UVC: packed.uvcDate || '', CVL: packed.cvlDate || '', PICC: packed.piccDate || '' } })).catch(() => { });
  }, { ...(cur ? { del: () => delEntry(id) } : {}), att: [], fk: 'ho', fv: v });
}
function hoText(e) {
  const c = S.caseDoc || {}, j = (a, s = ' · ') => a.filter(x => x && !/: ?$/.test(x)).join(s), kv = (l, v) => v ? `${l} ${v}` : '';
  return [
    `NICU handover — Bed ${c.bed || '—'} · ${c.name || ''}`,
    j([fD(e.date), e.shift ? e.shift + ' shift' : '', kv('Age', e.age), e.wt ? `Wt ${e.wt} g${e.change ? ' (' + e.change + ')' : ''}` : '']),
    e.events && 'S — New events: ' + e.events,
    e.hist && 'B — History: ' + e.hist,
    'A — ' + j(VITALS.map(([n, l]) => kv(l, e[n]))),
    j([kv('CNS:', e.cns), kv('OFC', e.ofc), kv('AF', e.af), kv('Fits', e.fits), kv('Apnea', e.apnea)]),
    j([kv('Chest:', e.chest), kv('O₂:', e.o2), e.cxr ? `CXR: ${e.cxr}${e.cxrDate ? ' (' + fD(e.cxrDate) + ')' : ''}` : '']),
    j([kv('Abdomen:', e.abd), kv('CVS:', e.cvs), kv('Inotropes:', e.inotropes)]),
    j([kv('Feeding:', j([e.fAmt, e.fInc && 'incr ' + e.fInc, e.fRoute, e.fType], ', '))]),
    j([kv('IV fluids:', j([e.ivTotal, e.ivType, e.ivRate], ', ')), kv('TPN:', j([e.aa && 'AA ' + e.aa, e.lipids && 'lipids ' + e.lipids, e.tpnOther], ', '))]),
    linesTxt(e) ? 'Lines: ' + linesTxt(e) : '',
    (e.meds || []).length ? 'Meds: ' + e.meds.map(m => j([m.d && 'D' + m.d, m.drug, m.dose], ' ')).join('; ') : '',
    e.plan && 'R — Plan: ' + e.plan,
    j([e.from && 'From ' + e.from, e.to && 'to ' + e.to, e.time])
  ].filter(x => x && x !== 'A — ').join('\n');
}
function viewHo(id) {
  const e = S.entries.find(x => x.id === id); if (!e) return;
  const kv = (l, v) => v ? `<div class="kv"><span>${l}</span><b>${esc(v)}</b></div>` : '';
  const blk = (l, v) => v ? `<div class="blk"><span>${l}</span><p>${esc(v)}</p></div>` : '';
  const grp = (t, x) => x.trim() ? `<h4 class="vh2">${t}</h4>${x}` : '';
  const html = `<div class="kvs">${kv('Date', fD(e.date))}${kv('Shift', e.shift)}${kv('Age', e.age)}${kv('Wt', e.wt ? e.wt + ' g' : '')}${kv('Change', e.change)}</div>
  ${blk('Brief history (background)', e.hist)}${blk('New events (situation)', e.events)}
  ${grp('Vital signs', `<div class="kvs">${VITALS.map(([n, l]) => kv(l, e[n])).join('')}</div>`)}
  ${grp('Examinations', `${blk('CNS', e.cns)}<div class="kvs">${kv('OFC', e.ofc)}${kv('AF', e.af)}${kv('Fits', e.fits)}${kv('Apnea', e.apnea)}</div>${blk('Chest', e.chest)}<div class="kvs">${kv('O₂ support', e.o2)}${kv('CXR', e.cxr)}${kv('CXR date', fD(e.cxrDate))}</div>${blk('Abdomen', e.abd)}<div class="kvs">${kv('CVS', e.cvs)}${kv('Inotropes', e.inotropes)}</div>`)}
  ${grp('Feeding · fluids · TPN', `<div class="kvs">${kv('Feed amount', e.fAmt)}${kv('Increment', e.fInc)}${kv('Route', e.fRoute)}${kv('Type', e.fType)}${kv('IV total', e.ivTotal)}${kv('IV type', e.ivType)}${kv('IV rate', e.ivRate)}${kv('Amino acids', e.aa)}${kv('Lipids', e.lipids)}${kv('TPN others', e.tpnOther)}${kv('Venous line', linesTxt(e))}</div>`)}
  ${(e.meds || []).length ? `<h4 class="vh2">Medications</h4><div class="scroll"><table class="tb"><thead><tr><th>D.</th><th>Drug</th><th>Dose</th></tr></thead><tbody>${e.meds.map(m => `<tr><td>${esc(m.d)}</td><td>${esc(m.drug)}</td><td>${esc(m.dose)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  ${cfPairs(e, 'ho').length ? grp('More', `<div class="kvs">${cfPairs(e, 'ho').map(([l, x]) => kv(esc(l), x)).join('')}</div>`) : ''}
  ${grp('Plan (recommendations)', blk('', e.plan))}
  <div class="kvs" style="margin-top:14px">${kv('Handing over', e.from || who(e.by, e.byName))}${kv('Receiving', e.to)}${kv('Time', e.time)}</div>`;
  openSheet(`Handover ${fD(e.date)} · ${e.shift || ''}`, html, null, { entry: e, actions: `<button type="button" class="btn ghost" data-sact="copyho">Copy as text</button><span class="sp"></span><button type="button" class="btn ghost" data-sact="editho">Edit</button><button type="button" class="btn" data-sact="close">Close</button>` });
}

/* ---------- voice: background recorder (red bar on top) or upload ---------- */
// Recording keeps running while you move between tabs, cases and sheets; the red bar shows the time.
let rec = null;
const recSecs = () => !rec ? 0 : Math.floor((rec.acc + (rec.paused ? 0 : Date.now() - rec.t0)) / 1000);
const mmss = s => pad(Math.floor(s / 60)) + ':' + pad(s % 60);
function recBar() {
  let el = document.getElementById('recBar');
  if (!rec) { if (el) el.remove(); document.body.classList.remove('recording'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'recBar'; el.setAttribute('role', 'status'); document.body.appendChild(el); document.body.classList.add('recording'); }
  if (rec.state === 'done' || rec.state === 'stopping') {
    el.className = 'unsaved';
    el.innerHTML = `<span class="rdot" aria-hidden="true"></span><span class="rname">Not saved <b>${mmss(Math.round(rec.acc / 1000))}</b> · ${esc(rec.caseName)}</span><button type="button" data-rec="discard">Discard</button><button type="button" class="rstop" data-rec="save">Save</button>`;
    return;
  }
  el.className = rec.paused ? 'paused' : '';
  el.innerHTML = `<span class="rdot" aria-hidden="true"></span><button type="button" class="rname" data-rec="go" title="Open this case">${rec.paused ? 'Paused' : 'REC'} <b id="recT">${mmss(recSecs())}</b> · ${esc(rec.caseName)}</button>
  ${rec.mr.pause ? `<button type="button" data-rec="pause" aria-label="${rec.paused ? 'Resume' : 'Pause'}">${rec.paused ? '▶' : '❚❚'}</button>` : ''}<button type="button" class="rstop" data-rec="stop">■ Stop</button>`;
}
async function keepAwake() { try { if (rec && !rec.lock && navigator.wakeLock) { rec.lock = await navigator.wakeLock.request('screen'); rec.lock.addEventListener('release', () => { if (rec) rec.lock = null; }); } } catch (e) { } }
function endTracks() { if (rec) { clearInterval(rec.timer); try { rec.lock && rec.lock.release(); } catch (e) { } rec.stream && rec.stream.getTracks().forEach(t => t.stop()); } }
async function startRec() {
  if (rec) { toast('A recording is already running — see the red bar.'); return; }
  if (!S.caseId || !S.caseDoc) return;
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast('This browser can’t record. Use Upload audio file instead.'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { toast('Microphone access was refused. Allow it in the browser settings, or use Upload.'); return; }
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
  rec = { mr, stream, parts: [], t0: Date.now(), acc: 0, paused: false, state: 'rec', at: nowL(), caseId: S.caseId, base: S.base, unit: S.unit, caseName: S.caseDoc.name || 'Case', mime: (mr.mimeType || type || 'audio/webm').split(';')[0] };
  mr.ondataavailable = e => { if (e.data && e.data.size && rec) rec.parts.push(e.data); };
  mr.onstop = () => { if (!rec) return; rec.blob = new Blob(rec.parts, { type: rec.mime }); endTracks(); rec.state = 'done'; recBar(); openRecSave(); };
  stream.getAudioTracks().forEach(t => t.addEventListener('ended', () => { if (rec && rec.state === 'rec') { toast('The microphone was interrupted — the recording so far is kept.'); stopRec(); } }));
  mr.start(1000);
  rec.timer = setInterval(() => { const t = document.getElementById('recT'); if (t) t.textContent = mmss(recSecs()); }, 500);
  keepAwake(); recBar(); render(); toast('Recording — keep browsing the case. Tap ■ Stop when done.');
}
function pauseRec() {
  if (!rec || rec.state !== 'rec' || !rec.mr.pause) return;
  if (rec.paused) { rec.mr.resume(); rec.t0 = Date.now(); rec.paused = false; } else { rec.mr.pause(); rec.acc += Date.now() - rec.t0; rec.paused = true; }
  recBar();
}
function stopRec() { if (!rec || rec.state !== 'rec') return; if (!rec.paused) rec.acc += Date.now() - rec.t0; rec.paused = true; rec.state = 'stopping'; if (rec.mr.state !== 'inactive') rec.mr.stop(); else { endTracks(); rec.state = 'done'; recBar(); openRecSave(); } }
function discardRec() { if (!rec) return; if (rec.mr && rec.mr.state !== 'inactive') { rec.mr.onstop = null; try { rec.mr.stop(); } catch (e) { } } endTracks(); rec = null; recBar(); render(); }
// The recording belongs to the case it was started in: go back there before saving.
function openRecSave() {
  if (!rec || !rec.blob) return;
  if (!sheet.hidden && !ctx.recSave) { toast('Recording stopped. Finish this form, then tap Save on the bar at the top.'); return; }
  if (S.caseId !== rec.caseId || !S.caseLoaded) {
    if (S.unit !== rec.unit) { toast('Switch back to the NICU where the recording started to save it.'); }
    location.hash = rec.caseId; let n = 0;
    const wait = setInterval(() => { if (S.caseId === rec.caseId && S.caseLoaded && S.caseDoc) { clearInterval(wait); openRecSave(); } else if (++n > 50) { clearInterval(wait); toast('Couldn’t open the case to save the recording.'); } }, 200);
    return;
  }
  const r = rec, secs = Math.round(r.acc / 1000), url = URL.createObjectURL(r.blob);
  openSheet(`Save voice handover · ${mmss(secs)}`, `<p class="hint">For <b>${esc(r.caseName)}</b>. Listen back if you like, then Save.</p><audio controls src="${esc(url)}" class="recprev"></audio>
  <div class="g2">${DEF.voice.f.map(f => field(f, { at: r.at, shift: shiftNow() })).join('')}</div>`,
    async (vals, btn) => { await uploadVoice(r.blob, vals, btn, r.mime, 'recording'); if (rec === r) rec = null; recBar(); setTimeout(render, 0); },
    { recSave: true, actions: `<button type="button" class="btn ghost danger" data-sact="recdiscard">Discard</button><span class="sp"></span><button type="submit" class="btn">Save</button>` });
}
document.addEventListener('click', e => {
  const b = e.target.closest('#recBar [data-rec]'); if (!b) return;
  const a = b.dataset.rec;
  if (a === 'stop') stopRec(); else if (a === 'pause') pauseRec(); else if (a === 'save') openRecSave(); else if (a === 'discard') { if (confirm('Discard this recording?')) discardRec(); } else if (a === 'go' && rec && S.caseId !== rec.caseId) location.hash = rec.caseId;
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && rec && rec.state === 'rec') { keepAwake(); if (rec.stream.getAudioTracks().every(t => t.readyState === 'ended')) stopRec(); } });
window.addEventListener('beforeunload', e => { if (rec && rec.state !== 'done') { e.preventDefault(); e.returnValue = ''; } });
const guessMime = n => /\.(ogg|opus)$/.test(n) ? 'audio/ogg' : /\.mp3$/.test(n) ? 'audio/mpeg' : /\.wav$/.test(n) ? 'audio/wav' : /\.webm$/.test(n) ? 'audio/webm' : /\.aac$/.test(n) ? 'audio/aac' : 'audio/mp4';
function openUpload(file) {
  openSheet('Add voice handover', `<p class="notice">${esc(file.name || 'Recording')} · ${(file.size / 1048576).toFixed(1)} MB</p><div class="g2">${DEF.voice.f.map(f => field(f, { at: nowL(), shift: shiftNow() })).join('')}</div>`,
    (vals, btn) => uploadVoice(file, vals, btn, file.type || guessMime((file.name || '').toLowerCase()), file.name || ''));
}
const readBuf = b => b.arrayBuffer ? b.arrayBuffer() : new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsArrayBuffer(b); });
const MAXD = 25e6;
async function driveCall(body) {
  const idToken = await auth.currentUser.getIdToken();
  const r = await fetch(DRIVE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, idToken }) });
  const txt = await r.text(); let j;
  try { j = JSON.parse(txt); } catch (e) { throw Object.assign(new Error('script'), { code: 'drive/script_not_ready' }); }   // an HTML page: the script isn't deployed or authorized
  if (!j.ok) throw Object.assign(new Error(j.error || 'drive'), { code: 'drive/' + (j.error || 'error') });
  return j;
}
const toB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(b); });
const fromB64 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const extOf = m => /webm/.test(m) ? 'webm' : /ogg|opus/.test(m) ? 'ogg' : /mpeg|mp3/.test(m) ? 'mp3' : /wav/.test(m) ? 'wav' : /aac/.test(m) ? 'aac' : /jpe?g/.test(m) ? 'jpg' : /png/.test(m) ? 'png' : /webp/.test(m) ? 'webp' : /hei[cf]/.test(m) ? 'heic' : /pdf/.test(m) ? 'pdf' : 'm4a';

/* One place that saves any file (voice, photo, PDF): Drive → Firebase Storage → database pieces.
   Returns where it went; the entry keeps that so it can be opened or deleted later. */
async function storeBlob(blob, mime, key, btn, what) {
  mime = mime || 'application/octet-stream';
  const online = navigator.onLine !== false, say = t => { if (btn) btn.textContent = t; };
  if (DRIVE_URL && online && blob.size <= MAXD) {
    try { say('Uploading to Drive…'); const j = await driveCall({ action: 'upload', caseId: S.caseId, entryId: key, mime, ext: extOf(mime), data: await toB64(blob) }); return { src: 'drive', fileId: j.fileId, mime, size: blob.size, key }; }
    catch (e) { toast(e.code === 'drive/not_approved' ? 'Drive refused: your account isn’t approved.' : 'Drive didn’t answer — saving to the database instead.'); }
  } else if (storage && online && blob.size <= MAXS) {
    const path = `${S.base}cases/${S.caseId}/files/${key}.${extOf(mime)}`;
    try {
      await new Promise((ok, no) => { const task = uploadBytesResumable(sref(storage, path), blob, { contentType: mime }); task.on('state_changed', s => say(`Uploading ${Math.round(100 * s.bytesTransferred / (s.totalBytes || 1))}%`), no, ok); });
      return { src: 'storage', path, mime, size: blob.size, key };
    } catch (e) { toast('Cloud storage didn’t answer — saving to the database instead.'); }
  }
  if (blob.size > MAXV) throw userErr(`This ${what || 'file'} is over 15 MB and couldn’t go to cloud storage. Try again with a better connection.`);
  const u = new Uint8Array(await readBuf(blob)), n = Math.ceil(u.length / CH);
  for (let i = 0; i < n; i++) { say(`Uploading ${i + 1}/${n}`); await commit(DB.doc(`${S.base}cases/${S.caseId}/audio/${key}-${i}`).set({ b: Bytes.fromUint8Array(u.slice(i * CH, (i + 1) * CH)), i })); }
  return { src: 'db', n, mime, size: blob.size, key };
}
const blobUrls = {};
async function blobURL(meta, caseId = S.caseId) {
  const key = meta.key || meta.id;
  if (blobUrls[key]) return blobUrls[key];
  let url;
  if (meta.src === 'drive') { if (!DRIVE_URL) throw 0; const j = await driveCall({ action: 'get', fileId: meta.fileId }); url = URL.createObjectURL(new Blob([fromB64(j.data)], { type: j.mime || meta.mime })); }
  else if (meta.src === 'storage') { if (!storage) throw 0; url = await getDownloadURL(sref(storage, meta.path)); }
  else { const parts = []; for (let i = 0; i < (meta.n || 0); i++) { const d = await DB.doc(`${S.base}cases/${caseId}/audio/${key}-${i}`).get(); if (!d.exists) throw 0; parts.push(d.data().b.toUint8Array()); } url = URL.createObjectURL(new Blob(parts, { type: meta.mime || 'audio/mp4' })); }
  return (blobUrls[key] = url);
}
async function uploadVoice(blob, vals, btn, mime, name) {
  const ref = DB.collection(`${S.base}cases/${S.caseId}/entries`).doc();
  const meta = await storeBlob(blob, mime || 'audio/mp4', ref.id, btn, 'recording');
  delete meta.key; // voice pieces are keyed by the entry id
  await saveEntry('voice', { ...vals, name, ...meta }, null, ref);
  toast(meta.src === 'drive' ? 'Voice record saved to Drive' : 'Voice record saved');
}
async function loadAudio(id) {
  const e = S.entries.find(x => x.id === id); if (!e || S.audio[id] || S.busy[id]) return;
  if (BK.DEMO_VOICE) { S.audio[id] = BK.DEMO_VOICE; render(); return; }
  S.busy[id] = 1; render();
  try { S.audio[id] = await blobURL(e); }
  catch (x) { toast(x && (x.code === 'storage/object-not-found' || x.code === 'drive/not_found') ? 'This recording was deleted.' : 'Couldn’t load this recording. Check the connection.'); }
  delete S.busy[id]; render();
}

/* ---------- photos & files on lab results and imaging ---------- */
// Phone photos are shrunk (longest side 2000 px, JPEG) so a lab report stays readable but small.
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400e3) return file;
  try {
    const bmp = await createImageBitmap(file), sc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const out = await new Promise(r => cv.toBlob(b => r(b), 'image/jpeg', 0.82));
    return out && out.size < file.size ? Object.assign(out, { name: (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg' }) : file;
  } catch (e) { return file; }
}
function attBlock(legend) {
  return `<fieldset class="box"><legend>${legend || 'Photos & files <small>lab report, X-ray, echo report…</small>'}</legend><div id="attList" class="attlist"></div>
  <div class="vact"><button type="button" class="btn ghost" data-sact="cam">Take photo</button><button type="button" class="btn ghost" data-sact="pick">Upload file</button></div>
  <input type="file" id="attCam" accept="image/*" capture="environment" hidden><input type="file" id="attPick" accept="image/*,application/pdf" multiple hidden></fieldset>`;
}
// Compact version for the handover: two icon buttons and small thumbnails, no box
function attMini(label) {
  const camI = ph('camera'), clipI = ph('paperclip');
  return `<div class="f attmini"><span>${label} <small class="mut">also saved to Imaging</small></span><div class="amrow"><button type="button" class="icob" data-sact="cam" title="Take photo" aria-label="Take X-ray photo">${camI}</button><button type="button" class="icob" data-sact="pick" title="Upload file" aria-label="Upload X-ray file">${clipI}</button><div id="attList" class="attlist mini"></div></div>
  <input type="file" id="attCam" accept="image/*" capture="environment" hidden><input type="file" id="attPick" accept="image/*,application/pdf" multiple hidden></div>`;
}
function drawAtts() {
  const box = $('#attList'); if (!box || !ctx.att) return;
  const tile = (a, i, kind) => `<div class="att">${kind === 'add' && /^image\//.test(a.file.type) ? `<img src="${esc(a.url)}" alt="">` : `<span class="attic">${/pdf/.test(kind === 'add' ? a.file.type : a.mime) ? 'PDF' : 'Photo'}</span>`}<small>${esc(kind === 'add' ? a.file.name || 'New photo' : a.name || 'Saved file')}</small>${kind === 'keep' ? `<button type="button" class="link" data-sact="attview" data-i="${i}">View</button>` : '<small class="mut">not saved yet</small>'}<button type="button" class="x" data-sact="attrm" data-kind="${kind}" data-i="${i}" aria-label="Remove">×</button></div>`;
  const html = ctx.att.keep.map((a, i) => tile(a, i, 'keep')).join('') + ctx.att.add.map((a, i) => tile(a, i, 'add')).join('');
  box.innerHTML = html || (box.classList.contains('mini') ? '' : '<p class="hint" style="margin:0 0 8px">No files attached.</p>');
}
async function addAttFiles(files) {
  for (const f of files) {
    if (!/^image\/|application\/pdf/.test(f.type)) { toast('Only photos and PDF files can be attached.'); continue; }
    const small = await shrink(f);
    ctx.att.add.push({ file: small, url: URL.createObjectURL(small) });
  }
  drawAtts();
}
// Called inside Save: uploads new files, deletes removed ones, returns the list to keep on the entry
async function commitAtts(entryId, btn) {
  const A = ctx.att; if (!A) return undefined;
  const out = A.keep.slice();
  for (let i = 0; i < A.add.length; i++) {
    const f = A.add[i].file, meta = await storeBlob(f, f.type || 'image/jpeg', `${entryId}_${Date.now().toString(36)}${i}`, btn, 'file');
    out.push({ ...meta, name: f.name || 'photo.jpg', at: Date.now() });
  }
  for (const m of A.drop) dropBlob(S.caseId, m);
  return out;
}
async function dropBlob(caseId, m) {
  const key = m.key || m.id;
  if (m.src === 'drive' && m.fileId && DRIVE_URL) await driveCall({ action: 'delete', fileId: m.fileId }).catch(() => { });
  if (m.src === 'storage' && m.path && storage) await deleteObject(sref(storage, m.path)).catch(() => { });
  for (let i = 0; i < (m.n || 0); i++) await deleteDoc(doc(fs, `${S.base}cases/${caseId}/audio/${key}-${i}`)).catch(() => { });
}
async function viewAtts(entryId, startAt) {
  const e = S.entries.find(x => x.id === entryId); const list = (e && e.att) || []; if (!list.length) return;
  const title = e.k === 'lab' ? `Lab results ${fDT(e.at)}` : `${e.type === 'Others' && e.other ? e.other : e.type || 'Imaging'} ${fDT(e.at)}`;
  openSheet(title, `<div class="gallery">${list.map((a, i) => `<figure id="fig${i}"><p class="mut">Loading ${esc(a.name || 'file')}…</p></figure>`).join('')}</div>`, null, { actions: '<span class="sp"></span><button type="button" class="btn" data-sact="close">Close</button>' });
  list.forEach(async (a, i) => {
    const fig = $('#fig' + i); if (!fig) return;
    try {
      const url = await blobURL(a); if (!fig.isConnected) return;
      fig.innerHTML = /pdf/.test(a.mime) ? `<a class="btn ghost" href="${esc(url)}" target="_blank" rel="noopener">Open PDF · ${esc(a.name || '')}</a>` : `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="${esc(a.name || 'attachment')}"></a><figcaption class="mut">${esc(a.name || '')} · tap to open full size</figcaption>`;
    } catch (x) { fig.innerHTML = '<p class="err">Couldn’t open this file.</p>'; }
  });
  if (startAt) setTimeout(() => { const f = $('#fig' + startAt); f && f.scrollIntoView(); }, 50);
}

/* ---------- retention: automatic deletion (admin's device) ---------- */
const DAY = 864e5;
const isActive = c => (c.status || 'Active') === 'Active';
const keepDays = () => S.ret.archivedDays > 0 ? Math.max(365, S.ret.archivedDays) : 0;   // never less than one year
const deleteOn = c => !isActive(c) && keepDays() ? (c.archivedAt || c.upd || 0) + keepDays() * DAY : 0;
const fMs = ms => { const d = new Date(ms); return fD(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`); };
async function findDue() {
  const now = Date.now(), cases = S.cases.filter(c => { const t = deleteOn(c); return t && t < now; }), voices = [];
  if (S.ret.voiceDays > 0) {
    for (const c of S.cases) {
      if (cases.includes(c)) continue;
      const qs = await getDocs(query(collection(fs, `${S.base}cases/${c.id}/entries`), where('k', '==', 'voice')));
      qs.forEach(d => { const v = d.data(); if ((v.ts || 0) + S.ret.voiceDays * DAY < now) voices.push({ caseId: c.id, caseName: c.name, id: d.id, ...v }); });
    }
  }
  return { cases, voices };
}
async function purgeCase(cid) {
  const qs = await getDocs(collection(fs, `${S.base}cases/${cid}/entries`));
  for (const d of qs.docs) { const e = { id: d.id, ...d.data() }; await dropAudio(cid, e); await deleteDoc(d.ref); }
  const left = await getDocs(collection(fs, `${S.base}cases/${cid}/audio`)); for (const d of left.docs) await deleteDoc(d.ref);
  try { const au = await getDocs(collection(fs, `${S.base}cases/${cid}/audit`)); for (const d of au.docs) await deleteDoc(d.ref); } catch (e) { }
  await deleteDoc(doc(fs, U('cases/') + cid));
}
async function runCleanup(due, btn) {
  let i = 0; const total = due.voices.length + due.cases.length;
  for (const v of due.voices) { if (btn) btn.textContent = `Deleting ${++i}/${total}`; await dropAudio(v.caseId, v); await deleteDoc(doc(fs, `${S.base}cases/${v.caseId}/entries/${v.id}`)); }
  for (const c of due.cases) { if (btn) btn.textContent = `Deleting ${++i}/${total}`; await purgeCase(c.id); }
  await setDoc(doc(fs, U('settings/retention')), { ...S.ret, lastRun: Date.now() });
  return total;
}
async function autoCleanup() {
  if (!S.isAdmin || autoCleanup.done || (!S.ret.archivedDays && !S.ret.voiceDays) || Date.now() - (S.ret.lastRun || 0) < DAY) return;
  autoCleanup.done = true;
  try { const due = await findDue(); const n = await runCleanup(due); if (n) toast(`Auto-delete: removed ${due.cases.length} archived case(s) and ${due.voices.length} old recording(s).`); } catch (e) { }
}
async function previewCleanup(btn) {
  btn.disabled = true; btn.textContent = 'Checking…';
  try {
    const due = await findDue();
    const n = due.cases.length + due.voices.length;
    openSheet('Delete now', n ? `<p class="notice">These will be deleted permanently. This can’t be undone.</p>${due.cases.length ? `<h4 class="vh2">${due.cases.length} archived case(s) — everything inside them</h4><ul>${due.cases.map(c => `<li>Bed ${esc(c.bed || '—')} · ${esc(c.name || '')} <small class="mut">(archived ${esc(fMs(c.archivedAt || c.upd))})</small></li>`).join('')}</ul>` : ''}${due.voices.length ? `<h4 class="vh2">${due.voices.length} voice recording(s) older than ${S.ret.voiceDays} days</h4><ul>${due.voices.slice(0, 30).map(v => `<li>${esc(v.caseName || '')} · ${esc(fDT(v.at))}</li>`).join('')}${due.voices.length > 30 ? `<li class="mut">…and ${due.voices.length - 30} more</li>` : ''}</ul>` : ''}` : '<p class="empty">Nothing is due for deletion with the current settings.</p>',
      null, { due, actions: `<span class="sp"></span><button type="button" class="btn ghost" data-sact="close">${n ? 'Cancel' : 'Close'}</button>${n ? '<button type="button" class="btn danger" data-sact="purge">Delete permanently</button>' : ''}` });
  } catch (e) { toast('Couldn’t check. Try again.'); }
  btn.disabled = false; btn.textContent = 'Check what’s due';
}

/* ---------- copy ---------- */
async function copy(text, m) { try { await navigator.clipboard.writeText(text); toast(m); } catch (e) { openSheet('Copy', `<textarea class="copybox" rows="12" readonly>${esc(text)}</textarea><p class="hint">Press and hold to select all, then copy.</p>`, null, { actions: '<span class="sp"></span><button type="button" class="btn" data-sact="close">Done</button>' }); } }

/* ---------- auth actions ---------- */
async function doAuth(form) {
  const f = new FormData(form), email = String(f.get('email') || '').trim(), pass = String(f.get('pass') || ''), btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  try {
    if (S.authMode === 'up') {
      S.signingUp = true;
      const name = String(f.get('name') || '').trim(); if (!name) throw userErr('Add your name.');
      const unit = (String(f.get('unit') || '').trim().toLowerCase() || 'main');
      if (!/^[a-z0-9-]{3,24}$/.test(unit)) throw userErr('The NICU code is letters, numbers or dashes.');
      if (unit !== 'main' && !(await getDoc(doc(fs, 'units/' + unit))).exists()) throw userErr('That NICU code doesn’t exist. Check the code you were given.');
      const cr = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(cr.user, { displayName: name });
      await setDoc(doc(fs, 'members/' + cr.user.uid), { name, email, approved: false, role: 'doctor', created: Date.now(), unit });
      if (ADMIN_EMAILS.map(x => x.toLowerCase()).includes(email.toLowerCase())) await sendEmailVerification(cr.user).catch(() => { });
      S.myName = name; S.signingUp = false;
    } else await signInWithEmailAndPassword(auth, email, pass);
  } catch (e) {
    const c = e.code || '';
    toast(e.user ? e.message : c.includes('email-already') ? 'That email already has an account — sign in instead.' : c.includes('weak-password') ? 'Use a password of at least 6 characters.' : c.includes('invalid') || c.includes('wrong') || c.includes('not-found') ? 'Email or password is wrong.' : 'Couldn’t sign in. Check the connection.');
    btn.disabled = false; S.signingUp = false;
  }
}

/* ---------- events ---------- */
app.addEventListener('submit', e => {
  if (e.target.id === 'authForm') { e.preventDefault(); if (e.target.reportValidity()) doAuth(e.target); }
  if (e.target.id === 'unitForm') {
    e.preventDefault(); const f = new FormData(e.target), code = String(f.get('code') || '').trim().toLowerCase(), name = String(f.get('name') || '').trim();
    if (!/^[a-z0-9-]{3,24}$/.test(code) || code === 'main') { toast('Use 3–24 lowercase letters, numbers or dashes.'); return; }
    getDoc(doc(fs, 'units/' + code)).then(d => { if (d.exists()) throw userErr('That code is already used.'); return setDoc(doc(fs, 'units/' + code), { name, city: String(f.get('city') || '').trim(), created: Date.now(), by: S.me }); })
      .then(() => { toast('NICU created — share the code: ' + code); e.target.reset(); }).catch(x => toast(x && x.user ? x.message : 'Couldn’t create the NICU.'));
  }
  if (e.target.id === 'drugForm') {
    e.preventDefault(); const f = new FormData(e.target), g = k => f.getAll(k).map(x => String(x).trim());
    const n = g('dn[]'), p = g('dp[]'), u = g('du[]'), iv = g('di[]'), r = g('dr[]'), t = g('dt[]'), sr = g('ds[]');
    const drugs = n.map((name, i) => ({ name, perKg: p[i], unit: u[i], interval: iv[i], route: r[i], notes: t[i], src: sr[i] })).filter(d => d.name);
    const refs = g('rn[]').map((name, i) => ({ name, url: g('ru[]')[i] })).filter(x => x.name && /^https:\/\//.test(x.url));
    setDoc(doc(fs, U('settings/formulary')), { drugs, refs }).then(() => toast('Drug list saved')).catch(() => toast('Couldn’t save — only the app owner can change the list.'));
  }
  if (e.target.id === 'rangeForm') {
    e.preventDefault(); const f = new FormData(e.target), r = {};
    [...LABS, ...GASK].forEach(([k]) => { const o = {}; ['cl', 'lo', 'hi', 'ch'].forEach(x => { const v = String(f.get(x + '_' + k) || '').trim(); if (v !== '' && !isNaN(+v)) o[x] = +v; }); if (Object.keys(o).length) r[k] = o; });
    setDoc(doc(fs, U('settings/labRanges')), { r }).then(() => toast('Ranges saved')).catch(() => toast('Couldn’t save — only the app owner can change ranges.'));
  }
  if (e.target.id === 'abbrForm') {
    e.preventDefault(); const f = new FormData(e.target);
    const banned = String(f.get('banned') || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [a, ...u] = l.split('='); return { a: a.trim(), use: u.join('=').trim() }; }).filter(x => x.a);
    const allowed = [...new Set(String(f.get('allowed') || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean))];
    setDoc(doc(fs, U('settings/abbrev')), { banned, allowed }).then(() => { S.abbrev = { banned, allowed }; toast('Abbreviations saved'); render(); }).catch(() => toast('Couldn’t save — only the app owner can change this.'));
  }
  if (e.target.id === 'brandForm') {
    e.preventDefault(); const f = new FormData(e.target), g = k => String(f.get(k) || '').trim();
    saveBrand({ unitName: g('unitName'), hospital: g('hospital'), flowCode: g('flowCode'), hoCode: g('hoCode') }).then(() => toast('Branding saved')).catch(() => toast('Couldn’t save — only the app owner can change branding.'));
  }
  if (e.target.id === 'alertForm') {
    e.preventDefault(); const f = new FormData(e.target), n = k => Math.max(0, Math.floor(+f.get(k) || 0)), v = { uvc: n('uvc'), cvl: n('cvl'), picc: n('picc') };
    setDoc(doc(fs, U('settings/alerts')), v).then(() => { S.alerts = v; toast('Line alerts saved'); render(); }).catch(() => toast('Couldn’t save — only the app owner can change these.'));
  }
  if (e.target.id === 'retForm') {
    e.preventDefault(); const f = new FormData(e.target), num = k => Math.max(0, Math.floor(+f.get(k) || 0));
    if (num('archivedDays') > 0 && num('archivedDays') < 365) { toast('Archived cases must be kept at least 365 days — or 0 to keep them forever.'); return; }
    // Start the daily clock from now, then show what the new settings would delete, so nothing goes without the admin seeing it first.
    const btn = e.target.querySelector('[data-act=checkdue]');
    setDoc(doc(fs, U('settings/retention')), { archivedDays: num('archivedDays'), voiceDays: num('voiceDays'), lastRun: Date.now() })
      .then(() => { S.ret = { archivedDays: num('archivedDays'), voiceDays: num('voiceDays'), lastRun: Date.now() }; toast('Settings saved'); if (S.ret.archivedDays || S.ret.voiceDays) previewCleanup(btn); })
      .catch(() => toast('Couldn’t save settings.'));
  }
});
app.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || !app.contains(b)) return; const a = b.dataset.act, id = b.dataset.id;
  if (/^(wel|datamode$|fullbk$|fullrs$|invite$)/.test(a)) welAct(a, b);
  else if (a === 'open') location.hash = id;
  else if (a === 'home') location.hash = '';
  else if (a === 'team') location.hash = 'team';
  else if (a === 'tab') goTab(b.dataset.t);
  else if (a === 'filter') { S.filter = b.dataset.f; render(); }
  else if (a === 'archf') { S.archF = b.dataset.v; render(); }
  else if (a === 'newcase') openCase(null);
  else if (a === 'editcase') openCase(S.caseDoc);
  else if (a === 'edithist') openHist();
  else if (a === 'add' && b.dataset.k === 'task') openTask(S.caseId);
  else if (a === 'add') openEntry(b.dataset.k, null, b.dataset.p ? { type: b.dataset.p } : {});
  else if (a === 'taskadd') openTask(b.dataset.c || S.caseId);
  else if (a === 'taskedit') { openTask(S.caseId, id); const en = S.entries.find(x => x.id === id); if (!canKind('task') || (en && en.done)) lockSheet(); }
  else if (a === 'tdtick') { e.preventDefault(); todoTick(b.dataset.c, b.dataset.k, id, b.dataset.i); }
  else if (a === 'tdgo') { if (canSee(b.dataset.t)) S.pendTab = b.dataset.t; if (S.caseId === b.dataset.c) { S.pendTab = null; goTab(b.dataset.t); } else location.hash = b.dataset.c; }
  else if (a === 'repword') { const o = b.innerHTML; b.disabled = true; b.textContent = 'Preparing…'; reportDocx().catch(() => toast('Couldn’t make the Word file.')).finally(() => { b.disabled = false; b.innerHTML = o; }); }
  else if (a === 'consfix') consFix(false);
  else if (a === 'pushon') pushEnable(true);
  else if (a === 'pushtoggle') { if (pushIsOn()) pushDisable(); else pushEnable(true); }
  else if (a === 'editname') openName();
  else if (a === 'pushno') { try { localStorage.setItem('nicu-pushno', String(Date.now())); } catch (x) { } render(); }
  else if (a === 'pushtest') pushTest();
  else if (/^fs(hide|move|add|edit|del|lab|labdel)$/.test(a)) formSetAct(a, b);
  else if (a === 'newho') openHo(null);
  else if (a === 'edit') { const en = S.entries.find(x => x.id === id); if (!en) return; if (en.k === 'ho') viewHo(id); else if (en.k === 'fluid') viewFluid(id); else if (en.k === 'task') { openTask(S.caseId, id); if (!canKind('task')) lockSheet(); } else { openEntry(en.k, id); if (!canKind(en.k) || (accOf() === 'consultant' && en.by !== S.me)) lockSheet(); } }
  else if (a === 'copylink') copy(link(S.caseId), 'Link copied');
  else if (a === 'empty') { S.showEmpty = !S.showEmpty; render(); }
  else if (a === 'rec') startRec();
  else if (a === 'upl') { const inp = $('#fileIn'); inp.value = ''; inp.click(); }
  else if (a === 'loadaudio') loadAudio(id);
  else if (a === 'authmode') { S.authMode = S.authMode === 'up' ? 'in' : 'up'; render(); }
  else if (a === 'forgot') { const em = ($('#aEmail') || {}).value; if (!em) { toast('Type your email first.'); return; } sendPasswordResetEmail(auth, em.trim()).then(() => toast('Reset link sent to your email.')).catch(() => toast('Couldn’t send the reset link.')); }
  else if (a === 'signout') { await signOut(auth); location.hash = ''; }
  else if (a === 'resend') sendEmailVerification(S.u).then(() => toast('Verification link sent.')).catch(() => toast('Wait a minute, then try again.'));
  else if (a === 'verified') { await S.u.reload(); await S.u.getIdToken(true); location.reload(); }
  else if (a === 'install' && S.installEvt) { S.installEvt.prompt(); S.installEvt = null; render(); }
  else if (a === 'ioshide') { try { localStorage.setItem('nicu-ios', '1'); } catch (x) { } render(); }
  else if (a === 'checkdue') previewCleanup(b);
  else if (a === 'nav') location.hash = b.dataset.h;
  else if (a === 'openunit') { try { localStorage.setItem('nicu-unit', id); } catch (x) { } location.hash = ''; location.reload(); }
  else if (a === 'pref') { P[b.dataset.k] = b.dataset.v; savePrefs(); }
  else if (a === 'togglerec') { e.preventDefault(); toggleRecom(id, +b.dataset.i); }
  else if (a === 'ackcrit') openAck();
  else if (a === 'dosecalc') openDose();
  else if (a === 'rangedef') { let n = 0; app.querySelectorAll('#rangeForm input[data-def]').forEach(i => { if (i.value === '') { i.value = i.dataset.def; n++; } }); toast(n ? `${n} boxes filled — review, then press Save ranges.` : 'No empty boxes with a guideline value.'); }
  else if (a === 'tools') openTools();
  else if (a === 'bstd' && S.caseDoc) { S.caseDoc.biliStd = b.dataset.v; render(); commit(DB.doc(U('cases/') + S.caseId).update({ biliStd: b.dataset.v, ...stamp() })).catch(() => toast('Couldn’t save.')); }
  else if (a === 'vplay') playVoice(b.dataset.id);
  else if (a === 'critbox') { S.critOpenBox = true; render(); S.critOpenBox = false; }
  else if (a === 'fab') fabOpen();
  else if (a === 'fabx') fabClose();
  else if (a === 'probadd') openProb(null);
  else if (a === 'probedit') openProb(b.dataset.id);
  else if (a === 'probtog') { const order = PSTAT.map(x => x[0]); const list = probs(S.caseDoc).map(p => { if (p.id !== b.dataset.id) return p; const nx = order[(order.indexOf(p.status || 'Active') + 1) % order.length]; return { ...p, status: nx, resolved: nx === 'Resolved' ? today() : '' }; }); saveProbs(list); }
  else if (a === 'hdr') { S.hdrOpen = !S.hdrOpen; try { localStorage.setItem('nicu-hdr', S.hdrOpen ? '1' : '0'); } catch (x) { } render(); }
  else if (a === 'rail') railSet(!S.railOpen);
  else if (a === 'railx') railSet(false);
  else if (a === 'fluids') openFluids();
  else if (a === 'viewfluid') viewFluid(id);
  else if (a === 'adddrug') { $('#drows').insertAdjacentHTML('beforeend', drugRow()); }
  else if (a === 'addref') { $('#rrows').insertAdjacentHTML('beforeend', refRow()); }
  else if (a === 'rmrow') { const r = b.closest('.drow'); if (r && $('#drows').children.length > 1) r.remove(); else if (r) r.querySelectorAll('input').forEach(i => i.value = ''); }
  else if (a === 'viewatt') viewAtts(id);
  else if (a === 'report') location.hash = S.caseId + '-report';
  else if (a === 'forms') { S.fsel = null; location.hash = S.caseId + '-forms'; }
  else if (a === 'audit') openAudit();
  else if (a === 'abxrev') { const x = S.entries.find(z => z.id === id); if (x) saveEntry('abx', { reviewed: nowL(), reviewedBy: S.myName || '' }, id).then(() => toast(`${x.drug || 'Antibiotic'} marked as reviewed`)).catch(() => toast('Couldn’t save.')); }
  else if (a === 'bkdl') backupDownload(b);
  else if (a === 'bkdrive') backupDrive(b).then(() => toast('Backup saved to Google Drive')).catch(e => toast(e && e.user ? e.message : 'Drive didn’t answer — download the file instead.'));
  else if (a === 'lkset') openLockSetup();
  else if (a === 'lkoff') openLockOff();
  else if (a === 'lknow') lockNow();
  else if (a === 'backcase') location.hash = S.caseId;
  else if (a === 'print' && BK.IS_APP) toast('Printing works from a computer or the web version. In the app, use Save as Word and print from Word.');
  else if (a === 'print') { const iss = S.report ? reportIssues() : []; if (iss.length && !confirm(`The report contains ${iss.length} unapproved abbreviation${iss.length > 1 ? 's' : ''}: ${iss.join(', ')}.\n\nPrint anyway?`)) return; window.print(); }
  else if (a === 'abbrlist') openAbbrList();
  else if (a === 'reptext') copy(reportText(), 'Report copied');
  else if (a === 'repshare') navigator.share({ title: 'NICU report — ' + (S.caseDoc.name || ''), text: reportText() }).catch(() => { });
  else if (a === 'approve' || a === 'access') { const m = S.members.find(x => x.id === id); if (m) openAccess(m, a === 'approve'); }
  else if (a === 'brandnologo') saveBrand({ logo: '' }).then(() => toast('Logo removed')).catch(() => toast('Couldn’t save — only the app owner can change branding.'));
  else if (a === 'revoke') updateDoc(doc(fs, 'members/' + id), { approved: false }).then(() => toast('Access removed')).catch(() => toast('Couldn’t change access.'));
  else if (a === 'reject') deleteDoc(doc(fs, 'members/' + id)).then(() => toast('Request removed')).catch(() => toast('Couldn’t remove.'));
});
app.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); } if (e.target.id === 'bTsb' || e.target.id === 'bH') drawBiliTry(); if (e.target.id === 'lkName') { const o = $('#lkOut'); if (o) o.innerHTML = lookup(e.target.value) || '<p class="mut"><small>Type a drug name.</small></p>'; } });
app.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'repFrom' || t.id === 'repTo') { S.rep[t.id === 'repFrom' ? 'from' : 'to'] = t.value; render(); }
  if (t.dataset && t.dataset.sec) { S.rep.off[t.dataset.sec] = !t.checked; render(); }
  if (t.dataset && t.dataset.brisk && S.caseDoc) { const r = { ...(S.caseDoc.biliRisk || {}), [t.dataset.brisk]: t.checked }; S.caseDoc.biliRisk = r; render(); commit(DB.doc(U('cases/') + S.caseId).update({ biliRisk: r, ...stamp() })).catch(() => toast('Couldn’t save the risk factors.')); }
  if (t.id === 'photoStart' && S.caseDoc) { S.caseDoc.photoStart = t.value; render(); commit(DB.doc(U('cases/') + S.caseId).update({ photoStart: t.value, ...stamp() })).catch(() => toast('Couldn’t save.')); }
  if (t.id === 'archM') { S.archM = t.value; render(); }
  if (t.id === 'brandLogo' && t.files && t.files[0]) { logoData(t.files[0]).then(d => saveBrand({ logo: d })).then(() => toast('Logo saved')).catch(e2 => toast(e2 && e2.user ? e2.message : 'Couldn’t save the logo.')); }
  if (t.id === 'sortBy') { S.sort = t.value; try { localStorage.setItem('nicu-sort', t.value); } catch (x) { } render(); }
  if (t.id === 'biliU') { S.biliU = t.value; try { localStorage.setItem('nicu-biliu', t.value); } catch (x) { } render(); }
});
app.addEventListener('ended', () => { if (S.deferred) { S.deferred = false; render(); } }, true);
$('#fileIn').addEventListener('change', e => { const f = e.target.files[0]; if (f) openUpload(f); });
sheet.addEventListener('click', async e => {
  if (e.target === sheet) return closeSheet();
  const b = e.target.closest('[data-sact]'); if (!b) return; const a = b.dataset.sact;
  if (a === 'close') closeSheet();
  else if (a === 'recdiscard') { if (confirm('Discard this recording?')) { closeSheet(); discardRec(); } }
  else if (a === 'tool') { const k = b.dataset.k; if (k === 'bp') openBP(); else if (k === 'gfr') openGFR(); else openScore(k); }
  else if (a === 'del') {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to delete'; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.armed; b.textContent = 'Delete'; } }, 3500); return; }
    b.disabled = true; b.textContent = 'Deleting…'; try { await ctx.del(); closeSheet(); toast('Deleted'); } catch (x) { toast('Couldn’t delete. Try again.'); b.disabled = false; b.textContent = 'Delete'; delete b.dataset.armed; }
  }
  else if (a === 'addmed') { const m = $('#meds'); m.insertAdjacentHTML('beforeend', medRow()); m.lastElementChild.querySelector('input[name="mdrug[]"]').focus(); }
  else if (a === 'rmmed') { const r = b.closest('.med'); if ($('#meds').children.length > 1) r.remove(); else r.querySelectorAll('input').forEach(i => i.value = ''); }
  else if (a === 'copyho') copy(hoText(ctx.entry), 'Handover copied');
  else if (a === 'cam') $('#attCam').click();
  else if (a === 'aicam') $('#aiCam').click();
  else if (a === 'aipick') $('#aiPick').click();
  else if (a === 'addrec') { const m = $('#recs'); m.insertAdjacentHTML('beforeend', recRow()); m.lastElementChild.querySelector('input[name="rec[]"]').focus(); }
  else if (a === 'rmrec') { const r = b.closest('.rec'); if ($('#recs').children.length > 1) r.remove(); else r.querySelectorAll('input').forEach(i => i.value = ''); }
  else if (a === 'copyfl') copy(fluidText(ctx.entry.p, ctx.entry.r), 'Fluid order copied');
  else if (a === 'reusefl') { const p = ctx.entry.p; closeSheet(); openFluids(p); }
  else if (a === 'pick') $('#attPick').click();
  else if (a === 'attrm') { const i = +b.dataset.i; if (b.dataset.kind === 'keep') ctx.att.drop.push(...ctx.att.keep.splice(i, 1)); else ctx.att.add.splice(i, 1); drawAtts(); }
  else if (a === 'attview') { const m = ctx.att.keep[+b.dataset.i]; b.textContent = 'Loading…'; try { const url = await blobURL(m); b.outerHTML = /pdf/.test(m.mime) ? `<a class="link" href="${esc(url)}" target="_blank" rel="noopener">Open</a>` : `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt=""></a>`; } catch (x) { b.textContent = 'Couldn’t open'; } }
  else if (a === 'purge') {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to delete'; return; }
    b.disabled = true; try { const n = await runCleanup(ctx.due, b); closeSheet(); toast(`Deleted ${n} item(s).`); } catch (x) { toast('Some items couldn’t be deleted. Try again.'); b.disabled = false; b.textContent = 'Delete permanently'; delete b.dataset.armed; }
  }
  else if (a === 'editho') { const id = ctx.entry.id; closeSheet(); openHo(id); }
});
shBody.addEventListener('change', e => { if ((e.target.id === 'aiCam' || e.target.id === 'aiPick') && e.target.files.length) { aiRead(e.target.files[0]); e.target.value = ''; return; } if (e.target.dataset && e.target.dataset.line) { const t = e.target; if (t.checked && t.dataset.line === 'None') shBody.querySelectorAll('[data-line]').forEach(x => { if (x !== t) x.checked = false; }); else if (t.checked) { const n = shBody.querySelector('[data-line=None]'); if (n) n.checked = false; } shBody.querySelectorAll('.lnx').forEach(d => { const c = shBody.querySelector(`[data-line="${d.dataset.ln}"]`); d.hidden = !(c && c.checked); }); } if (e.target.id === 'doseDrug') drawDose(); if (e.target.id === 'scSex') { const keep = [...shBody.querySelectorAll('input[type=radio]:checked')].map(r => r.name + '=' + r.value); ctx.sex = e.target.value; const it = SCORES.ballard.items.find(i => i[4] === 'sexed'); shBody.querySelectorAll(`input[name="s_${it[0]}"]`).forEach(r => { const o = it[2].find(x => String(x[0]) === r.value); r.nextElementSibling.textContent = ctx.sex === 'f' ? o[2] : o[1]; }); } if (ctx.score) drawScore(); if (ctx.gfr) drawGFR(); if (ctx.bp) drawBP(); if (ctx.fluid && e.target.name) drawFluids(); if ((e.target.id === 'attCam' || e.target.id === 'attPick') && e.target.files.length) { addAttFiles([...e.target.files]); e.target.value = ''; } });
shBody.addEventListener('input', e => { if (e.target.name === 'drug' && $('#abxLk')) $('#abxLk').innerHTML = lookup(e.target.value);
  const t = e.target;
  if (t.id === 'hoWt') { const ch = $('#hoCh'); if (ch) ch.value = wtChange(t.value, $('#hoPrev').value); }
  if (t.id === 'doseWt' || t.id === 'doseDrug') drawDose();
  if (t.id === 'qgD' || t.id === 'qgR') drawQuickGir();
  else if (ctx.bp) drawBP();
  else if (ctx.gfr) drawGFR();
  else if (ctx.fluid) { drawFluids(); drawQuickGir(); }
});
shBody.addEventListener('submit', async e => {
  e.preventDefault(); if (!onSave) return;
  const inv = shBody.querySelector(':invalid'); if (inv) { inv.focus(); toast('Fill in the required field.'); return; }
  if (!tcGate()) return;
  const btn = shBody.querySelector('[type=submit]'), fd = new FormData(shBody), vals = {};
  for (const k of new Set(fd.keys())) { const all = fd.getAll(k).map(x => typeof x === 'string' ? x.trim() : x); vals[k] = k.endsWith('[]') ? all : all[0]; }
  const old = btn.textContent; btn.disabled = true; btn.textContent = 'Saving…';
  try { await onSave(vals, btn); closeSheet(); }
  catch (err) { toast(err && err.user ? err.message : err && err.code === 'permission-denied' ? 'You don’t have permission for this — ask the app owner.' : 'Couldn’t save. Check your connection and try again.'); btn.disabled = false; btn.textContent = old; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.installEvt = e; render(); });


/* ======================= v16 ======================= */

/* ---------- consultants list (the owner edits it in Team) ---------- */
const consList = () => (S.consSet && Array.isArray(S.consSet.list) ? S.consSet.list : (S.unit === 'main' && Array.isArray(CFG.CONSULTANTS) ? CFG.CONSULTANTS : [])).map(x => String(x).trim()).filter(Boolean);
function consField(v, name = 'consultant', label = 'Responsible consultant') {
  const list = consList(), cur = String(v[name] || '').trim(), other = !!cur && !list.includes(cur);
  if (!list.length) return field([name, label, 'tx', 'Dr …'], v);
  return `<label class="f"><span>${label}</span><select name="${name}" data-cons="1"><option value="">—</option>${list.map(x => `<option${x === cur ? ' selected' : ''}>${esc(x)}</option>`).join('')}<option value="__other"${other ? ' selected' : ''}>Other…</option></select></label><label class="f consother" data-consother="${name}"${other ? '' : ' hidden'}><span>Consultant name</span><input name="${name}_other" value="${esc(other ? cur : '')}" placeholder="Dr …" autocomplete="off"></label>`;
}
const consVal = (vals, name = 'consultant') => { if (vals[name] === '__other') vals[name] = String(vals[name + '_other'] || '').trim(); delete vals[name + '_other']; return vals; };
document.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.cons) { const o = shBody.querySelector(`[data-consother="${t.name}"]`); if (o) { o.hidden = t.value !== '__other'; if (!o.hidden) o.querySelector('input').focus(); } } });
// old names written by hand ("M.Bahaa") → the name in the list ("Dr Mohamed Bahaa"); only when exactly one name fits
const cNorm = s => String(s || '').toLowerCase().replace(/^\s*dr\.?\s*/, '').replace(/[^a-z؀-ۿ]+/g, ' ').trim();
function consMatch(old) {
  const o = cNorm(old); if (!o) return null; const list = consList(); if (list.includes(String(old).trim())) return null;
  const ot = o.split(' ');
  const hits = list.filter(L => { const lt = cNorm(L).split(' '); if (lt.join('') === ot.join('')) return true;
    if (ot.length >= 2 && ot[0].length <= 2 && lt.length >= 2 && lt[0].startsWith(ot[0]) && lt.slice(1).join('') === ot.slice(1).join('')) return true;
    if (ot.length === 1 && lt.length >= 2 && lt.slice(1).join('') === ot[0]) return true;
    return false; });
  return hits.length === 1 ? hits[0] : null;
}
async function consFix(quiet) {
  if (!S.isSuper || !consList().length) return 0; let n = 0;
  for (const c of S.cases) { const m = consMatch(c.consultant); if (!m) continue; await updateDoc(doc(fs, U('cases/') + c.id), { consultant: m }).then(() => { n++; audit(c.id, 'edit', 'case', c.id, [{ f: 'consultant', from: c.consultant || '', to: m }], 'Consultant name matched to the list'); }).catch(() => { }); }
  if (!quiet || n) toast(n ? `${n} case${n > 1 ? 's' : ''} updated to the consultant list` : 'All consultant names already match the list');
  return n;
}
function consSection() {
  return `<div class="sec">${secHead('Consultants', false, '')}<form id="consForm"><label class="f full"><span>One name per line</span><textarea name="list" rows="7" placeholder="Dr …">${esc(consList().join('\n'))}</textarea></label>
  <p class="hint">These names make the “Responsible consultant” list in every case, with “Other” to type a name that isn’t listed. A doctor approved with <b>Consultant</b> access sees only the cases under their name (the head of department can be allowed to see every case).</p>
  <div class="vact"><button class="btn" type="submit">Save consultants</button><button class="btn ghost" type="button" data-act="consfix">Match old names to the list</button></div></form></div>`;
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'consForm') return;
  e.preventDefault(); const list = [...new Set(String(new FormData(e.target).get('list') || '').split('\n').map(x => x.trim()).filter(Boolean))];
  setDoc(doc(fs, U('settings/consultants')), { list }).then(() => { S.consSet = { list }; toast('Consultants saved'); render(); consFix(true); }).catch(() => toast('Couldn’t save — only the app owner can change this.'));
});

/* ---------- To Do: everything pending in every case, gathered automatically, plus tasks added by hand ---------- */
const stab = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, k2) => (o[k2] = x[k2], o), {}) : x);
const cut = (s, n = 200) => String(s || '').slice(0, n);
// what the Home screen and the To Do page need, stored on the case so they work without opening every case
function todoFrom(ents, c) {
  const K = k => ents.filter(e => e.k === k), dob = parseL((c || {}).dob);
  return {
    recs: K('round').flatMap(r => (r.recs || []).map((x, i) => ({ rid: r.id, i, t: cut(x.text), c: cut(r.consultant, 60), at: r.at || '', done: !!x.done }))).filter(x => !x.done && x.t).map(({ done, ...x }) => x),
    crit: ents.filter(e => (e.k === 'lab' || e.k === 'gas') && !e.ack && crits(e).length).map(e => ({ id: e.id, t: cut(crits(e).map(x => x.l + ' ' + x.v).join(', ')), at: e.at || '' })),
    abx: K('abx').filter(e => e.start && !e.stop && !e.reviewed).map(e => ({ id: e.id, d: cut(e.drug, 60), s: e.start, eos: !!(dob && parseL(e.start) && parseL(e.start) - dob < 72 * 36e5) })),
    tasks: K('task').filter(e => !e.done && e.text).map(e => ({ id: e.id, t: cut(e.text), due: e.due || '', by: cut(e.byName, 60) })),
    ho: K('ho').map(h => h.date || '').sort().pop() || ''
  };
}
async function refreshTodo(cid) {
  try {
    const s = await getDocs(collection(fs, `${S.base}cases/${cid}/entries`)), ents = s.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!S.rangesLoaded) { delete S.todoAsk[cid]; return; }
    const c = S.cases.find(x => x.id === cid) || {}, t = todoFrom(ents, c), old = stab(c.todo || null);
    S.todoLocal[cid] = t;
    if (accOf() !== 'viewer' && old !== stab(t)) await updateDoc(doc(fs, U('cases/') + cid), { todo: t, critOpen: t.crit.length > 0 }).catch(() => { });
    render();
  } catch (e) { }
}
// cases saved before this version have no To Do yet: read them once in the background
function todoBackfill(cs) {
  cs.filter(c => !c.todo && !S.todoLocal[c.id] && !S.todoAsk[c.id]).slice(0, 40).forEach(c => { S.todoAsk[c.id] = 1; refreshTodo(c.id); });
}
const todoOf = c => S.todoLocal[c.id] || c.todo || null;
function todoItems(c) {
  const t = todoOf(c); if (!t) return null; const out = [];
  (t.crit || []).forEach(x => out.push({ lv: 'cr', ic: 'warning', txt: 'Critical: ' + x.t, sub: 'Not acknowledged · ' + fDT(x.at), go: 'summary' }));
  lineAlerts(c.lines, c.lineDates).forEach(x => out.push({ lv: x.over ? 'cr' : 'watch', ic: 'warning', txt: `${x.x} day ${x.n}`, sub: `Unit limit ${x.lim} days — is the line still needed?`, go: 'summary' }));
  (t.abx || []).forEach(x => { const n = (days(x.s, today()) || 0) + 1; if (n >= 2) out.push({ lv: 'watch', ic: 'syringe', txt: `${x.d || 'Antibiotic'} · day ${n}`, sub: `Antibiotic review due (${x.eos ? '36 h, early-onset' : '48 h, late-onset'})`, go: 'rx' }); });
  (t.recs || []).forEach(x => out.push({ lv: '', ic: 'stethoscope', txt: x.t, sub: [x.c, x.at && fD(x.at)].filter(Boolean).join(' · '), tick: { k: 'rec', id: x.rid, i: x.i }, go: 'rounds' }));
  (t.tasks || []).forEach(x => { const over = !!x.due && x.due < nowL(); out.push({ lv: over ? 'cr' : '', ic: 'check-square', txt: x.t, sub: [x.due && (over ? 'Overdue · ' : 'Due ') + fDT(x.due), x.by].filter(Boolean).join(' · '), tick: { k: 'task', id: x.id }, go: 'summary' }); });
  if (t.ho !== today()) out.push({ lv: 'mut', ic: 'clock-counter-clockwise', txt: 'No handover yet today', sub: t.ho ? 'Last ' + fD(t.ho) : '', go: 'handover' });
  return out;
}
const todoN = c => (todoItems(c) || []).filter(x => x.lv !== 'mut').length;
const canTick = k => k === 'task' ? canKind('task') : canKind('round') && accOf() !== 'consultant';
function tdLi(c, x) {
  const ck = x.tick && canTick(x.tick.k);
  return `<li class="td ${x.lv}">${ck ? `<button class="tdck" data-act="tdtick" data-c="${esc(c.id)}" data-k="${x.tick.k}" data-id="${esc(x.tick.id)}" data-i="${x.tick.i ?? ''}" aria-label="Mark “${esc(x.txt)}” done">${ph('square')}</button>` : `<span class="tdic">${ph(x.ic)}</span>`}<button class="tdt" data-act="tdgo" data-c="${esc(c.id)}" data-t="${x.go}"><b>${esc(x.txt)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</button></li>`;
}
function viewTodo() {
  const byBed = (a, b) => String(a.bed || '~').localeCompare(String(b.bed || '~'), undefined, { numeric: true });
  const cs = S.cases.filter(c => stOf(c) === 'Active').sort(byBed); todoBackfill(cs);
  let total = 0, babies = 0;
  const blocks = cs.map(c => {
    const it = todoItems(c), real = (it || []).filter(x => x.lv !== 'mut').length; total += real; if (real) babies++;
    if (S.tdOnly && it && !real) return '';
    return `<section class="tdc${it && !real ? ' none' : ''}"><header class="tdh"><button class="tdn" data-act="open" data-id="${esc(c.id)}"><span class="avatar"><small>Bed</small>${esc(c.bed || '—')}</span><span class="tdnm"><b>${esc(c.name || 'Unnamed')}</b><small class="mut">${esc([c.mrn && 'MRN ' + c.mrn, c.consultant].filter(Boolean).join(' · '))}</small></span></button>${canKind('task') ? `<button class="tdadd" data-act="taskadd" data-c="${esc(c.id)}">${ph('plus-b')}Task</button>` : ''}</header>
    ${it == null ? `<p class="mut tdload">Loading…</p>` : it.length ? `<ul class="tdl">${it.map(x => tdLi(c, x)).join('')}</ul>` : '<p class="mut tdok">Nothing pending</p>'}</section>`;
  }).join('');
  return `${topBar()}<section class="band todo"><div class="wrap"><button class="back" data-act="home">← All cases</button>
  <h1 class="tdtitle">${atile('todo')}<span>To Do<small class="mut">${total} pending · ${babies} ${babies === 1 ? 'baby' : 'babies'}</small></span></h1>
  <div class="hrow"><label class="chk tdonly"><input type="checkbox" id="tdOnly"${S.tdOnly ? ' checked' : ''}> Only babies with something pending</label></div>
  <p class="hint">Gathered from every case: critical results, central line days, antibiotic reviews, consultant orders and recommendations, and tasks you add. Tick ☐ to mark done — it is saved in the case with your name and the time.</p>
  ${cs.length ? blocks : '<p class="empty">No active cases.</p>'}</div></section>`;
}
document.addEventListener('change', e => { if (e.target.id === 'tdOnly') { S.tdOnly = e.target.checked; try { localStorage.setItem('nicu-tdonly', S.tdOnly ? '1' : ''); } catch (x) { } render(); } });
async function todoTick(cid, k, id, i) {
  if (!canTick(k)) return roNote();
  const c = S.cases.find(x => x.id === cid), t = c && todoOf(c);
  if (t) { if (k === 'task') t.tasks = (t.tasks || []).filter(x => x.id !== id); else t.recs = (t.recs || []).filter(x => !(x.rid === id && x.i === +i)); render(); }  // show it at once
  fx('tick');
  const path = `${S.base}cases/${cid}/entries/${id}`;
  try {
    if (k === 'task') { await commit(DB.doc(path).update({ done: true, doneBy: S.myName, doneAt: Date.now(), ...stamp() })); audit(cid, 'edit', 'task', id, [{ f: 'done', from: '', to: 'done' }], 'Task done'); }
    else {
      const d = await DB.doc(path).get(); if (!d.exists) return; const r = d.data(), recs = (r.recs || []).map((x, j) => j === +i ? { ...x, done: true, doneBy: S.myName, doneAt: Date.now() } : x);
      await commit(DB.doc(path).update({ recs, ...stamp() })); audit(cid, 'edit', 'round', id, [{ f: 'recommendation', from: ((r.recs || [])[+i] || {}).text || '', to: 'done' }], 'Recommendation done');
    }
    DB.doc(U('cases/') + cid).update(stamp()).catch(() => { });
    toast('Done ✓'); refreshTodo(cid);
  } catch (e) { toast('Couldn’t save. Check your connection and try again.'); refreshTodo(cid); }
}
// add an entry to any case (the To Do page adds tasks without opening the case)
async function addEntryTo(cid, kind, vals) {
  if (cid === S.caseId) return saveEntry(kind, vals);
  if (!canKind(kind)) throw userErr('You have view-only access for this sheet.');
  const ref = DB.collection(`${S.base}cases/${cid}/entries`).doc(), body = clean({ ...vals, k: kind, by: S.me, byName: S.myName, ts: Date.now(), ...stamp() });
  await commit(ref.set(body)); DB.doc(U('cases/') + cid).update(stamp()).catch(() => { });
  audit(cid, 'add', kind, ref.id, [], entLabel(kind, body)); refreshTodo(cid);
}
function openTask(cid, id) {
  const inCase = cid === S.caseId, cur = inCase && id ? S.entries.find(e => e.id === id) : null, c = S.cases.find(x => x.id === cid) || S.caseDoc || {};
  openSheet(cur ? 'Edit task' : `Add task${c.name ? ' · ' + c.name : ''}`, `<div class="g2"><label class="f full"><span>Task</span><textarea name="text" rows="2" required placeholder="e.g. Call the parents, send the CSF sample, book the echo">${esc(cur ? cur.text : '')}</textarea></label>${field(['due', 'Due by (optional)', 'dt'], cur || {})}</div>${cur && cur.done ? `<p class="mut">Done${cur.doneBy ? ' by ' + esc(cur.doneBy) : ''}${cur.doneAt ? ' · ' + esc(fMs(cur.doneAt)) : ''}</p>` : ''}`, async vals => {
    if (!vals.text) throw userErr('Write the task.');
    if (cur) return saveEntry('task', vals, id);
    return addEntryTo(cid, 'task', vals);
  }, { ...(cur ? { del: () => delEntry(id) } : {}), fk: 'task', fv: cur || {} });
}
function tasksCard() {
  const open = sorted(E('task').filter(e => !e.done)).reverse(), done = E('task').filter(e => e.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 3), ok = canKind('task');
  if (!open.length && !done.length && !ok) return '';
  const li = e => { const over = !e.done && e.due && e.due < nowL(); return `<li class="td ${e.done ? 'done' : over ? 'cr' : ''}">${!e.done && ok ? `<button class="tdck" data-act="tdtick" data-c="${esc(S.caseId)}" data-k="task" data-id="${esc(e.id)}" aria-label="Mark done">${ph('square')}</button>` : `<span class="tdic">${ph(e.done ? 'check-square' : 'square')}</span>`}<button class="tdt" data-act="taskedit" data-id="${esc(e.id)}"><b>${esc(e.text)}</b><small>${esc([e.due && (over ? 'Overdue · ' : 'Due ') + fDT(e.due), e.done ? 'done' + (e.doneBy ? ' by ' + e.doneBy : '') : e.byName].filter(Boolean).join(' · '))}</small></button></li>`; };
  return `<section class="scard"><div class="sh"><h3>Tasks</h3>${ok ? '<button class="link" data-act="taskadd">+ Add</button>' : ''}</div>${open.length || done.length ? `<ul class="tdl">${open.map(li).join('')}${done.map(li).join('')}</ul>` : '<p class="empty">No tasks. Add anything that needs doing for this baby.</p>'}</section>`;
}
function todoBtn() {
  const cs = S.cases.filter(c => stOf(c) === 'Active'); todoBackfill(cs);
  const n = cs.reduce((a, c) => a + todoN(c), 0), b = cs.filter(c => todoN(c)).length;
  return `<button class="todob" data-act="nav" data-h="todo">${atile('todo')}<span class="tdbt"><b>To Do</b><small>${n ? `${n} pending · ${b} ${b === 1 ? 'baby' : 'babies'}` : 'Nothing pending'}</small></span>${n ? `<b class="tdbn">${n}</b>` : ''}${ph('caret-right-b')}</button>`;
}

/* ---------- weight change: against the last weight recorded (birth weight shown on its own) ---------- */
const wtList = () => hoList().filter(h => numOf(h.wt)).map(h => ({ w: numOf(h.wt), d: h.date, id: h.id }));
function wtDelta(cur, prev) { if (!cur || !prev || !prev.w) return null; const d = Math.round(cur - prev.w); return { d, pct: Math.round(d / prev.w * 1000) / 10, at: prev.d }; }
const wtDeltaHtml = x => x ? ` <span class="${x.d >= 0 ? 'wup' : 'wdn'}">${x.d >= 0 ? '▲ +' : '▼ −'}${Math.abs(x.d)} g (${Math.abs(x.pct).toFixed(1)}%)</span>${x.at ? ` <small class="mut wsince">since ${esc(fD(x.at).slice(0, 5))}</small>` : ''}` : '';

/* ---------- swiping inside anything that scrolls sideways (tables, strips) never turns the page ---------- */
const hScrollIn = t => { for (let n = t; n && n !== document.body && n.nodeType === 1; n = n.parentElement) { if (n.scrollWidth > n.clientWidth + 2) { const ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; } } return false; };

/* ---------- recording and player bars stay in place; while a form is open they move to a strip at the top (CSS) ---------- */
try { localStorage.removeItem('nicu-pos-rec'); localStorage.removeItem('nicu-pos-pl'); } catch (x) { }

/* ---------- medical report → editable Word file (.docx), built on the phone ---------- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const nm = enc.encode(f.name), d = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(d);
    const lh = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), ...u16(0)]);
    parts.push(lh, nm, d);
    cen.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nm);
    off += lh.length + nm.length + d.length;
  }
  const cs = cen.reduce((a, x) => a + x.length, 0);
  return new Blob([...parts, ...cen, new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cs), ...u32(off), ...u16(0)])], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
const xe = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const AR_RX = /[؀-ۿ]/;
function wRun(t, o = {}) {
  const s = String(t ?? ''); if (!s) return '';
  const pr = `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>${o.b ? '<w:b/><w:bCs/>' : ''}${o.c ? `<w:color w:val="${o.c}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''}${AR_RX.test(s) ? '<w:rtl/>' : ''}`;
  return s.split('\n').map((ln, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r><w:rPr>${pr}</w:rPr><w:t xml:space="preserve">${xe(ln)}</w:t></w:r>`).join('');
}
const wP = (runs, o = {}) => `<w:p><w:pPr>${o.st ? `<w:pStyle w:val="${o.st}"/>` : ''}${o.after != null ? `<w:spacing w:after="${o.after}"/>` : ''}${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}${o.ind ? `<w:ind w:left="${o.ind}" w:hanging="220"/>` : ''}</w:pPr>${runs}</w:p>`;
const W_INLINE = new Set(['SPAN', 'B', 'STRONG', 'SMALL', 'EM', 'I', 'A', 'BR', 'CODE', 'SUP', 'SUB', 'LABEL']);
function wRuns(node, o = {}) {
  let out = '';
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) { const t = n.textContent.replace(/\s+/g, ' '); if (t.trim() || (t === ' ' && out)) out += wRun(t, o); return; }
    if (n.nodeType !== 1 || n.matches('button, input, select, svg, script, .noprint')) return;
    if (n.tagName === 'BR') { out += '<w:r><w:br/></w:r>'; return; }
    const b = o.b || /^(B|STRONG|TH)$/.test(n.tagName), small = n.tagName === 'SMALL';
    out += wRuns(n, { ...o, b, ...(small ? { sz: 17, c: '555555' } : {}) });
  });
  return out;
}
function wTable(rows, header) {
  const bd = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="BFC8C4"/>`).join('') + '</w:tblBorders>';
  const n = Math.max(...rows.map(r => r.length), 1);
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${bd}<w:tblLayout w:type="autofit"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${'<w:gridCol/>'.repeat(n)}</w:tblGrid>${rows.map((r, ri) => `<w:tr>${ri === 0 && header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${r.map(c => `<w:tc><w:tcPr>${c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ''}${c.th ? '<w:shd w:val="clear" w:color="auto" w:fill="EAF2EE"/>' : ''}</w:tcPr>${wP(c.runs || '', { after: 0 })}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${wP('', { after: 60 })}`;
}
function wBlocks(node, img) {
  let out = '', pend = '';
  const flush = () => { if (pend.trim()) out += wP(pend); pend = ''; };
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) { const t = n.textContent.replace(/\s+/g, ' '); if (t.trim()) pend += wRun(t); return; }
    if (n.nodeType !== 1 || n.matches('button, input, select, svg, script, style, .noprint, #repChk')) return;
    const tg = n.tagName;
    if (W_INLINE.has(tg)) { pend += tg === 'BR' ? '<w:r><w:br/></w:r>' : wRuns({ childNodes: [n] }); return; }
    flush();
    if (tg === 'IMG') { if (img && n.classList.contains('wlogo')) out += wP(img, { after: 80 }); return; }
    if (/^H[1-4]$/.test(tg)) { out += wP(wRuns(n), { st: { H1: 'Title', H2: 'Heading1', H3: 'Heading2', H4: 'Heading3' }[tg] }); return; }
    if (tg === 'P') { const r = wRuns(n); if (r) out += wP(r, n.classList.contains('rmeta') ? { jc: 'right' } : {}); return; }
    if (tg === 'UL' || tg === 'OL') { [...n.children].forEach((li, i) => { out += wP(wRun(tg === 'OL' ? `${i + 1}. ` : '•  ') + wRuns(li), { ind: 360, after: 40 }); }); return; }
    if (tg === 'TABLE') { const rows = [...n.querySelectorAll('tr')].map(tr => [...tr.children].map(td => ({ th: td.tagName === 'TH', span: +td.getAttribute('colspan') || 1, runs: wRuns(td, { b: td.tagName === 'TH' }) }))); if (rows.length) out += wTable(rows, !!n.querySelector('thead')); return; }
    if (n.classList.contains('rkv')) { const rows = [...n.children].map(d => { const l = d.querySelector('span'), v = d.querySelector('b'); return [{ th: true, runs: wRuns(l || d, { b: true }) }, { runs: v ? wRuns(v) : '' }]; }).filter(r => r[1].runs || r[0].runs); if (rows.length) out += wTable(rows, false); return; }
    out += wBlocks(n, img);
  });
  flush();
  return out;
}
async function logoForWord() {
  const src = brand().logo; if (!src) return null;
  try {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await im.decode();
    const h = 120, w = Math.round(im.naturalWidth / im.naturalHeight * h), cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2;
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) return null;
    const cy = 540000, cx = Math.round(cy * w / h);   // 1.5 cm high
    const run = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="image1.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    return { run, bytes: new Uint8Array(await blob.arrayBuffer()) };
  } catch (e) { return null; }
}
async function reportDocx() {
  const art = app.querySelector('article.report'); if (!art) return;
  const lg = await logoForWord(), cl = art.cloneNode(true);
  const li = cl.querySelector('.rhead img'); if (li) li.classList.add('wlogo');
  const body = wBlocks(cl, lg && lg.run);
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const st = (id, name, rpr, ppr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial" w:eastAsia="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-GB" w:bidi="ar-EG"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${st('Title', 'Title', '<w:b/><w:color w:val="1F5E45"/><w:sz w:val="34"/><w:szCs w:val="34"/>', '<w:spacing w:after="40"/>')}${st('Heading1', 'heading 1', '<w:b/><w:color w:val="2F7D5B"/><w:sz w:val="26"/><w:szCs w:val="26"/>', '<w:spacing w:before="240" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="CFE3D8"/></w:pBdr>')}${st('Heading2', 'heading 2', '<w:b/><w:sz w:val="22"/><w:szCs w:val="22"/>', '<w:spacing w:before="160" w:after="60"/>')}${st('Heading3', 'heading 3', '<w:b/><w:color w:val="555555"/><w:sz w:val="21"/>', '<w:spacing w:before="120" w:after="40"/>')}</w:styles>`;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>NICU medical report</dc:title><dc:creator>${xe(S.myName || '')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
    { name: 'word/document.xml', data: docXml },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${lg ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>' : ''}</Relationships>` }
  ];
  if (lg) files.push({ name: 'word/media/image1.png', data: lg.bytes });
  const blob = zipStore(files), name = `Medical report - ${String((S.caseDoc || {}).name || 'case').replace(/[\\/:*?"<>|]+/g, ' ').trim()} - ${today()}.docx`;
  window.__lastDocx = blob;
  const file = typeof File === 'function' ? new File([blob], name, { type: blob.type }) : null;
  if (file && /Android|iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  await saveFile(name, blob, 'Word file saved — open it in Word to edit');
}

/* ---------- imaging: who performed the study (suggested from earlier entries) ---------- */
const perfNames = () => { let a = []; try { a = JSON.parse(localStorage.getItem('nicu-perf') || '[]'); } catch (x) { } return [...new Set([...E('img').map(e => e.perf).filter(Boolean), ...a])].slice(0, 30); };
const perfRemember = n => { n = String(n || '').trim(); if (!n) return; try { const a = JSON.parse(localStorage.getItem('nicu-perf') || '[]').filter(x => x !== n); a.unshift(n); localStorage.setItem('nicu-perf', JSON.stringify(a.slice(0, 30))); } catch (x) { } };
const scanBar = () => !CFG.AI_ENABLED || !DRIVE_URL ? '' : `<div class="aibar scanbar"><button type="button" class="btn" data-sact="aicam">${ph('scan')}Scan report conclusion</button><button type="button" class="btn ghost" data-sact="aipick">From gallery</button><p class="hint">Point the camera at the conclusion. The text is typed into Findings for you to check and correct — the photo isn’t saved.</p><input type="file" id="aiCam" accept="image/*" capture="environment" hidden><input type="file" id="aiPick" accept="image/*" hidden></div>`;


/* ======================= v17 ======================= */

/* ---------- the owner adds, hides and orders fields in every form (Team → Forms) ---------- */
const BASE_LABS = LABS.slice();
if (!RANGE_DEFAULTS.retic) RANGE_DEFAULTS.retic = { u: '%' };
const FORM_KINDS = [['case', 'Case details'], ['ho', 'Handover'], ['lab', 'Lab results'], ['gas', 'Blood gas'], ['img', 'Imaging'], ['event', 'Event'], ['round', 'Consultant round'], ['cul', 'Culture'], ['bp', 'Blood product'], ['abx', 'Antibiotic'], ['resp', 'Respiratory support'], ['task', 'Task'], ['voice', 'Voice record']];
const SIMPLE_FORMS = new Set(['case', 'gas', 'img', 'event', 'cul', 'bp', 'abx', 'resp', 'task', 'voice']);
const CASE_CAT = [['name', 'Name / ID'], ['bed', 'Bed'], ['diagnosis', 'Diagnosis'], ['consultant', 'Responsible consultant'], ['acuity', 'Condition'], ['mrn', 'MRN / file no.'], ['sex', 'Sex'], ['bw', 'Birth weight (g)'], ['ga', 'GA at birth'], ['dob', 'Date & time of birth'], ['doa', 'Date of admission'], ['motherBg', 'Mother blood group'], ['babyBg', 'Baby blood group'], ['status', 'Status']];
// fields other features depend on (alerts, curves, doses, the To Do list, search) — they can't be hidden
const FORM_LOCK = { case: ['name', 'mrn', 'bed', 'consultant', 'status', 'dob', 'doa', 'bw', 'ga'], ho: ['date', 'shift', 'wt', 'age'], lab: ['at', 'v_tsb', 'v_dsb', 'v_alb'], gas: ['at', 'ph', 'pco2', 'hco3', 'be'], img: ['type', 'at', 'findings'], event: ['at', 'text', 'sig'], round: ['at', 'consultant'], cul: ['type', 'date', 'result'], bp: ['product', 'date'], abx: ['drug', 'start', 'stop'], resp: ['mode', 'start', 'stop'], task: ['text', 'due'], voice: ['at', 'shift'] };
const CF_TYPES = [['tx', 'Short text'], ['ta', 'Long text'], ['n', 'Number'], ['sel', 'Choice list'], ['yn', 'Yes / No'], ['dt', 'Date & time'], ['d', 'Date']];
const fset = k => { const f = ((S.formCfg || {}).f || {})[k] || {}; return { hide: f.hide || [], add: (f.add || []).filter(x => x && x.id && x.l), order: f.order || [] }; };
const labHidden = k => fset('lab').hide.includes('v_' + k);
function formLocked(k, n) {
  if ((FORM_LOCK[k] || []).includes(n)) return true;
  if (k === 'lab' && /^v_/.test(n)) { const r = S.ranges[n.slice(2)] || {}; return thr(r.cl) != null || thr(r.ch) != null; }   // has a critical value
  return false;
}
function formCat(k) {
  if (k === 'case') return CASE_CAT;
  if (k === 'lab') return [['at', 'Date & time'], ...LABS.filter(([x]) => !/^cx/.test(x)).map(([x, l]) => ['v_' + x, l])];
  if (k === 'round') return [['at', 'Date & time'], ['consultant', 'Consultant'], ['notes', 'Assessment / comment']];
  if (k === 'ho') { try { const d = document.createElement('div'); d.innerHTML = hoForm({}, ''); const seen = new Set(); return [...d.querySelectorAll('label.f')].map(l => { const i = l.querySelector('[name]'); if (!i || i.type === 'hidden' || i.name.endsWith('[]') || seen.has(i.name)) return null; seen.add(i.name); return [i.name, ((l.querySelector('span') || l).textContent || '').trim().replace(/\s+/g, ' ')]; }).filter(Boolean); } catch (e) { return []; } }
  return ((DEF[k] || {}).f || []).map(f => [f[0], f[1]]);
}
const cfName = x => 'cf_' + x.id;
const cfLabel = x => esc(x.l) + (x.u ? ` <small class="mut">(${esc(x.u)})</small>` : '');
function cfField(x, v) {
  const n = cfName(x), l = cfLabel(x);
  if (x.t === 'sel') return field([n, l, 'sel', ['', ...String(x.o || '').split('\n').map(s => s.trim()).filter(Boolean)]], v);
  if (x.t === 'yn') return field([n, l, 'sel', ['', 'Yes', 'No']], v);
  if (x.t === 'ta') return field([n, l, 'ta', 2], v);
  return field([n, l, ['n', 'dt', 'd'].includes(x.t) ? x.t : 'tx'], v);
}
const cfPick = vals => Object.fromEntries(Object.entries(vals).filter(([k]) => /^cf_/.test(k)));
const cfVal = (x, e) => { const v = e[cfName(x)]; if (v == null || v === '') return ''; return x.t === 'dt' ? fDT(v) : x.t === 'd' ? fD(v) : String(v) + (x.u && x.t === 'n' ? ' ' + x.u : ''); };
const cfPairs = (e, k) => e ? fset(k).add.map(x => [x.l, cfVal(x, e)]).filter(p => p[1]) : [];
const cfLine = (e, k) => { const p = cfPairs(e, k); return p.length ? `<small class="cfl">${p.map(([l, v]) => `${esc(l)}: <b>${esc(v)}</b>`).join(' · ')}</small>` : ''; };
const cfTxt = (e, k, sep = ' · ') => cfPairs(e, k).map(([l, v]) => `${l}: ${v}`).join(sep);
// runs on every form as it opens: hide, add and order fields as the owner set them
function formTweak(k, v) {
  const f = fset(k), root = shBody;
  f.hide.forEach(n => { if (formLocked(k, n)) return; root.querySelectorAll(`[name="${n}"]`).forEach(el => { const lb = el.closest('label.f, label.chk') || el; lb.hidden = true; lb.classList.add('cfhid'); el.disabled = true; }); if (n === 'consultant') { const o = root.querySelector('[data-consother="consultant"]'); if (o) o.remove(); } });
  if (f.add.length) {
    const html = f.add.map(x => cfField(x, v)).join(''), grid = SIMPLE_FORMS.has(k) ? root.querySelector('.g2') : null;
    if (grid) grid.insertAdjacentHTML('beforeend', html);
    else root.querySelector('.sh-actions').insertAdjacentHTML('beforebegin', `<fieldset class="box cfbox"><legend>More</legend><div class="g2">${html}</div></fieldset>`);
  }
  if (SIMPLE_FORMS.has(k) && f.order.length) {
    const grid = root.querySelector('.g2'); if (!grid) return;
    let last = '', i = 0; const items = [...grid.children].map(el => { const nm = (el.querySelector('[name]') || el).getAttribute('name'); const key = nm ? nm.replace(/_other$/, '') : last; last = key; return { el, key, i: i++ }; });
    const pos = key => { const j = f.order.indexOf(key); return j < 0 ? 1e6 : j; };
    items.sort((a, b) => pos(a.key) - pos(b.key) || a.i - b.i).forEach(x => grid.appendChild(x.el));
  }
}
// custom lab tests join the lab list everywhere (form, tables, paper sheet, ranges, alerts)
function applyForms() {
  const add = (((S.formCfg || {}).labs || {}).add || []).filter(x => x && x.k && x.l);
  LABS.length = 0; BASE_LABS.forEach(x => LABS.push(x)); add.forEach(x => { LABS.push([x.k, x.l]); RANGE_DEFAULTS[x.k] = { ...(RANGE_DEFAULTS[x.k] || {}), u: x.u || '' }; });
}
const saveForms = () => setDoc(doc(fs, U('settings/forms')), clean(JSON.parse(JSON.stringify(S.formCfg || {})))).catch(() => toast('Couldn’t save — only the app owner can change forms.'));
const fsGet = k => { S.formCfg = S.formCfg || {}; S.formCfg.f = S.formCfg.f || {}; const cur = S.formCfg.f[k] || {}; S.formCfg.f[k] = { hide: cur.hide || [], add: cur.add || [], order: cur.order || [] }; return S.formCfg.f[k]; };
function viewFormSet() {
  if (!S.isSuper) return topBar() + msg('Forms', 'Only the app owner can change the forms.', true);
  const k = S.fsK || 'ho', f = fset(k), simple = SIMPLE_FORMS.has(k), cat = formCat(k);
  let list = [...cat.map(([n, l]) => ({ n, l, built: 1 })), ...f.add.map(x => ({ n: cfName(x), l: x.l, x }))];
  if (simple && f.order.length) { const pos = n => { const j = f.order.indexOf(n); return j < 0 ? 1e6 : j; }; list = list.map((x, i) => ({ ...x, i })).sort((a, b) => pos(a.n) - pos(b.n) || a.i - b.i); }
  const tn = t => (CF_TYPES.find(x => x[0] === t) || CF_TYPES[0])[1];
  const row = (x, i, arr) => { const hid = x.built && f.hide.includes(x.n), lock = x.built && formLocked(k, x.n), mv = simple || !x.built;
    return `<li class="fsi${hid ? ' hid' : ''}"><span class="fsn"><b>${esc(x.l)}</b><small>${x.built ? (lock ? 'Built-in · always shown' : 'Built-in') : 'Added · ' + tn(x.x.t) + (x.x.u ? ' · ' + esc(x.x.u) : '')}</small></span>
    ${mv ? `<button class="fsb" data-act="fsmove" data-n="${esc(x.n)}" data-d="-1" aria-label="Move up"${i === 0 || (!simple && arr[i - 1].built) ? ' disabled' : ''}>↑</button><button class="fsb" data-act="fsmove" data-n="${esc(x.n)}" data-d="1" aria-label="Move down"${i === arr.length - 1 ? ' disabled' : ''}>↓</button>` : ''}
    ${x.built ? (lock ? `<span class="fslock" title="Other features depend on this field">${ph('lock')}</span>` : `<button class="fstog${hid ? '' : ' on'}" data-act="fshide" data-n="${esc(x.n)}" aria-pressed="${hid ? 'false' : 'true'}">${hid ? 'Hidden' : 'Shown'}</button>`) : `<button class="fsb" data-act="fsedit" data-id="${esc(x.x.id)}" aria-label="Edit">✎</button><button class="fsb del" data-act="fsdel" data-id="${esc(x.x.id)}" aria-label="Delete">×</button>`}</li>`; };
  const labs = (((S.formCfg || {}).labs || {}).add || []);
  return `${topBar()}<section class="band"><div class="wrap"><button class="back" data-act="nav" data-h="team">← Team</button><h1>Forms</h1>
  <p class="hint">Hide fields your unit doesn’t use and add the ones it needs. Changes apply to every doctor at once. Hiding a field never deletes what was already written in it — show it again and it comes back. Fields marked ${ph('lock')} stay, because alerts, curves, doses or the To Do list depend on them.</p>
  <label class="f"><span>Form</span><select id="fsKind">${FORM_KINDS.map(([x, l]) => `<option value="${x}"${x === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
  <div class="sec">${secHead('Fields', false, '')}<ul class="fsl">${list.map(row).join('')}</ul>
  ${simple ? '<p class="hint">Use ↑ ↓ to change the order of the fields in the form.</p>' : '<p class="hint">Added fields appear in a “More” box at the end of this form.</p>'}
  <div class="vact"><button class="btn" data-act="fsadd">${ph('plus-b')}Add field</button></div></div>
  ${k === 'lab' ? `<div class="sec">${secHead('Extra lab tests', false, '')}<p class="hint">Added tests appear in the lab form, the lab table, the paper lab sheet and the report. Set their normal and critical values in Lab ranges to get alerts.</p>${labs.length ? `<ul class="fsl">${labs.map(x => `<li class="fsi"><span class="fsn"><b>${esc(x.l)}</b><small>${esc(x.u || 'no unit')}</small></span><button class="fsb del" data-act="fslabdel" data-k="${esc(x.k)}" aria-label="Delete">×</button></li>`).join('')}</ul>` : '<p class="empty">No extra tests.</p>'}<div class="vact"><button class="btn ghost" data-act="fslab">${ph('plus-b')}Add lab test</button><button class="btn ghost" data-act="nav" data-h="ranges">Lab ranges →</button></div></div>` : ''}
  </div></section>`;
}
document.addEventListener('change', e => { if (e.target.id === 'fsKind') { S.fsK = e.target.value; render(); } });
function openCfField(k, id) {
  const f = fsGet(k), cur = id ? f.add.find(x => x.id === id) : null, v = cur || { t: 'tx' };
  openSheet(cur ? 'Edit field' : `Add field · ${(FORM_KINDS.find(x => x[0] === k) || [])[1] || ''}`, `<div class="g2"><label class="f full"><span>Field name</span><input name="l" value="${esc(v.l || '')}" required placeholder="e.g. Head circumference, Hearing screen"></label>
  <label class="f"><span>Type</span><select name="t">${CF_TYPES.map(([x, l]) => `<option value="${x}"${x === v.t ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="f"><span>Unit (optional)</span><input name="u" value="${esc(v.u || '')}" placeholder="cm, mL/kg…"></label>
  <label class="f full" id="cfOpts"${v.t === 'sel' ? '' : ' hidden'}><span>Choices — one per line</span><textarea name="o" rows="4">${esc(v.o || '')}</textarea></label></div>`, async vals => {
    if (!vals.l) throw userErr('Write the field name.');
    if (vals.t === 'sel' && !String(vals.o || '').trim()) throw userErr('Write the choices, one per line.');
    const x = { id: cur ? cur.id : Math.random().toString(36).slice(2, 8), l: vals.l, t: vals.t, u: vals.u || '', o: vals.t === 'sel' ? vals.o : '' };
    if (cur) Object.assign(cur, x); else { f.add.push(x); if (SIMPLE_FORMS.has(k) && f.order.length) f.order.push(cfName(x)); }
    await saveForms(); toast('Field saved'); render();
  }, cur ? { del: async () => { f.add = f.add.filter(y => y.id !== id); f.order = f.order.filter(n => n !== 'cf_' + id); await saveForms(); render(); } } : {});
}
document.addEventListener('change', e => { if (e.target.name === 't' && document.getElementById('cfOpts')) document.getElementById('cfOpts').hidden = e.target.value !== 'sel'; });
function openLabTest() {
  openSheet('Add lab test', `<div class="g2"><label class="f"><span>Test name</span><input name="l" required placeholder="e.g. Ammonia, Lactate"></label><label class="f"><span>Unit</span><input name="u" placeholder="µmol/L"></label></div><p class="hint">It appears in the lab form after the standard tests.</p>`, async vals => {
    if (!vals.l) throw userErr('Write the test name.');
    S.formCfg = S.formCfg || {}; S.formCfg.labs = S.formCfg.labs || { add: [] }; S.formCfg.labs.add = S.formCfg.labs.add || [];
    if (LABS.some(([, l]) => l.toLowerCase() === vals.l.toLowerCase())) throw userErr('This test is already on the list.');
    S.formCfg.labs.add.push({ k: 'cx' + Math.random().toString(36).slice(2, 8), l: vals.l, u: vals.u || '' });
    applyForms(); await saveForms(); toast('Lab test added'); render();
  });
}
async function formSetAct(a, b) {
  const k = S.fsK || 'ho', f = fsGet(k), n = b.dataset.n;
  if (a === 'fshide') { f.hide = f.hide.includes(n) ? f.hide.filter(x => x !== n) : [...f.hide, n]; render(); await saveForms(); }
  else if (a === 'fsmove') {
    const d = +b.dataset.d;
    if (SIMPLE_FORMS.has(k)) { const cur = [...formCat(k).map(x => x[0]), ...f.add.map(cfName)]; const ord = f.order.length ? [...f.order.filter(x => cur.includes(x)), ...cur.filter(x => !f.order.includes(x))] : cur; const i = ord.indexOf(n), j = i + d; if (i < 0 || j < 0 || j >= ord.length) return; [ord[i], ord[j]] = [ord[j], ord[i]]; f.order = ord; }
    else { const i = f.add.findIndex(x => cfName(x) === n), j = i + d; if (i < 0 || j < 0 || j >= f.add.length) return; [f.add[i], f.add[j]] = [f.add[j], f.add[i]]; }
    render(); await saveForms();
  }
  else if (a === 'fsadd') openCfField(k);
  else if (a === 'fsedit') openCfField(k, b.dataset.id);
  else if (a === 'fsdel') { if (!confirm('Delete this field? Values already written in it stay in the records but won’t show.')) return; f.add = f.add.filter(x => x.id !== b.dataset.id); f.order = f.order.filter(x => x !== 'cf_' + b.dataset.id); render(); await saveForms(); }
  else if (a === 'fslab') openLabTest();
  else if (a === 'fslabdel') { if (!confirm('Remove this test from the list? Results already saved stay in the records.')) return; S.formCfg.labs.add = S.formCfg.labs.add.filter(x => x.k !== b.dataset.k); applyForms(); render(); await saveForms(); }
}


/* ---------- push notifications: a consultant's new order, comment or edit, and every new critical result,
   reach the phones of the unit's Editor doctors even when the app is closed. The Google script sends them
   through Firebase Cloud Messaging; the baby's name is never put in a notification (bed and MRN only). ---------- */
const PUSH_OK = () => !!(configured && CFG.VAPID_KEY && DRIVE_URL && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window);
const pushState = () => !PUSH_OK() ? 'na' : Notification.permission;
const pushWanted = () => accOf() === 'editor';
const pushOff = () => { try { return localStorage.getItem('nicu-push-off') === '1'; } catch (x) { return false; } };
const pushIsOn = () => pushState() === 'granted' && !pushOff();
async function pushEnable(ask) {
  if (!PUSH_OK() || !S.me) return false;
  if (ask) { try { localStorage.removeItem('nicu-push-off'); } catch (x) { } } else if (pushOff()) return false;
  try {
    const m = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js');
    if (!(await m.isSupported())) { if (ask) toast('This phone’s browser can’t receive notifications. On iPhone, add the app to the Home Screen first.'); return false; }
    if (Notification.permission !== 'granted') {
      if (!ask) return false;
      const r = await Notification.requestPermission();
      if (r !== 'granted') { toast('Notifications are blocked. Allow them for this app in the phone settings.'); render(); return false; }
    }
    S.pushStep = 'sw'; const reg = await navigator.serviceWorker.ready;
    S.pushStep = 'token'; const tok = await m.getToken(m.getMessaging(fbApp), { vapidKey: String(CFG.VAPID_KEY).trim(), serviceWorkerRegistration: reg });
    if (!tok) throw new Error('no token'); S.pushTok = tok;
    S.pushStep = 'save'; const ref = doc(fs, 'pushTokens/' + S.me), old = await getDoc(ref).catch(() => null), list = old && old.exists() ? (old.data().tokens || []) : [];
    if (!list.includes(tok) || (old && old.data().unit !== S.unit)) await setDoc(ref, { tokens: [tok, ...list.filter(x => x !== tok)].slice(0, 5), unit: S.unit, name: S.myName || '', upd: Date.now() });
    S.pushOn = true; if (ask) { toast('Notifications are on for this phone'); render(); }
    return true;
  } catch (e) {
    const code = String((e && (e.code || e.message)) || 'unknown').slice(0, 120);
    const why = S.pushStep === 'save' ? 'The new firestore.rules aren’t published yet (pushTokens).' : /vapid|applicationServerKey|InvalidAccessError/i.test(code) ? 'The VAPID_KEY in config.js isn’t the right key (copy the “Key pair” from Web Push certificates).' : /token-subscribe|installations|403|PERMISSION|API_KEY|api-key/i.test(code) ? 'Firebase refused the phone — check that “Firebase Cloud Messaging API (V1)” is enabled.' : 'Check the connection and try again.';
    if (ask) toast(`Couldn’t turn on notifications. ${why} (${S.pushStep || 'start'}: ${code})`, 12000);
    return false;
  }
}
async function pushTest() {
  try { const j = await driveCall({ action: 'notify', unit: S.unit, caseId: '', title: 'Test notification', body: 'Notifications work on this phone ✓', url: '/', tag: 'test', self: true }); toast(j.sent ? 'Test sent — it should appear in a few seconds' : 'Nothing was sent. Turn notifications on first.'); }
  catch (e) { toast(e.code === 'drive/push_not_set_up' ? 'The Google script can’t reach Firebase yet — run setupCheck in the script (README, step 9).' : e.code === 'drive/unknown_action' ? 'The Google script is still the old version — deploy a New version of the new Code.gs.' : e.code === 'drive/script_not_ready' ? 'The Google script didn’t answer — check that its link in config.js is the new /exec link and that it was deployed with Who has access: Anyone.' : `Couldn’t send the test (${String(e.code || e.message || 'error').slice(0, 80)}).`, 12000); }
}
async function pushDisable() {
  try { localStorage.setItem('nicu-push-off', '1'); } catch (x) { }
  render();
  try {
    const m = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js'), msg = m.getMessaging(fbApp), reg = await navigator.serviceWorker.ready;
    const tok = S.pushTok || await m.getToken(msg, { vapidKey: String(CFG.VAPID_KEY).trim(), serviceWorkerRegistration: reg }).catch(() => null);
    if (tok) { const ref = doc(fs, 'pushTokens/' + S.me), old = await getDoc(ref).catch(() => null); if (old && old.exists()) await setDoc(ref, { ...old.data(), tokens: (old.data().tokens || []).filter(x => x !== tok), upd: Date.now() }); }
    await m.deleteToken(msg).catch(() => { }); S.pushTok = null;
  } catch (e) { }
  toast('Notifications are off on this phone');
}
function notifyTeam(kind, cid, text) {
  if (!DRIVE_URL || !CFG.VAPID_KEY || !cid) return;
  const c = (cid === S.caseId ? S.caseDoc : S.cases.find(x => x.id === cid)) || {};
  const title = { order: 'New consultant order', comment: 'New consultant comment', edit: 'Consultant changed a round', del: 'Consultant deleted a round', crit: '⚠ Critical result' }[kind] || 'NICU';
  const body = [`Bed ${c.bed || '—'}${c.mrn ? ' · MRN ' + c.mrn : ''}`, kind === 'crit' ? '' : (S.cons || S.myName || ''), cut(text, 160)].filter(Boolean).join(' — ');
  driveCall({ action: 'notify', unit: S.unit, caseId: cid, title, body, url: '/#' + cid, tag: cid + '-' + kind }).catch(() => { });
}
function roundNote(prev, body) {
  const recs = (body.recs || []).filter(r => !r.done).map(r => r.text), was = (prev && prev.recs || []).map(r => r.text);
  const fresh = prev ? recs.filter(x => !was.includes(x)) : recs;
  if (!prev) return [fresh.length ? 'order' : 'comment', fresh.length ? fresh.join(' · ') : body.notes || ''];
  return ['edit', fresh.length ? 'New: ' + fresh.join(' · ') : (body.notes !== prev.notes ? body.notes || 'Comment changed' : 'Round updated')];
}
function pushBanner() {
  if (!pushWanted() || pushState() !== 'default') return '';
  try { if (localStorage.getItem('nicu-pushno') && Date.now() - +localStorage.getItem('nicu-pushno') < 7 * 864e5) return ''; } catch (x) { }
  return `<div class="banner pushban">${ph('bell')}<span>Get a notification when a consultant writes an order or a critical result comes in.</span><span class="sp"></span><button class="link" data-act="pushno">Not now</button><button class="btn sm" data-act="pushon">Turn on</button></div>`;
}
function pushSection() {
  if (MODE !== 'cloud') return '';
  if (!PUSH_OK()) return `<div class="prow"><span>Notifications</span><small class="mut">${CFG.VAPID_KEY ? 'Not available on this phone’s browser. On iPhone, add the app to the Home Screen and open it from there.' : 'Coming in a later version.'}</small></div>`;
  const st = pushState(), on = pushIsOn();
  return `<div class="prow"><span>${ph('bell')} Notifications<br><small class="mut">Consultant orders and edits · critical results</small></span>${st === 'denied' ? '<small class="mut">Blocked — allow notifications for this app in the phone settings</small>' : `${on ? '<button class="btn ghost sm" data-act="pushtest">Test</button>' : ''}<button class="tgl${on ? ' on' : ''}" data-act="pushtoggle" role="switch" aria-checked="${on}" aria-label="Notifications"><i></i><span>${on ? 'On' : 'Off'}</span></button>`}</div>`;
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { const u = e.data && e.data.nav; if (u) { try { const h = new URL(u, location.href).hash; if (h && h !== location.hash) location.hash = h; } catch (x) { } } });

/* ---------- a few kind words each time the app is opened, addressed by name ---------- */
const CHEER = {
  morning: ['Good morning, {n} — a fresh shift and a unit full of little fighters who are lucky to have you.', '{n}, start gently: coffee first, then the babies. You’ve got this.', 'Morning, {n}. Every careful look you take today matters more than you know.', '{n}, today’s rounds are another chance to make a small person’s life a little easier.', 'A calm morning to you, {n} — may your babies be stable and your labs boring.', 'Good morning, {n}. The parents can rest a little easier because you’re here.'],
  day: ['{n}, halfway through — drink some water and take a breath. You’re doing great work.', 'Keep going, {n}. Steady hands and a kind heart make this unit what it is.', '{n}, every gram gained here has a bit of your effort in it.', 'A quick thank-you, {n}, for all the things nobody sees you do.', '{n}, small wins count: a feed tolerated, a line out, a baby closer to home.'],
  evening: ['Good evening, {n} — thank you for staying with the babies while the city slows down.', '{n}, almost there. Hand over well and rest well — you’ve earned it.', 'Evening, {n}. Today’s care will show up in tomorrow’s smiles.', '{n}, whatever today held, you showed up for them. That’s what counts.'],
  night: ['{n}, the night shift is when the little ones need you most. Thank you for being here.', 'Quiet hours, big responsibility — you’re carrying it well, {n}.', '{n}, may your night be calm, your alarms few, and your coffee hot.', 'While the parents sleep, {n} keeps watch. That’s no small thing.', '{n}, take a short pause when you can — a rested doctor is the best monitor in the room.', 'Stay strong, {n}. Morning is closer than it looks.']
};
const cheerName = () => { const w = String(S.myName || '').replace(/^\s*dr\.?\s*/i, '').trim().split(/\s+/)[0] || ''; return w ? 'Dr ' + w : 'Doctor'; };
function cheerPick() {
  const h = new Date().getHours(), slot = h >= 22 || h < 6 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'day' : 'evening', list = CHEER[slot];
  let last = ''; try { last = localStorage.getItem('nicu-cheer') || ''; } catch (x) { }
  let i = Math.floor(Math.random() * list.length); if (list.length > 1 && list[i] === last) i = (i + 1) % list.length;
  try { localStorage.setItem('nicu-cheer', list[i]); } catch (x) { }
  return list[i];
}
// a new line every time the app is opened (or brought back after 5 minutes away)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') S.cheerAway = Date.now(); else if (S.cheerAway && Date.now() - S.cheerAway > 5 * 60000) { S.cheer = ''; S.cheerAway = 0; } });
function cheerLine() {
  if (P.cheer === 'off' || !S.myName) return '';
  if (!S.cheer) S.cheer = cheerPick();
  return `<p class="cheer">${esc(S.cheer.replace('{n}', cheerName()))}</p>`;
}


/* ======================= Product: welcome, data place, hospital set-up ======================= */

/* ---------- save a file: share sheet in the Android app (Drive, WhatsApp, Files…), download in a browser ---------- */
const blobB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(b); });
async function saveFile(name, blob, okMsg) {
  const Cap = window.Capacitor;
  if (BK.IS_APP && Cap && Cap.registerPlugin) {
    try {
      const Filesystem = Cap.registerPlugin('Filesystem'), Share = Cap.registerPlugin('Share');
      const w = await Filesystem.writeFile({ path: name, data: await blobB64(blob), directory: 'CACHE' });
      await Share.share({ title: name, files: [w.uri], dialogTitle: 'Save or send' });
      return;
    } catch (e) { if (/cancel/i.test(String(e && e.message))) return; toast('Couldn’t open the share sheet.'); return; }
  }
  const file = typeof File === 'function' ? new File([blob], name, { type: blob.type }) : null;
  if (file && /Android|iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
  if (okMsg) toast(okMsg);
}

/* ---------- welcome screen: choose where the data lives ---------- */
const MODE_L = { demo: 'Demo', local: 'Personal — on this phone', cloud: 'Hospital team' };
function parseFbConfig(txt) {
  const out = {}; ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].forEach(k => { const m = String(txt || '').match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`)); if (m) out[k] = m[1].trim(); });
  return out.apiKey && out.projectId && out.appId ? out : null;
}
function viewWelcome() {
  const w = S.wel || (BK.pendingJoin() ? 'join' : 'home');
  const head = `<div class="wel-hd"><div class="wel-mark"><img src="icons/icon-192.png" alt=""></div><h1>${esc(APP_NAME)}</h1><p>NICU flow sheets, handover, labs and the team’s to-do — in one app on your phone.</p></div>`;
  const back = `<button class="back" data-act="welgo" data-w="home">← Back</button>`;
  const foot = `<p class="wel-foot">Patient data is kept only where you choose: on this phone, or in your hospital’s own cloud. ${esc(APP_NAME)} never receives it.${CFG.SUPPORT_EMAIL ? ` · Help: <a href="mailto:${esc(CFG.SUPPORT_EMAIL)}">${esc(CFG.SUPPORT_EMAIL)}</a>` : ''}</p>`;
  let body = '';
  if (w === 'home') {
    const card = (act, ic, t, d, tag) => `<button class="wel-c" data-act="${act}">${atile(ic)}<span><b>${t}</b><small>${d}</small></span>${tag ? `<i>${tag}</i>` : ''}${ph('caret-right-b')}</button>`;
    body = `${head}<div class="wel-cs">
      ${card('weldemo', 'todo', 'Try the demo', 'Sample babies to explore every page. Nothing you type is saved.', '2 min')}
      ${card('welgo" data-w="local', 'rec', BK.hasLocalData() ? 'Continue on this phone' : 'Personal — on this phone', 'For one doctor. Your data stays on this phone and works without internet. Back it up to your Drive any time.', BK.hasLocalData() ? 'Your data is here' : '')}
      ${card('welgo" data-w="join', 'link', 'Join my hospital team', 'Your hospital’s own secure cloud, shared by the team. Paste the join code your admin sent you.')}
    </div>
    <button class="link wel-setup" data-act="welgo" data-w="setup">Set up a new hospital (for the admin / IT) →</button>
    ${CFG.DEMO_URL && !BK.IS_APP ? '' : CFG.DEMO_URL ? `<p class="wel-foot">Share the demo: <a href="${esc(CFG.DEMO_URL)}">${esc(CFG.DEMO_URL)}</a></p>` : ''}${foot}`;
  } else if (w === 'local') {
    body = `${back}<h1>Personal — on this phone</h1><p class="mut">Everything you write stays on this phone. No account and no internet needed.</p>
    <form id="welLocal" class="wel-f"><label class="f"><span>Your name</span><input name="name" required minlength="2" maxlength="60" autocomplete="name" placeholder="Dr …" value="${esc(localStorage.getItem('nf-local-name') || '')}"></label>
    <label class="f"><span>Unit name <small class="mut">(optional)</small></span><input name="unit" maxlength="60" placeholder="e.g. NICU · City Hospital" value="${esc(localStorage.getItem('nf-local-unit') || '')}"></label>
    <div class="wel-note">${ph('warning')}<span><b>Keep a backup.</b> Uninstalling the app or clearing its data deletes what is on the phone. Use Settings → Full backup, and save the file to your Google Drive.</span></div>
    <button class="btn wel-go" type="submit">${BK.hasLocalData() ? 'Continue' : 'Start'}</button></form>${foot}`;
  } else if (w === 'join') {
    body = `${back}<h1>Join my hospital team</h1><p class="mut">Your hospital’s admin sends a join code or link (by WhatsApp or e-mail). Paste it here, then sign in with your own e-mail. The admin approves you once.</p>
    <form id="welJoin" class="wel-f"><label class="f"><span>Join code or link</span><textarea name="code" rows="4" required placeholder="Paste the code or the whole link">${esc(BK.pendingJoin())}</textarea></label>
    <button class="btn wel-go" type="submit">Join</button></form>${foot}`;
  } else if (w === 'setup') {
    body = `${back}<h1>Set up a new hospital</h1><p class="mut">The hospital keeps its data in its <b>own</b> Google Firebase project — free for a normal NICU. Do this once (about 15 minutes); then every doctor joins with one code.</p>
    <ol class="wel-steps">
      <li>Go to <b>console.firebase.google.com</b> with the hospital’s Google account → <b>Add project</b> (Google Analytics not needed).</li>
      <li><b>Build → Authentication → Get started → Email/Password → Enable</b>.</li>
      <li><b>Build → Firestore Database → Create database</b> → choose a location near you → <b>production mode</b>.</li>
      <li>⚙ <b>Project settings → General → Your apps → Web (&lt;/&gt;)</b> → register the app → copy the <code>firebaseConfig</code> block and paste it below.</li>
    </ol>
    <form id="welSetup" class="wel-f"><label class="f"><span>Hospital / NICU name</span><input name="name" required maxlength="60" placeholder="NICU · City Hospital"></label>
    <label class="f"><span>Admin e-mail(s) <small class="mut">— they approve doctors and change settings; separate with commas</small></span><input name="admins" required placeholder="nicu.admin@gmail.com" autocomplete="email"></label>
    <label class="f"><span>firebaseConfig</span><textarea name="cfg" rows="7" required placeholder="const firebaseConfig = {\n  apiKey: &quot;…&quot;,\n  authDomain: &quot;…&quot;,\n  projectId: &quot;…&quot;, …\n};"></textarea></label>
    <details class="wel-more"><summary>Optional: recordings and photos in Google Drive</summary><p class="hint">Without this, recordings and photos are kept in the hospital’s Firestore (fine for a small unit). To use Google Drive instead, deploy the Drive script from the set-up guide and paste its /exec link.</p><label class="f"><span>Drive script link</span><input name="drive" placeholder="https://script.google.com/macros/s/…/exec"></label></details>
    <button class="btn wel-go" type="submit">Next: security rules</button></form>${foot}`;
  } else if (w === 'setup2' && S.wh) {
    const h = S.wh, code = BK.makeJoinCode(h), link = (CFG.DEMO_URL ? CFG.DEMO_URL.replace(/\?.*$/, '') : location.origin + location.pathname) + '?join=' + code;
    body = `<button class="back" data-act="welgo" data-w="setup">← Back</button><h1>Almost done</h1>
    <ol class="wel-steps" start="5"><li>In Firebase: <b>Firestore Database → Rules</b> → delete everything → paste these rules → <b>Publish</b>.</li></ol>
    <div class="wel-code"><pre id="welRules">${esc(S.whRules || 'Loading…')}</pre><button class="btn ghost sm" data-act="welcopy" data-t="welRules">Copy rules</button></div>
    <ol class="wel-steps" start="6"><li>Send the doctors this join link (or code). The admin joins the same way, signs up with the admin e-mail and verifies it.</li></ol>
    <div class="wel-code"><pre id="welJoinCode">${esc(link)}</pre><button class="btn ghost sm" data-act="welcopy" data-t="welJoinCode">Copy link</button><button class="btn ghost sm" data-act="welshare">Share</button></div>
    <p class="hint">The code holds only the project’s public web settings (the same ones every Firebase web page shows) — not passwords. Access is controlled by sign-in, the admin’s approval and the rules above.</p>
    <button class="btn wel-go" data-act="welopen">Open ${esc(h.name)} on this phone</button>${foot}`;
  }
  return `<section class="band wel"><div class="wrap">${body}</div></section>`;
}
async function welRules(admins) {
  let r = ''; try { r = await (await fetch('setup/firestore.rules', { cache: 'no-store' })).text(); } catch (e) { }
  return r ? r.replace('__ADMIN_EMAILS__', admins.map(a => `'${a.replace(/'/g, '')}'`).join(', ')) : 'Couldn’t load the rules file (setup/firestore.rules).';
}
document.addEventListener('submit', async e => {
  const f = e.target; if (!['welLocal', 'welJoin', 'welSetup'].includes(f.id)) return;
  e.preventDefault(); const v = Object.fromEntries(new FormData(f));
  if (f.id === 'welLocal') { const name = String(v.name || '').replace(/\s+/g, ' ').trim(); if (name.length < 2) return toast('Write your name.'); BK.chooseMode('local', { name, unit: String(v.unit || '').trim() }); }
  if (f.id === 'welJoin') { const h = BK.readJoinCode(v.code); if (!h) return toast('This code isn’t valid. Ask your admin to send it again.'); BK.chooseMode('cloud', { hospital: h }); }
  if (f.id === 'welSetup') {
    const fb = parseFbConfig(v.cfg); if (!fb) return toast('Paste the whole firebaseConfig block (it has apiKey, projectId and appId).');
    const admins = String(v.admins || '').split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!admins.length) return toast('Write at least one admin e-mail.');
    const drive = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(String(v.drive || '').trim()) ? String(v.drive).trim() : '';
    S.wh = { name: String(v.name || '').trim() || 'Hospital NICU', admins, firebase: fb, drive }; S.wel = 'setup2'; S.whRules = ''; render();
    S.whRules = await welRules(admins); render();
  }
});
async function welAct(a, b) {
  if (a === 'weldemo') BK.chooseMode('demo');
  else if (a === 'welgo') { S.wel = b.dataset.w; render(); scrollTo(0, 0); }
  else if (a === 'welcopy') { const t = document.getElementById(b.dataset.t); try { await navigator.clipboard.writeText(t.textContent); toast('Copied'); } catch (e) { const r = document.createRange(); r.selectNodeContents(t); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Selected — copy it'); } }
  else if (a === 'welshare') { const t = document.getElementById('welJoinCode').textContent; if (navigator.share) navigator.share({ title: `Join ${S.wh.name} on ${APP_NAME}`, text: `Join ${S.wh.name} on ${APP_NAME}: ${t}` }).catch(() => { }); else { try { await navigator.clipboard.writeText(t); toast('Link copied'); } catch (e) { } } }
  else if (a === 'welopen') BK.chooseMode('cloud', { hospital: S.wh });
  else if (a === 'datamode') { if (confirm(MODE === 'demo' ? 'Leave the demo?' : 'Go back to the start screen? Nothing is deleted — your data stays where it is and you can come back.')) BK.chooseMode(''); }
  else if (a === 'fullbk') { try { const j = BK.exportAll(); const blob = new Blob([JSON.stringify(j)], { type: 'application/json' }); await saveFile(`${APP_NAME.replace(/\W+/g, '-')}-full-backup-${today()}.json`, blob, 'Backup saved — keep it in your Google Drive.'); try { localStorage.setItem('nf-last-full', String(Date.now())); } catch (x) { } render(); } catch (e) { toast('Couldn’t make the backup.'); } }
  else if (a === 'fullrs') { const i = document.getElementById('fullRsIn'); if (i) i.click(); }
  else if (a === 'invite') { const H = BK.readHospital(); if (!H) return; const link = (CFG.DEMO_URL ? CFG.DEMO_URL.replace(/\?.*$/, '') : location.origin + location.pathname) + '?join=' + BK.makeJoinCode(H); openSheet('Invite doctors', `<p class="hint">Send this link or code to the doctors of ${esc(H.name)}. They open the app → <b>Join my hospital team</b> → paste it → sign up. You approve each one in Team.</p><div class="wel-code"><pre id="invCode">${esc(link)}</pre><button type="button" class="btn ghost sm" data-act="welcopy" data-t="invCode">Copy</button></div>`, async () => { }, {}); }
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'fullRsIn' || !e.target.files[0]) return;
  try {
    const j = JSON.parse(await e.target.files[0].text());
    if (!confirm('Restore this backup? Cases in the file are added to this phone; cases with the same ID are replaced by the copy in the file.')) return;
    const n = await BK.importAll(j, false); toast(`Restored ${n} records`); setTimeout(() => location.reload(), 900);
  } catch (x) { toast(x && x.message ? x.message : 'This file can’t be restored.'); }
  e.target.value = '';
});
function dataSection() {
  const H = MODE === 'cloud' ? BK.readHospital() : null, last = +(localStorage.getItem('nf-last-full') || 0);
  const rows = MODE === 'local' ? `<div class="prow"><span>${ph('cloud-arrow-up')} Full backup<small class="mut">Every case, recording and photo in one file. ${last ? 'Last: ' + esc(fMs(last)) : 'Never made yet'} — save it to your Google Drive.</small></span><button class="btn sm" data-act="fullbk">Back up now</button></div>
    <div class="prow"><span>${ph('download-simple')} Restore<small class="mut">From a full backup file — for a new phone, or after reinstalling.</small></span><button class="btn ghost sm" data-act="fullrs">Choose file</button><input type="file" id="fullRsIn" accept="application/json,.json" hidden></div>`
    : MODE === 'cloud' ? `<div class="prow"><span>${ph('link')} ${esc(H ? H.name : 'Hospital')}<small class="mut">Firebase project: ${esc(H && H.firebase ? H.firebase.projectId : '')}</small></span>${S.isSuper ? '<button class="btn sm" data-act="invite">Invite doctors</button>' : ''}</div>` : `<div class="prow"><span>Sample data<small class="mut">Nothing you type is saved.</small></span></div>`;
  return `<div class="setc"><h3>Data & storage</h3><div class="prow"><span>Where your data lives<small class="mut">${esc(MODE_L[MODE] || '')}</small></span><button class="btn ghost sm" data-act="datamode">${MODE === 'demo' ? 'Start for real' : 'Change'}</button></div>${rows}</div>`;
}

sheet.addEventListener('click', e => { const b = e.target.closest('[data-act="welcopy"]'); if (b) welAct('welcopy', b); });

/* ---------- data ---------- */
function route() {
  const raw = location.hash.slice(1);
  const PAGES = ['team', 'drugs', 'ranges', 'display', 'units', 'todo', 'formset'];
  S.view = PAGES.includes(raw) ? raw : 'home';
  const rm = /^([A-Za-z0-9]{3,40})-(report|forms)$/.exec(raw);
  S.report = !!rm && rm[2] === 'report'; S.forms = !!rm && rm[2] === 'forms';
  const id = rm ? rm[1] : !PAGES.includes(raw) && /^[A-Za-z0-9-]{3,40}$/.test(raw) ? raw : null;
  if (id !== S.caseId) {
    if (S.unC) S.unC(); if (S.unE) S.unE(); S.unC = S.unE = null;
    S.caseId = id; S.caseDoc = null; S.caseLoaded = false; S.entries = []; S.entLoaded = false; S.critSync = null; S.showEmpty = false; S.tab = 'summary'; S.htCentered = '';
    if (id && S.pendTab) { S.tab = S.pendTab; S.pendTab = null; }
    if (id && S.started) {
      S.unC = DB.doc(U('cases/') + id).onSnapshot(d => { S.caseLoaded = true; S.caseDoc = d.exists ? { id: d.id, ...d.data() } : null; render(); syncCrit(); }, () => { S.caseLoaded = true; render(); });
      S.unE = DB.collection(`${S.base}cases/${id}/entries`).onSnapshot(s => { S.entries = s.docs.map(d => ({ id: d.id, ...d.data() })); S.entLoaded = true; render(); syncCrit(); }, () => toast('Some entries couldn’t be loaded.'));
    }
    window.scrollTo(0, 0);
  }
  render();
}
function startData() {
  if (S.started) return; S.started = true;
  const t = setTimeout(() => { if (S.loading) { S.loading = false; S.err = 'Can’t reach the records yet — check your connection.'; render(); } }, 10000);
  // a consultant (unless head of department) only receives the cases under their own name — the server enforces the same
  const casesRef = accOf() === 'consultant' && !S.allCases ? query(collection(fs, U('cases')), where('consultant', '==', S.cons || '—')) : collection(fs, U('cases'));
  onSnapshot(casesRef, s => { clearTimeout(t); S.loading = false; S.err = ''; S.cases = s.docs.map(d => ({ id: d.id, ...d.data() })); S.cases.forEach(c => { if (c.todo) delete S.todoLocal[c.id]; }); render(); if (S.retLoaded) autoCleanup(); autoBackup(); if (S.isSuper && S.consLoaded && !S.consFixed) { S.consFixed = true; consFix(true); } }, () => { clearTimeout(t); S.loading = false; S.err = 'Couldn’t load the cases.'; render(); });
  onSnapshot(doc(fs, U('settings/retention')), s => { S.ret = { archivedDays: 0, voiceDays: 0, lastRun: 0, ...(s.exists() ? s.data() : {}) }; S.retLoaded = true; render(); if (!S.loading) autoCleanup(); }, () => { S.retLoaded = true; });
  onSnapshot(doc(fs, U('settings/labRanges')), s => { S.ranges = (s.exists() && s.data().r) || {}; S.rangesLoaded = true; render(); syncCrit(); }, () => { });
  onSnapshot(doc(fs, U('settings/forms')), s => { S.formCfg = s.exists() ? s.data() : {}; applyForms(); render(); }, () => { });
  onSnapshot(doc(fs, U('settings/consultants')), s => { S.consSet = s.exists() ? s.data() : null; S.consLoaded = true; render(); if (S.isSuper && !S.loading && !S.consFixed) { S.consFixed = true; consFix(true); } }, () => { S.consLoaded = true; });
  onSnapshot(doc(fs, U('settings/abbrev')), s => { S.abbrev = s.exists() ? s.data() : {}; render(); }, () => { });
  onSnapshot(doc(fs, U('settings/branding')), s => { S.brandSet = s.exists(); S.brand = s.exists() ? s.data() : {}; render(); }, () => { });
  onSnapshot(doc(fs, U('settings/alerts')), s => { S.alerts = (s.exists() && s.data()) || {}; render(); }, () => { });
  onSnapshot(doc(fs, U('settings/backup')), s => { S.backup = (s.exists() && s.data()) || {}; S.bkLoaded = true; render(); autoBackup(); }, () => { });
  onSnapshot(doc(fs, U('settings/formulary')), s => { S.form = { drugs: [], refs: [], ...(s.exists() ? s.data() : {}) }; render(); }, () => { });
  const mq = S.isSuper ? collection(fs, 'members') : query(collection(fs, 'members'), where('unit', '==', S.unit));
  onSnapshot(mq, s => {
    const all = s.docs.map(d => ({ id: d.id, ...d.data() }));
    all.forEach(m => { if (m.name) S.names[m.id] = m.name; });
    if (S.isSuper) all.filter(m => !m.unit).forEach(m => updateDoc(doc(fs, 'members/' + m.id), { unit: 'main' }).catch(() => { })); // one-time: tag older accounts
    S.members = all.filter(m => (m.unit || 'main') === S.unit); render();
    // badge on the installed app icon (phones that support it) while doctors wait for approval
    try { const n = S.members.filter(m => !m.approved).length; if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (x) { }
  }, () => { });
  if (S.unit !== 'main') getDoc(doc(fs, 'units/' + S.unit)).then(d => { S.unitName = d.exists() ? d.data().name : S.unit; render(); }).catch(() => { });
  if (S.isSuper) onSnapshot(collection(fs, 'units'), s => { S.units = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => { });
  S.caseId = undefined; route();
}
window.addEventListener('hashchange', route);
applyPrefs();
if (configured) {
  onAuthStateChanged(auth, u => {
    S.authReady = true; S.u = u;
    if (S.unMe) { S.unMe(); S.unMe = null; }
    if (!u) { if (S.started) location.reload(); render(); return; }
    S.me = u.uid; S.myName = u.displayName || S.myName || u.email;
    S.isAdminEmail = ADMIN_EMAILS.map(x => x.toLowerCase()).includes((u.email || '').toLowerCase());
    S.isSuper = S.isAdminEmail && u.emailVerified;
    S.isAdmin = S.isSuper;
    S.unMe = onSnapshot(doc(fs, 'members/' + u.uid), s => {
      if (!s.exists()) { if (!S.signingUp) setDoc(doc(fs, 'members/' + u.uid), { name: S.myName, email: u.email || '', approved: false, role: 'doctor', created: Date.now(), unit: 'main' }).catch(() => { }); }
      else if (s.data().name) S.myName = s.data().name;
      const md = s.exists() ? s.data() : {};
      let unit = md.unit || 'main';
      if (S.isSuper) { try { unit = localStorage.getItem('nicu-unit') || unit; } catch (e) { } }
      if (S.started && unit !== S.unit) { location.reload(); return; }
      setUnit(unit);
      S.isAdmin = S.isSuper; // the owner is the only admin
      const ok = S.isSuper || md.approved === true;
      if (S.started && !ok) { location.reload(); return; }
      const ak = `${md.access || 'editor'}|${md.cons || ''}|${!!md.allCases}`;
      if (S.started && S.accKey && ak !== S.accKey && (ak.startsWith('consultant') || S.accKey.startsWith('consultant'))) { location.reload(); return; }
      S.accKey = ak; S.acc = md.access || 'editor'; S.pages = md.pages || {}; S.cons = md.cons || ''; S.allCases = !!md.allCases; if (!canSee(S.tab)) S.tab = 'summary';
      S.approved = ok; if (ok) { startData(); if (pushWanted() && pushState() === 'granted') pushEnable(false); } render();
    }, () => { S.approved = S.isAdmin; if (S.isAdmin) startData(); render(); });
    render();
  });
}
render();
try { if (localStorage.getItem('nf-test') === '1') Object.assign(window, { S, goTab, render, openTask }); } catch (e) { }   // automated tests only
