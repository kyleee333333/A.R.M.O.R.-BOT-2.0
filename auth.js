// A.R.M.O.R. BOT 2.0 — presentation-only resident registration.
// This demo intentionally does not initialize Firebase, call an API, or persist data.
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
    status.textContent = "Complete all sample fields.";
    return;
  }
  if (!/^\+?[0-9 ()-]{7,20}$/.test(phone)) {
    status.textContent = "Enter a sample phone number in a valid format.";
    return;
  }
  if (!$("termsConsent").checked) {
    status.textContent = "Confirm that you are using fictional sample data.";
    return;
  }
  $("profileSummary").textContent =
    fullName + " · " + phone + " · " + barangay + ", " + municipality +
    " · SMS consent: " + ($("smsConsent").checked ? "Yes" : "No");
  form.hidden = true;
  panel.hidden = false;
  status.textContent = "Sample registration simulated successfully. Nothing was saved.";
});
$("resetDemo").addEventListener("click", () => {
  form.reset();
  form.hidden = false;
  panel.hidden = true;
  status.textContent = "Demo reset. Enter fictional sample details.";
});
