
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
  const head = `<div class="wel-hd"><div class="wel-mark">${MARK}</div><h1>${esc(APP_NAME)}</h1><p>NICU flow sheets, handover, labs and the team’s to-do — in one app on your phone.</p></div>`;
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
