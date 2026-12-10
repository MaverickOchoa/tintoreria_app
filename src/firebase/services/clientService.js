import {
  getAllDocs,
  getById,
  getClientSession,
  getSessionClaims,
  nextId,
  normId,
  nowIso,
  putDoc,
  removeDoc,
} from "../helpers";

// --- Client Types ---
export async function listClientTypes(businessId = null) {
  const claims = getSessionClaims();
  const bId = normId(businessId ?? claims.business_id);
  const all = await getAllDocs("client_types");
  return all
    .filter((t) => !bId || Number(t.business_id) === Number(bId))
    .sort((a, b) => a.id - b.id);
}

export async function createClientType(payload) {
  const claims = getSessionClaims();
  const id = await nextId("client_types");
  return putDoc("client_types", id, {
    id,
    name: String(payload.name || "").trim(),
    business_id: normId(payload.business_id ?? claims.business_id),
  });
}

export async function deleteClientType(typeId) {
  await removeDoc("client_types", normId(typeId));
  return { ok: true };
}

// --- Clients CRUD ---
function formatClient(c, typesMap = {}) {
  const ctName = c.client_type_id ? typesMap[c.client_type_id]?.name || c.client_type_name || null : null;
  return {
    id: c.id,
    full_name: c.full_name || "",
    last_name: c.last_name || "",
    phone: c.phone || "",
    email: c.email || "",
    notes: c.notes || "",
    street_and_number: c.street_and_number || "",
    neighborhood: c.neighborhood || "",
    zip_code: c.zip_code || "",
    date_of_birth_day: c.date_of_birth_day ?? null,
    date_of_birth_month: c.date_of_birth_month ?? null,
    branch_id: c.branch_id ?? null,
    business_id: c.business_id ?? null,
    client_type_id: c.client_type_id ?? null,
    client_type_name: ctName,
    username: c.username || null,
    points_balance: Number(c.points_balance || 0),
    whatsapp_consent: Boolean(c.whatsapp_consent),
    email_consent: Boolean(c.email_consent),
    has_portal_access: Boolean(c.username && c.portal_password),
  };
}

export async function listClients({ search = "", businessId = null } = {}) {
  const claims = getSessionClaims();
  const bId = normId(businessId ?? claims.business_id);
  const [clients, types, branches] = await Promise.all([
    getAllDocs("clients"),
    getAllDocs("client_types"),
    bId ? getAllDocs("branches") : Promise.resolve([]),
  ]);

  const typesMap = Object.fromEntries(types.map((t) => [t.id, t]));
  const branchIdsForBiz = new Set(
    branches.filter((br) => Number(br.business_id) === Number(bId)).map((br) => Number(br.id))
  );

  const q = String(search || "").trim().toLowerCase();
  return clients
    .filter((c) => {
      if (bId) {
        const matchesBiz =
          Number(c.business_id) === Number(bId) ||
          (c.branch_id && branchIdsForBiz.has(Number(c.branch_id)));
        if (!matchesBiz) return false;
      }
      if (!q) return true;
      const haystack = `${c.full_name || ""} ${c.last_name || ""} ${c.phone || ""} ${c.email || ""}`.toLowerCase();
      return haystack.includes(q);
    })
    .map((c) => formatClient(c, typesMap))
    .sort((a, b) => b.id - a.id);
}

export async function getClient(clientId) {
  const [c, types] = await Promise.all([
    getById("clients", normId(clientId)),
    getAllDocs("client_types"),
  ]);
  if (!c) throw new Error("Cliente no encontrado");
  const typesMap = Object.fromEntries(types.map((t) => [t.id, t]));
  return formatClient(c, typesMap);
}

export async function createClient(payload) {
  const claims = getSessionClaims();
  const phone = String(payload.phone || "").trim();
  if (!payload.full_name || !phone) {
    throw new Error("Nombre y teléfono del cliente son obligatorios.");
  }

  const existing = await listClients();
  if (existing.some((c) => String(c.phone).trim() === phone)) {
    throw new Error("Ya existe un cliente registrado con ese teléfono.");
  }

  const id = await nextId("clients");
  const autoUsername = payload.username || phone;
  const autoPassword = payload.password || phone.slice(-4) || "1234";

  const saved = await putDoc("clients", id, {
    id,
    full_name: String(payload.full_name).trim(),
    last_name: payload.last_name ? String(payload.last_name).trim() : "",
    phone,
    email: payload.email || "",
    notes: payload.notes || "",
    street_and_number: payload.street_and_number || "",
    neighborhood: payload.neighborhood || "",
    zip_code: payload.zip_code || "",
    date_of_birth_day: payload.date_of_birth_day ? Number(payload.date_of_birth_day) : null,
    date_of_birth_month: payload.date_of_birth_month ? Number(payload.date_of_birth_month) : null,
    branch_id: normId(payload.branch_id ?? claims.branch_id),
    business_id: normId(payload.business_id ?? claims.business_id),
    client_type_id: normId(payload.client_type_id),
    username: autoUsername,
    portal_password: autoPassword,
    points_balance: Number(payload.points_balance || 0),
    whatsapp_consent: Boolean(payload.whatsapp_consent),
    email_consent: Boolean(payload.email_consent),
    created_at: nowIso(),
  });

  return formatClient(saved);
}

