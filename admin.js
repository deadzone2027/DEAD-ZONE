
import { auth, db, storage, functions } from "./firebase-config.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

import {
  collection,
  getDocs,
  query,
  orderBy,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  limit,
  addDoc
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-storage.js";

import { httpsCallable } from
  "https://www.gstatic.com/firebasejs/11.0.0/firebase-functions.js";

// =====================================
// DEAD ZONE ADMIN CONFIGURATION
// =====================================

const OWNER_EMAIL = "gamagedonlakmal2020@gmail.com";

const $ = id => document.getElementById(id);

const call = name => httpsCallable(functions, name);

const bootstrap = call("bootstrapOwner");
const approve = call("approveRegistrationRequest");
const reject = call("rejectRegistrationRequest");
const changeRole = call("changeMemberRole");

let current = null;
let isOwner = false;
let isAdmin = false;

// =====================================
// HELPER FUNCTIONS
// =====================================

function say(id, message) {
  const element = $(id);
  if (element) element.textContent = message;
}

function date(value) {
  if (!value) return "—";

  if (value.toDate) {
    return value.toDate().toLocaleString();
  }

  return "—";
}

function getTime(value) {
  return value?.toDate ? value.toDate().getTime() : 0;
}

function showError(error) {
  console.error(error);
  return error?.message || error?.code || "Something went wrong.";
}

function btn(label, cls, fn, disabled = false) {
  const button = document.createElement("button");

  button.type = "button";
  button.className = `action ${cls || ""}`;
  button.textContent = label;
  button.disabled = disabled;

  button.addEventListener("click", fn);

  return button;
}

function card(title, detail, actions = []) {
  const row = document.createElement("article");
  row.className = "request-card";

  const info = document.createElement("div");
  info.className = "request-info";

  const heading = document.createElement("b");
  heading.textContent = title || "Unknown";

  const paragraph = document.createElement("p");
  paragraph.textContent = detail || "";

  info.append(heading, paragraph);

  const controls = document.createElement("div");
  controls.className = "request-actions";

  actions.forEach(action => controls.append(action));

  row.append(info, controls);

  return row;
}

// =====================================
// LOGIN
// =====================================

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("loginButton");

  button.disabled = true;
  say("loginMessage", "");

  try {
    const email = $("adminEmail").value.trim();
    const password = $("adminPassword").value;

    await signInWithEmailAndPassword(auth, email, password);

  } catch (error) {
    say("loginMessage", "Login failed: " + showError(error));

  } finally {
    button.disabled = false;
  }
});

// =====================================
// PERMANENT OWNER SETUP
// =====================================

$("ownerSetupBtn").addEventListener("click", async () => {
  const button = $("ownerSetupBtn");

  button.disabled = true;
  say("loginMessage", "");

  try {
    let user = auth.currentUser;

    if (!user) {
      const credential = await signInWithEmailAndPassword(
        auth,
        $("adminEmail").value.trim(),
        $("adminPassword").value
      );

      user = credential.user;
    }

    await user.reload();

    if ((user.email || "").toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
      throw new Error("This Gmail is not the configured Owner Gmail.");
    }

    if (!user.emailVerified) {
      throw new Error("Verify your Owner Gmail address first.");
    }

    await bootstrap({});

    await user.getIdToken(true);

    say("loginMessage", "Owner setup successful. Please sign in again.");

    await signOut(auth);

  } catch (error) {
    say("loginMessage", showError(error));

  } finally {
    button.disabled = false;
  }
});

// =====================================
// LOGOUT
// =====================================

$("logoutBtn").addEventListener("click", async () => {
  await signOut(auth);
});

// =====================================
// AUTHENTICATION AND ADMIN PERMISSION
// =====================================

