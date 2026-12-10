import { setSalesStaff } from "./sales.js";
import { setStockStaff } from "./stock.js";

const status = document.getElementById("staff-status");
const form = document.getElementById("staff-login");
const signIn = form.querySelector("button");
const signOut = document.getElementById("staff-logout");
const retry = document.getElementById("staff-retry");
const workspace = document.getElementById("staff-workspace");

function showSignIn(message = "Sign in with your staff account.") {
  setSalesStaff(null);
  setStockStaff(null);
  status.textContent = message;
  signOut.hidden = true;
  retry.hidden = true;
  form.hidden = false;
  if (workspace) workspace.hidden = true;
}

async function checkSession() {
  form.hidden = true;
  signOut.hidden = true;
  retry.hidden = true;
  status.textContent = "Checking your staff session…";
  try {
    const response = await fetch("/api/staff/session");
    if (response.status === 401) {
      showSignIn();
      return;
    }
    if (!response.ok) throw new Error("Session lookup failed");
    const { staff } = await response.json();
    if (["/", "/index.html"].includes(globalThis.location?.pathname)) {
      globalThis.location.replace("/pilot/workspace");
      return;
    }
    status.textContent = `Signed in as ${staff.username}.`;
    const sessionEnded = () => showSignIn("Your session ended. Sign in to continue.");
    setSalesStaff(staff, sessionEnded);
    setStockStaff(staff, sessionEnded);
    signOut.hidden = false;
    if (workspace) workspace.hidden = false;
  } catch {
    status.textContent = "Could not check your session. Try again.";
    retry.hidden = false;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (signIn.disabled) return;
  const fields = new FormData(form);
  form.elements.password.value = "";
  signIn.disabled = true;
  status.textContent = "Signing in…";
  try {
    const response = await fetch("/api/staff/sign-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: fields.get("username"), password: fields.get("password") })
    });
    if (response.status === 204) {
      form.reset();
      await checkSession();
    } else if (response.status === 401) {
      showSignIn("Username or password is incorrect.");
    } else if (response.status === 429) {
      showSignIn("Too many sign-in attempts. Try again shortly.");
    } else {
      showSignIn("Could not sign in. Try again.");
    }
  } catch {
    showSignIn("Could not sign in. Try again.");
  } finally {
    signIn.disabled = false;
  }
});

signOut.addEventListener("click", async () => {
  signOut.disabled = true;
  try {
    const response = await fetch("/api/staff/sign-out", { method: "POST" });
    if (response.status !== 204) throw new Error("Sign-out failed");
    showSignIn("You have signed out.");
  } catch {
    status.textContent = "Sign-out could not be confirmed. Try again.";
  } finally {
    signOut.disabled = false;
  }
});

retry.addEventListener("click", checkSession);
checkSession();
