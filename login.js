// js/login.js
import { auth, db } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);

function say(text, isError = true) {
  const el = $("message");
  if (!el) return;
  el.textContent = text;
  el.style.color = isError ? "#ff6b6b" : "#4ade80";
}

function togglePending(show, message = "") {
  const pendingBox = $("pendingBox");
  const pendingText = $("pendingText");
  if (pendingBox) pendingBox.hidden = !show;
  if (pendingText && message) pendingText.textContent = message;
}

async function routeUser(user) {
  togglePending(false);

  try {
    await user.reload();

    if (!user.emailVerified) {
      say("Please verify your email first. Check your inbox.");
      await signOut(auth);
      return;
    }

    const token = await user.getIdTokenResult(true);
    const snap = await getDoc(doc(db, "members", user.uid));
    const data = snap.exists() ? snap.data() || {} : null;

    const role = (data?.role || "").trim().toLowerCase();
    const status = (data?.status || "").trim().toLowerCase();
    const isAdminOrOwner =
      token.claims?.admin === true ||
      (status === "active" && (role === "admin" || role === "owner"));

    // Admin හෝ Owner නම් -> admin.html
    if (isAdminOrOwner) {
      location.replace("admin.html");
      return;
    }

    // Active member / user නම් -> user.html
    if (snap.exists() && status === "active") {
      location.replace("user.html");
      return;
    }

    togglePending(
      true,
      "Your account is not approved yet. If you have already sent your registration request, please wait for review. Otherwise open the registration page and submit it after email verification."
    );
    say("Account is pending approval.");
    await signOut(auth);
  } catch (err) {
    console.error("Routing error:", err);
    say("Could not verify account access: " + (err?.message || "Unknown error"));
  }
}

const loginForm = $("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("loginBtn");

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Signing in...";
    }

    say("", false);
    togglePending(false);

    try {
      const email = $("email") ? $("email").value.trim() : "";
      const password = $("password") ? $("password").value : "";

      if (!email || !password) {
        say("Please enter both email and password.");
        return;
      }

      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      console.error("Login error:", err);
      say("Login failed. Check your email and password.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Sign in";
      }
    }
  });
}

const forgotBtn = $("forgotBtn");
if (forgotBtn) {
  forgotBtn.addEventListener("click", async () => {
    const email = $("email") ? $("email").value.trim() : "";
    if (!email) {
      say("Enter your email above first.");
      return;
    }

    try {
      await sendPasswordResetEmail(auth, email);
      say("If this email has an account, a password reset email has been sent.", false);
    } catch (err) {
      console.error("Reset password error:", err);
      say(
        err.code === "auth/invalid-email"
          ? "Enter a valid email address."
          : "Could not send reset email. Check the email and try again."
      );
    }
  });
}

onAuthStateChanged(auth, (user) => {
  if (user) {
    routeUser(user);
  }
});