onAuthStateChanged(auth, async user => {

  current = user;
  isAdmin = false;
  isOwner = false;

  if (!user) {
    $("loginScreen").hidden = false;
    $("dashboard").hidden = true;
    $("logoutBtn").hidden = true;
    return;
  }

  try {
    await user.reload();

    if (!user.emailVerified) {
      throw new Error("Please verify your email first.");
    }

    const token = await user.getIdTokenResult(true);

    isAdmin = token.claims.admin === true;
    isOwner = token.claims.owner === true;

    if (!isAdmin) {
      if ((user.email || "").toLowerCase() === OWNER_EMAIL.toLowerCase()) {
        throw new Error(
          "Owner permission is not activated. Use Owner Setup first."
        );
      }

      throw new Error("This account does not have Admin permission.");
    }

    $("loginScreen").hidden = true;
    $("dashboard").hidden = false;
    $("logoutBtn").hidden = false;

    $("adminIdentity").textContent = user.email || "Admin";

    $("roleLabel").textContent =
      isOwner ? "Permanent Owner Admin" : "Administrator";

    $("ownerPill").hidden = !isOwner;

    document.querySelectorAll("[data-tab='members']")
      .forEach(element => {
        element.hidden = !isOwner;
      });

    await refreshAll();

  } catch (error) {
    console.error(error);

    say("loginMessage", showError(error));

    await signOut(auth);
  }
});

// =====================================
// ADMIN SECURITY CHECK
// =====================================

async function guard() {
  if (!auth.currentUser || !isAdmin) {
    throw new Error("Admin permission required.");
  }

  const token = await auth.currentUser.getIdTokenResult();

  if (token.claims.admin !== true) {
    isAdmin = false;
    throw new Error("Admin permission expired. Login again.");
  }
}

// =====================================
// DASHBOARD TABS
// =====================================

function tab(id) {
  document.querySelectorAll(".tab").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === id);
  });

  document.querySelectorAll(".tab-panel").forEach(panel => {
    panel.classList.toggle("active", panel.id === id);
  });
}

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    tab(button.dataset.tab);
  });
});

// =====================================
// REFRESH BUTTONS
// =====================================

document.querySelectorAll("[data-refresh]").forEach(button => {

  button.addEventListener("click", async () => {

    const loaders = {
      user: loadUserRequests,
      join: loadJoinRequests,
      members: loadMembers,
      ads: loadAds,
      top: loadTop
    };

    const loader = loaders[button.dataset.refresh];

    if (!loader) return;

    try {
      await loader();
    } catch (error) {
      alert(showError(error));
    }
  });
});

// =====================================
// REFRESH ALL DATA
// =====================================

async function refreshAll() {

  const loaders = [
    loadUserRequests(),
    loadJoinRequests(),
    loadAds(),
    loadTop()
  ];

  if (isOwner) {
    loaders.push(loadMembers());
  }

  const results = await Promise.allSettled(loaders);

  results.forEach(result => {
    if (result.status === "rejected") {
      console.error("Dashboard loading error:", result.reason);
    }
  });
}

// =====================================
// USER REGISTRATION REQUESTS
// =====================================

async function loadUserRequests() {

  await guard();

  const box = $("userRequestsList");

  box.replaceChildren();

  const snapshot = await getDocs(
    query(
      collection(db, "userRegistrationRequests"),
      limit(100)
    )
  );

  const requests = snapshot.docs
    .filter(d => (d.data().status || "").toLowerCase() === "pending")
    .sort((a, b) => {
      return getTime(b.data().requestedAt) -
             getTime(a.data().requestedAt);
    });

  $("userRequestCount").textContent = String(requests.length);

  if (!requests.length) {
    box.textContent = "No pending registration requests.";
    return;
  }

  requests.forEach(d => {

    const value = d.data();

    const actions = [
      btn("Approve as User", "approve", () => {
        approveOne(d.id, "user");
      })
    ];

    if (isOwner) {
      actions.push(
        btn("Approve as Admin", "approve", () => {
          approveOne(d.id, "admin");
        })
      );
    }

    actions.push(
      btn("Reject", "reject", () => {
        rejectOne(d.id);
      })
    );

    box.append(
      card(
        value.displayName || "Member",
        `${value.email || ""} • ${date(value.requestedAt)}`,
        actions
      )
    );
  });
}

// =====================================
// APPROVE REGISTRATION
// =====================================

async function approveOne(uid, role) {

  await guard();

  if (role === "admin" && !isOwner) {
    alert("Only the Owner Admin can grant Admin permission.");
    return;
  }

  if (!confirm(`Approve this account as ${role.toUpperCase()}?`)) {
    return;
  }

  try {

    await approve({ uid, role });

    await refreshAll();

    alert("Account approved successfully.");

  } catch (error) {
    alert(showError(error));
  }
}

// =====================================
// REJECT REGISTRATION
// =====================================

