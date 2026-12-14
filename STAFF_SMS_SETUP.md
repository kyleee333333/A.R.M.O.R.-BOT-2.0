# A.R.M.O.R. BOT 2.0 — Staff console and SMS setup

## What this update provides
- Phone-number OTP sign-in for the staff console.
- Three server-verified roles: owner, administrator, and staff.
- Only the owner can grant or remove administrator/staff access.
- Staff can prepare barangay/municipality-targeted flood-alert drafts.
- The dashboard shows only an opted-in subscriber count. It never returns subscriber phone numbers to staff browsers.
- Drafts and activity are stored in Firestore through the trusted Netlify Function.
- Actual SMS sending remains disabled until an approved provider is configured.

## Required setup before staff sign-in works
1. In Firebase Console, open the same project used by this dashboard. Register a Web App and enable **Authentication → Phone**. Add the Netlify domain to Authorized domains.
2. Put the Firebase Web App values in `firebase-config.js` (apiKey, authDomain, projectId, appId). These browser config values are public; do not put a service-account key in this file.
3. Create a Firebase service account for the server-side Admin SDK. Store the complete service-account JSON as the Netlify environment variable `FIREBASE_SERVICE_ACCOUNT`. Never commit it to GitHub or paste it into chat.
4. Create a verified Firebase phone-auth account for the project owner. Copy that account's Firebase Authentication **UID** from Firebase Console → Authentication → Users.
5. In Netlify → Site configuration → Environment variables, set `ARMOR_OWNER_UID` to the owner's UID. Redeploy after changing environment variables.
6. Publish this repository's `firestore.rules`. Keep the default deny rule for all collections other than each user's own profile. The Admin SDK server function bypasses Firestore rules and checks roles itself.
7. Deploy the site. Open `/staff.html`, sign in with the owner's verified phone, and confirm that the console shows Owner access.

## Add staff
1. Each staff member first creates a normal verified account at `/account.html`.
2. The owner opens `/staff.html`, then uses **Manage staff access**.
3. Ask the staff member for their Firebase UID (they can see it after signing in to the staff page; until authorized, the page displays the access-denied notice and UID).
4. Assign Staff or Administrator. The staff member signs out and signs in again to refresh their role token.
5. Remove access by selecting **Remove staff access**.

Only the owner UID configured in Netlify can grant roles. Do not assign owner privileges to staff.

## SMS delivery status
The console currently saves alert drafts only. It does not send SMS. Before enabling real delivery, choose a provider that accepts the project's account type and complete any required adult/school authorization. Store its API credential as a Netlify secret, never in browser JavaScript. The server must re-check the caller's role, explicit SMS consent, barangay/municipality targeting, rate limits, opt-out status, and delivery logging before sending. Firebase Phone Auth OTP messages are separate from flood-warning SMS.

## Collections used by the trusted server function
- `profiles`: existing user-owned registration profiles.
- `smsDrafts`: staff-created alert drafts.
- `smsLogs`: delivery records (created only by the future sending backend).
- `staffAudit`: owner role-change audit records.

The web client has no direct read/write access to these staff collections. Never loosen the catch-all Firestore deny rule for convenience.
