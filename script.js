// js/main.js
import { db } from "./firebase-config.js";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);

const prefix = "ᎠΞᎪᎠㅤ|";
const full = "ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺ０１２３４５６７８９";
const plain = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const convert = (v) =>
  [...v]
    .map((c) => {
      const idx = plain.indexOf(c);
      return idx >= 0 ? full[idx] : c;
    })
    .join("");

if ($("year")) {
  $("year").textContent = String(new Date().getFullYear());
}

$("menuToggle")?.addEventListener("click", () => {
  const open = $("navLinks")?.classList.toggle("open");
  $("menuToggle")?.setAttribute("aria-expanded", String(Boolean(open)));
});

document.querySelectorAll("#navLinks a").forEach((a) =>
  a.addEventListener("click", () => $("navLinks")?.classList.remove("open"))
);

const observer = new IntersectionObserver(
  (entries) =>
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("visible");
        observer.unobserve(e.target);
      }
    }),
  { threshold: 0.12 }
);

document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));

$("createPlayerTagBtn")?.addEventListener("click", () => {
  const inputEl = $("playerTagInput");
  const errEl = $("playerTagError");
  const resEl = $("playerTagResult");
  const copyBtn = $("copyPlayerTagBtn");

  const raw = (inputEl?.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  let err = "";

  if (!raw) {
    err = "English letters or numbers ඇතුළත් කරන්න.";
  } else if (raw.length > 5) {
    err = "අකුරු 5කට වඩා ඇතුළත් කරන්න එපා.";
  }

  if (errEl) {
    errEl.textContent = err;
    errEl.className = err ? "message error" : "message";
  }

  const result = err ? "" : prefix + convert(raw);
  if (resEl) {
    resEl.hidden = !result;
    resEl.textContent = result;
  }
  if (copyBtn) {
    copyBtn.hidden = !result;
  }
});

$("copyPlayerTagBtn")?.addEventListener("click", async () => {
  const errEl = $("playerTagError");
  const text = $("playerTagResult")?.textContent || "";
  if (!text) return;

  try {
    await navigator.clipboard.writeText(text);
    if (errEl) {
      errEl.className = "message";
      errEl.textContent = "Copied!";
    }
  } catch {
    if (errEl) {
      errEl.className = "message error";
      errEl.textContent = "Text එක select කර copy කරන්න.";
    }
  }
});

async function loadTop() {
  const box = $("rosterList");
  if (!box) return;

  try {
    const snap = await getDoc(doc(db, "siteData", "weeklyTop3"));
    const players = snap.exists() && Array.isArray(snap.data().players) ? snap.data().players : [];
    box.replaceChildren();

    if (!players.length) {
      box.textContent = "Weekly leaderboard එක ඉක්මනින් update කරනවා.";
      return;
    }

    players.slice(0, 3).forEach((p, i) => {
      const card = document.createElement("article");
      card.className = "player-card";

      const rank = document.createElement("div");
      rank.className = "rank";
      rank.textContent = `RANK #${i + 1}`;

      const name = document.createElement("h3");
      name.textContent = p.name || "Player";

      const uid = document.createElement("p");
      uid.textContent = `UID: ${p.uid || "—"}`;

      const points = document.createElement("span");
      points.className = "points";
      points.textContent = `${Number(p.points) || 0} POINTS`;

      card.append(rank, name, uid, points);
      box.append(card);
    });
  } catch (e) {
    console.error("Leaderboard error:", e);
    box.textContent = "Leaderboard එක load කරන්න බැරි වුණා.";
  }
}

async function loadAds() {
  const box = $("publicAds");
  if (!box) return;

  try {
    const snap = await getDocs(
      query(collection(db, "tournamentAds"), orderBy("createdAt", "desc"), limit(12))
    );
    box.replaceChildren();

    if (snap.empty) {
      box.textContent = "දැනට events නැහැ.";
      return;
    }

    snap.forEach((d) => {
      const a = d.data() || {};
      const card = document.createElement("article");
      card.className = "event-card";

      if (a.photoUrl) {
        const img = document.createElement("img");
        img.src = a.photoUrl;
        img.alt = "Tournament banner";
        img.loading = "lazy";
        card.append(img);
      }

      const body = document.createElement("div");
      body.className = "event-body";

      const title = document.createElement("h3");
      title.textContent = a.title || "Tournament";

      const details = document.createElement("p");
      details.textContent = a.details || "";

      body.append(title, details);
      card.append(body);
      box.append(card);
    });
  } catch (e) {
    console.error("Events error:", e);
    box.textContent = "Events load කරන්න බැරි වුණා.";
  }
}

$("joinForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const b = $("joinSubmit");
  const m = $("formMessage");

  const ign = $("playerName")?.value.trim() || "";
  const uid = $("playerUID")?.value.trim() || "";
  const whatsapp = $("whatsappNum")?.value.trim() || "";

  if (ign.length < 2 || !/^[0-9]{5,25}$/.test(uid) || !/^[+0-9() -]{7,20}$/.test(whatsapp)) {
    if (m) {
      m.className = "message error";
      m.textContent = "නම, numeric UID සහ නිවැරදි WhatsApp අංකය ඇතුළත් කරන්න.";
    }
    return;
  }

  if (b) {
    b.disabled = true;
    b.textContent = "Sending...";
  }

  try {
    await addDoc(collection(db, "joinRequests"), {
      ign,
      uid,
      whatsapp,
      status: "Pending",
      createdAt: serverTimestamp()
    });

    if (m) {
      m.className = "message";
      m.textContent = "Join Request එක සාර්ථකව යැව්වා!";
    }
    $("joinForm")?.reset();
  } catch (err) {
    console.error("Join request error:", err);
    if (m) {
      m.className = "message error";
      m.textContent = "Request එක යවන්න බැරි වුණා. පසුව නැවත උත්සාහ කරන්න.";
    }
  } finally {
    if (b) {
      b.disabled = false;
      b.textContent = "Send Request →";
    }
  }
});

loadTop();
loadAds();