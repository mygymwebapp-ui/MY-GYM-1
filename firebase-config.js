// Firebase web app config.
// EASY WAY: leave this file as is. On first open the app shows a "One-time Setup" screen
// where you paste your Firebase config; it is saved in the browser.
// PERMANENT WAY: replace the three PASTE_... values below with the ones from
// Firebase console > Project settings > General > Your apps > Config, then upload to GitHub.
window.FIREBASE_CONFIG = {
  apiKey: "PASTE_API_KEY",
  authDomain: "my-gym-14f9c.firebaseapp.com",
  projectId: "my-gym-14f9c",
  storageBucket: "my-gym-14f9c.firebasestorage.app",
  messagingSenderId: "PASTE_MESSAGING_SENDER_ID",
  appId: "PASTE_APP_ID"
};
try {
  var saved = JSON.parse(localStorage.getItem('mygym_fb') || 'null');
  if (saved && saved.apiKey && /PASTE/.test(window.FIREBASE_CONFIG.apiKey)) {
    window.FIREBASE_CONFIG = Object.assign({}, window.FIREBASE_CONFIG, saved);
  }
} catch (e) {}
