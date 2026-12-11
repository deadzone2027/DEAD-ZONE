// js/admin.js
import { auth, db } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const OWNER_EMAIL = "gamagedonlakmal2020@gmail.com";

const $ = (id) => document.getElementById(id);

const loginForm = $("loginForm");
const emailInput = $("adminEmail");
const passwordInput = $("adminPassword");
const msgEl = $("loginMessage");
const ownerSetupBtn = $("ownerSetupBtn");
const logoutBtn = $("logoutBtn");

const loginScreen = $("loginScreen");
const dashboard = $("dashboard");
const adminIdentity = $("adminIdentity");
const roleLabel = $("roleLabel");
const ownerPill = $("ownerPill");
const requestsListEl = $("requestsList");

let isBusy = false;
let unsubscribeRequests = null;

function setBusy(busy) {
  isBusy = busy;
  if (emailInput) emailInput.disabled = busy;
  if (passwordInput) passwordInput.disabled = busy;
  if (ownerSetupBtn) ownerSetupBtn.disabled = busy;
  if (logoutBtn) logoutBtn.disabled = busy;
  const submitBtn = loginForm ? loginForm.querySelector('button[type="submit"]') : null;
  if (submitBtn) submitBtn.disabled = busy;
}

function setMsg(text, isError = true) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.style.color = isError ? "#ff6b6b" : "#4ade80";
  msgEl.style.display = text ? "block" : "none";
}

function toggleElement(el, visible, displayType = "block") {
  if (!el) return;
  el.hidden = !visible;
  el.style.display = visible ? displayType : "none";
}

function formatRequestedAt(ts) {
  if (!ts || typeof ts.toDate !== "function") return "Just now";
  return ts.toDate().toLocaleString("en-GB");
}

function stopRequestsListener() {
  if (unsubscribeRequests) {
    unsubscribeRequests();
    unsubscribeRequests = null;
  }
  if (requestsListEl) {
    requestsListEl.innerHTML = "";
  }
}

function listenToPendingRequests() {
  if (!requestsListEl) return;

  stopRequestsListener();
  requestsListEl.innerHTML = "<p>Pending requests load කරමින් පවතී...</p>";

  const q = query(
    collection(db, "userRegistrationRequests"),
    where("status", "==", "pending")
  );

  unsubscribeRequests = onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        requestsListEl.innerHTML = "<p>දැනට pending join requests නැහැ.</p>";
        return;
      }

      requestsListEl.innerHTML = "";

      snapshot.forEach((docSnap) => {
        const req = docSnap.data() || {};
        const reqId = docSnap.id;

        const card = document.createElement("div");
        card.style.border = "1px solid #444";
        card.style.padding = "12px";
        card.style.marginBottom = "10px";
        card.style.borderRadius = "8px";

        card.innerHTML = `
          <div><strong>Name:</strong> ${req.displayName || "Member"}</div>
          <div><strong>Email:</strong> ${req.email || ""}</div>
          <div><strong>Time:</strong> ${formatRequestedAt(req.requestedAt)}</div>
          <div style="margin-top: 8px; display: flex; gap: 8px;">
            <button type="button" class="approve-btn">Approve</button>
            <button type="button" class="reject-btn">Reject</button>
          </div>
        `;

        const approveBtn = card.querySelector(".approve-btn");
        const rejectBtn = card.querySelector(".reject-btn");

        approveBtn.addEventListener("click", async () => {
          approveBtn.disabled = true;
          rejectBtn.disabled = true;
          try {
            const targetUid = req.uid || reqId;
            await setDoc(
              doc(db, "members", targetUid),
              {
                uid: targetUid,
                email: (req.email || "").toLowerCase(),
                displayName: req.displayName || "Member",
                role: "member",
                status: "active",
                joinedAt: serverTimestamp()
              },
              { merge: true }
            );

            await updateDoc(doc(db, "userRegistrationRequests", reqId), {
              status: "approved",
              reviewedBy: auth.currentUser ? auth.currentUser.uid : null,
              reviewedAt: serverTimestamp()
            });
          } catch (err) {
            console.error("Approve error:", err);
            alert("Approve කිරීමේදී දෝෂයක්: " + (err.message || err.code));
            approveBtn.disabled = false;
            rejectBtn.disabled = false;
          }
        });

        rejectBtn.addEventListener("click", async () => {
          approveBtn.disabled = true;
          rejectBtn.disabled = true;
          try {
            await updateDoc(doc(db, "userRegistrationRequests", reqId), {
              status: "rejected",
              reviewedBy: auth.currentUser ? auth.currentUser.uid : null,
              reviewedAt: serverTimestamp()
            });
          } catch (err) {
            console.error("Reject error:", err);
            alert("Reject කිරීමේදී දෝෂයක්: " + (err.message || err.code));
            approveBtn.disabled = false;
            rejectBtn.disabled = false;
          }
        });

        requestsListEl.appendChild(card);
      });
    },
    (err) => {
      console.error("Requests listener error:", err);
      requestsListEl.innerHTML = `<p style="color:#ff6b6b;">Requests load කිරීමේ දෝෂයක්: ${err.code || err.message}</p>`;
    }
  );
}

