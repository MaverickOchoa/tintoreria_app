import { doc, getDoc, setDoc } from "firebase/firestore";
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

const DEFAULT_ROLES = [
  { id: 1, name: "Gerente", code: "branch_manager", description: "Gerente de Sucursal" },
  { id: 2, name: "Colaborador", code: "employee", description: "Colaborador / Mostrador" },
];

const DEFAULT_COLORS = [
  { name: "Blanco", hex_code: "#FFFFFF" },
  { name: "Negro", hex_code: "#111827" },
  { name: "Azul Marino", hex_code: "#1E3A8A" },
  { name: "Azul Cielo", hex_code: "#60A5FA" },
  { name: "Gris", hex_code: "#6B7280" },
  { name: "Rojo", hex_code: "#DC2626" },
  { name: "Beige / Crema", hex_code: "#F5F5DC" },
  { name: "Verde", hex_code: "#16A34A" },
  { name: "Rosa", hex_code: "#EC4899" },
  { name: "Café", hex_code: "#78350F" },
];

const DEFAULT_PRINTS = [
  { name: "Liso" },
  { name: "Rayas" },
  { name: "Cuadros" },
  { name: "Estampado / Floral" },
  { name: "Puntos" },
];

const DEFAULT_DEFECTS = [
  { name: "Mancha de grasa / comida" },
  { name: "Botón faltante o roto" },
  { name: "Descosido / Rasgado" },
  { name: "Desgaste en cuello o puños" },
  { name: "Decoloración previa" },
  { name: "Cierre dañado" },
];

const DEFAULT_CATALOG = [
  {
    service: "Tintorería (Lavado en Seco)",
    categories: [
      {
        name: "Trajes y Sacos",
        items: [
          { name: "Traje 2 Piezas", price: 195, units: 2, description: "Saco y pantalón" },
          { name: "Traje 3 Piezas", price: 240, units: 3, description: "Saco, chaleco y pantalón" },
          { name: "Saco / Blazer", price: 115, units: 1, description: "Lavado en seco y planchado" },
          { name: "Pantalón de Vestir", price: 85, units: 1, description: "Lavado en seco" },
        ],
      },
      {
        name: "Camisas y Blusas",
        items: [
          { name: "Camisa de Vestir", price: 65, units: 1, description: "Lavado y planchado profesional" },
          { name: "Blusa Dama", price: 75, units: 1, description: "Prenda delicada" },
          { name: "Corbata", price: 50, units: 1, description: "Seda o poliéster" },
        ],
      },
      {
        name: "Vestidos y Abrigos",
        items: [
          { name: "Vestido Casual", price: 150, units: 1, description: "Vestido corto o midi" },
          { name: "Vestido de Noche / Fiesta", price: 280, units: 1, description: "Prenda de gala" },
          { name: "Abrigo / Gabardina", price: 220, units: 1, description: "Lana o gabardina" },
          { name: "Chamarra Pluma / Invierno", price: 210, units: 1, description: "Cuidado térmico" },
        ],
      },
    ],
  },
  {
    service: "Lavandería y Blancos",
    categories: [
      {
        name: "Edredones y Ropa de Cama",
        items: [
          { name: "Edredón Individual / Matrimonial", price: 190, units: 1, description: "Lavado profundo" },
          { name: "Edredón Queen / King Size", price: 240, units: 1, description: "Lavado profundo" },
          { name: "Juego de Sábanas", price: 120, units: 1, description: "Lavado y doblado" },
        ],
      },
      {
        name: "Lavado por Encargo",
        items: [
          { name: "Carga Lavandería (hasta 3 kg)", price: 110, units: 1, description: "Lavado, secado y doblado" },
          { name: "Jeans / Pantalón Mezclilla", price: 65, units: 1, description: "Lavado y planchado" },
        ],
      },
    ],
  },
  {
    service: "Planchado",
    categories: [
      {
        name: "Planchado Individual y Docena",
        items: [
          { name: "Planchado por Pieza", price: 35, units: 1, description: "Vapor profesional" },
          { name: "Docena de Planchado (12 pzas)", price: 320, units: 12, description: "Paquete 12 prendas" },
        ],
      },
    ],
  },
];

