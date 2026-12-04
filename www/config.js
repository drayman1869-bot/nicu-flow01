// Product settings — the same for every customer. Each customer's own settings are chosen inside the app
// (Personal on the phone, or their hospital's Firebase project), never here.

// The app's name. A working name until the final one is chosen — change it here only.
export const APP_NAME = "NICU Flow";

// The public web demo (GitHub Pages). Shown on the welcome screen so people can share it. Leave empty to hide.
export const DEMO_URL = "";

// true only for a show-room copy that must always open the demo (no Personal / Hospital).
export const FORCE_DEMO = false;

// Features that need the customer's own Google set-up. Off by default; a hospital switches them on in its settings.
export const AI_ENABLED = false;
export const USE_CLOUD_STORAGE = false;
export const DRIVE_SCRIPT_URL = "";
export const VAPID_KEY = "";

// Support contact shown on the welcome and About screens (the seller's new Gmail). Leave empty to hide.
export const SUPPORT_EMAIL = "";
