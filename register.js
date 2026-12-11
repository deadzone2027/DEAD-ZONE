// js/register.js
import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import {
  doc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);

function setVisible(el, visible, displayType = "block") {
  if (!el) return;
  el.hidden = !visible;
  el.style.display = visible ? displayType : "none";
}

function say(text, isError = true) {
  const el = $("message");
  if (!el) return;
  el.textContent = text;
  el.style.color = isError ? "#ff9ba4" : "#a8d9b4";
  setVisible(el, Boolean(text), "block");
}

onAuthStateChanged(auth, async (u) => {
  if (u) {
    try {
      await u.reload();
      await u.getIdToken(true);
    } catch (err) {
      console.warn("Auth refresh warning:", err);
    }

    setVisible($("verifyBox"), true, "block");
    setVisible($("registerForm"), false, "block");

    if ($("verifiedBtn")) {
      $("verifiedBtn").textContent = u.emailVerified
        ? "Send registration request"
        : "I verified my email — send request";
    }
  } else {
    setVisible($("registerForm"), true, "block");
    setVisible($("verifyBox"), false, "block");
  }
});

const registerForm = $("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = $("displayName") ? $("displayName").value.trim() : "";
    const email = $("email") ? $("email").value.trim().toLowerCase() : "";
    const pass = $("password") ? $("password").value : "";
    const confirm = $("confirmPassword") ? $("confirmPassword").value : "";
    const btn = $("registerBtn");

    if (!name) {
      say("Please enter your name.");
      return;
    }
    if (!email || !pass) {
      say("Please enter email and password.");
      return;
    }
    if (pass !== confirm) {
      say("Passwords do not match.");
      return;
    }
    if (pass.length < 8) {
      say("Use at least 8 characters.");
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Creating account...";
    }
    say("", false);

    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(cred.user, { displayName: name });
      await sendEmailVerification(cred.user);

      say("Account created. Check your email and verify it, then return here.", false);
      setVisible($("verifyBox"), true, "block");
      setVisible($("registerForm"), false, "block");
    } catch (err) {
      console.error("Register error:", err);
      say(
        err.code === "auth/email-already-in-use"
          ? "This email already has an account. Sign in instead."
          : err.message || "Could not create account."
      );
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Create account & send verification";
      }
    }
  });
}

const verifiedBtn = $("verifiedBtn");
if (verifiedBtn) {
  verifiedBtn.addEventListener("click", async () => {
    const u = auth.currentUser;
    if (!u) {
      say("Please create or sign in to your account first.");
      return;
    }

    verifiedBtn.disabled = true;
    say("", false);

    try {
      await u.reload();
      await u.getIdToken(true);

      if (!u.emailVerified) {
        say("Email is not verified yet. Open the email link first.");
        return;
      }

      const inputName = $("displayName") ? $("displayName").value.trim() : "";
      const displayName = u.displayName || inputName || "Member";

      await setDoc(
        doc(db, "userRegistrationRequests", u.uid),
        {
          uid: u.uid,
          email: (u.email || "").toLowerCase(),
          displayName,
          emailVerified: true,
          status: "pending",
          requestedAt: serverTimestamp()
        },
        { merge: true }
      );

      say("Your registration request has been sent. Wait for an admin to approve it.", false);
      verifiedBtn.textContent = "Request sent";
    } catch (err) {
      console.error("Registration request error:", err);
      say(`${err.code || "error"}: ${err.message || "Could not send request."}`);
    } finally {
      verifiedBtn.disabled = false;
    }
  });
}

const resendBtn = $("resendBtn");
if (resendBtn) {
  resendBtn.addEventListener("click", async () => {
    try {
      if (!auth.currentUser) {
        throw new Error("Create your account first.");
      }
      await sendEmailVerification(auth.currentUser);
      say("Verification email sent again.", false);
    } catch (err) {
      console.error("Resend error:", err);
      say(err.message || "Could not resend verification email.");
    }
  });
}