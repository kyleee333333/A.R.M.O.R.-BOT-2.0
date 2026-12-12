// Firebase web-app configuration. These identifiers are public; never put service-account keys here.
export const firebaseConfig = { apiKey: "REPLACE_WITH_FIREBASE_WEB_API_KEY", authDomain: "REPLACE_WITH_PROJECT_ID.firebaseapp.com", projectId: "REPLACE_WITH_PROJECT_ID", appId: "REPLACE_WITH_FIREBASE_APP_ID" };
export const firebaseReady = !Object.values(firebaseConfig).some(value => String(value).includes("REPLACE_WITH"));
