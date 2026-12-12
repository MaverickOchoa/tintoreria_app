import { doc, runTransaction } from "firebase/firestore";
import { db } from "../config";
import {
  assertFirebase,
  getAllDocs,
  getById,
  getSessionClaims,
  nextId,
  normId,
  nowIso,
  putDoc,
} from "../helpers";
import { getBranchConfig, getBusinessHours, listHolidays } from "./tenantService";
import { sendClientMessage, evaluateClientVisitUpgrade, dispatchTriggerEmailIfEnabled } from "./clientService";

async function getActiveShiftId(branchId) {
  if (!branchId) return null;
  const shifts = await getAllDocs("cash_shifts");
  const openShift = shifts.find(
    (s) => Number(s.branch_id) === Number(branchId) && s.status === "OPEN"
  );
  return openShift ? openShift.id : null;
}

async function allocateNextFolio(branchId) {
  assertFirebase();
  const branchRef = doc(db, "branches", String(branchId));
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(branchRef);
    if (!snap.exists()) {
      return "0001";
    }
    const data = snap.data();
    const prefix = data.folio_prefix || "";
    const counter = Number(data.folio_counter || 0) + 1;
    tx.update(branchRef, { folio_counter: counter });
    const padded = String(counter).padStart(4, "0");
    return prefix ? `${prefix}${padded}` : padded;
  });
}

function isDateActiveHoliday(dateObj, activeHolidays) {
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth() + 1;
  const d = dateObj.getDate();
  const ymd = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  for (const h of activeHolidays) {
    if (h.is_active === false) continue;
    if (h.rule === "nth_monday") {
      if (m === Number(h.month) && dateObj.getDay() === 1 && Math.ceil(d / 7) === Number(h.nth)) {
        return true;
      }
      continue;
    }
    if (h.rule === "sexenio_oct1") {
      if (m === 10 && d === 1 && (y - 2024) % 6 === 0) {
        return true;
      }
      continue;
    }
    if (h.is_recurring && Number(h.month) === m && Number(h.day) === d) {
      return true;
    }
    if (!h.is_recurring && (h.specific_date || h.date)) {
      if (String(h.specific_date || h.date).slice(0, 10) === ymd) {
        return true;
      }
    }
  }
  return false;
}

async function computeDeliveryDateIso(businessId, workingDays) {
  const now = new Date();
  if (!workingDays || workingDays <= 0) {
    return now.toISOString();
  }
  const [hours, holidays] = await Promise.all([
    businessId ? getBusinessHours(businessId) : Promise.resolve([]),
    businessId ? listHolidays(businessId) : Promise.resolve([]),
  ]);

  const hoursMap = {};
  for (const h of hours) {
    hoursMap[Number(h.day_of_week)] = h;
  }

  const cursor = new Date(now);
  let added = 0;
  let guard = 0;
  while (added < workingDays && guard < 60) {
    guard++;
    cursor.setDate(cursor.getDate() + 1);
    // JS getDay(): 0=Sun..6=Sat -> Python weekday: 0=Mon..6=Sun
    const jsDay = cursor.getDay();
    const pyDow = jsDay === 0 ? 6 : jsDay - 1;
    const bh = hoursMap[pyDow];
    if (bh ? !bh.is_open : pyDow === 6) continue;
    if (isDateActiveHoliday(cursor, holidays)) continue;
    added++;
  }

  const jsDay = cursor.getDay();
  const pyDow = jsDay === 0 ? 6 : jsDay - 1;
  const closeStr = hoursMap[pyDow]?.close_time || "18:00";
  const [hh, mm] = closeStr.split(":").map((n) => Number(n || 0));
  cursor.setHours(hh || 18, mm || 0, 0, 0);
  return cursor.toISOString();
}

