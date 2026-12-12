
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const {
  getFirestore,
  FieldValue
} = require("firebase-admin/firestore");

initializeApp();

const db = getFirestore();
const auth = getAuth();

const OWNER_EMAIL = "gamagedonlakmal2020@gmail.com";
const REGION = "asia-south1";

// ------------------------------
// AUTH CHECKS
// ------------------------------

function requireSigned(req) {
  if (!req.auth) {
    throw new HttpsError(
      "unauthenticated",
      "Please sign in."
    );
  }

  return req.auth;
}

async function requireAdmin(req) {
  const user = requireSigned(req);

  if (user.token.admin !== true) {
    throw new HttpsError(
      "permission-denied",
      "Admin permission required."
    );
  }

  const member = await db.doc(`members/${user.uid}`).get();

  if (
    !member.exists ||
    member.get("status") !== "active" ||
    !["admin", "owner"].includes(member.get("role"))
  ) {
    throw new HttpsError(
      "permission-denied",
      "Administrator access has been revoked."
    );
  }

  return user;
}

async function requireOwner(req) {
  const user = await requireAdmin(req);

  const ownerDoc = await db.doc("system/owner").get();

  if (
    !ownerDoc.exists ||
    ownerDoc.get("uid") !== user.uid ||
    user.token.owner !== true
  ) {
    throw new HttpsError(
      "permission-denied",
      "Only the Permanent Owner Admin can do this."
    );
  }

  return user;
}

// ------------------------------
// OWNER SETUP
// ------------------------------

