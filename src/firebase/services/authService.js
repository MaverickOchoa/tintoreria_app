import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updatePassword,
} from "firebase/auth";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, limit, query } from "firebase/firestore";
import { auth, db, getSecondaryAuth } from "../config";
import {
  assertFirebase,
  getAllDocs,
  getById,
  getSessionClaims,
  nextId,
  normId,
  nowIso,
  removeDoc,
  toInternalEmail,
} from "../helpers";
import { seedDefaultLaundryCatalog } from "./catalogService";

/**
 * Checks whether any staff user exists yet in Firestore.
 * Used by Login screen to offer 1-click initial SuperAdmin & Catalog setup.
 */
export async function hasAnyUsers() {
  assertFirebase();
  const snap = await getDocs(query(collection(db, "users"), limit(1)));
  return !snap.empty;
}

/**
 * Bootstraps the first SuperAdmin account and seeds the laundry master catalog.
 */
export async function bootstrapSuperAdmin({ username, password, full_name = "Super Administrador" }) {
  assertFirebase();
  if (String(password || "").length < 6) {
    throw new Error("La contraseña debe tener al menos 6 caracteres.");
  }
  const cleanUser = String(username || "").trim();
  const email = toInternalEmail(cleanUser);

  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const userId = await nextId("users");

  const profile = {
    id: userId,
    uid: cred.user.uid,
    username: cleanUser,
    email,
    full_name,
    role: "super_admin",
    is_superadmin: true,
    is_active: true,
    business_id: null,
    branch_id: null,
    agency_id: null,
    vertical_type: "laundry",
    created_at: nowIso(),
  };

  await setDoc(doc(db, "users", cred.user.uid), profile);
  await setDoc(doc(db, "usernames", cleanUser.toLowerCase()), {
    uid: cred.user.uid,
    email,
    user_id: userId,
  });

  await seedDefaultLaundryCatalog();
  return profile;
}

/**
 * Provisions a new Firebase Auth account without signing out the active admin.
 */
export async function provisionStaffAccount({
  username,
  password,
  email: rawEmail,
  full_name,
  last_name = "",
  phone = "",
  role = "employee",
  business_id = null,
  branch_id = null,
  agency_id = null,
}) {
  assertFirebase();
  const cleanUser = String(username || "").trim();
  if (!cleanUser) throw new Error("El nombre de usuario es obligatorio.");
  if (String(password || "").length < 6) {
    throw new Error("La contraseña debe tener al menos 6 caracteres.");
  }

  const unameRef = doc(db, "usernames", cleanUser.toLowerCase());
  const existingUname = await getDoc(unameRef);
  if (existingUname.exists()) {
    throw new Error(`El usuario '${cleanUser}' ya está registrado.`);
  }

  const authEmail = toInternalEmail(cleanUser);
  const secAuth = getSecondaryAuth();
  const cred = await createUserWithEmailAndPassword(secAuth, authEmail, password);
  await signOut(secAuth);

  const userId = await nextId("users");
  const profile = {
    id: userId,
    uid: cred.user.uid,
    username: cleanUser,
    email: rawEmail || (cleanUser.includes("@") ? cleanUser : ""),
    auth_email: authEmail,
    full_name: full_name || cleanUser,
    name: full_name || cleanUser,
    last_name,
    phone,
    role,
    roles: [role],
    is_superadmin: role === "super_admin",
    is_active: true,
    business_id: normId(business_id),
    branch_id: normId(branch_id),
    agency_id: normId(agency_id),
    vertical_type: "laundry",
    created_at: nowIso(),
  };

  await setDoc(doc(db, "users", cred.user.uid), profile);
  await setDoc(unameRef, {
    uid: cred.user.uid,
    email: authEmail,
    user_id: userId,
  });

  return profile;
}

