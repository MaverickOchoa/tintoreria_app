import { doc, getDoc, setDoc, writeBatch } from "firebase/firestore";
import { db } from "../config";
import {
  assertFirebase,
  getAllDocs,
  getById,
  nextId,
  normId,
  putDoc,
  removeDoc,
  getSessionClaims,
} from "../helpers";

const sortAlphaEs = (a, b) =>
  String(a.name || "").localeCompare(String(b.name || ""), "es", { sensitivity: "base" });

const DEFAULT_ROLES = [
  { id: 1, name: "Gerente", code: "branch_manager", description: "Gerente de Sucursal" },
  { id: 2, name: "Colaborador", code: "employee", description: "Colaborador / Mostrador" },
];

// 45 colores completos de la base anterior con sus códigos HEX exactos
const DEFAULT_COLORS = [
  { name: "Amarillo", hex_code: "#FFFF00" },
  { name: "Amarillo Oscuro", hex_code: "#B8860B" },
  { name: "Amarillo Pálido", hex_code: "#FFFACD" },
  { name: "Azul", hex_code: "#0000FF" },
  { name: "Azul Cielo", hex_code: "#87CEEB" },
  { name: "Azul Claro", hex_code: "#ADD8E6" },
  { name: "Azul Marino", hex_code: "#000080" },
  { name: "Azul Rey", hex_code: "#4169E1" },
  { name: "Beige", hex_code: "#F5F5DC" },
  { name: "Blanco", hex_code: "#FFFFFF" },
  { name: "Café", hex_code: "#4B3621" },
  { name: "Café Claro", hex_code: "#C4A484" },
  { name: "Café Obscuro", hex_code: "#3E2723" },
  { name: "Coral", hex_code: "#FF7F50" },
  { name: "Crema", hex_code: "#FFFDD0" },
  { name: "Dorado", hex_code: "#FFD700" },
  { name: "Durazno", hex_code: "#FFE5B4" },
  { name: "Fiusha", hex_code: "#FF00FF" },
  { name: "Gris", hex_code: "#808080" },
  { name: "Gris Claro", hex_code: "#D3D3D3" },
  { name: "Gris Oxford", hex_code: "#4A4A4A" },
  { name: "Guinda", hex_code: "#800000" },
  { name: "Hueso", hex_code: "#F5F5DC" },
  { name: "Lila", hex_code: "#C8A2C8" },
  { name: "Melón", hex_code: "#FDBCB4" },
  { name: "Mora", hex_code: "#4B0082" },
  { name: "Morado", hex_code: "#800080" },
  { name: "Mostaza", hex_code: "#FFDB58" },
  { name: "Naranja", hex_code: "#FFA500" },
  { name: "Negro", hex_code: "#000000" },
  { name: "Palo de Rosa", hex_code: "#D1929E" },
  { name: "Plateado", hex_code: "#C0C0C0" },
  { name: "Rojo", hex_code: "#FF0000" },
  { name: "Rojo Ladrillo", hex_code: "#B22222" },
  { name: "Rosa", hex_code: "#FFC0CB" },
  { name: "Shedron", hex_code: "#D2691E" },
  { name: "Varios Colores", hex_code: "#CCCCCC" },
  { name: "Verde", hex_code: "#008000" },
  { name: "Verde Agua", hex_code: "#20B2AA" },
  { name: "Verde Claro", hex_code: "#90EE90" },
  { name: "Verde Limón", hex_code: "#32CD32" },
  { name: "Verde Militar", hex_code: "#4B5320" },
  { name: "Verde Pistache", hex_code: "#93C572" },
  { name: "Verde Seco", hex_code: "#8A9A5B" },
  { name: "Vino", hex_code: "#722F37" },
];

// 16 estampados completos de la base anterior
const DEFAULT_PRINTS = [
  { name: "Bolitas" },
  { name: "Cuadro Chico" },
  { name: "Cuadro Grande" },
  { name: "Cuadros" },
  { name: "Dos Tonos" },
  { name: "Encaje" },
  { name: "Flores" },
  { name: "Gales" },
  { name: "Jaspeado" },
  { name: "Liso" },
  { name: "Moscata" },
  { name: "Palmas" },
  { name: "Panel" },
  { name: "Rayas" },
  { name: "Rombos" },
  { name: "Tejido" },
];

