// js/user.js
import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import {
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  doc,
  getDoc,
  where
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);

let currentUser = null;
let memberData = {};
let unsubscribeChat = null;
let unsubscribeMembers = null;
let unsubscribeEvents = null;

function toast(message) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}

function showPage(page) {
  document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nav").forEach((n) => n.classList.remove("active"));
  $(page)?.classList.add("active");
  document.querySelector(`[data-page="${page}"]`)?.classList.add("active");

  const titles = {
    home: "Dashboard",
    profile: "My Profile",
    inbox: "Private Inbox",
    group: "Guild Group Chat",
    members: "Guild Members",
    tournaments: "Tournaments"
  };

  if ($("pageTitle")) {
    $("pageTitle").textContent = titles[page] || "Dashboard";
  }
  $("sidebar")?.classList.remove("open");

  if (page === "group") {
    loadGroupChat();
  }
}

document.querySelectorAll("[data-page]").forEach((b) =>
  b.addEventListener("click", () => showPage(b.dataset.page))
);
document.querySelectorAll("[data-go]").forEach((b) =>
  b.addEventListener("click", () => showPage(b.dataset.go))
);
$("menuBtn")?.addEventListener("click", () => $("sidebar")?.classList.toggle("open"));

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    location.replace("login.html");
    return;
  }

  currentUser = user;

  try {
    await user.reload();
    if (!user.emailVerified) {
      await signOut(auth);
      location.replace("login.html");
      return;
    }

    const token = await user.getIdTokenResult(true);
    const snap = await getDoc(doc(db, "members", user.uid));
    const data = snap.exists() ? snap.data() || {} : null;
    const role = (data?.role || "").trim().toLowerCase();
    const status = (data?.status || "").trim().toLowerCase();

    // Admin / Owner නම් admin.html වලට යවන්න
    if (token.claims?.admin === true || (status === "active" && (role === "admin" || role === "owner"))) {
      location.replace("admin.html");
      return;
    }

    if (!snap.exists() || status !== "active") {
      await signOut(auth);
      alert("Your account has not been approved yet.");
      location.replace("login.html");
      return;
    }

    memberData = data;
    const name = memberData.displayName || user.displayName || (user.email ? user.email.split("@")[0] : "Member");
    const initial = name.charAt(0).toUpperCase();

    if ($("welcomeName")) $("welcomeName").textContent = name;
    if ($("sideName")) $("sideName").textContent = name;
    if ($("profileName")) $("profileName").textContent = name;
    if ($("profileEmail")) $("profileEmail").textContent = user.email || "";
    if ($("sideAvatar")) $("sideAvatar").textContent = initial;
    if ($("profileAvatar")) $("profileAvatar").textContent = initial;
    if ($("profileRole")) $("profileRole").textContent = memberData.role || "User";
    if ($("profileStatus")) $("profileStatus").textContent = "Active";

    loadMembers();
    loadTournaments();
  } catch (e) {
    console.error(e);
    toast("Unable to load member profile.");
  }
});

$("logoutBtn")?.addEventListener("click", async () => {
  unsubscribeChat?.();
  unsubscribeMembers?.();
  unsubscribeEvents?.();
  await signOut(auth);
  location.replace("login.html");
});

function loadGroupChat() {
  if (!currentUser) return;
  unsubscribeChat?.();

  const q = query(collection(db, "guildMessages"), orderBy("createdAt", "asc"), limit(100));
  unsubscribeChat = onSnapshot(
    q,
    (s) => {
      const box = $("groupMessages");
      if (!box) return;
      box.replaceChildren();

      if (s.empty) {
        box.textContent = "No messages yet. Start the conversation!";
        return;
      }

      s.forEach((d) => {
        const v = d.data();
        const row = document.createElement("div");
        row.className = "chat-message" + (v.senderId === currentUser.uid ? " mine" : "");

        const name = document.createElement("b");
        name.textContent = v.senderName || "Member";

        const msg = document.createElement("p");
        msg.textContent = v.text || "";

        row.append(name, msg);
        box.append(row);
      });

      box.scrollTop = box.scrollHeight;
    },
    (e) => {
      console.error(e);
      toast("Unable to load group chat.");
    }
  );
}

$("groupForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const input = $("groupInput");
  const text = input ? input.value.trim() : "";
  if (!text || text.length > 1000) return;

  try {
    await addDoc(collection(db, "guildMessages"), {
      text,
      senderId: currentUser.uid,
      senderName:
        memberData.displayName ||
        currentUser.displayName ||
        (currentUser.email ? currentUser.email.split("@")[0] : "Member"),
      createdAt: serverTimestamp()
    });
    if (input) input.value = "";
  } catch (err) {
    console.error(err);
    toast("Message could not be sent.");
  }
});

function loadMembers() {
  unsubscribeMembers?.();
  unsubscribeMembers = onSnapshot(
    query(collection(db, "members"), where("status", "==", "active")),
    (s) => {
      const box = $("membersList");
      if (!box) return;
      box.replaceChildren();

      let count = 0;
      s.forEach((d) => {
        const v = d.data();
        if (v.status !== "active") return;
        count++;

        const row = document.createElement("div");
        row.className = "chat-message";

        const n = document.createElement("b");
        n.textContent = v.displayName || "Guild Member";

        const r = document.createElement("p");
        r.textContent = (v.role || "User").toUpperCase();

        row.append(n, r);
        box.append(row);
      });

      if (!count) box.textContent = "No members found.";
    },
    (e) => {
      console.error(e);
      if ($("membersList")) $("membersList").textContent = "Unable to load members.";
    }
  );
}

function loadTournaments() {
  unsubscribeEvents?.();
  unsubscribeEvents = onSnapshot(
    query(collection(db, "tournamentAds"), orderBy("createdAt", "desc"), limit(30)),
    (s) => {
      const box = $("tournamentList");
      if (!box) return;
      box.replaceChildren();

      if (s.empty) {
        box.textContent = "No tournaments available.";
        return;
      }

      s.forEach((d) => {
        const v = d.data();
        const card = document.createElement("div");
        card.className = "chat-message";

        if (v.photoUrl) {
          const img = document.createElement("img");
          img.src = v.photoUrl;
          img.alt = "Tournament banner";
          img.style.cssText =
            "width:100%;max-height:190px;object-fit:cover;border-radius:10px;margin-bottom:10px";
          card.append(img);
        }

        const title = document.createElement("b");
        title.textContent = v.title || "Tournament";

        const desc = document.createElement("p");
        desc.textContent = v.details || "";

        card.append(title, desc);
        box.append(card);
      });
    },
    (e) => {
      console.error(e);
      if ($("tournamentList")) $("tournamentList").textContent = "Unable to load events.";
    }
  );
}