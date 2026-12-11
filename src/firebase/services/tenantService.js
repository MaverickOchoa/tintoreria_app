import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "../config";
import {
  getAllDocs,
  getById,
  getSessionClaims,
  nextId,
  normId,
  nowIso,
  putDoc,
  removeDoc,
} from "../helpers";
import { provisionStaffAccount } from "./authService";

function resolveBranchConfig(branch, biz) {
  const cv = (bVal, bizVal, def) =>
    bVal !== null && bVal !== undefined ? bVal : bizVal !== null && bizVal !== undefined ? bizVal : def;

  return {
    uses_iva: cv(branch?.uses_iva, biz?.uses_iva, true),
    payment_cash: cv(branch?.payment_cash, biz?.payment_cash, true),
    payment_card: cv(branch?.payment_card, biz?.payment_card, true),
    payment_points: cv(branch?.payment_points, biz?.payment_points, false),
    allow_deferred: cv(branch?.allow_deferred, biz?.allow_deferred, true),
    points_per_peso: cv(branch?.points_per_peso, biz?.points_per_peso, 1.0),
    peso_per_point: cv(branch?.peso_per_point, biz?.peso_per_point, 1.0),
    discount_enabled: cv(branch?.discount_enabled, biz?.discount_enabled, true),
    max_discount_pct: cv(branch?.max_discount_pct, biz?.max_discount_pct, 50.0),
    normal_days: cv(branch?.normal_days, biz?.normal_days, 3),
    urgent_days: cv(branch?.urgent_days, biz?.urgent_days, 1),
    extra_urgent_days: cv(branch?.extra_urgent_days, biz?.extra_urgent_days, 0),
    urgent_pct: cv(branch?.urgent_pct, biz?.urgent_pct, 20.0),
    extra_urgent_pct: cv(branch?.extra_urgent_pct, biz?.extra_urgent_pct, 50.0),
    require_scan: branch?.require_scan !== null && branch?.require_scan !== undefined
      ? branch.require_scan
      : biz?.require_scan !== null && biz?.require_scan !== undefined
      ? biz.require_scan
      : true,
    carousel_format_hint: cv(branch?.carousel_format_hint, biz?.carousel_format_hint, ""),
    cost_per_point: branch?.cost_per_point ?? null,
  };
}

export async function createDefaultRegisterForBranch(businessId, branchId, name = "Caja Principal") {
  const regId = await nextId("cash_registers");
  return putDoc("cash_registers", regId, {
    id: regId,
    business_id: normId(businessId),
    branch_id: normId(branchId),
    name,
    is_active: true,
    created_at: nowIso(),
  });
}

export async function createDefaultHoursForBusiness(businessId) {
  for (let day = 0; day <= 6; day++) {
    const hId = await nextId("business_hours");
    await putDoc("business_hours", hId, {
      id: hId,
      business_id: normId(businessId),
      day_of_week: day,
      is_open: day !== 6, // Mon-Sat open, Sunday closed by default (0=Mon..6=Sun)
      open_time: "08:00",
      close_time: day === 5 ? "15:00" : "19:00",
    });
  }
}