// 20 defectos completos de la base anterior
const DEFAULT_DEFECTS = [
  { name: "Adornos Maltratados" },
  { name: "Agujerado" },
  { name: "Bajo Riesgo del Cliente" },
  { name: "Botón Roto" },
  { name: "Brillado" },
  { name: "Color Corrido" },
  { name: "Encogido" },
  { name: "Falta Botón" },
  { name: "Hilo Jalado" },
  { name: "Llorado" },
  { name: "Luido" },
  { name: "Manchado" },
  { name: "Percudido" },
  { name: "Quebrado" },
  { name: "Quemado" },
  { name: "Rasgado" },
  { name: "Sin Garantía" },
  { name: "Sin Raya" },
  { name: "Tela Abierta" },
  { name: "Tela Pelada" },
];

// Los 4 servicios oficiales y todas sus categorías ordenadas de la A a la Z
const MASTER_SERVICES_CATEGORIES = [
  {
    service: "Tintorería",
    categories: [
      "Abrigos",
      "Accesorios",
      "Bata",
      "Bermudas",
      "Blancos",
      "Blusas",
      "Camisas",
      "Carpetas",
      "Chalecos",
      "Chamarras",
      "Cobertores",
      "Cojines",
      "Colchas",
      "Conjuntos",
      "Corbatas",
      "Cortinas",
      "Deportes",
      "Edredones",
      "Faldas",
      "Filipinas",
      "Gabardinas",
      "Guayaberas",
      "Manteles",
      "Otros",
      "Overoles",
      "Palazzos",
      "Pantalones",
      "Peluches",
      "Playeras",
      "Sudaderas",
      "Sweaters",
      "Trajes",
      "Vestidos",
    ],
  },
  {
    service: "Lavandería",
    categories: [
      "Almohadas",
      "Blancos",
      "Blusas",
      "Camisas",
      "Chamarras",
      "Cobertores",
      "Colchas",
      "Cortinas",
      "Edredones",
      "Lavado por Encargo (Kilo)",
      "Manteles",
      "Otros",
      "Pantalones y Mezclilla",
      "Peluches",
      "Playeras",
      "Sábanas",
      "Sudaderas",
      "Toallas",
    ],
  },
  {
    service: "Planchado",
    categories: [
      "Abrigos",
      "Blusas",
      "Camisas",
      "Chalecos",
      "Cortinas",
      "Docena de Planchado",
      "Faldas",
      "Filipinas",
      "Guayaberas",
      "Manteles",
      "Otros",
      "Pantalones",
      "Playeras",
      "Sacos",
      "Trajes",
      "Vestidos",
    ],
  },
  {
    service: "Sastrería",
    categories: [
      "Abrigos",
      "Ajustes de Talla",
      "Bastillas y Dobladillos",
      "Blusas",
      "Botones y Broches",
      "Camisas",
      "Chamarras",
      "Cierres",
      "Faldas",
      "Forros",
      "Otros",
      "Pantalones",
      "Parches y Zurcido",
      "Sacos",
      "Trajes",
      "Vestidos",
    ],
  },
];

let catalogSyncPromise = null;