export async function createOrder(data) {
  const claims = getSessionClaims();
  const clientId = normId(data.client_id);
  const itemsData = Array.isArray(data.items) ? data.items : [];
  const paymentsData = Array.isArray(data.payments) ? data.payments : [];
  const urgency = data.urgency || "normal";
  const notes = data.notes || "";
  const discountAmount = Number(data.discount_amount || 0);
  const promoDiscount = Number(data.promo_discount || 0);
  let totalDiscount = Math.round((discountAmount + promoDiscount) * 100) / 100;
  const isDeferred = Boolean(data.is_deferred);

  if (!clientId) throw new Error("Selecciona un cliente para la orden.");
  if (!itemsData.length) throw new Error("La orden debe incluir al menos una prenda.");

  const branchId = normId(claims.branch_id || data.branch_id);
  if (!branchId) throw new Error("Selecciona una sucursal activa.");

  const [client, branch, branchCfg, activeShiftId, allItems] = await Promise.all([
    getById("clients", clientId),
    getById("branches", branchId),
    getBranchConfig(branchId),
    getActiveShiftId(branchId),
    getAllDocs("items"),
  ]);

  if (!client) throw new Error("Cliente no encontrado.");
  const itemsMap = Object.fromEntries(allItems.map((it) => [Number(it.id), it]));

  let deliveryDateIso = data.delivery_date || null;
  if (!deliveryDateIso) {
    const daysMap = {
      normal: Number(branchCfg.normal_days ?? 3),
      urgent: Number(branchCfg.urgent_days ?? 1),
      extra_urgent: Number(branchCfg.extra_urgent_days ?? 0),
    };
    const wDays = daysMap[urgency] ?? 3;
    deliveryDateIso = await computeDeliveryDateIso(branch?.business_id, wDays);
  }

  const subtotal = Math.round(
    itemsData.reduce((acc, i) => acc + Number(i.unit_price || 0) * Number(i.quantity || 1), 0) * 100
  ) / 100;

  if (!branchCfg.discount_enabled) {
    totalDiscount = 0;
  }

  const taxable = Math.max(0, subtotal - totalDiscount);
  const tax = branchCfg.uses_iva ? Math.round(taxable * 0.16 * 100) / 100 : 0;
  const total = Math.round((taxable + tax) * 100) / 100;

  const totalPaid = Math.round(
    paymentsData.reduce((acc, p) => acc + Number(p.amount || 0), 0) * 100
  ) / 100;

  let paymentStatus = "pending";
  let amountPaid = 0;
  if (isDeferred) {
    paymentStatus = "pending";
    amountPaid = 0;
  } else if (totalPaid >= total && total > 0) {
    paymentStatus = "paid";
    amountPaid = total;
  } else if (totalPaid > 0) {
    paymentStatus = "partial";
    amountPaid = totalPaid;
  } else if (total === 0) {
    paymentStatus = "paid";
    amountPaid = 0;
  }

  const [orderId, folio] = await Promise.all([
    nextId("orders"),
    allocateNextFolio(branchId),
  ]);

  const createdAt = nowIso();
  const orderItems = [];
  const garmentTickets = [];
  let ticketSeq = 1;

  for (let idx = 0; idx < itemsData.length; idx++) {
    const raw = itemsData[idx];
    const prodId = normId(raw.item_id ?? raw.product_service_id);
    const catalogItem = itemsMap[Number(prodId)];
    const itemName = raw.item_name || catalogItem?.name || "Prenda";
    const qty = Number(raw.quantity || 1);
    const unitPrice = Number(raw.unit_price || 0);
    const lineTotal = Math.round(unitPrice * qty * 100) / 100;

    orderItems.push({
      id: idx + 1,
      order_id: orderId,
      product_service_id: prodId,
      item_name: itemName,
      quantity: qty,
      unit_price: unitPrice.toFixed(2),
      line_total: lineTotal.toFixed(2),
      notes: raw.notes || null,
      color: raw.color || null,
      brand: raw.brand || null,
      defects: raw.defects || null,
    });

    const unitsPerGarment = Number(catalogItem?.units || 1);
    const ticketsForLine = qty * unitsPerGarment;
    for (let t = 0; t < ticketsForLine; t++) {
      garmentTickets.push({
        id: ticketSeq,
        order_id: orderId,
        ticket_code: `${folio}-${ticketSeq}`,
        item_name: itemName,
        quantity_index: ticketSeq,
        scanned: false,
        scanned_at: null,
      });
      ticketSeq++;
    }
  }

  const savedPayments = [];
  for (const p of paymentsData) {
    if (isDeferred || Number(p.amount || 0) <= 0) continue;
    const payId = await nextId("order_payments");
    const payDoc = await putDoc("order_payments", payId, {
      id: payId,
      order_id: orderId,
      branch_id: branchId,
      business_id: branch?.business_id ?? claims.business_id,
      cash_shift_id: activeShiftId,
      method: p.method,
      amount: Number(p.amount),
      reference: p.reference || null,
      points_used: Number(p.points_used || (p.method === "points" ? p.amount : 0)),
      created_at: createdAt,
    });
    savedPayments.push(payDoc);
  }

  // Points deduction & accrual
  const totalPointsUsed = savedPayments.reduce((s, p) => s + Number(p.points_used || 0), 0);
  let nextPoints = Number(client.points_balance || 0);
  if (totalPointsUsed > 0) {
    nextPoints = Math.max(0, nextPoints - totalPointsUsed);
  } else if (branchCfg.payment_points && paymentStatus === "paid") {
    nextPoints = Math.round((nextPoints + total * Number(branchCfg.points_per_peso || 0)) * 100) / 100;
  }
  if (nextPoints !== Number(client.points_balance || 0)) {
    await putDoc("clients", client.id, { ...client, points_balance: nextPoints });
  }

  const clientFullName = `${client.full_name || ""} ${client.last_name || ""}`.trim();
  const orderDoc = await putDoc("orders", orderId, {
    id: orderId,
    folio,
    client_id: client.id,
    client_name: clientFullName,
    branch_id: branchId,
    business_id: branch?.business_id ?? claims.business_id,
    employee_id: claims.user_id ?? null,
    created_by_name: claims.full_name || claims.username || "Mostrador",
    order_date: createdAt,
    status: "Creada",
    notes,
    subtotal: subtotal.toFixed(2),
    discount: totalDiscount.toFixed(2),
    tax: tax.toFixed(2),
    total_amount: total.toFixed(2),
    payment_status: paymentStatus,
    amount_paid: amountPaid.toFixed(2),
    urgency,
    delivery_date: deliveryDateIso,
    delivered_at: null,
    carousel_position: null,
    items: orderItems,
    payments: savedPayments,
    garment_tickets: garmentTickets,
  });

  // Automatically evaluate visit count and upgrade Nuevo -> Frecuente on 3rd visit
  await evaluateClientVisitUpgrade(client.id, branch?.business_id ?? claims.business_id);

  return { message: "Orden creada.", order: orderDoc };
}

