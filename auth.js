// A.R.M.O.R. BOT 2.0 — registration page interactions.
// This page does not connect to Firebase, a CAPTCHA provider, or an SMS gateway.
// It does not submit or persist personal information.
const $ = id => document.getElementById(id);
const form = $("phoneForm");
const panel = $("signedInPanel");
const status = $("accountStatus");

form.addEventListener("submit", event => {
  event.preventDefault();
  const fullName = $("fullName").value.trim();
  const phone = $("phone").value.trim();
  const barangay = $("barangay").value.trim();
  const municipality = $("municipality").value.trim();

  if (!fullName || !phone || !barangay || !municipality) {
    status.textContent = "Please complete all required fields.";
    return;
  }
  if (!/^\+?[0-9 ()-]{7,20}$/.test(phone)) {
    status.textContent = "Please enter a mobile number in a valid format.";
    return;
  }
  if (!$("captchaCheck").checked || !$("verifiedCheck").checked || !$("smsConsent").checked) {
    status.textContent = "Please complete the confirmations before continuing.";
    return;
  }

  $("profileSummary").textContent =
    fullName + " · " + phone + " · " + barangay + ", " + municipality;
  form.hidden = true;
  panel.hidden = false;
  status.textContent = "Your verification confirmation is displayed. No information was submitted or saved.";
});

$("resetForm").addEventListener("click", () => {
  form.reset();
  form.hidden = false;
  panel.hidden = true;
  status.textContent = "";
});