async function runFullCatalogSyncV3() {
  assertFirebase();
  const flagRef = doc(db, "meta", "catalog_v3_full_alpha");
  const flagSnap = await getDoc(flagRef);
  if (flagSnap.exists()) return;

  const [existingServices, existingCategories, existingItems, existingColors, existingPrints, existingDefects, existingOrders] =
    await Promise.all([
      getAllDocs("services"),
      getAllDocs("categories"),
      getAllDocs("items"),
      getAllDocs("colors"),
      getAllDocs("prints"),
      getAllDocs("defects"),
      getAllDocs("orders"),
    ]);

  const batch = writeBatch(db);

  // 1. Roles
  for (const r of DEFAULT_ROLES) {
    batch.set(doc(db, "roles", String(r.id)), r, { merge: true });
  }

  // 2. Ensure exact 4 Services (Tintorería=1, Lavandería=2, Planchado=3, Sastrería=4 or reuse existing IDs)
  const serviceIdByName = {};
  const usedIds = new Set();

  for (const s of existingServices) {
    const lower = String(s.name || "").trim().toLowerCase();
    let canonical = null;
    if (lower.startsWith("tintorer")) canonical = "Tintorería";
    else if (lower.startsWith("lavander")) canonical = "Lavandería";
    else if (lower.startsWith("planchad")) canonical = "Planchado";
    else if (lower.startsWith("sastrer")) canonical = "Sastrería";

    if (canonical && !serviceIdByName[canonical]) {
      serviceIdByName[canonical] = Number(s.id);
      usedIds.add(Number(s.id));
      batch.set(doc(db, "services", String(s.id)), { id: Number(s.id), name: canonical });
    } else {
      batch.delete(doc(db, "services", String(s.id)));
    }
  }

  let nextSvcId = usedIds.size ? Math.max(...usedIds) + 1 : 1;
  for (const block of MASTER_SERVICES_CATEGORIES) {
    if (!serviceIdByName[block.service]) {
      serviceIdByName[block.service] = nextSvcId;
      batch.set(doc(db, "services", String(nextSvcId)), { id: nextSvcId, name: block.service });
      nextSvcId++;
    }
  }
  batch.set(doc(db, "counters", "services"), { seq: nextSvcId }, { merge: true });

  // 3. Clean old placeholder categories & items (safe when no orders exist)
  if (existingOrders.length === 0) {
    for (const c of existingCategories) {
      batch.delete(doc(db, "categories", String(c.id)));
    }
    for (const it of existingItems) {
      batch.delete(doc(db, "items", String(it.id)));
    }
  }

  let catSeq = 1;
  for (const block of MASTER_SERVICES_CATEGORIES) {
    const sId = serviceIdByName[block.service];
    const sortedCats = [...block.categories].sort((a, b) =>
      a.localeCompare(b, "es", { sensitivity: "base" })
    );
    for (const catName of sortedCats) {
      batch.set(doc(db, "categories", String(catSeq)), {
        id: catSeq,
        name: catName,
        service_id: sId,
      });
      catSeq++;
    }
  }
  batch.set(doc(db, "counters", "categories"), { seq: catSeq }, { merge: true });

  // 4. Replace Colors (45), Prints (16), Defects (20) cleanly sorted A-Z
  for (const c of existingColors) batch.delete(doc(db, "colors", String(c.id)));
  for (const p of existingPrints) batch.delete(doc(db, "prints", String(p.id)));
  for (const d of existingDefects) batch.delete(doc(db, "defects", String(d.id)));

  let colorSeq = 1;
  for (const c of [...DEFAULT_COLORS].sort(sortAlphaEs)) {
    batch.set(doc(db, "colors", String(colorSeq)), {
      id: colorSeq,
      name: c.name,
      hex_code: c.hex_code,
    });
    colorSeq++;
  }
  batch.set(doc(db, "counters", "colors"), { seq: colorSeq }, { merge: true });

  let printSeq = 1;
  for (const p of [...DEFAULT_PRINTS].sort(sortAlphaEs)) {
    batch.set(doc(db, "prints", String(printSeq)), {
      id: printSeq,
      name: p.name,
    });
    printSeq++;
  }
  batch.set(doc(db, "counters", "prints"), { seq: printSeq }, { merge: true });

  let defectSeq = 1;
  for (const d of [...DEFAULT_DEFECTS].sort(sortAlphaEs)) {
    batch.set(doc(db, "defects", String(defectSeq)), {
      id: defectSeq,
      name: d.name,
    });
    defectSeq++;
  }
  batch.set(doc(db, "counters", "defects"), { seq: defectSeq }, { merge: true });

  // Mark seeded flags
  const ts = new Date().toISOString();
  batch.set(doc(db, "meta", "catalog_seeded"), { seeded_at: ts });
  batch.set(flagRef, { synced_at: ts, total_categories: catSeq - 1 });

  await batch.commit();
}

export async function seedDefaultLaundryCatalog() {
  if (!catalogSyncPromise) {
    catalogSyncPromise = runFullCatalogSyncV3().finally(() => {
      catalogSyncPromise = null;
    });
  }
  return catalogSyncPromise;
}

