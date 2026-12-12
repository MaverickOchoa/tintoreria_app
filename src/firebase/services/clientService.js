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

const SYSTEM_BASE_TYPES = ["Nuevo", "Frecuente"];
const clientTypesInitLocks = new Map();

export async function ensureBaseClientTypes(businessId = null) {
  const claims = getSessionClaims();
  const bId = normId(businessId ?? claims.business_id);
  if (!bId) return [];

  if (clientTypesInitLocks.has(bId)) {
    return clientTypesInitLocks.get(bId);
  }

  const work = (async () => {
    let allForBiz = (await getAllDocs("client_types")).filter(
      (t) => Number(t.business_id) === Number(bId)
    );

    // Ensure "Nuevo" and "Frecuente" exist for this business
    for (const baseName of SYSTEM_BASE_TYPES) {
      const exists = allForBiz.find(
        (t) => String(t.name || "").trim().toLowerCase() === baseName.toLowerCase()
      );
      if (!exists) {
        const id = await nextId("client_types");
        const created = await putDoc("client_types", id, {
          id,
          name: baseName,
          business_id: bId,
          is_system: true,
        });
        allForBiz.push(created);
      } else if (!exists.is_system || exists.name !== baseName) {
        const fixed = await putDoc("client_types", exists.id, {
          ...exists,
          name: baseName,
          is_system: true,
        });
        allForBiz = allForBiz.map((x) => (x.id === fixed.id ? fixed : x));
      }
    }

    // Deduplicate case-insensitively just in case
    allForBiz.sort((a, b) => a.id - b.id);
    const seen = new Set();
    const clean = [];
    for (const t of allForBiz) {
      const key = String(t.name || "").trim().toLowerCase();
      if (seen.has(key)) {
        await removeDoc("client_types", t.id);
      } else {
        seen.add(key);
        clean.push(t);
      }
    }

    const orderRank = { nuevo: 1, frecuente: 2 };
    return clean.sort((a, b) => {
      const ra = orderRank[String(a.name || "").toLowerCase()] || 99;
      const rb = orderRank[String(b.name || "").toLowerCase()] || 99;
      if (ra !== rb) return ra - rb;
      return String(a.name || "").localeCompare(String(b.name || ""), "es", { sensitivity: "base" });
    });
  })().finally(() => {
    clientTypesInitLocks.delete(bId);
  });

  clientTypesInitLocks.set(bId, work);
  return work;
}

// --- Client Types ---
export async function listClientTypes(businessId = null) {
  const claims = getSessionClaims();
  const bId = normId(businessId ?? claims.business_id);
  if (bId) {
    return ensureBaseClientTypes(bId);
  }
  const all = await getAllDocs("client_types");
  return all.sort((a, b) => a.id - b.id);
}

export async function createClientType(payload) {
  const claims = getSessionClaims();
  const bId = normId(payload.business_id ?? claims.business_id);
  const cleanName = String(payload.name || "").trim();
  if (!cleanName) throw new Error("El nombre del tipo de cliente es obligatorio.");

  const existing = await ensureBaseClientTypes(bId);
  if (existing.some((t) => String(t.name || "").trim().toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`El tipo '${cleanName}' ya existe.`);
  }

  const id = await nextId("client_types");
  return putDoc("client_types", id, {
    id,
    name: cleanName,
    business_id: bId,
    is_system: false,
  });
}

export async function deleteClientType(typeId) {
  const existing = await getById("client_types", normId(typeId));
  if (existing) {
    const lower = String(existing.name || "").trim().toLowerCase();
    if (existing.is_system || lower === "nuevo" || lower === "frecuente") {
      throw new Error("Los tipos base 'Nuevo' y 'Frecuente' son automáticos del sistema y no se pueden eliminar.");
    }
  }
  await removeDoc("client_types", normId(typeId));
  return { ok: true };
}

// --- Clients CRUD ---
function formatClient(c, typesMap = {}) {
  const ctName = c.client_type_id
    ? typesMap[c.client_type_id]?.name || c.client_type_name || "Nuevo"
    : c.client_type_name || "Nuevo";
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
    client_type: ctName,
    visits_count: Number(c.visits_count || 0),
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
  if (bId) {
    await ensureBaseClientTypes(bId);
  }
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
  const c = await getById("clients", normId(clientId));
  if (!c) throw new Error("Cliente no encontrado");
  if (c.business_id) {
    await ensureBaseClientTypes(c.business_id);
  }
  const types = await getAllDocs("client_types");
  const typesMap = Object.fromEntries(types.map((t) => [t.id, t]));
  return formatClient(c, typesMap);
}

