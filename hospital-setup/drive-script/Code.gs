/**
 * NICU Flow Sheet — Google Drive bridge
 * Runs on the hospital NICU's Google account. Saves, opens and deletes voice handovers and photos/PDFs of results
 * in ONE Drive folder, and only for doctors approved in the app.
 *
 * Fill the two values below (README, step 6A), then:
 * (AI lab reading) Project Settings → Script properties → add ANTHROPIC_API_KEY = your key
 * Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone
 */
const FIREBASE_PROJECT_ID = 'PASTE-PROJECT-ID';   // Firebase → Project settings → Project ID
const FOLDER_ID = 'PASTE-FOLDER-ID';              // from the Drive folder link: drive.google.com/drive/folders/<THIS PART>
const ADMIN_EMAILS = ['admin@example.com'];       // the same admin e-mail(s) entered when the hospital was set up
const MAX_BYTES = 25 * 1024 * 1024;               // largest file accepted (25 MB)

function doGet() {
  return json_({ ok: true, service: 'NICU Drive bridge', folder: safeFolderName_() });
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const who = verify_(req.idToken);
    if (!who.ok) return json_({ ok: false, error: who.error });

    if (req.action === 'readLab') return json_(readLab_(req));
    if (req.action === 'readImg') return json_(readImg_(req));
    if (req.action === 'notify') return json_(notify_(req, who));

    if (req.action === 'upload') {
      const bytes = Utilities.base64Decode(req.data || '');
      if (!bytes.length) return json_({ ok: false, error: 'empty' });
      if (bytes.length > MAX_BYTES) return json_({ ok: false, error: 'too_large' });
      const mime = /^audio\/|^video\/(webm|mp4)$|^image\/(jpeg|png|webp|heic|heif)$|^application\/(pdf|json)$/.test(req.mime || '') ? req.mime : 'application/octet-stream';
      const name = clean_(req.caseId) + '_' + clean_(req.entryId) + '.' + clean_(req.ext || 'm4a');
      const file = DriveApp.getFolderById(FOLDER_ID).createFile(Utilities.newBlob(bytes, mime, name));
      file.setDescription('NICU file · case ' + clean_(req.caseId) + ' · uploaded by ' + who.email + ' · ' + new Date().toISOString());
      return json_({ ok: true, fileId: file.getId(), size: bytes.length });
    }

    if (req.action === 'get' || req.action === 'delete') {
      const file = inFolder_(req.fileId);
      if (!file) return json_({ ok: req.action === 'delete', error: 'not_found' });
      if (req.action === 'delete') { file.setTrashed(true); return json_({ ok: true }); }
      const blob = file.getBlob();
      return json_({ ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) });
    }

    return json_({ ok: false, error: 'unknown_action' });
  } catch (err) {
    return json_({ ok: false, error: 'server_error', detail: String(err && err.message || err) });
  }
}

/* AI: read lab / blood-gas values from a photo. The photo is not saved anywhere.
   The doctor reviews every value before saving. */
const LAB_KEYS = 'hb (Hb g/dL), hct (HCT %), plt (platelets x10^3), retic (reticulocytes %), tlc (WBC/TLC x10^3), neut (neutrophils), lymph (lymphocytes), pt, ptt, inr, alt, ast, tsb (total bilirubin), dsb (direct bilirubin), alb (albumin), tprn (total protein), urea, creat (creatinine), na, k, cat (total calcium), cai (ionized calcium), po4, mg, procal (procalcitonin), crp, tsh, ft4, ft3';
const GAS_KEYS = 'ph, pco2 (pCO2), hco3 (HCO3), be (base excess, keep the sign)';
function readLab_(req) {
  const key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, error: 'ai_not_set_up' };
  const model = PropertiesService.getScriptProperties().getProperty('AI_MODEL') || 'claude-sonnet-5-5';
  const mime = /^image\/(jpeg|png|webp)$/.test(req.mime || '') ? req.mime : 'image/jpeg';
  if (!req.data || req.data.length > 7000000) return { ok: false, error: 'bad_image' };
  const gas = req.kind === 'gas';
  const prompt = 'This is a photo of a ' + (gas ? 'blood gas printout' : 'laboratory report') + ' for a newborn. ' +
    'Extract ONLY values you can read clearly. Do not guess, do not calculate, do not convert units. ' +
    'Use these keys: ' + (gas ? GAS_KEYS : LAB_KEYS) + '. ' +
    'Put any other clearly printed test in "other" as {"name","value"} (value with its unit if printed). ' +
    'If the sample date/time is printed, give it as "at" in YYYY-MM-DDTHH:MM. Do not include patient names or identifiers. ' +
    'Reply with JSON only, no commentary: {"values":{"key":"value as printed"},"other":[],"at":""}';
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: model, max_tokens: 1200, messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: mime, data: req.data } },
      { type: 'text', text: prompt }] }] })
  });
  if (res.getResponseCode() !== 200) return { ok: false, error: 'ai_error', detail: res.getResponseCode() + ' ' + res.getContentText().slice(0, 300) };
  const body = JSON.parse(res.getContentText());
  const text = (body.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { ok: false, error: 'ai_no_result' };
  let out; try { out = JSON.parse(m[0]); } catch (e) { return { ok: false, error: 'ai_no_result' }; }
  const allowed = (gas ? 'ph pco2 hco3 be' : 'hb hct plt retic tlc neut lymph pt ptt inr alt ast tsb dsb alb tprn urea creat na k cat cai po4 mg procal crp tsh ft4 ft3').split(' ');
  const values = {};
  Object.keys(out.values || {}).forEach(function (k) { if (allowed.indexOf(k) >= 0 && out.values[k] !== '' && out.values[k] != null) values[k] = String(out.values[k]).slice(0, 20); });
  const other = (out.other || []).filter(function (o) { return o && o.name && o.value; }).slice(0, 15).map(function (o) { return { name: String(o.name).slice(0, 40), value: String(o.value).slice(0, 30) }; });
  return { ok: true, values: values, other: other, at: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(out.at || '') ? out.at : '' };
}