export async function listRoles() {
  const existing = await getAllDocs("roles");
  if (!existing.length) return DEFAULT_ROLES;
  return existing.sort((a, b) => a.id - b.id);
}

// --- Services ---
export async function listServices() {
  await seedDefaultLaundryCatalog();
  const items = await getAllDocs("services");
  const orderIndex = { "Tintorería": 1, "Lavandería": 2, "Planchado": 3, "Sastrería": 4 };
  return items.sort(
    (a, b) => (orderIndex[a.name] || 99) - (orderIndex[b.name] || 99) || sortAlphaEs(a, b)
  );
}

export async function getService(serviceId) {
  await seedDefaultLaundryCatalog();
  const s = await getById("services", normId(serviceId));
  if (!s) throw new Error("Servicio no encontrado");
  return s;
}

export async function createService(payload) {
  const cleanName = String(payload.name || "").trim();
  if (!cleanName) throw new Error("El nombre del servicio es obligatorio.");
  const existing = await getAllDocs("services");
  if (existing.some((s) => String(s.name || "").trim().toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`El servicio '${cleanName}' ya existe.`);
  }
  const id = await nextId("services");
  return putDoc("services", id, { name: cleanName });
}

export async function updateService(serviceId, payload) {
  const existing = await getService(serviceId);
  return putDoc("services", existing.id, {
    ...existing,
    name: String(payload.name ?? existing.name).trim(),
  });
}

export async function deleteService(serviceId) {
  const sId = normId(serviceId);
  const cats = (await getAllDocs("categories")).filter((c) => Number(c.service_id) === Number(sId));
  const allItems = cats.length ? await getAllDocs("items") : [];
  for (const cat of cats) {
    const catItems = allItems.filter((it) => Number(it.category_id) === Number(cat.id));
    for (const it of catItems) {
      await removeDoc("items", it.id);
    }
    await removeDoc("categories", cat.id);
  }
  await removeDoc("services", sId);
  return { ok: true };
}

// --- Categories (always sorted A-Z) ---
export async function listCategories(serviceId = null) {
  await seedDefaultLaundryCatalog();
  const all = await getAllDocs("categories");
  const filtered =
    serviceId !== null && serviceId !== undefined
      ? all.filter((c) => Number(c.service_id) === Number(serviceId))
      : all;
  return filtered.sort(sortAlphaEs);
}

export async function getCategory(categoryId) {
  const cat = await getById("categories", normId(categoryId));
  if (!cat) throw new Error("Categoría no encontrada");
  return cat;
}

export async function createCategory(serviceId, payload) {
  const sId = normId(serviceId ?? payload.service_id);
  const cleanName = String(payload.name || "").trim();
  if (!cleanName) throw new Error("El nombre de la categoría es obligatorio.");
  const existing = await listCategories(sId);
  if (existing.some((c) => String(c.name || "").trim().toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`La categoría '${cleanName}' ya existe en este servicio.`);
  }
  const id = await nextId("categories");
  return putDoc("categories", id, {
    name: cleanName,
    service_id: sId,
  });
}

export async function updateCategory(categoryId, payload) {
  const existing = await getCategory(categoryId);
  return putDoc("categories", existing.id, {
    ...existing,
    name: String(payload.name ?? existing.name).trim(),
    service_id: normId(payload.service_id ?? existing.service_id),
  });
}

export async function deleteCategory(categoryId) {
  const cId = normId(categoryId);
  const items = (await getAllDocs("items")).filter((it) => Number(it.category_id) === Number(cId));
  for (const it of items) {
    await removeDoc("items", it.id);
  }
  await removeDoc("categories", cId);
  return { ok: true };
}