export async function createClient(payload) {
  const claims = getSessionClaims();
  const fullName = String(payload.full_name || payload.first_name || "").trim();
  const phone = String(payload.phone || "").trim();
  if (!fullName || !phone) {
    throw new Error("Nombre y teléfono del cliente son obligatorios.");
  }

  let bizId = normId(payload.business_id ?? claims.business_id);
  const brId = normId(payload.branch_id ?? claims.branch_id);
  if (!bizId && brId) {
    const br = await getById("branches", brId);
    bizId = br?.business_id ?? null;
  }

  const existing = await listClients({ businessId: bizId });
  if (existing.some((c) => String(c.phone).trim() === phone)) {
    throw new Error("Ya existe un cliente registrado con ese teléfono.");
  }

  // Every brand-new client automatically receives the "Nuevo" client type
  const bizTypes = bizId ? await ensureBaseClientTypes(bizId) : [];
  const nuevoType = bizTypes.find((t) => String(t.name || "").toLowerCase() === "nuevo");

  // Generate clean unique username (first name + counter if needed, just like previous platform)
  const baseUser =
    fullName
      .split(/\s+/)[0]
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "") || "cliente";
  const allExistingClients = await getAllDocs("clients");
  const usedUsernames = new Set(
    allExistingClients.map((c) => String(c.username || "").trim().toLowerCase())
  );
  let autoUsername = payload.username ? String(payload.username).trim().toLowerCase() : baseUser;
  let uCounter = 1;
  while (usedUsernames.has(autoUsername)) {
    autoUsername = `${baseUser}${uCounter}`;
    uCounter++;
  }
  const autoPassword = payload.password || phone || "1234567890";

  const id = await nextId("clients");

  const saved = await putDoc("clients", id, {
    id,
    full_name: fullName,
    last_name: payload.last_name ? String(payload.last_name).trim() : "",
    phone,
    email: payload.email || "",
    notes: payload.notes || "",
    street_and_number: payload.street_and_number || payload.street_number || "",
    neighborhood: payload.neighborhood || "",
    zip_code: payload.zip_code || "",
    date_of_birth_day: payload.date_of_birth_day ? Number(payload.date_of_birth_day) : null,
    date_of_birth_month: payload.date_of_birth_month ? Number(payload.date_of_birth_month) : null,
    branch_id: brId,
    business_id: bizId,
    client_type_id: nuevoType ? nuevoType.id : null,
    client_type_name: "Nuevo",
    visits_count: 0,
    username: autoUsername,
    portal_password: autoPassword,
    points_balance: Number(payload.points_balance || 0),
    whatsapp_consent: Boolean(payload.whatsapp_consent),
    email_consent: Boolean(payload.email_consent),
    created_at: nowIso(),
  });

  // Save welcome message in Client Portal inbox + dispatch SendGrid welcome email if email exists
  const biz = bizId ? await getById("businesses", bizId) : null;
  const bizName = biz?.name || "Zentro Cleaner";
  await sendClientMessage(
    id,
    `¡Bienvenido a ${bizName}!`,
    `Hola ${fullName}, hemos creado tu cuenta. Tu usuario es '${autoUsername}' (o tu teléfono) y tu contraseña temporal es: ${autoPassword}`
  ).catch(() => {});

  let emailResult = null;
  if (saved.email) {
    emailResult = await dispatchTriggerEmailIfEnabled("client_welcome", bizId, saved, {
      contrasena: autoPassword,
    }).catch((err) => ({ sent: false, reason: err?.message || "Error al enviar correo" }));
  }

  const typesMap = Object.fromEntries(bizTypes.map((t) => [t.id, t]));
  const formatted = formatClient(saved, typesMap);
  return { ...formatted, client: formatted, email_dispatch: emailResult };
}