function showDashboard(show, user = null, role = "") {
  const cleanRole = (role || "").trim().toLowerCase();

  toggleElement(loginScreen, !show, "block");
  toggleElement(dashboard, show, "block");
  toggleElement(logoutBtn, show, "inline-block");

  if (show && user) {
    if (adminIdentity) adminIdentity.textContent = user.email || "";
    if (roleLabel) roleLabel.textContent = `Signed in as ${cleanRole.toUpperCase()}`;
    toggleElement(ownerPill, cleanRole === "owner", "inline-block");
    listenToPendingRequests();
  } else {
    if (adminIdentity) adminIdentity.textContent = "";
    if (roleLabel) roleLabel.textContent = "";
    toggleElement(ownerPill, false, "inline-block");
    stopRequestsListener();
  }
}

async function verifyAdminAccess(user) {
  if (!user) {
    showDashboard(false);
    return false;
  }

  try {
    const memberRef = doc(db, "members", user.uid);
    const snap = await getDoc(memberRef);

    if (!snap.exists()) {
      setMsg("ඔබේ ගිණුම members ලැයිස්තුවේ හමු නොවීය. (First-time Owner නම් Setup ඔබන්න)");
      showDashboard(false);
      return false;
    }

    const data = snap.data() || {};
    const role = (data.role || "").trim().toLowerCase();
    const status = (data.status || "active").trim().toLowerCase();

    const isAuthorizedRole = role === "admin" || role === "owner";
    const isActive = status === "active";

    if (isActive && isAuthorizedRole) {
      setMsg("සාර්ථකව ඇතුළු වුණා!", false);
      showDashboard(true, user, role);
      return true;
    }

    if (!isAuthorizedRole) {
      setMsg(`ඔබට Admin / Owner අවසර නැත. (Current role: ${role || "none"})`);
    } else if (!isActive) {
      setMsg(`ඔබේ ගිණුම Active තත්ත්වයේ නැත. (Current status: ${status})`);
    }

    showDashboard(false);
    return false;
  } catch (err) {
    console.error("Verify error:", err);
    setMsg("අවසර පරීක්ෂා කිරීමේදී දෝෂයක් ඇති වුණා: " + (err.code || err.message));
    showDashboard(false);
    return false;
  }
}

if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isBusy) return;

    const email = emailInput ? emailInput.value.trim() : "";
    const password = passwordInput ? passwordInput.value : "";

    if (!email || !password) {
      setMsg("කරුණාකර Email සහ Password දෙකම ඇතුළත් කරන්න.");
      return;
    }

    setBusy(true);
    setMsg("පරීක්ෂා කරමින් පවතී...", false);

    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await verifyAdminAccess(cred.user);
    } catch (err) {
      console.error("Login error:", err);
      setMsg("Login අසාර්ථකයි: " + (err.code || err.message));
      showDashboard(false);
    } finally {
      setBusy(false);
    }
  });
}

if (ownerSetupBtn) {
  ownerSetupBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isBusy) return;

    const email = emailInput ? emailInput.value.trim() : "";
    const password = passwordInput ? passwordInput.value : "";

    setBusy(true);
    try {
      let user = auth.currentUser;

      if (!user) {
        if (!email || !password) {
          setMsg("Owner Setup කිරීමට Owner Email සහ Password ඇතුළත් කරන්න.");
          return;
        }
        setMsg("Owner ගිණුමට Sign In වෙමින් පවතී...", false);
        const cred = await signInWithEmailAndPassword(auth, email, password);
        user = cred.user;
      }

      if ((user.email || "").trim().toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
        setMsg("මෙම Setup එක කළ හැක්කේ Owner Gmail ගිණුමෙන් පමණි.");
        return;
      }

      setMsg("Owner permissions සකසමින් පවතී...", false);
      const memberRef = doc(db, "members", user.uid);
      const existing = await getDoc(memberRef);

      await setDoc(
        memberRef,
        {
          email: user.email,
          role: "owner",
          status: "active",
          guild: existing.exists() && existing.data().guild ? existing.data().guild : "DEAD ZONE",
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      setMsg("Owner ගිණුම සාර්ථකව සකසා ඇත!", false);
      showDashboard(true, user, "owner");
    } catch (err) {
      console.error("Owner setup error:", err);
      setMsg("Owner setup දෝෂයක්: " + (err.code || err.message));
    } finally {
      setBusy(false);
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    if (isBusy) return;

    setBusy(true);
    try {
      stopRequestsListener();
      await signOut(auth);
      setMsg("Logout වුණා.", false);
      showDashboard(false);
    } catch (err) {
      console.error("Logout error:", err);
      setMsg("Logout දෝෂයක්: " + (err.code || err.message));
    } finally {
      setBusy(false);
    }
  });
}

onAuthStateChanged(auth, async (user) => {
  if (user) {
    await verifyAdminAccess(user);
  } else {
    showDashboard(false);
  }
});