export async function registerBusiness(payload) {
  const name = String(payload.business_name || payload.name || "").trim();
  const address = String(payload.business_address || payload.address || "Matriz").trim();
  const branchName = String(payload.branch_name || "Matriz").trim();
  const adminUsername = String(payload.admin_username || "").trim();
  const adminPassword = payload.admin_password;

  if (!name) throw new Error("El nombre de la tintorería es obligatorio.");

  const bizId = await nextId("businesses");
  const business = await putDoc("businesses", bizId, {
    id: bizId,
    name,
    address,
    phone: payload.phone || "",
    email: payload.email || "",
    country: payload.country || "México",
    vertical_type: "laundry",
    uses_iva: true,
    rfc: "",
    curp: "",
    sime: "",
    street: "",
    ext_num: "",
    int_num: "",
    colonia: "",
    zip_code: "",
    alcaldia: "",
    city: "",
    regimen_fiscal: "",
    carousel_format_hint: "C1-P01",
    portal_primary_color: "#0096c7",
    portal_bg_color: "#f5f5f5",
    portal_slogan: "Cuidado experto para tus prendas",
    portal_logo_url: "",
    payment_cash: true,
    payment_card: true,
    payment_points: false,
    allow_deferred: true,
    points_per_peso: 1.0,
    peso_per_point: 1.0,
    discount_enabled: true,
    max_discount_pct: 50.0,
    is_active: true,
    require_scan: false,
    normal_days: 3,
    urgent_days: 1,
    extra_urgent_days: 0,
    urgent_pct: 20.0,
    extra_urgent_pct: 50.0,
    created_at: nowIso(),
  });

  const branchId = await nextId("branches");
  const folioPrefix = name
    .replace(/[^A-Za-z]/g, "")
    .slice(0, 3)
    .toUpperCase() || "TIN";

  const branch = await putDoc("branches", branchId, {
    id: branchId,
    business_id: bizId,
    name: branchName,
    address,
    folio_prefix: folioPrefix,
    folio_counter: 0,
    is_active: true,
    uses_iva: null,
    payment_cash: null,
    payment_card: null,
    payment_points: null,
    allow_deferred: null,
    points_per_peso: null,
    peso_per_point: null,
    discount_enabled: null,
    max_discount_pct: null,
    normal_days: null,
    urgent_days: null,
    extra_urgent_days: null,
    urgent_pct: null,
    extra_urgent_pct: null,
    require_scan: false,
    carousel_format_hint: null,
    cost_per_point: null,
    created_at: nowIso(),
  });

  await createDefaultRegisterForBranch(bizId, branchId, "Caja Principal");
  await createDefaultHoursForBusiness(bizId);

  let adminUser = null;
  if (adminUsername && adminPassword) {
    adminUser = await provisionStaffAccount({
      username: adminUsername,
      password: adminPassword,
      full_name: `Admin ${name}`,
      role: "business_admin",
      business_id: bizId,
      branch_id: branchId,
    });
  }

  return { business: { ...business, branches: [branch] }, branch, admin: adminUser };
}

export async function listBusinesses() {
  const [businesses, branches] = await Promise.all([
    getAllDocs("businesses"),
    getAllDocs("branches"),
  ]);
  return businesses
    .sort((a, b) => a.id - b.id)
    .map((b) => ({
      ...b,
      branches: branches
        .filter((br) => Number(br.business_id) === Number(b.id))
        .sort((x, y) => x.id - y.id),
    }));
}

export async function getBusiness(businessId) {
  const biz = await getById("businesses", normId(businessId));
  if (!biz) throw new Error("Negocio no encontrado");
  const branches = (await getAllDocs("branches")).filter(
    (br) => Number(br.business_id) === Number(biz.id)
  );
  return { ...biz, branches };
}

export async function getBusinessPublic(businessId) {
  const biz = await getById("businesses", normId(businessId));
  if (!biz) throw new Error("Negocio no encontrado");
  return {
    id: biz.id,
    name: biz.name,
    portal_primary_color: biz.portal_primary_color || "#0096c7",
    portal_bg_color: biz.portal_bg_color || "#f5f5f5",
    portal_slogan: biz.portal_slogan || "",
    portal_logo_url: biz.portal_logo_url || "",
  };
}

export async function updateBusiness(businessId, payload) {
  const existing = await getById("businesses", normId(businessId));
  if (!existing) throw new Error("Negocio no encontrado");
  return putDoc("businesses", existing.id, { ...existing, ...payload, id: existing.id });
}

export async function toggleBusiness(businessId) {
  const existing = await getById("businesses", normId(businessId));
  if (!existing) throw new Error("Negocio no encontrado");
  return putDoc("businesses", existing.id, { ...existing, is_active: !existing.is_active });
}

export async function deleteBusiness(businessId) {
  const bId = normId(businessId);
  const branches = (await getAllDocs("branches")).filter((b) => Number(b.business_id) === Number(bId));
  for (const br of branches) {
    await removeDoc("branches", br.id);
  }
  await removeDoc("businesses", bId);
  return { ok: true };
}