// --- Items (with Business + Branch price override resolution, sorted A-Z) ---
export async function listItems({ categoryId = null, branchId = null, businessId = null } = {}) {
  const claims = getSessionClaims();
  const bizId = normId(businessId ?? claims.business_id);
  const brId = normId(branchId ?? claims.branch_id);

  const [allItems, overrides] = await Promise.all([
    getAllDocs("items"),
    brId ? getAllDocs("branch_item_prices") : Promise.resolve([]),
  ]);

  const overrideMap = {};
  for (const ov of overrides) {
    if (Number(ov.branch_id) === Number(brId)) {
      overrideMap[ov.item_id] = Number(ov.price);
    }
  }

  return allItems
    .filter((it) => {
      if (categoryId !== null && categoryId !== undefined && Number(it.category_id) !== Number(categoryId)) {
        return false;
      }
      if (bizId && it.business_id && Number(it.business_id) !== Number(bizId)) {
        return false;
      }
      return true;
    })
    .map((it) => ({
      ...it,
      base_price: Number(it.price),
      price: overrideMap[it.id] !== undefined ? overrideMap[it.id] : Number(it.price),
      has_branch_override: overrideMap[it.id] !== undefined,
    }))
    .sort(sortAlphaEs);
}

export async function getItem(itemId) {
  const claims = getSessionClaims();
  const it = await getById("items", normId(itemId));
  if (!it) throw new Error("Prenda/Artículo no encontrado");
  if (claims.branch_id) {
    const ov = await getById("branch_item_prices", `${claims.branch_id}_${it.id}`);
    if (ov) {
      return { ...it, base_price: it.price, price: Number(ov.price), branch_price: Number(ov.price) };
    }
  }
  return it;
}

export async function createItem(categoryId, payload) {
  const claims = getSessionClaims();
  const isSuper = claims.role === "super_admin";
  const id = await nextId("items");
  return putDoc("items", id, {
    name: String(payload.name || "").trim(),
    price: Number(payload.price || 0),
    units: Number(payload.units || 1),
    description: payload.description || "",
    category_id: normId(categoryId ?? payload.category_id),
    business_id: isSuper ? null : normId(payload.business_id ?? claims.business_id),
  });
}

export async function updateItem(itemId, payload) {
  const claims = getSessionClaims();
  const existing = await getById("items", normId(itemId));
  if (!existing) throw new Error("Artículo no encontrado");

  if (payload.branch_id && existing.business_id === null && claims.role !== "super_admin") {
    const key = `${payload.branch_id}_${existing.id}`;
    await setDoc(doc(db, "branch_item_prices", key), {
      id: key,
      branch_id: normId(payload.branch_id),
      item_id: existing.id,
      price: Number(payload.price ?? existing.price),
    });
    return { ...existing, price: Number(payload.price ?? existing.price) };
  }

  return putDoc("items", existing.id, {
    ...existing,
    name: String(payload.name ?? existing.name).trim(),
    price: Number(payload.price ?? existing.price),
    units: Number(payload.units ?? existing.units ?? 1),
    description: payload.description !== undefined ? payload.description : existing.description,
    category_id: normId(payload.category_id ?? existing.category_id),
  });
}

export async function deleteItem(itemId) {
  await removeDoc("items", normId(itemId));
  return { ok: true };
}

// --- Details: Colors, Prints, Defects (always sorted A-Z) ---
export async function listDetailCollection(colName) {
  await seedDefaultLaundryCatalog();
  const list = await getAllDocs(colName);
  return list.sort(sortAlphaEs);
}

export async function createDetailItem(colName, payload) {
  const cleanName = String(payload.name || "").trim();
  if (!cleanName) throw new Error("El nombre es obligatorio.");
  const existing = await getAllDocs(colName);
  if (existing.some((x) => String(x.name || "").trim().toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`'${cleanName}' ya existe.`);
  }
  const id = await nextId(colName);
  const docData = { name: cleanName };
  if (colName === "colors") docData.hex_code = payload.hex_code || "#cccccc";
  return putDoc(colName, id, docData);
}

export async function updateDetailItem(colName, itemId, payload) {
  const existing = await getById(colName, normId(itemId));
  if (!existing) throw new Error("Elemento no encontrado");
  const docData = { ...existing, name: String(payload.name ?? existing.name).trim() };
  if (colName === "colors" && payload.hex_code !== undefined) docData.hex_code = payload.hex_code;
  return putDoc(colName, existing.id, docData);
}

export async function deleteDetailItem(colName, itemId) {
  await removeDoc(colName, normId(itemId));
  return { ok: true };
}