async function rejectOne(uid) {

  await guard();

  if (!confirm("Reject this registration request?")) return;

  try {

    await reject({ uid });

    await loadUserRequests();

    alert("Registration request rejected.");

  } catch (error) {
    alert(showError(error));
  }
}

// =====================================
// GUILD JOIN REQUESTS
// =====================================

async function loadJoinRequests() {

  await guard();

  const box = $("joinRequestsList");

  box.replaceChildren();

  const snapshot = await getDocs(
    query(
      collection(db, "joinRequests"),
      limit(100)
    )
  );

  const requests = snapshot.docs
    .filter(d => {
      const status = (d.data().status || "Pending").toLowerCase();
      return status === "pending";
    })
    .sort((a, b) => {
      const av = a.data();
      const bv = b.data();

      return getTime(bv.createdAt || bv.requestedAt) -
             getTime(av.createdAt || av.requestedAt);
    });

  $("joinRequestCount").textContent = String(requests.length);

  if (!requests.length) {
    box.textContent = "No pending Guild Join Requests.";
    return;
  }

  requests.forEach(d => {

    const value = d.data();

    const details = [
      `UID: ${value.uid || "—"}`,
      `WhatsApp: ${value.whatsapp || "—"}`,
      `Date: ${date(value.createdAt || value.requestedAt)}`
    ].join(" • ");

    const actions = [
      btn("Accept", "approve", () => {
        setJoinStatus(d.id, "Accepted");
      }),

      btn("Reject", "reject", () => {
        setJoinStatus(d.id, "Rejected");
      }),

      btn("Delete", "reject", () => {
        deleteJoin(d.id);
      })
    ];

    box.append(
      card(value.ign || value.name || "Guild Applicant", details, actions)
    );
  });
}

// =====================================
// ACCEPT / REJECT JOIN REQUEST
// =====================================

async function setJoinStatus(id, status) {

  try {

    await guard();

    await updateDoc(
      doc(db, "joinRequests", id),
      {
        status,
        reviewedAt: serverTimestamp(),
        reviewedBy: current.uid
      }
    );

    await loadJoinRequests();

  } catch (error) {
    alert(showError(error));
  }
}

// =====================================
// DELETE JOIN REQUEST
// =====================================

async function deleteJoin(id) {

  await guard();

  if (!confirm("Are you sure you want to delete this request?")) {
    return;
  }

  try {

    await deleteDoc(
      doc(db, "joinRequests", id)
    );

    await loadJoinRequests();

  } catch (error) {
    alert(showError(error));
  }
}

// =====================================
// REGISTERED MEMBERS
// =====================================

async function loadMembers() {

  await guard();

  const box = $("membersList");

  box.replaceChildren();

  if (!isOwner) {
    box.textContent =
      "Only the Permanent Owner Admin can manage administrator roles.";
    return;
  }

  const snapshot = await getDocs(
    query(
      collection(db, "members"),
      limit(200)
    )
  );

  const members = snapshot.docs
    .filter(d => d.data().status === "active")
    .sort((a, b) => {
      return getTime(b.data().createdAt) -
             getTime(a.data().createdAt);
    });

  $("memberCount").textContent = String(members.length);

  if (!members.length) {
    box.textContent = "No active members.";
    return;
  }

  members.forEach(d => {

    const value = d.data();

    const owner =
      value.owner === true || value.role === "owner";

    const role = (value.role || "user").toUpperCase();

    let actions = [];

    if (owner) {

      actions = [
        btn("PERMANENT OWNER", "", () => {}, true)
      ];

    } else if (role === "ADMIN") {

      actions = [
        btn("Remove Admin", "demote", () => {
          setRole(d.id, "user");
        })
      ];

    } else {

      actions = [
        btn("Make Admin", "approve", () => {
          setRole(d.id, "admin");
        })
      ];
    }

    box.append(
      card(
        value.displayName || value.name || "Member",
        `${value.email || ""} • ${role} • ${date(value.createdAt)}`,
        actions
      )
    );
  });
}

// =====================================
// CHANGE MEMBER ROLE
// =====================================

async function setRole(uid, role) {

  await guard();

  if (!isOwner) {
    alert("Only Owner Admin can change member roles.");
    return;
  }

  const message = role === "admin"
    ? "Give this member Admin permission?"
    : "Remove Admin permission and change to User?";

  if (!confirm(message)) return;

  try {

    await changeRole({ uid, role });

    await loadMembers();

    alert("Member role updated successfully.");

  } catch (error) {
    alert(showError(error));
  }
}

