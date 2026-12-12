/* ==========================================================
   Firebase settings — paste your project's web config here.
   Firebase console → Project settings → General → Your apps → Web app → "SDK setup and configuration" → Config.

   These values are NOT secret (every Firebase web app ships them to the browser).
   Your data is protected by the Firestore rules in firestore.rules (only allowed emails).

   While apiKey still says PASTE_…, the app keeps working in local-only mode (browser storage).
   ========================================================== */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyB4eXlhwqiYcErwIzxb_bKHXXT_q3aRzY0',
  authDomain: 'jesa-daily-update.firebaseapp.com',
  projectId: 'jesa-daily-update',
  storageBucket: 'jesa-daily-update.firebasestorage.app',
  messagingSenderId: '494629797205',
  appId: '1:494629797205:web:6e160e9883b8b4eefec3dc',
};

// Everyone who signs in shares this one workspace (your company's data).
const WORKSPACE_ID = 'jesa-nextgen';