const ONE_HOUR_MS = 60 * 60 * 1000;

export async function autoAdvanceOrdersIfDue(ordersList) {
  if (!Array.isArray(ordersList) || ordersList.length === 0) return ordersList;
  const nowMs = Date.now();
  const result = [];
  for (const o of ordersList) {
    if (o && o.status === "Creada" && o.order_date) {
      const createdMs = new Date(o.order_date).getTime();
      if (!Number.isNaN(createdMs) && nowMs - createdMs >= ONE_HOUR_MS) {
        const updated = await putDoc("orders", o.id, { ...o, status: "En proceso" });
        result.push(updated);
        continue;
      }
    }
    result.push(o);
  }
  return result;
}

export async function listOrders({ branch_id = null, client_id = null, status = null } = {}) {
  const claims = getSessionClaims();
  const effectiveBranch = normId(branch_id ?? claims.branch_id);
  const allRaw = await getAllDocs("orders");
  const all = await autoAdvanceOrdersIfDue(allRaw);

  const filtered = all.filter((o) => {
    if (claims.role !== "super_admin") {
      if (effectiveBranch && Number(o.branch_id) !== Number(effectiveBranch)) return false;
      if (!effectiveBranch && claims.business_id && Number(o.business_id) !== Number(claims.business_id)) {
        return false;
      }
    } else if (branch_id && Number(o.branch_id) !== Number(branch_id)) {
      return false;
    }
    if (client_id && Number(o.client_id) !== Number(client_id)) return false;
    if (status && o.status !== status) return false;
    return true;
  });

  filtered.sort((a, b) => String(b.order_date || "").localeCompare(String(a.order_date || "")));
  return { orders: filtered.slice(0, 250) };
}