export async function dispatchTriggerEmailIfEnabled(
  triggerType,
  businessId,
  clientDoc,
  extraVars = {},
  options = {}
) {
  if (!clientDoc?.email) return { sent: false, reason: "El cliente no tiene correo registrado." };
  const bId = normId(businessId ?? clientDoc.business_id);
  const [configs, templates, biz] = await Promise.all([
    getAllDocs("trigger_channel_config"),
    getAllDocs("email_templates"),
    bId ? getById("businesses", bId) : Promise.resolve(null),
  ]);

  const cfgRow = configs.find(
    (c) => Number(c.business_id) === Number(bId) && c.trigger_type === triggerType
  );
  // For client_welcome, default to 'email' unless the business explicitly chose 'none' or 'whatsapp'.
  // For other triggers (or unless options.force is true), require channel === 'email'.
  if (!options.force) {
    const effectiveChannel = cfgRow?.channel ?? (triggerType === "client_welcome" ? "email" : "none");
    if (effectiveChannel !== "email") {
      return { sent: false, reason: `Canal '${effectiveChannel}' configurado para ${triggerType}.` };
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const portalUrl = bId ? `${origin}/#/client-portal?c=${bId}` : `${origin}/#/client-portal`;
  const fullName = `${clientDoc.full_name || ""} ${clientDoc.last_name || ""}`.trim();
  const username = clientDoc.username || clientDoc.phone || "";
  const password = extraVars.contrasena || clientDoc.portal_password || clientDoc.phone || "";
  const folio = extraVars.folio || "";

  const tpl = templates.find(
    (t) => Number(t.business_id) === Number(bId) && t.trigger_type === triggerType
  );

  const replaceVars = (txt) =>
    String(txt || "")
      .replace(/\{nombre\}/gi, fullName)
      .replace(/\{portal\}/gi, portalUrl)
      .replace(/\{usuario\}/gi, username)
      .replace(/\{contrasena\}/gi, password)
      .replace(/\{folio\}/gi, folio);

  const defaultSubjects = {
    client_welcome: `Bienvenido/a a ${biz?.name || "nuestra tintorería"} — Tus accesos`,
    client_recurring: `¡Gracias por ser cliente frecuente en ${biz?.name || "nuestra tintorería"}!`,
    order_ready: `Tu orden ${folio ? `#${folio} ` : ""}está lista para recoger`,
  };
  const defaultBodies = {
    client_welcome: "",
    client_recurring: `Hola ${fullName},\n\n¡Ya eres cliente Frecuente en ${biz?.name || "nuestra tintorería"}! Gracias por tu confianza.\n\nConsulta tus puntos y notas en tu portal:\n${portalUrl}`,
    order_ready: `Hola ${fullName},\n\nTu orden ${folio ? `#${folio} ` : ""}ya está lista para pasar a recogerla en sucursal.\n\n¡Te esperamos!`,
  };

  const customSubject = tpl?.subject ? replaceVars(tpl.subject) : defaultSubjects[triggerType];
  const customBody = tpl?.message_body ? replaceVars(tpl.message_body) : defaultBodies[triggerType];

  const res = await fetch("/api/send-welcome-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: clientDoc.email,
      full_name: fullName,
      username,
      password,
      business_name: biz?.name || "Zentro Cleaner",
      business_email: biz?.email || "",
      primary_color: biz?.portal_primary_color || "#0F172A",
      logo_url: biz?.portal_logo_url || "",
      portal_url: portalUrl,
      custom_subject: customSubject,
      custom_body: customBody,
    }),
  });
  const data = await res.json().catch(() => ({ sent: false, message: "Respuesta inválida" }));
  return data;
}

export async function resendClientWelcomeEmail(clientId) {
  const client = await getById("clients", normId(clientId));
  if (!client) throw new Error("Cliente no encontrado.");
  if (!client.email) throw new Error("Este cliente no tiene correo electrónico registrado.");

  let bizId = client.business_id;
  if (!bizId && client.branch_id) {
    const br = await getById("branches", client.branch_id);
    bizId = br?.business_id ?? null;
  }

  const result = await dispatchTriggerEmailIfEnabled(
    "client_welcome",
    bizId,
    client,
    { contrasena: client.portal_password || client.phone || "" },
    { force: true }
  );

  if (!result?.sent) {
    throw new Error(
      result?.reason ||
        result?.message ||
        "No se pudo enviar el correo. Verifica tu SENDGRID_API_KEY en .env."
    );
  }
  return result;
}