// =====================================
// TOURNAMENT AD UPLOAD
// =====================================

$("adForm").addEventListener("submit", async event => {

  event.preventDefault();

  const button = $("publishButton");

  try {

    await guard();

    const file = $("adImage").files[0];

    if (!file) {
      say("adMessage", "Choose an image.");
      return;
    }

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      say("adMessage", "Choose JPG, PNG or WEBP under 5MB.");
      return;
    }

    button.disabled = true;

    const path =
      `tournament-banners/${crypto.randomUUID()}/` +
      file.name.replace(/[^a-zA-Z0-9._-]/g, "_");

    const imageRef = ref(storage, path);

    await uploadBytes(imageRef, file, {
      contentType: file.type
    });

    const photoUrl = await getDownloadURL(imageRef);

    await addDoc(
      collection(db, "tournamentAds"),
      {
        title: $("adTitle").value.trim(),
        details: $("adDetails").value.trim(),
        photoUrl,
        storagePath: path,
        createdAt: serverTimestamp()
      }
    );

    say("adMessage", "Event published successfully.");

    $("adForm").reset();

    await loadAds();

  } catch (error) {

    say("adMessage", showError(error));

  } finally {

    button.disabled = false;
  }
});

// =====================================
// LOAD TOURNAMENT ADS
// =====================================

async function loadAds() {

  await guard();

  const box = $("adsList");

  box.replaceChildren();

  const snapshot = await getDocs(
    query(
      collection(db, "tournamentAds"),
      limit(50)
    )
  );

  const ads = snapshot.docs.sort((a, b) => {
    return getTime(b.data().createdAt) -
           getTime(a.data().createdAt);
  });

  if (!ads.length) {
    box.textContent = "No events published.";
    return;
  }

  ads.forEach(d => {

    const value = d.data();

    const row = document.createElement("div");
    row.className = "request-card event-row";

    const image = document.createElement("img");
    image.src = value.photoUrl || "";
    image.alt = "Event banner";

    const info = document.createElement("div");

    const heading = document.createElement("b");
    heading.textContent = value.title || "Event";

    const paragraph = document.createElement("p");
    paragraph.textContent = value.details || "";

    info.append(heading, paragraph);

    const deleteButton = btn(
      "Delete",
      "reject",
      async () => {

        await guard();

        if (!confirm("Delete this event?")) return;

        try {

          await deleteDoc(
            doc(db, "tournamentAds", d.id)
          );

          if (value.storagePath) {
            try {
              await deleteObject(
                ref(storage, value.storagePath)
              );
            } catch (error) {
              console.warn("Image deletion warning:", error);
            }
          }

          await loadAds();

        } catch (error) {
          alert(showError(error));
        }
      }
    );

    row.append(image, info, deleteButton);

    box.append(row);
  });
}

// =====================================
// LOAD WEEKLY TOP 3
// =====================================

async function loadTop() {

  await guard();

  const snapshot = await getDoc(
    doc(db, "siteData", "weeklyTop3")
  );

  if (!snapshot.exists()) return;

  const players = snapshot.data().players || [];

  players.slice(0, 3).forEach((player, index) => {

    const number = index + 1;

    $(`p${number}name`).value = player.name || "";
    $(`p${number}uid`).value = player.uid || "";
    $(`p${number}points`).value = Number(player.points) || 0;

  });
}

// =====================================
// SAVE WEEKLY TOP 3
// =====================================

$("topForm").addEventListener("submit", async event => {

  event.preventDefault();

  const button = $("topForm").querySelector('[type="submit"]');

  try {

    await guard();

    const players = [1, 2, 3].map(number => ({

      name: $(`p${number}name`).value.trim(),

      uid: $(`p${number}uid`).value.trim(),

      points: Number($(`p${number}points`).value) || 0

    }));

    await setDoc(
      doc(db, "siteData", "weeklyTop3"),
      {
        players,
        updatedAt: serverTimestamp()
      }
    );

    say("topMessage", "Leaderboard saved successfully.");

  } catch (error) {

    say("topMessage", showError(error));

  } finally {

    if (button) button.disabled = false;
  }
});