/* AI: type the conclusion of an echo / ultrasound report from a photo. The photo is not saved anywhere.
   The doctor checks and corrects the text before saving. */
function readImg_(req) {
  const key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, error: 'ai_not_set_up' };
  const model = PropertiesService.getScriptProperties().getProperty('AI_MODEL') || 'claude-sonnet-5-5';
  const mime = /^image\/(jpeg|png|webp)$/.test(req.mime || '') ? req.mime : 'image/jpeg';
  if (!req.data || req.data.length > 7000000) return { ok: false, error: 'bad_image' };
  const prompt = 'This is a photo of part of an imaging report for a newborn (echocardiography, cranial or abdominal ultrasound, or X-ray). ' +
    'Transcribe the CONCLUSION / IMPRESSION exactly as printed (if there is no conclusion heading, transcribe the findings shown). ' +
    'Keep the wording, numbers, units and line breaks. Do not add, interpret, summarise, correct or translate anything. Skip words you cannot read clearly and write [?] in their place. ' +
    'Do not include the patient name, MRN, age or any other identifier, and do not include hospital addresses or phone numbers. ' +
    'If the type of study is clear give "type" as exactly one of: Echo, Cranial U/S, Abd. U/S, X-ray, Others. ' +
    'If the name of the doctor who performed or reported the study is printed give it as "by". If the study date/time is printed give it as "at" in YYYY-MM-DDTHH:MM. ' +
    'Reply with JSON only, no commentary: {"text":"","type":"","by":"","at":""}';
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: model, max_tokens: 1500, messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: mime, data: req.data } },
      { type: 'text', text: prompt }] }] })
  });
  if (res.getResponseCode() !== 200) return { ok: false, error: 'ai_error', detail: res.getResponseCode() + ' ' + res.getContentText().slice(0, 300) };
  const body = JSON.parse(res.getContentText());
  const text = (body.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { ok: false, error: 'ai_no_result' };
  let out; try { out = JSON.parse(m[0]); } catch (e) { return { ok: false, error: 'ai_no_result' }; }
  const types = ['Echo', 'Cranial U/S', 'Abd. U/S', 'X-ray', 'Others'];
  return { ok: true, text: String(out.text || '').slice(0, 4000), type: types.indexOf(out.type) >= 0 ? out.type : '',
    by: String(out.by || '').slice(0, 80), at: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(out.at || '') ? out.at : '' };
}

/* Push notifications through Firebase Cloud Messaging (README, step 9).
   Sent to the unit's doctors with Editor access (and the owner), never back to the sender.
   Needs: this Google account added to the Firebase project (Editor role) and the scopes in appsscript.json. */