function buildSessionJwt(payload) {
  const b64 = (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
  const header = b64({ alg: "HS256", typ: "JWT" });
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14; // 14 days
  const body = b64({ ...payload, exp });
  return `${header}.${body}.firebase`;
}

export async function loginStaff({ username, password }) {
  assertFirebase();
  const clean = String(username || "").trim();
  const cleanLower = clean.toLowerCase();
  let authEmail = null;
  let matchedUsername = clean;

  // 1. Check username alias table
  const aliasSnap = await getDoc(doc(db, "usernames", cleanLower));
  if (aliasSnap.exists() && aliasSnap.data().email) {
    authEmail = aliasSnap.data().email;
  } else {
    // 2. Fallback: scan users collection case-insensitively by username or email
    const allUsersSnap = await getDocs(collection(db, "users"));
    const foundUser = allUsersSnap.docs
      .map((d) => d.data())
      .find(
        (u) =>
          String(u.username || "").trim().toLowerCase() === cleanLower ||
          String(u.email || "").trim().toLowerCase() === cleanLower ||
          String(u.auth_email || "").trim().toLowerCase() === cleanLower
      );

    if (foundUser) {
      matchedUsername = foundUser.username || clean;
      authEmail = foundUser.auth_email || foundUser.email || toInternalEmail(matchedUsername);
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanLower)) {
      authEmail = cleanLower;
    } else {
      throw new Error(`El usuario '${clean}' no existe. Verifica cómo está escrito.`);
    }
  }

  let cred;
  try {
    cred = await signInWithEmailAndPassword(auth, authEmail, password);
  } catch (err) {
    const code = err?.code || "";
    if (code === "auth/too-many-requests") {
      throw new Error("Demasiados intentos fallidos. Espera un minuto e intenta de nuevo.");
    }
    throw new Error(`Contraseña incorrecta para el usuario '${matchedUsername}'.`);
  }

  const profileSnap = await getDoc(doc(db, "users", cred.user.uid));
  if (!profileSnap.exists()) {
    throw new Error("Perfil de usuario no encontrado en Firestore.");
  }

  const profile = profileSnap.data();
  if (profile.is_active === false) {
    await signOut(auth);
    throw new Error("Esta cuenta de usuario está desactivada.");
  }

  // Convenience fix: if Super Admin created 'hutman' with 1 't', also register 'huttman' alias on sign-in
  if (String(profile.username || "").toLowerCase() === "hutman") {
    setDoc(doc(db, "usernames", "huttman"), {
      uid: profile.uid,
      email: authEmail,
      user_id: profile.id,
    }, { merge: true }).catch(() => {});
  }

  let branches = [];
  if (profile.business_id) {
    const allBranches = await getAllDocs("branches");
    branches = allBranches.filter(
      (b) => Number(b.business_id) === Number(profile.business_id) && b.is_active !== false
    );
  }

  const token = buildSessionJwt({
    sub: profile.username,
    uid: profile.uid,
    user_id: profile.id,
    role: profile.role,
    is_superadmin: profile.role === "super_admin",
    business_id: profile.business_id ?? null,
    branch_id: profile.branch_id ?? null,
    agency_id: profile.agency_id ?? null,
    full_name: profile.full_name || profile.name || profile.username,
  });
  return {
    access_token: token,
    role: profile.role,
    is_superadmin: profile.role === "super_admin",
    user_id: profile.id,
    uid: profile.uid,
    username: profile.username,
    full_name: profile.full_name || profile.name || profile.username,
    business_id: profile.business_id ?? null,
    branch_id: profile.branch_id ?? null,
    agency_id: profile.agency_id ?? null,
    branches,
    vertical_type: "laundry",
  };
}

export async function selectActiveBranch({ branch_id }) {
  const claims = getSessionClaims();
  const bId = normId(branch_id);
  const branch = await getById("branches", bId);
  if (!branch) throw new Error("Sucursal no encontrada");
  const bizId = branch.business_id ?? claims.business_id;
  const token = buildSessionJwt({
    ...claims,
    sub: claims.username || claims.sub || "admin",
    branch_id: bId,
    active_branch_id: bId,
    business_id: bizId,
  });
  return {
    access_token: token,
    branch_id: bId,
    business_id: bizId,
  };
}

