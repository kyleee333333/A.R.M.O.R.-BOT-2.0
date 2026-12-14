# Firebase and security setup — A.R.M.O.R. BOT 2.0

This update adds phone OTP authentication, name/barangay/municipality registration, optional SMS consent, Terms and Privacy pages, per-user Firestore rules, Helmet security headers, telemetry rate limiting, and a production API-key requirement.

## Firebase setup
1. Create a Firebase project and register a Web App.
2. Enable Phone under Authentication → Sign-in method.
3. Add the deployed site domain under Authentication → Settings → Authorized domains.
4. Copy the Firebase Web App configuration into firebase-config.js. Web config values are public; never place service-account private keys there.
5. Create Cloud Firestore and publish firestore.rules as the database rules.
6. Configure Firebase App Check for the web app and enforce it for Firestore after testing.
7. Test with Firebase test phone numbers before using real numbers. Phone verification has quotas and provider restrictions.

## HTTPS and firewall
- Deploy the site on an HTTPS domain. Firebase Auth and Firestore use encrypted HTTPS connections.
- For a separately hosted Express server, TLS must be terminated by the hosting provider or reverse proxy. Helmet HSTS is enabled but does not create a TLS certificate.
- Configure the host firewall/security group to allow HTTPS (443) and only required device/API traffic. Do not expose database ports. Restrict remote administration to trusted administrators.
- Set NODE_ENV=production and a strong random API_KEY in the server environment; configure the device to send it in the x-api-key header. Production telemetry is rejected if the key is missing.
- Never commit service-account credentials, private keys, SMS gateway credentials, or the device API key.

## Important SMS limitation
Registration stores each verified number and optional SMS consent in a private Firestore profile. It does not yet send bulk SMS. The browser cannot list everyone’s phone numbers. A trusted server-side Firebase Admin service and authenticated alert-dispatch process are still required. Since the SIM900A is attached to the robot rather than the website server, a secure server-to-device message queue or separate SMS gateway integration is also needed.

## Before public launch
Replace the DPO, official privacy email, responsible organization, and effective-date placeholders. Have the responsible organization review the privacy notice, retention/deletion process, and data-subject request process. Confirm alert authorization, frequency, opt-out method, and possible carrier charges.


## Staff console
See [STAFF_SMS_SETUP.md](STAFF_SMS_SETUP.md) for the multi-staff console, Firebase Admin SDK setup, owner UID bootstrap, and SMS draft workflow. The staff API uses Firebase Admin custom claims; do not grant roles from client-side code. SMS sending remains disabled until a provider is configured server-side.
