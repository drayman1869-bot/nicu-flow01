# NICU Flow (working name)

A mobile app for neonatal intensive care units: flow sheets (history, events, labs, blood gases, imaging), daily and voice handover, bilirubin curves, scores, fluids/TPN calculator, a team To Do list, consultant rounds, a medical report (print or Word), and printable paper forms.

It is sold to **individual doctors** and to **hospitals**. Each customer chooses where their data lives. The seller never holds patient data.

| Place | Who it is for | Where the data is | Internet |
|---|---|---|---|
| **Demo** | anyone trying the app | sample babies, kept in memory; nothing is saved | not needed |
| **Personal: on this phone** | one doctor | on the phone itself (IndexedDB); a full backup file can be saved to the doctor's Google Drive | not needed |
| **Hospital team** | a NICU team | the hospital's **own** Firebase project (Firestore). Recordings and photos are stored either in Firestore or in the hospital's Google Drive | needed to sync; keeps working offline and catches up later |

---

## What is in this folder

```
www/                  the app itself (HTML/JS), the same files for the web demo and for Android
  config.js           product settings: APP_NAME, DEMO_URL, SUPPORT_EMAIL, FORCE_DEMO
  backend.js          where the data lives (demo / on-phone database / the hospital's Firebase)
  demo-data.js        the sample babies for the demo
  vendor/firebase.js  Firebase 10.12.2 bundled with the app, so phones need no CDN
  setup/firestore.rules   the security rules every hospital publishes (the admin e-mail is filled in by the app)
android/              the Android project (Capacitor 6). Built on GitHub; nothing to install on your computer
  signing/            the app's signing key. KEEP IT. Without it, updates cannot be installed over older versions
hospital-setup/       optional: the Google Drive script for hospitals that want recordings in Drive
.github/workflows/build-apk.yml   builds the APK on GitHub automatically
firebase.json         to put the web demo online with Firebase Hosting
package.json, capacitor.config.json
```

## Build the Android app (APK) on GitHub — no Android Studio needed

1. Create a free account at **github.com** using the product's Gmail.
2. **New repository**: name it `nicu-flow`, choose **Private** (it holds the signing key), then **Create**.
3. Upload the files:
   - On the repository page, choose **uploading an existing file**.
   - Drag in **everything inside this folder**: `www`, `android`, `hospital-setup`, `package.json`, `package-lock.json`, `capacitor.config.json`, `firebase.json`, `README.md`, and the `.github` folder.
   - Then choose **Commit changes**.
   - If the `.github` folder is not uploaded (some browsers skip folders whose name starts with a dot), add it by hand:
     1. Choose **Add file → Create new file**.
     2. For the name, type `.github/workflows/build-apk.yml`.
     3. Paste in the contents of that file from this folder.
     4. Choose **Commit**.
4. Open the **Actions** tab. The build **Build Android app** starts by itself and takes about 5–8 minutes.
5. When the build has a green tick, the APK is in two places:
   - the run's **Artifacts**;
   - **Releases** on the repository's main page, as `NICU-Flow-1.0.N.apk`.
6. Install the APK on Android: download it on the phone, open it, and allow **Install unknown apps** when Android asks.

Every later change you upload builds a new APK, numbered 1.0.N. It installs over the old one and keeps the data.

**About the signing key:** `android/signing/release.keystore` signs every build.

- Keep the repository **private**.
- Keep a copy of the `android/signing` folder somewhere safe. If it is lost, phones must uninstall the app (and lose their data) before they can install a new version.

## Put the web demo online (optional)

1. With the product's Gmail, go to **console.firebase.google.com** and choose **Add project**. Name it, for example, `nicu-flow-demo`.
2. On a computer, open a terminal in this folder and run:
   - `npm i -g firebase-tools` (only once)
   - `firebase login`
   - `firebase deploy --only hosting --project nicu-flow-demo`
3. Use the link it prints:
   - `https://nicu-flow-demo.web.app/?demo` opens the demo straight away;
   - the same link without `?demo` shows the welcome screen.
4. Paste that link into `www/config.js` as `DEMO_URL`. The app then shows it, and hospital invitation links use it.

The same site is also a full web version: Personal mode works in the browser, and so does the hospital team.

## Change the app's name or icon later

| What | Where to change it |
|---|---|
| Name shown inside the app | `www/config.js` → `APP_NAME` |
| Name under the Android icon | `capacitor.config.json` → `appName`, and `android/app/src/main/res/values/strings.xml` |
| Icons | `www/icons/*` and `android/app/src/main/res/mipmap-*` |

Do **not** change `appId` (`app.nicuflow.mobile`) once phones have the app: Android treats a new ID as a different app.

## How a hospital starts (what the hospital's admin does)

In the app, choose **Set up a new hospital** and follow the steps on screen:

1. The admin creates a **free Firebase project** with the hospital's Google account.
2. They turn on **Email/Password** sign-in and create the **Firestore** database.
3. They paste the project's `firebaseConfig`, the hospital name and the admin e-mail(s).
4. The app shows the **security rules**, with the admin e-mail already filled in. The admin publishes them.
5. The app gives a **join code / link**. Doctors open it, choose **Join my hospital team**, sign up, and the admin approves each one.

The hospital's admin approves doctors, sets the consultants list, forms, lab ranges, branding (logo, hospital name, form codes), abbreviations and retention. **The seller has no access to any hospital's data.**

## Not in this first version (planned)

- Push notifications in the Android app. They need each hospital's own Firebase Android set-up; the in-app To Do list and badges work now.
- AI reading of lab and imaging photos. It needs each customer's own API key.
- Printing from inside the Android app. Use **Save as Word**, or print from the web version.
- Licences and payment.
- Google Play listing.