exports.bootstrapOwner = onCall(
  { region: REGION },
  async (req) => {
    const user = requireSigned(req);

    const email = String(
      user.token.email || ""
    ).toLowerCase();

    if (
      email !== OWNER_EMAIL ||
      user.token.email_verified !== true
    ) {
      throw new HttpsError(
        "permission-denied",
        "Use the verified permanent Owner email account."
      );
    }

    const ownerRef = db.doc("system/owner");

    await db.runTransaction(async (tx) => {
      const ownerDoc = await tx.get(ownerRef);

      if (
        ownerDoc.exists &&
        ownerDoc.get("uid") !== user.uid
      ) {
        throw new HttpsError(
          "already-exists",
          "A different Owner UID is already registered."
        );
      }

      if (!ownerDoc.exists) {
        tx.set(ownerRef, {
          uid: user.uid,
          email: OWNER_EMAIL,
          createdAt: FieldValue.serverTimestamp()
        });
      }
    });

    const account = await auth.getUser(user.uid);

    await auth.setCustomUserClaims(user.uid, {
      ...(account.customClaims || {}),
      admin: true,
      owner: true
    });

    await db.doc(`members/${user.uid}`).set(
      {
        uid: user.uid,
        email: OWNER_EMAIL,
        displayName:
          account.displayName || "DEAD ZONE Owner",
        role: "owner",
        owner: true,
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    return {
      ok: true,
      message:
        "Permanent Owner Admin activated. Sign in again."
    };
  }
);

// ------------------------------
// SUBMIT REGISTRATION REQUEST
// ------------------------------

exports.submitRegistrationRequest = onCall(
  { region: REGION },
  async (req) => {
    const user = requireSigned(req);

    if (user.token.email_verified !== true) {
      throw new HttpsError(
        "failed-precondition",
        "Verify your email before sending a request."
      );
    }

    const email = String(
      user.token.email || ""
    ).toLowerCase();

    if (!email) {
      throw new HttpsError(
        "failed-precondition",
        "An email address is required."
      );
    }

    const memberRef = db.doc(`members/${user.uid}`);
    const member = await memberRef.get();

    if (
      member.exists &&
      member.get("status") === "active"
    ) {
      throw new HttpsError(
        "already-exists",
        "This account is already approved."
      );
    }

    const name = String(
      req.data?.displayName ||
      user.token.name ||
      "Member"
    ).trim().slice(0, 50) || "Member";

    await db.doc(
      `userRegistrationRequests/${user.uid}`
    ).set(
      {
        uid: user.uid,
        email,
        displayName: name,
        status: "pending",
        emailVerified: true,
        requestedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    return { ok: true };
  }
);

// ------------------------------
// APPROVE REGISTRATION
// ------------------------------

exports.approveRegistrationRequest = onCall(
  { region: REGION },
  async (req) => {
    const actor = await requireAdmin(req);

    const uid = String(req.data?.uid || "");
    const role = String(
      req.data?.role || "user"
    ).toLowerCase();

    if (
      !uid ||
      !["user", "admin"].includes(role)
    ) {
      throw new HttpsError(
        "invalid-argument",
        "A valid user and role are required."
      );
    }

    const ownerDoc = await db.doc("system/owner").get();

    const actorIsOwner =
      actor.token.owner === true &&
      ownerDoc.exists &&
      ownerDoc.get("uid") === actor.uid;

    if (role === "admin" && !actorIsOwner) {
      throw new HttpsError(
        "permission-denied",
        "Only the Owner Admin can approve another Admin."
      );
    }

    if (
      ownerDoc.exists &&
      ownerDoc.get("uid") === uid
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Owner account cannot be changed through requests."
      );
    }

    const requestRef = db.doc(
      `userRegistrationRequests/${uid}`
    );

    const request = await requestRef.get();

    if (
      !request.exists ||
      request.get("status") !== "pending"
    ) {
      throw new HttpsError(
        "not-found",
        "Pending registration request not found."
      );
    }

    const account = await auth.getUser(uid);

    if (!account.emailVerified) {
      throw new HttpsError(
        "failed-precondition",
        "User email is not verified."
      );
    }

    const existing = account.customClaims || {};

    await auth.setCustomUserClaims(uid, {
      ...existing,
      admin: role === "admin",
      owner: false
    });

    await db.doc(`members/${uid}`).set(
      {
        uid,
        email: account.email || request.get("email"),
        displayName:
          request.get("displayName") ||
          account.displayName ||
          "Member",
        role,
        status: "active",
        owner: false,
        createdAt: FieldValue.serverTimestamp(),
        approvedAt: FieldValue.serverTimestamp(),
        approvedBy: actor.uid
      },
      { merge: true }
    );

    await requestRef.update({
      status: "approved",
      approvedRole: role,
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedBy: actor.uid
    });

    return { ok: true };
  }
);

// ------------------------------
// REJECT REGISTRATION
// ------------------------------

exports.rejectRegistrationRequest = onCall(
  { region: REGION },
  async (req) => {
    const actor = await requireAdmin(req);

    const uid = String(req.data?.uid || "");

    if (!uid) {
      throw new HttpsError(
        "invalid-argument",
        "User ID is required."
      );
    }

    const ownerDoc = await db.doc("system/owner").get();

    if (
      ownerDoc.exists &&
      ownerDoc.get("uid") === uid
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Owner request cannot be rejected."
      );
    }

    const requestRef = db.doc(
      `userRegistrationRequests/${uid}`
    );

    const request = await requestRef.get();

    if (!request.exists) {
      throw new HttpsError(
        "not-found",
        "Request not found."
      );
    }

    await requestRef.update({
      status: "rejected",
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedBy: actor.uid
    });

    return { ok: true };
  }
);

// ------------------------------
// CHANGE MEMBER ROLE
// OWNER ONLY
// ------------------------------

exports.changeMemberRole = onCall(
  { region: REGION },
  async (req) => {
    const actor = await requireOwner(req);

    const uid = String(req.data?.uid || "");
    const role = String(
      req.data?.role || ""
    ).toLowerCase();

    if (
      !uid ||
      !["user", "admin"].includes(role)
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Valid UID and role required."
      );
    }

    const ownerDoc = await db.doc("system/owner").get();

    if (
      ownerDoc.exists &&
      ownerDoc.get("uid") === uid
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Permanent Owner Admin cannot be changed."
      );
    }

    const memberRef = db.doc(`members/${uid}`);
    const member = await memberRef.get();

    if (
      !member.exists ||
      member.get("status") !== "active"
    ) {
      throw new HttpsError(
        "not-found",
        "Active member not found."
      );
    }

    const account = await auth.getUser(uid);

    await auth.setCustomUserClaims(uid, {
      ...(account.customClaims || {}),
      admin: role === "admin",
      owner: false
    });

    await memberRef.update({
      role,
      updatedAt: FieldValue.serverTimestamp(),
      roleChangedBy: actor.uid
    });

    await auth.revokeRefreshTokens(uid);

    return { ok: true };
  }
);