export async function updateClient(clientId, payload) {
  const existing = await getById("clients", normId(clientId));
  if (!existing) throw new Error("Cliente no encontrado");

  const updated = await putDoc("clients", existing.id, {
    ...existing,
    ...payload,
    id: existing.id,
    ...(payload.password ? { portal_password: payload.password } : {}),
  });
  return getClient(updated.id);
}

export async function deleteClient(clientId) {
  await removeDoc("clients", normId(clientId));
  return { ok: true };
}

// --- Client Discounts ---
export async function listClientDiscounts(clientId) {
  const cId = normId(clientId);
  return (await getAllDocs("client_discounts"))
    .filter((d) => Number(d.client_id) === Number(cId))
    .sort((a, b) => b.id - a.id);
}

export async function addClientDiscount(clientId, payload) {
  const id = await nextId("client_discounts");
  return putDoc("client_discounts", id, {
    id,
    client_id: normId(clientId),
    discount_pct: Number(payload.discount_pct || 0),
    reason: payload.reason || "",
    created_at: nowIso(),
  });
}

export async function deleteClientDiscount(clientId, discountId) {
  await removeDoc("client_discounts", normId(discountId));
  return { ok: true };
}

// --- Client Portal ---
export async function loginClientPortal({ username, password }) {
  const u = String(username || "").trim().toLowerCase();
  const p = String(password || "").trim();
  const all = await getAllDocs("clients");

  const match = all.find(
    (c) =>
      (String(c.username || "").toLowerCase() === u || String(c.phone || "").toLowerCase() === u) &&
      String(c.portal_password || "") === p
  );

  if (!match) {
    throw new Error("Usuario o contraseña incorrectos.");
  }

  let bizId = match.business_id;
  if (!bizId && match.branch_id) {
    const br = await getById("branches", match.branch_id);
    bizId = br?.business_id ?? null;
  }

  return {
    access_token: `client-token-${match.id}-${Date.now()}`,
    client_id: match.id,
    business_id: bizId,
    full_name: `${match.full_name || ""} ${match.last_name || ""}`.trim(),
  };
}

export async function getClientPortalMe() {
  const sess = getClientSession();
  if (!sess?.client_id) throw new Error("Sesión de cliente no activa");
  return getClient(sess.client_id);
}

export async function getClientPortalOrders() {
  const sess = getClientSession();
  if (!sess?.client_id) throw new Error("Sesión de cliente no activa");
  const all = await getAllDocs("orders");
  return all
    .filter((o) => Number(o.client_id) === Number(sess.client_id))
    .sort((a, b) => String(b.order_date || "").localeCompare(String(a.order_date || "")));
}

export async function getClientPortalDiscounts() {
  const sess = getClientSession();
  if (!sess?.client_id) return [];
  return listClientDiscounts(sess.client_id);
}

export async function getClientPortalMessages() {
  const sess = getClientSession();
  if (!sess?.client_id) return [];
  const all = await getAllDocs("client_messages");
  return all
    .filter((m) => Number(m.client_id) === Number(sess.client_id))
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
}

export async function markClientMessageRead(msgId) {
  const existing = await getById("client_messages", normId(msgId));
  if (!existing) return { ok: true };
  return putDoc("client_messages", existing.id, { ...existing, is_read: true });
}

export async function changeClientPortalPassword({ current_password, new_password }) {
  const sess = getClientSession();
  if (!sess?.client_id) throw new Error("Sesión inválida");
  const c = await getById("clients", sess.client_id);
  if (!c) throw new Error("Cliente no encontrado");
  if (current_password && String(c.portal_password || "") !== String(current_password)) {
    throw new Error("La contraseña actual no coincide.");
  }
  await putDoc("clients", c.id, { ...c, portal_password: String(new_password) });
  return { message: "Contraseña actualizada." };
}

export async function sendClientMessage(clientId, title, body) {
  const id = await nextId("client_messages");
  return putDoc("client_messages", id, {
    id,
    client_id: normId(clientId),
    title,
    body,
    is_read: false,
    created_at: nowIso(),
  });
}