export async function getOrderStats({ branch_id = null } = {}) {
  const { orders } = await listOrders({ branch_id });
  const active = orders.filter((o) => !["Entregado", "Entregada", "Cancelado"].includes(o.status));
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

  const stats = {
    overdue: 0,
    today_normal: 0,
    today_regular: 0,
    today_urgent: 0,
    today_extra: 0,
    today_express: 0,
    in_assembly: 0,
    ready: 0,
    unpaid: 0,
    past_3days: 0,
    past_30: 0,
    past_60: 0,
    past_90: 0,
  };

  for (const o of active) {
    if (o.status === "En Ensamblaje") stats.in_assembly += 1;
    if (o.status === "Listo") stats.ready += 1;
    if (o.payment_status !== "paid") stats.unpaid += 1;
    if (!o.delivery_date) continue;
    const ddStr = String(o.delivery_date).slice(0, 10);
    if (ddStr < todayStr) {
      stats.overdue += 1;
      const ddMs = new Date(`${ddStr}T00:00:00Z`).getTime();
      const daysPast = Math.floor((todayMs - ddMs) / 86400000);
      if (daysPast >= 3) stats.past_3days += 1;
      if (daysPast >= 90) stats.past_90 += 1;
      else if (daysPast >= 60) stats.past_60 += 1;
      else if (daysPast >= 30) stats.past_30 += 1;
    } else if (ddStr === todayStr) {
      const urg = o.urgency || "normal";
      if (urg === "normal" || urg === "regular") {
        stats.today_normal += 1;
        stats.today_regular += 1;
      } else if (urg === "urgent") {
        stats.today_urgent += 1;
      } else if (urg === "extra_urgent" || urg === "express") {
        stats.today_extra += 1;
        stats.today_express += 1;
      }
    }
  }
  return stats;
}

export async function getOrder(orderId) {
  const o = await getById("orders", normId(orderId));
  if (!o) throw new Error("Orden no encontrada");
  const [checked] = await autoAdvanceOrdersIfDue([o]);
  return checked;
}

export async function getOrderByFolio(folio) {
  const claims = getSessionClaims();
  const cleanFolio = decodeURIComponent(String(folio || "")).trim().toUpperCase();
  const all = await getAllDocs("orders");
  const match = all.find((o) => {
    if (String(o.folio || "").toUpperCase() !== cleanFolio) return false;
    if (claims.branch_id && Number(o.branch_id) !== Number(claims.branch_id)) return false;
    return true;
  });
  if (!match) throw new Error("Orden no encontrada con ese folio.");

  const [checked] = await autoAdvanceOrdersIfDue([match]);
  return checked;
}