export async function seedDefaultLaundryCatalog() {
  assertFirebase();
  const seedFlagRef = doc(db, "meta", "catalog_seeded");
  const flagSnap = await getDoc(seedFlagRef);
  if (flagSnap.exists()) return;

  for (const r of DEFAULT_ROLES) {
    await putDoc("roles", r.id, r);
  }
  for (const c of DEFAULT_COLORS) {
    const id = await nextId("colors");
    await putDoc("colors", id, c);
  }
  for (const p of DEFAULT_PRINTS) {
    const id = await nextId("prints");
    await putDoc("prints", id, p);
  }
  for (const d of DEFAULT_DEFECTS) {
    const id = await nextId("defects");
    await putDoc("defects", id, d);
  }
  for (const sBlock of DEFAULT_CATALOG) {
    const sId = await nextId("services");
    await putDoc("services", sId, { name: sBlock.service });
    for (const cBlock of sBlock.categories) {
      const cId = await nextId("categories");
      await putDoc("categories", cId, { name: cBlock.name, service_id: sId });
      for (const it of cBlock.items) {
        const iId = await nextId("items");
        await putDoc("items", iId, {
          name: it.name,
          price: Number(it.price),
          units: Number(it.units || 1),
          description: it.description || "",
          category_id: cId,
          business_id: null,
        });
      }
    }
  }
  await setDoc(seedFlagRef, { seeded_at: new Date().toISOString() });
}

export async function listRoles() {
  const existing = await getAllDocs("roles");
  if (!existing.length) return DEFAULT_ROLES;
  return existing.sort((a, b) => a.id - b.id);
}

// --- Services ---
export async function listServices() {
  const items = await getAllDocs("services");
  return items.sort((a, b) => a.id - b.id);
}

export async function getService(serviceId) {
  const s = await getById("services", normId(serviceId));
  if (!s) throw new Error("Servicio no encontrado");
  return s;
}

export async function createService(payload) {
  const id = await nextId("services");
  return putDoc("services", id, { name: String(payload.name || "").trim() });
}

export async function updateService(serviceId, payload) {
  const existing = await getService(serviceId);
  return putDoc("services", existing.id, {
    ...existing,
    name: String(payload.name ?? existing.name).trim(),
  });
}

export async function deleteService(serviceId) {
  await removeDoc("services", normId(serviceId));
  return { ok: true };
}

// --- Categories ---
export async function listCategories(serviceId = null) {
  const all = await getAllDocs("categories");
  const filtered = serviceId !== null && serviceId !== undefined
    ? all.filter((c) => Number(c.service_id) === Number(serviceId))
    : all;
  return filtered.sort((a, b) => a.id - b.id);
}

export async function getCategory(categoryId) {
  const cat = await getById("categories", normId(categoryId));
  if (!cat) throw new Error("Categoría no encontrada");
  return cat;
}

export async function createCategory(serviceId, payload) {
  const sId = normId(serviceId ?? payload.service_id);
  const id = await nextId("categories");
  return putDoc("categories", id, {
    name: String(payload.name || "").trim(),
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
  await removeDoc("categories", normId(categoryId));
  return { ok: true };
}

// --- Items (with Business + Branch price override resolution) ---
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
      // Show master items (business_id == null) and items created by this business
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
    .sort((a, b) => a.id - b.id);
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

  // If branch_id override is passed specifically by branch manager/business admin on a global item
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

// --- Details: Colors, Prints, Defects ---
export async function listDetailCollection(colName) {
  const list = await getAllDocs(colName);
  return list.sort((a, b) => a.id - b.id);
}

export async function createDetailItem(colName, payload) {
  const id = await nextId(colName);
  const docData = { name: String(payload.name || "").trim() };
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