// --- Employees CRUD ---
export async function listEmployees({ include_inactive = false, branch_id = null } = {}) {
  const claims = getSessionClaims();
  const snap = await getDocs(collection(db, "users"));
  let list = snap.docs.map((d) => ({ ...d.data(), _docId: d.id }));

  list = list.filter((u) => {
    if (u.role === "super_admin" || u.role === "agency_admin" || u.role === "business_admin") {
      return false;
    }
    if (claims.business_id && Number(u.business_id) !== Number(claims.business_id)) {
      return false;
    }
    if (branch_id && Number(u.branch_id) !== Number(branch_id)) {
      return false;
    }
    if (!include_inactive && u.is_active === false) {
      return false;
    }
    return true;
  }).map((u) => ({
    ...u,
    roles:
      Array.isArray(u.display_roles) && u.display_roles.length
        ? u.display_roles
        : [u.role === "branch_manager" ? "Gerente" : "Colaborador"],
  }));

  return list.sort((a, b) => (a.id || 0) - (b.id || 0));
}

export async function createEmployee(payload) {
  const claims = getSessionClaims();
  const branchId = normId(payload.branch_id ?? claims.branch_id);

  // Resolve username: EmployeeForm sends base_username ("juan") and previews "juan@Sucursal"
  let finalUsername = String(payload.username || payload.base_username || "").trim();
  if (payload.base_username && !finalUsername.includes("@") && branchId) {
    const branch = await getById("branches", branchId);
    if (branch?.name) {
      finalUsername = `${finalUsername}@${branch.name.trim()}`;
    }
  }

  // Resolve role from role_ids ([1] -> Gerente/branch_manager, [2] -> Colaborador/employee) or role string
  let isManager = false;
  if (Array.isArray(payload.role_ids) && payload.role_ids.length) {
    isManager = payload.role_ids.map(Number).includes(1);
  } else {
    const rawRole = payload.role || (Array.isArray(payload.roles) ? payload.roles[0] : "employee");
    isManager = rawRole === "Gerente" || rawRole === "branch_manager";
  }

  const normalizedRole = isManager ? "branch_manager" : "employee";
  const displayLabel = isManager ? "Gerente" : "Colaborador";

  const created = await provisionStaffAccount({
    username: finalUsername,
    password: payload.password,
    email: payload.email || "",
    full_name: payload.full_name || payload.name || finalUsername,
    last_name: payload.last_name || "",
    phone: payload.phone || "",
    role: normalizedRole,
    business_id: normId(payload.business_id ?? claims.business_id),
    branch_id: branchId,
  });

  // Also register bare base_username alias if unused so user can log in with either "juan" or "juan@Matriz"
  if (payload.base_username) {
    const bareKey = String(payload.base_username).trim().toLowerCase();
    const bareRef = doc(db, "usernames", bareKey);
    const bareSnap = await getDoc(bareRef);
    if (!bareSnap.exists()) {
      await setDoc(bareRef, {
        uid: created.uid,
        email: created.auth_email,
        user_id: created.id,
      });
    }
  }

  await setDoc(
    doc(db, "users", created.uid),
    { display_roles: [displayLabel], roles: [displayLabel] },
    { merge: true }
  );

  return { ...created, roles: [displayLabel] };
}

export async function updateEmployee(employeeId, payload) {
  const snap = await getDocs(collection(db, "users"));
  const docMatch = snap.docs.find((d) => Number(d.data().id) === Number(employeeId));
  if (!docMatch) throw new Error("Empleado no encontrado");

  const current = docMatch.data();
  const rawRole = payload.role ?? current.role;
  const normalizedRole =
    rawRole === "Gerente" || rawRole === "branch_manager" ? "branch_manager" :
    rawRole === "employee" || rawRole === "Empleado" || rawRole === "Colaborador" ? "employee" : current.role;
  const displayLabel = normalizedRole === "branch_manager" ? "Gerente" : "Colaborador";

  const updated = {
    ...current,
    full_name: payload.full_name ?? payload.name ?? current.full_name,
    name: payload.name ?? payload.full_name ?? current.name,
    last_name: payload.last_name ?? current.last_name ?? "",
    email: payload.email ?? current.email ?? "",
    phone: payload.phone ?? current.phone ?? "",
    branch_id: payload.branch_id !== undefined ? normId(payload.branch_id) : current.branch_id,
    is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : current.is_active,
    role: normalizedRole,
    display_roles: [displayLabel],
    roles: [displayLabel],
  };

  await setDoc(doc(db, "users", docMatch.id), updated, { merge: true });
  return updated;
}