export async function updateOrderStatus(orderId, payload) {
  const order = await getOrder(orderId);
  if (payload.status === "Listo" && order.status !== "Listo") {
    const cfg = await getBranchConfig(order.branch_id);
    if (cfg.require_scan) {
      const unscanned = (order.garment_tickets || []).filter((t) => !t.scanned);
      if (unscanned.length > 0) {
        throw new Error(`Faltan ${unscanned.length} prendas por escanear.`);
      }
    }
  }

  const next = {
    ...order,
    status: payload.status,
    ...(payload.notes ? { notes: payload.notes } : {}),
    ...(payload.status === "Entregado" || payload.status === "Entregada"
      ? { delivered_at: nowIso() }
      : {}),
  };

  const saved = await putDoc("orders", order.id, next);

  if (payload.status === "Listo" && order.status !== "Listo" && order.client_id) {
    await sendClientMessage(
      order.client_id,
      `¡Tu orden ${order.folio} está lista!`,
      "Tus prendas ya están listas para pasar a recogerlas en sucursal."
    );
    const clientDoc = await getById("clients", order.client_id);
    if (clientDoc?.email) {
      dispatchTriggerEmailIfEnabled("order_ready", order.business_id, clientDoc, {
        folio: order.folio,
      }).catch(() => {});
    }
  }
  return saved;
}

export async function moveOrderToAssemblyByFolio(payload = {}) {
  const claims = getSessionClaims();
  const cleanFolio = decodeURIComponent(String(payload.folio || "")).trim().toUpperCase();
  if (!cleanFolio) throw new Error("Ingresa o escanea el folio de la nota.");

  const all = await getAllDocs("orders");
  const match = all.find((o) => {
    if (String(o.folio || "").toUpperCase() !== cleanFolio) return false;
    if (claims.branch_id && Number(o.branch_id) !== Number(claims.branch_id)) return false;
    return true;
  });

  if (!match) throw new Error(`No se encontró ninguna orden con el folio ${cleanFolio}.`);
  if (["Entregado", "Entregada"].includes(match.status)) {
    throw new Error(`La orden ${match.folio} ya fue entregada.`);
  }
  if (["Cancelado", "Cancelada"].includes(match.status)) {
    throw new Error(`La orden ${match.folio} está cancelada.`);
  }
  if (match.status === "Listo") {
    throw new Error(
      `La orden ${match.folio} ya está Lista en carrusel (${match.carousel_position || "sin posición"}).`
    );
  }

  const updated = await putDoc("orders", match.id, {
    ...match,
    status: "En Ensamblaje",
    assembly_at: match.assembly_at || nowIso(),
  });

  return {
    message: `Orden ${updated.folio} puesta En Ensamblaje.`,
    already_in_assembly: match.status === "En Ensamblaje",
    order: updated,
  };
}

export async function scanGarmentTicket(orderId, payload) {
  const order = await getOrder(orderId);
  const code = String(payload.ticket_code || "").trim();
  let found = false;
  const nextTickets = (order.garment_tickets || []).map((t) => {
    if (t.ticket_code === code) {
      found = true;
      return { ...t, scanned: true, scanned_at: nowIso() };
    }
    return t;
  });
  if (!found) {
    // Check if ticket belongs to another order so operator gets exact warning
    const allOrders = await getAllDocs("orders");
    const other = allOrders.find(
      (o) =>
        o.id !== order.id &&
        (o.garment_tickets || []).some((gt) => gt.ticket_code === code)
    );
    if (other) {
      return {
        ok: false,
        error: "prenda_equivocada",
        belongs_to: other.folio || `#${other.id}`,
        message: `Esta prenda pertenece a la orden ${other.folio || other.id}`,
      };
    }
    throw new Error("Ticket de prenda no encontrado en esta orden.");
  }

  // Automatically place order in "En Ensamblaje" when the first garment is scanned if it was Creada / En proceso
  const nextStatus = ["Creada", "En proceso", "En Proceso", "En Producción", "Pendiente"].includes(
    order.status
  )
    ? "En Ensamblaje"
    : order.status;

  const updatedOrder = await putDoc("orders", order.id, {
    ...order,
    status: nextStatus,
    assembly_at: order.assembly_at || (nextStatus === "En Ensamblaje" ? nowIso() : null),
    garment_tickets: nextTickets,
  });
  return { message: "Ticket escaneado", tickets: nextTickets, order: updatedOrder };
}