function notify_(req, who) {
  const token = ScriptApp.getOAuthToken();
  const base = 'https://firestore.googleapis.com/v1/projects/' + FIREBASE_PROJECT_ID + '/databases/(default)/documents';
  const H = { Authorization: 'Bearer ' + token };
  const unit = String(req.unit || 'main').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'main';
  // who receives it
  let uids = [];
  if (req.self) uids = [who.uid];
  else {
    const res = UrlFetchApp.fetch(base + '/members?pageSize=300', { headers: H, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return { ok: false, error: 'push_not_set_up', detail: res.getResponseCode() + ' ' + res.getContentText().slice(0, 200) };
    const docs = JSON.parse(res.getContentText()).documents || [];
    uids = docs.map(function (d) {
      const f = d.fields || {}, sv = function (k) { return f[k] && f[k].stringValue || ''; };
      const admin = ADMIN_EMAILS.map(function (x) { return x.toLowerCase(); }).indexOf(sv('email').toLowerCase()) >= 0;
      const ok = admin || (f.approved && f.approved.booleanValue === true);
      const acc = sv('access') || 'editor', u = sv('unit') || 'main';
      return ok && (admin || (u === unit && acc === 'editor')) ? d.name.split('/').pop() : null;
    }).filter(function (u) { return u && u !== who.uid; });
  }
  if (!uids.length) return { ok: true, sent: 0 };
  // their phones
  const tr = UrlFetchApp.fetchAll(uids.map(function (u) { return { url: base + '/pushTokens/' + encodeURIComponent(u), headers: H, muteHttpExceptions: true }; }));
  const targets = [];
  tr.forEach(function (r, i) {
    if (r.getResponseCode() !== 200) return;
    const f = JSON.parse(r.getContentText()).fields || {};
    ((f.tokens && f.tokens.arrayValue && f.tokens.arrayValue.values) || []).forEach(function (v) { if (v.stringValue) targets.push({ uid: uids[i], t: v.stringValue, all: f.tokens.arrayValue.values.map(function (x) { return x.stringValue; }) }); });
  });
  if (!targets.length) return { ok: true, sent: 0 };
  const data = { title: String(req.title || 'NICU').slice(0, 80), body: String(req.body || '').slice(0, 240), url: String(req.url || '/').slice(0, 120), tag: String(req.tag || '').slice(0, 80) };
  const sr = UrlFetchApp.fetchAll(targets.map(function (x) {
    return { url: 'https://fcm.googleapis.com/v1/projects/' + FIREBASE_PROJECT_ID + '/messages:send', method: 'post', contentType: 'application/json', headers: H, muteHttpExceptions: true,
      payload: JSON.stringify({ message: { token: x.t, data: data, webpush: { headers: { Urgency: 'high', TTL: '86400' } } } }) };
  }));
  let sent = 0; const dead = {};
  sr.forEach(function (r, i) {
    const c = r.getResponseCode();
    if (c === 200) sent++;
    else if (c === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(r.getContentText())) { const x = targets[i]; (dead[x.uid] = dead[x.uid] || { all: x.all, gone: [] }).gone.push(x.t); }
  });
  // forget phones that no longer exist
  Object.keys(dead).forEach(function (u) {
    const keep = dead[u].all.filter(function (t) { return dead[u].gone.indexOf(t) < 0; });
    UrlFetchApp.fetch(base + '/pushTokens/' + encodeURIComponent(u) + '?updateMask.fieldPaths=tokens', { method: 'patch', contentType: 'application/json', headers: H, muteHttpExceptions: true,
      payload: JSON.stringify({ fields: { tokens: { arrayValue: { values: keep.map(function (t) { return { stringValue: t }; }) } } } }) });
  });
  if (!sent && sr.length && sr.every(function (r) { return r.getResponseCode() === 403 || r.getResponseCode() === 401; })) return { ok: false, error: 'push_not_set_up' };
  return { ok: true, sent: sent };
}

// Run this once from the editor (select setupCheck → Run) after pasting the new appsscript.json:
// it asks for the new permissions and checks that this account can reach the Firebase project.
function setupCheck() {
  const token = ScriptApp.getOAuthToken();
  const r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/' + FIREBASE_PROJECT_ID + '/databases/(default)/documents/members?pageSize=1', { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  Logger.log(r.getResponseCode() === 200 ? 'OK — notifications can be sent.' : 'Not yet: ' + r.getResponseCode() + ' — add this Google account to the Firebase project (Users and permissions → Editor). ' + r.getContentText().slice(0, 200));
}

/* The doctor's Firebase sign-in token is checked by Firestore itself:
   a forged or expired token is refused there. Then the doctor must be approved (or be the admin). */
function verify_(idToken) {
  if (!idToken) return { ok: false, error: 'no_token' };
  const payload = decodeJwt_(idToken);
  if (!payload || !payload.user_id) return { ok: false, error: 'bad_token' };
  const url = 'https://firestore.googleapis.com/v1/projects/' + FIREBASE_PROJECT_ID +
    '/databases/(default)/documents/members/' + encodeURIComponent(payload.user_id);
  const res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code !== 200 && code !== 404) return { ok: false, error: 'not_signed_in' };
  const email = String(payload.email || '').toLowerCase();
  const isAdmin = payload.email_verified === true && ADMIN_EMAILS.map(function (x) { return x.toLowerCase(); }).indexOf(email) >= 0;
  let approved = false;
  if (code === 200) {
    const f = JSON.parse(res.getContentText()).fields || {};
    approved = !!(f.approved && f.approved.booleanValue === true);
  }
  return (isAdmin || approved) ? { ok: true, email: email, uid: String(payload.user_id) } : { ok: false, error: 'not_approved' };
}

function decodeJwt_(t) {
  try {
    let p = String(t).split('.')[1];
    p += '==='.slice((p.length + 3) % 4);
    return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p)).getDataAsString());
  } catch (e) { return null; }
}

// Only files inside the recordings folder can be played or deleted
function inFolder_(fileId) {
  if (!fileId) return null;
  try {
    const file = DriveApp.getFileById(String(fileId));
    const parents = file.getParents();
    while (parents.hasNext()) if (parents.next().getId() === FOLDER_ID) return file.isTrashed() ? null : file;
  } catch (e) { }
  return null;
}

function clean_(s) { return String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'x'; }
function safeFolderName_() { try { return DriveApp.getFolderById(FOLDER_ID).getName(); } catch (e) { return 'FOLDER_ID not set or wrong'; } }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