export async function uploadBusinessLogo(businessId, fileOrFormData) {
  const bId = normId(businessId);
  let file = fileOrFormData;
  if (typeof FormData !== "undefined" && fileOrFormData instanceof FormData) {
    file = fileOrFormData.get("file") || fileOrFormData.get("logo");
  }
  if (!file) throw new Error("Archivo de logo requerido");

  let logoUrl = "";
  try {
    if (storage) {
      const storageRef = ref(storage, `logos/business_${bId}_${Date.now()}`);
      await uploadBytes(storageRef, file);
      logoUrl = await getDownloadURL(storageRef);
    }
  } catch {
    // Fallback to compact Base64 Data URL if Firebase Storage bucket isn't initialized yet
  }

  if (!logoUrl) {
    logoUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  await updateBusiness(bId, { portal_logo_url: logoUrl });
  return { portal_logo_url: logoUrl, logo_url: logoUrl };
}

// --- Business Hours & Holidays ---
export async function getBusinessHours(businessId) {
  const bId = normId(businessId);
  let hours = (await getAllDocs("business_hours")).filter(
    (h) => Number(h.business_id) === Number(bId)
  );
  if (!hours.length) {
    await createDefaultHoursForBusiness(bId);
    hours = (await getAllDocs("business_hours")).filter(
      (h) => Number(h.business_id) === Number(bId)
    );
  }
  return hours.sort((a, b) => a.day_of_week - b.day_of_week);
}

export async function saveBusinessHours(businessId, payload) {
  const bId = normId(businessId);
  const list = Array.isArray(payload) ? payload : payload.hours || [];
  const existing = await getBusinessHours(bId);
  for (const item of list) {
    const match = existing.find((e) => Number(e.day_of_week) === Number(item.day_of_week));
    const id = match ? match.id : await nextId("business_hours");
    await putDoc("business_hours", id, {
      id,
      business_id: bId,
      day_of_week: Number(item.day_of_week),
      is_open: Boolean(item.is_open),
      open_time: item.open_time || "08:00",
      close_time: item.close_time || "19:00",
    });
  }
  return getBusinessHours(bId);
}

export async function listHolidays(businessId) {
  const bId = normId(businessId);
  return (await getAllDocs("business_holidays"))
    .filter((h) => Number(h.business_id) === Number(bId))
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

export async function addHoliday(businessId, payload) {
  const id = await nextId("business_holidays");
  return putDoc("business_holidays", id, {
    id,
    business_id: normId(businessId),
    date: payload.date,
    name: payload.name || payload.description || "Día festivo",
    description: payload.description || payload.name || "",
  });
}

export async function deleteHoliday(businessId, holidayId) {
  await removeDoc("business_holidays", normId(holidayId));
  return { ok: true };
}

// --- Branches ---
export async function listBranches(businessId = null) {
  const claims = getSessionClaims();
  const bId = normId(businessId ?? claims.business_id);
  const all = await getAllDocs("branches");
  const filtered = bId ? all.filter((b) => Number(b.business_id) === Number(bId)) : all;
  return filtered.sort((a, b) => a.id - b.id);
}

export async function getBranch(branchId) {
  const br = await getById("branches", normId(branchId));
  if (!br) throw new Error("Sucursal no encontrada");
  const biz = await getById("businesses", br.business_id);
  return { ...br, config: resolveBranchConfig(br, biz) };
}

export async function createBranch(businessIdOrPayload, maybePayload = null) {
  const claims = getSessionClaims();
  const payload = maybePayload || businessIdOrPayload || {};
  const bId = normId(
    typeof businessIdOrPayload === "object"
      ? payload.business_id ?? claims.business_id
      : businessIdOrPayload
  );
  if (!bId) throw new Error("business_id requerido");

  const id = await nextId("branches");
  const name = String(payload.name || "Nueva Sucursal").trim();
  const prefix =
    payload.folio_prefix ||
    name
      .replace(/[^A-Za-z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() ||
    "SUC";

  const branch = await putDoc("branches", id, {
    id,
    business_id: bId,
    name,
    address: payload.address || "",
    folio_prefix: prefix,
    folio_counter: Number(payload.folio_counter || 0),
    is_active: true,
    require_scan: false,
    created_at: nowIso(),
  });

  await createDefaultRegisterForBranch(bId, id, "Caja Principal");
  return { ...branch, branch };
}

export async function updateBranch(branchId, payload) {
  const existing = await getById("branches", normId(branchId));
  if (!existing) throw new Error("Sucursal no encontrada");
  return putDoc("branches", existing.id, { ...existing, ...payload, id: existing.id });
}

export async function toggleBranch(branchId) {
  const existing = await getById("branches", normId(branchId));
  if (!existing) throw new Error("Sucursal no encontrada");
  return putDoc("branches", existing.id, { ...existing, is_active: !existing.is_active });
}

export async function deleteBranch(branchId) {
  await removeDoc("branches", normId(branchId));
  return { ok: true };
}

export async function getBranchConfig(branchId) {
  const br = await getById("branches", normId(branchId));
  if (!br) throw new Error("Sucursal no encontrada");
  const biz = await getById("businesses", br.business_id);
  return { ...resolveBranchConfig(br, biz), folio_prefix: br.folio_prefix, folio_counter: br.folio_counter };
}

export async function updateBranchConfig(branchId, payload) {
  return updateBranch(branchId, payload);
}

export async function getBranchScanConfig(branchId) {
  const cfg = await getBranchConfig(branchId);
  return { require_scan: Boolean(cfg.require_scan), carousel_format_hint: cfg.carousel_format_hint || "" };
}

export async function updateBranchScanConfig(branchId, payload) {
  return updateBranch(branchId, {
    ...(payload.require_scan !== undefined ? { require_scan: Boolean(payload.require_scan) } : {}),
    ...(payload.carousel_format_hint !== undefined ? { carousel_format_hint: payload.carousel_format_hint } : {}),
  });
}

export async function getBranchFolio(branchId) {
  const br = await getById("branches", normId(branchId));
  if (!br) throw new Error("Sucursal no encontrada");
  return { folio_prefix: br.folio_prefix || "", folio_counter: Number(br.folio_counter || 0) };
}

export async function updateBranchFolio(branchId, payload) {
  return updateBranch(branchId, {
    ...(payload.folio_prefix !== undefined ? { folio_prefix: String(payload.folio_prefix).toUpperCase() } : {}),
    ...(payload.folio_counter !== undefined ? { folio_counter: Number(payload.folio_counter) } : {}),
  });
}

// --- Agencies ---
export async function listAgencies() {
  const [agencies, businesses] = await Promise.all([
    getAllDocs("agencies"),
    getAllDocs("businesses"),
  ]);
  return agencies.map((ag) => ({
    ...ag,
    businesses: businesses.filter((b) => (ag.business_ids || []).includes(b.id)),
  }));
}

export async function getAgency(agencyId) {
  const ag = await getById("agencies", normId(agencyId));
  if (!ag) throw new Error("Agencia no encontrada");
  return ag;
}

export async function createAgency(payload) {
  const id = await nextId("agencies");
  return putDoc("agencies", id, {
    id,
    name: payload.name,
    contact_name: payload.contact_name || "",
    email: payload.email || "",
    phone: payload.phone || "",
    notes: payload.notes || "",
    is_active: true,
    business_ids: [],
    created_at: nowIso(),
  });
}

export async function updateAgency(agencyId, payload) {
  const ag = await getAgency(agencyId);
  return putDoc("agencies", ag.id, { ...ag, ...payload, id: ag.id });
}

export async function deleteAgency(agencyId) {
  await removeDoc("agencies", normId(agencyId));
  return { ok: true };
}

export async function createAgencyAdmin(agencyId, payload) {
  return provisionStaffAccount({
    username: payload.username,
    password: payload.password,
    email: payload.email || "",
    full_name: payload.full_name || payload.username,
    role: "agency_admin",
    agency_id: normId(agencyId),
  });
}

export async function assignBusinessToAgency(agencyId, payload) {
  const ag = await getAgency(agencyId);
  const bId = normId(payload.business_id);
  const nextIds = Array.from(new Set([...(ag.business_ids || []), bId]));
  return putDoc("agencies", ag.id, { ...ag, business_ids: nextIds });
}

export async function listAgencyBusinesses(agencyId) {
  const ag = await getAgency(agencyId);
  const all = await listBusinesses();
  return all.filter((b) => (ag.business_ids || []).includes(b.id));
}