export async function assignOrderCarousel(orderId, payload) {
  const order = await getOrder(orderId);
  const saved = await putDoc("orders", order.id, {
    ...order,
    carousel_position: payload.carousel_position,
    status: "Listo",
  });
  if (order.client_id) {
    await sendClientMessage(
      order.client_id,
      `¡Tu orden ${order.folio} está lista!`,
      `Tus prendas están listas en posición ${payload.carousel_position || "sucursal"}.`
    );
    const clientDoc = await getById("clients", order.client_id);
    if (clientDoc?.email) {
      dispatchTriggerEmailIfEnabled("order_ready", order.business_id, clientDoc, {
        folio: order.folio,
      }).catch(() => {});
    }
  }
  return { message: "Posición asignada", order: saved };
}

export async function addOrderPayment(orderId, payload) {
  const order = await getOrder(orderId);
  const activeShiftId = await getActiveShiftId(order.branch_id);
  const amount = Number(payload.amount || 0);
  if (amount <= 0) throw new Error("El monto del pago debe ser mayor a 0.");

  const pointsUsed = payload.method === "points" ? amount : Number(payload.points_used || 0);
  const payId = await nextId("order_payments");
  const payDoc = await putDoc("order_payments", payId, {
    id: payId,
    order_id: order.id,
    branch_id: order.branch_id,
    business_id: order.business_id,
    cash_shift_id: activeShiftId,
    method: payload.method,
    amount,
    reference: payload.reference || null,
    points_used: pointsUsed,
    created_at: nowIso(),
  });

  const client = await getById("clients", order.client_id);
  if (pointsUsed > 0 && client) {
    await putDoc("clients", client.id, {
      ...client,
      points_balance: Math.max(0, Number(client.points_balance || 0) - pointsUsed),
    });
  }

  const nextPayments = [...(order.payments || []), payDoc];
  const totalPaid = Math.round(nextPayments.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100;
  const totalOrder = Number(order.total_amount || 0);
  const isPaid = totalPaid >= totalOrder;

  if (isPaid && client) {
    const anyPoints = nextPayments.some((p) => Number(p.points_used || 0) > 0 || p.method === "points");
    if (!anyPoints) {
      const cfg = await getBranchConfig(order.branch_id);
      if (cfg.payment_points) {
        const earned = Math.round(totalOrder * Number(cfg.points_per_peso || 0) * 100) / 100;
        await putDoc("clients", client.id, {
          ...client,
          points_balance: Number(client.points_balance || 0) + earned,
        });
      }
    }
  }

  return putDoc("orders", order.id, {
    ...order,
    payments: nextPayments,
    amount_paid: (isPaid ? totalOrder : totalPaid).toFixed(2),
    payment_status: isPaid ? "paid" : "partial",
  });
}

export async function deliverOrder(orderId, payload) {
  let order = await getOrder(orderId);
  if (order.status === "Entregado") throw new Error("Esta orden ya fue entregada.");
  if (order.status === "Cancelado") throw new Error("No se puede entregar una orden cancelada.");

  const total = Number(order.total_amount || 0);
  const prevPaid = Number(order.amount_paid || 0);
  const remaining = Math.round((total - prevPaid) * 100) / 100;
  const incomingPayments = Array.isArray(payload?.payments) ? payload.payments : [];
  const newPaid = Math.round(incomingPayments.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100;

  if (remaining > 0 && newPaid < remaining) {
    throw new Error(`Saldo pendiente: $${remaining.toFixed(2)}. Debe liquidarse completo para entregar.`);
  }

  for (const p of incomingPayments) {
    if (Number(p.amount || 0) > 0) {
      order = await addOrderPayment(order.id, p);
    }
  }

  return putDoc("orders", order.id, {
    ...order,
    payment_status: "paid",
    amount_paid: total.toFixed(2),
    status: "Entregado",
    delivered_at: nowIso(),
  });
}