export async function changeOwnOrEmployeePassword(payload = {}) {
  const pwd = payload.new_password ?? payload.password;
  if (!pwd || String(pwd).length < 6) {
    throw new Error("La contraseña debe tener mínimo 6 caracteres.");
  }
  if (auth?.currentUser) {
    await updatePassword(auth.currentUser, pwd);
  }
  return { message: "Contraseña actualizada." };
}

/**
 * Resets a Business Admin's or Employee's password without signing out the active admin,
 * by provisioning a fresh versioned credential in Firebase Auth and updating the user's
 * Firestore profile & username alias pointer.
 */
export async function adminResetUserPassword(targetUserId, payload = {}) {
  assertFirebase();
  const pwd = String(payload.new_password ?? payload.password ?? "");
  if (pwd.length < 6) {
    throw new Error("La contraseña debe tener mínimo 6 caracteres.");
  }

  const claims = getSessionClaims();
  const snap = await getDocs(collection(db, "users"));
  let targetDoc = null;

  if (targetUserId && targetUserId !== "undefined" && targetUserId !== "null") {
    targetDoc = snap.docs.find((d) => Number(d.data().id) === Number(targetUserId));
  }
  if (!targetDoc && payload.business_id) {
    targetDoc = snap.docs.find(
      (d) =>
        Number(d.data().business_id) === Number(payload.business_id) &&
        d.data().role === "business_admin"
    );
  }
  if (!targetDoc) {
    throw new Error("No se encontró la cuenta del usuario a actualizar.");
  }

  const oldUid = targetDoc.id;
  const userData = targetDoc.data();

  // If user is changing their own password and currently authenticated on primary auth
  if (auth?.currentUser && auth.currentUser.uid === oldUid) {
    try {
      await updatePassword(auth.currentUser, pwd);
      return { message: "Contraseña actualizada." };
    } catch {
      // Fall through to secondary credential rotation if requires-recent-login
    }
  }

  const cleanUser = String(userData.username || `user${userData.id}`).trim();
  const safeBase = cleanUser.toLowerCase().replace(/[^a-z0-9._-]/g, "_");
  const rotatedAuthEmail = `${safeBase}_r${Date.now()}@zentro-cleaner.app`;

  const secAuth = getSecondaryAuth();
  const cred = await createUserWithEmailAndPassword(secAuth, rotatedAuthEmail, pwd);
  await signOut(secAuth);

  const newUid = cred.user.uid;
  const nextProfile = {
    ...userData,
    uid: newUid,
    auth_email: rotatedAuthEmail,
    updated_at: nowIso(),
  };

  await setDoc(doc(db, "users", newUid), nextProfile);
  await setDoc(
    doc(db, "usernames", cleanUser.toLowerCase()),
    {
      uid: newUid,
      email: rotatedAuthEmail,
      user_id: userData.id,
    },
    { merge: true }
  );

  // Also update bare alias if username had '@Branch'
  if (cleanUser.includes("@")) {
    const bare = cleanUser.split("@")[0].trim().toLowerCase();
    const bareSnap = await getDoc(doc(db, "usernames", bare));
    if (bareSnap.exists() && Number(bareSnap.data().user_id) === Number(userData.id)) {
      await setDoc(
        doc(db, "usernames", bare),
        { uid: newUid, email: rotatedAuthEmail, user_id: userData.id },
        { merge: true }
      );
    }
  }

  if (oldUid !== newUid && (!claims?.uid || oldUid !== claims.uid)) {
    await deleteDoc(doc(db, "users", oldUid)).catch(() => {});
  }

  return { message: `Contraseña actualizada para '${cleanUser}'.`, username: cleanUser };
}

export async function deleteEmployee(employeeId) {
  const snap = await getDocs(collection(db, "users"));
  const docMatch = snap.docs.find((d) => Number(d.data().id) === Number(employeeId));
  if (!docMatch) return { ok: true };
  const data = docMatch.data();
  if (data.username) {
    await removeDoc("usernames", String(data.username).toLowerCase());
  }
  await setDoc(doc(db, "users", docMatch.id), { ...data, is_active: false }, { merge: true });
  return { ok: true };
}
