import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  runTransaction,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./config";

export function assertFirebase() {
  if (!isFirebaseConfigured() || !db) {
    throw new Error(
      "Falta configurar las credenciales VITE_FIREBASE_* en el archivo .env"
    );
  }
}

export function toInternalEmail(usernameOrEmail, domain = "zentro-cleaner.app") {
  const clean = String(usernameOrEmail || "").trim().toLowerCase();
  if (!clean) throw new Error("Nombre de usuario requerido");
  // Only keep as-is if it is a valid standard email with a real domain TLD
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return clean;
  // Otherwise convert usernames (including 'juan@Matriz') into a valid Firebase Auth email alias
  const safeLocal = clean.replace(/[^a-z0-9._-]/g, "_");
  return `${safeLocal}@${domain}`;
}

export function normId(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isNaN(n) ? val : n;
}

export function nowIso() {
  return new Date().toISOString();
}

/**
 * Generates an atomic sequential integer ID (1, 2, 3...) per collection,
 * keeping 100% compatibility with existing integer-based UI components.
 */
export async function nextId(counterName) {
  assertFirebase();
  const counterRef = doc(db, "counters", counterName);
  const nextVal = await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists() ? Number(snap.data().seq || 0) : 0;
    const updated = current + 1;
    tx.set(counterRef, { seq: updated }, { merge: true });
    return updated;
  });
  return nextVal;
}

export function getSessionClaims() {
  try {
    const raw = localStorage.getItem("user_claims");
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...parsed,
        business_id: normId(parsed.business_id ?? localStorage.getItem("business_id")),
        branch_id: normId(
          parsed.active_branch_id ??
            parsed.branch_id ??
            localStorage.getItem("branch_id")
        ),
      };
    }
  } catch {
    // ignore
  }
  return {
    role: localStorage.getItem("role") || null,
    business_id: normId(localStorage.getItem("business_id")),
    branch_id: normId(localStorage.getItem("branch_id")),
  };
}

export function getClientSession() {
  try {
    const raw = localStorage.getItem("client_info");
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...parsed,
        client_id: normId(parsed.client_id),
        business_id: normId(parsed.business_id),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function getAllDocs(colName, filters = []) {
  assertFirebase();
  const colRef = collection(db, colName);
  const q = filters.length ? query(colRef, ...filters) : colRef;
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ ...d.data() }));
}

export async function getById(colName, id) {
  assertFirebase();
  if (id === null || id === undefined) return null;
  const snap = await getDoc(doc(db, colName, String(id)));
  return snap.exists() ? { ...snap.data() } : null;
}

export async function putDoc(colName, id, data) {
  assertFirebase();
  const payload = { ...data, id: normId(id) };
  await setDoc(doc(db, colName, String(id)), payload, { merge: true });
  return payload;
}

export async function patchDoc(colName, id, partial) {
  assertFirebase();
  const ref = doc(db, colName, String(id));
  await updateDoc(ref, partial);
  const updated = await getDoc(ref);
  return updated.exists() ? updated.data() : null;
}

export async function removeDoc(colName, id) {
  assertFirebase();
  await deleteDoc(doc(db, colName, String(id)));
}

export { where };
