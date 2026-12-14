// Firebase web-app configuration for the A.R.M.O.R. BOT 2.0 dashboard.
// These are public client identifiers. NEVER put Firebase Admin/service-account credentials here.
export const firebaseConfig = {
  apiKey: "AIzaSyB8WKF-pJdKFgtNeHczlL2dRKMZSd17Lmo",
  authDomain: "armor-bot.firebaseapp.com",
  projectId: "armor-bot",
  storageBucket: "armor-bot.firebasestorage.app",
  messagingSenderId: "836306601121",
  appId: "1:836306601121:web:0a4808b9faf38d857adce0",
  measurementId: "G-098PKNZYS3"
};
export const firebaseReady = !Object.values(firebaseConfig).some(value =>
  typeof value !== "string" || !value.trim() || value.includes("REPLACE_WITH")
);