export async function updateClient(clientId, payload) {
  const existing = await getById("clients", normId(clientId));
  if (!existing) throw new Error("Cliente no encontrado");

  const nextFullName =
    payload.full_name !== undefined
      ? String(payload.full_name).trim()
      : payload.first_name !== undefined
      ? String(payload.first_name).trim()
      : existing.full_name;

  const nextStreet =
    payload.street_and_number !== undefined
      ? payload.street_and_number
      : payload.street_number !== undefined
      ? payload.street_number
      : existing.street_and_number;

  const nextTypeId =
    payload.client_type_id !== undefined ? normId(payload.client_type_id) : existing.client_type_id;

  let nextTypeName = existing.client_type_name || "Nuevo";
  if (nextTypeId) {
    const tDoc = await getById("client_types", nextTypeId);
    if (tDoc?.name) nextTypeName = tDoc.name;
  }

  await putDoc("clients", existing.id, {
    ...existing,
    ...payload,
    id: existing.id,
    full_name: nextFullName,
    street_and_number: nextStreet,
    client_type_id: nextTypeId,
    client_type_name: nextTypeName,
    ...(payload.password ? { portal_password: payload.password } : {}),
  });

  const formatted = await getClient(existing.id);
  return { ...formatted, client: formatted };
}

/**
 * Called whenever a new order (visit) is created for a client.
 * Upon reaching the 3rd non-cancelled visit, if the client is still "Nuevo" (or has no type),
 * automatically upgrades the client to "Frecuente".
 * If the business already changed the client to a custom backoffice type (e.g. VIP),
 * preserves the custom type untouched.
 */
export async function evaluateClientVisitUpgrade(clientId, businessId = null) {
  const cId = normId(clientId);
  const client = await getById("clients", cId);
  if (!client) return null;

  const bizId = normId(businessId ?? client.business_id);
  const [bizTypes, allOrders] = await Promise.all([
    bizId ? ensureBaseClientTypes(bizId) : Promise.resolve([]),
    getAllDocs("orders"),
  ]);

  const validVisits = allOrders.filter(
    (o) =>
      Number(o.client_id) === Number(cId) &&
      !["Cancelado", "Cancelada"].includes(String(o.status || ""))
  ).length;

  const typesMap = Object.fromEntries(bizTypes.map((t) => [t.id, t]));
  const currentTypeObj = client.client_type_id ? typesMap[client.client_type_id] : null;
  const currentTypeName = String(
    currentTypeObj?.name || client.client_type_name || "Nuevo"
  ).trim();

  const isStillNuevo = !client.client_type_id || currentTypeName.toLowerCase() === "nuevo";
  const frecuenteType = bizTypes.find((t) => String(t.name || "").toLowerCase() === "frecuente");

  const updates = { visits_count: validVisits };

  if (validVisits >= 3 && isStillNuevo && frecuenteType) {
    updates.client_type_id = frecuenteType.id;
    updates.client_type_name = "Frecuente";
    const biz = bizId ? await getById("businesses", bizId) : null;
    await sendClientMessage(
      client.id,
      "¡Gracias por tu preferencia!",
      `Hola ${client.full_name}, ya eres cliente Frecuente en ${biz?.name || "nuestra tintorería"}.`
    ).catch(() => {});
    dispatchTriggerEmailIfEnabled("client_recurring", bizId, client).catch(() => {});
  } else if (!client.client_type_id) {
    const nuevoType = bizTypes.find((t) => String(t.name || "").toLowerCase() === "nuevo");
    if (nuevoType) {
      updates.client_type_id = nuevoType.id;
      updates.client_type_name = "Nuevo";
    }
  }

  return putDoc("clients", client.id, { ...client, ...updates });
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
  const nowMs = Date.now();
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const mine = all.filter((o) => Number(o.client_id) === Number(sess.client_id));
  const orders = [];
  for (const o of mine) {
    if (o.status === "Creada" && o.order_date) {
      const createdMs = new Date(o.order_date).getTime();
      if (!Number.isNaN(createdMs) && nowMs - createdMs >= ONE_HOUR_MS) {
        const updated = await putDoc("orders", o.id, { ...o, status: "En proceso" });
        orders.push(updated);
        continue;
      }
    }
    orders.push(o);
  }
  orders.sort((a, b) => String(b.order_date || "").localeCompare(String(a.order_date || "")));
  return { orders };
}

export async function getClientPortalDiscounts() {
  const sess = getClientSession();
  if (!sess?.client_id) return { discounts: [], promotions: [] };
  const client = await getById("clients", sess.client_id);
  const bizId = sess.business_id || client?.business_id;
  const [discounts, allPromos] = await Promise.all([
    listClientDiscounts(sess.client_id),
    getAllDocs("promotions"),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const promotions = allPromos.filter((p) => {
    if (bizId && Number(p.business_id) !== Number(bizId)) return false;
    if (p.active === false) return false;
    if (p.ends_at && String(p.ends_at).slice(0, 10) < today) return false;
    return true;
  });
  return { discounts, promotions };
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
