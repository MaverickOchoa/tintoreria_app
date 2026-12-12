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
import { sendClientMessage } from "./clientService";

function resolveDateRange(dateFrom, dateTo) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const fromStr = dateFrom || `${y}-${m}-01`;
  const toStr = dateTo || `${y}-${m}-${d}`;
  return { fromStr, toStr };
}

function inDateRange(isoStr, fromStr, toStr) {
  if (!isoStr) return false;
  const day = String(isoStr).slice(0, 10);
  return day >= fromStr && day <= toStr;
}

// --- Expenses ---
export async function listExpenses({ branch_id = null, category = "", date_from = "", date_to = "", limit = 15, offset = 0 } = {}) {
  const claims = getSessionClaims();
  const bizId = normId(claims.business_id);
  const brId = normId(branch_id);

  const [all, branches] = await Promise.all([
    getAllDocs("expenses"),
    getAllDocs("branches"),
  ]);
  const branchMap = Object.fromEntries(branches.map((b) => [Number(b.id), b.name]));

  const filtered = all
    .filter((e) => {
      if (bizId && Number(e.business_id) !== Number(bizId)) return false;
      if (brId && Number(e.branch_id) !== Number(brId)) return false;
      if (category && e.category !== category) return false;
      const d = String(e.expense_date || "").slice(0, 10);
      if (date_from && d < date_from) return false;
      if (date_to && d > date_to) return false;
      return true;
    })
    .map((e) => ({
      ...e,
      branch_name: branchMap[Number(e.branch_id)] || e.branch_name || "",
    }))
    .sort((a, b) => String(b.expense_date || "").localeCompare(String(a.expense_date || "")));

  const sumTotal = Math.round(filtered.reduce((s, e) => s + Number(e.total_cost || 0), 0) * 100) / 100;
  const lim = Number(limit || 15);
  const off = Number(offset || 0);

  return {
    items: filtered.slice(off, off + lim),
    total: filtered.length,
    sum_total_cost: sumTotal,
  };
}

export async function createExpense(payload) {
  const claims = getSessionClaims();
  const brId = normId(payload.branch_id ?? claims.branch_id);
  const branch = await getById("branches", brId);
  const bizId = branch?.business_id ?? claims.business_id;

  const shifts = await getAllDocs("cash_shifts");
  const openShift = shifts.find((s) => Number(s.branch_id) === Number(brId) && s.status === "OPEN");

  const qty = Number(payload.quantity || 1);
  const unitCost = Number(payload.unit_cost || payload.amount || 0);
  const totalCost = Math.round(qty * unitCost * 100) / 100;

  const id = await nextId("expenses");
  return putDoc("expenses", id, {
    id,
    business_id: bizId,
    branch_id: brId,
    cash_shift_id: payload.from_cash_drawer ? (openShift?.id ?? null) : null,
    expense_date: payload.expense_date || nowIso().slice(0, 10),
    category: payload.category || "otros",
    item_name: payload.item_name || payload.description || "Gasto",
    quantity: qty,
    unit: payload.unit || "pzas",
    unit_cost: unitCost,
    total_cost: totalCost,
    notes: payload.notes || "",
    created_by_name: claims.full_name || claims.username || "Admin",
    created_at: nowIso(),
  });
}

export async function updateExpense(expenseId, payload) {
  const existing = await getById("expenses", normId(expenseId));
  if (!existing) throw new Error("Gasto no encontrado");
  const qty = Number(payload.quantity ?? existing.quantity ?? 1);
  const unitCost = Number(payload.unit_cost ?? existing.unit_cost ?? 0);
  const totalCost = Math.round(qty * unitCost * 100) / 100;
  return putDoc("expenses", existing.id, {
    ...existing,
    ...payload,
    id: existing.id,
    quantity: qty,
    unit_cost: unitCost,
    total_cost: totalCost,
  });
}

export async function deleteExpense(expenseId) {
  await removeDoc("expenses", normId(expenseId));
  return { ok: true };
}

export async function getExpensesSummary({ branch_id = null, date_from = "", date_to = "" } = {}) {
  const { fromStr, toStr } = resolveDateRange(date_from, date_to);
  const res = await listExpenses({ branch_id, date_from: fromStr, date_to: toStr, limit: 5000, offset: 0 });
  const sums = {};
  for (const e of res.items) {
    sums[e.category] = Math.round(((sums[e.category] || 0) + Number(e.total_cost || 0)) * 100) / 100;
  }
  return {
    data: Object.entries(sums).map(([category, total]) => ({ category, total })),
  };
}

// --- Promotions & Templates ---
export async function listPromotions({ active_only = false } = {}) {
  const claims = getSessionClaims();
  const all = await getAllDocs("promotions");
  return all
    .filter((p) => {
      if (claims.business_id && Number(p.business_id) !== Number(claims.business_id)) return false;
      if (active_only && p.active === false && p.is_active === false) return false;
      return true;
    })
    .sort((a, b) => b.id - a.id);
}

export async function createPromotion(payload) {
  const claims = getSessionClaims();
  const id = await nextId("promotions");
  return putDoc("promotions", id, {
    id,
    business_id: normId(payload.business_id ?? claims.business_id),
    active: payload.active !== undefined ? Boolean(payload.active) : true,
    is_active: payload.active !== undefined ? Boolean(payload.active) : true,
    ...payload,
    created_at: nowIso(),
  });
}

export async function updatePromotion(promoId, payload) {
  const existing = await getById("promotions", normId(promoId));
  if (!existing) throw new Error("Promoción no encontrada");
  return putDoc("promotions", existing.id, {
    ...existing,
    ...payload,
    id: existing.id,
  });
}

export async function deletePromotion(promoId) {
  await removeDoc("promotions", normId(promoId));
  return { ok: true };
}

export async function getTriggerChannelConfig() {
  const claims = getSessionClaims();
  const bizId = normId(claims.business_id);
  const all = await getAllDocs("trigger_channel_config");
  const scoped = all
    .filter((x) => !bizId || Number(x.business_id) === Number(bizId))
    .sort((a, b) => (a.id || 0) - (b.id || 0));

  const map = {};
  for (const row of scoped) {
    if (row.trigger_type && row.channel) {
      map[row.trigger_type] = row.channel;
    }
  }
  return map;
}

export async function saveTriggerChannelConfig(payload = {}) {
  const claims = getSessionClaims();
  const bizId = normId(payload.business_id ?? claims.business_id);
  const triggerType = String(payload.trigger_type || "").trim();
  const channel = String(payload.channel || "none").trim();
  if (!triggerType) throw new Error("trigger_type requerido");

  const all = await getAllDocs("trigger_channel_config");
  const existing = all.find(
    (x) => Number(x.business_id) === Number(bizId) && x.trigger_type === triggerType
  );

  const id = existing ? existing.id : await nextId("trigger_channel_config");
  await putDoc("trigger_channel_config", id, {
    id,
    business_id: bizId,
    trigger_type: triggerType,
    channel,
    updated_at: nowIso(),
  });

  return getTriggerChannelConfig();
}

export async function listScopedCollection(colName) {
  const claims = getSessionClaims();
  const all = await getAllDocs(colName);
  return all.filter((x) => !claims.business_id || Number(x.business_id) === Number(claims.business_id));
}

export async function upsertScopedDoc(colName, idOrNull, payload) {
  const claims = getSessionClaims();
  const bizId = normId(payload.business_id ?? claims.business_id);
  let id = idOrNull ? normId(idOrNull) : null;

  // For whatsapp_templates and email_templates, upsert by (business_id, trigger_type) if no id passed
  if (!id && payload.trigger_type && (colName === "whatsapp_templates" || colName === "email_templates")) {
    const existingList = await listScopedCollection(colName);
    const match = existingList.find((x) => x.trigger_type === payload.trigger_type);
    if (match) id = match.id;
  }

  if (!id) {
    id = await nextId(colName);
  }

  const prev = await getById(colName, id);
  return putDoc(colName, id, {
    ...(prev || {}),
    ...payload,
    id,
    business_id: bizId,
  });
}

export async function sendPushCampaign(businessId, payload) {
  const bId = normId(businessId);
  const clients = (await getAllDocs("clients")).filter((c) => Number(c.business_id) === Number(bId));
  let sent = 0;
  for (const c of clients) {
    if (payload.client_ids && Array.isArray(payload.client_ids) && !payload.client_ids.includes(c.id)) {
      continue;
    }
    await sendClientMessage(c.id, payload.title || "Promoción Especial", payload.body || payload.message || "");
    sent++;
  }
  return { message: `Campaña enviada al portal de ${sent} cliente(s).`, sent };
}

// --- Reports ---
async function loadBusinessReportContext(branchId = null) {
  const claims = getSessionClaims();
  let bizId = normId(claims.business_id);
  const brId = normId(branchId);

  const [branches, orders, items, clients, expenses, promos] = await Promise.all([
    getAllDocs("branches"),
    getAllDocs("orders"),
    getAllDocs("items"),
    getAllDocs("clients"),
    getAllDocs("expenses"),
    getAllDocs("promotions"),
  ]);

  if (!bizId && brId) {
    const br = branches.find((b) => Number(b.id) === Number(brId));
    bizId = br?.business_id ?? null;
  }

  const bizBranches = branches.filter((b) => !bizId || Number(b.business_id) === Number(bizId));
  const bizBranchIds = new Set(bizBranches.map((b) => Number(b.id)));

  const bizOrders = orders.filter((o) => {
    if (bizId && Number(o.business_id) !== Number(bizId) && !bizBranchIds.has(Number(o.branch_id))) {
      return false;
    }
    if (brId && Number(o.branch_id) !== Number(brId)) return false;
    return true;
  });

  return { bizId, brId, bizBranches, bizOrders, items, clients, expenses, promos };
}

export async function reportProfitability({ branch_id = null } = {}) {
  const { bizBranches, bizOrders, items } = await loadBusinessReportContext(branch_id);
  const branchMap = Object.fromEntries(bizBranches.map((b) => [Number(b.id), b]));
  const itemsMap = Object.fromEntries(items.map((i) => [Number(i.id), i]));

  const serviceStats = {};
  for (const order of bizOrders) {
    const br = branchMap[Number(order.branch_id)];
    const cpp = Number(br?.cost_per_point || 0);
    for (const oi of order.items || []) {
      const catItem = itemsMap[Number(oi.product_service_id)];
      const pts = Number(catItem?.cost_points ?? 1.0);
      const unitCost = pts * cpp;
      const unitPrice = Number(oi.unit_price || catItem?.price || 0);
      const qty = Number(oi.quantity || 1);
      const sid = Number(oi.product_service_id || 0);

      if (!serviceStats[sid]) {
        serviceStats[sid] = {
          item_id: sid,
          name: oi.item_name || catItem?.name || `Prenda #${sid}`,
          price: unitPrice,
          cost_points: pts,
          unit_cost: Math.round(unitCost * 100) / 100,
          total_qty: 0,
          total_revenue: 0,
          total_cost: 0,
        };
      }
      serviceStats[sid].total_qty += qty;
      serviceStats[sid].total_revenue += unitPrice * qty;
      serviceStats[sid].total_cost += unitCost * qty;
    }
  }

  const services = Object.values(serviceStats)
    .map((s) => {
      const margin = s.total_revenue - s.total_cost;
      const marginPct = s.total_revenue ? Math.round((margin / s.total_revenue) * 1000) / 10 : 0;
      return {
        ...s,
        margin: Math.round(margin * 100) / 100,
        margin_pct: marginPct,
        unit_margin: Math.round((s.price - s.unit_cost) * 100) / 100,
        total_revenue: Math.round(s.total_revenue * 100) / 100,
        total_cost: Math.round(s.total_cost * 100) / 100,
      };
    })
    .sort((a, b) => a.margin_pct - b.margin_pct);

  const branchSummary = bizBranches.map((b) => {
    const bOrders = bizOrders.filter((o) => Number(o.branch_id) === Number(b.id));
    const cpp = Number(b.cost_per_point || 0);
    let rev = 0;
    let cost = 0;
    for (const o of bOrders) {
      for (const oi of o.items || []) {
        const catItem = itemsMap[Number(oi.product_service_id)];
        const pts = Number(catItem?.cost_points ?? 1.0);
        const qty = Number(oi.quantity || 1);
        rev += Number(oi.unit_price || 0) * qty;
        cost += pts * cpp * qty;
      }
    }
    return {
      branch_id: b.id,
      branch_name: b.name,
      cost_per_point: cpp,
      total_revenue: Math.round(rev * 100) / 100,
      total_cost: Math.round(cost * 100) / 100,
      total_margin: Math.round((rev - cost) * 100) / 100,
      margin_pct: rev ? Math.round(((rev - cost) / rev) * 1000) / 10 : 0,
    };
  });

  return { services, branches: branchSummary };
}

export async function reportSummary({ branch_id = null, date_from = "", date_to = "" } = {}) {
  const { fromStr, toStr } = resolveDateRange(date_from, date_to);
  const { bizOrders } = await loadBusinessReportContext(branch_id);
  const orders = bizOrders.filter((o) => inDateRange(o.order_date, fromStr, toStr));

  const totalRevenue = Math.round(orders.reduce((s, o) => s + Number(o.total_amount || 0), 0) * 100) / 100;
  const ordersCount = orders.length;
  const ticketAvg = ordersCount ? Math.round((totalRevenue / ordersCount) * 100) / 100 : 0;
  const completed = orders.filter((o) => ["Entregado", "Entregada"].includes(o.status)).length;
  const pending = ordersCount - completed;

  const statuses = {};
  const paymentBreakdown = {};
  let totalCollected = 0;
  let totalPending = 0;

  for (const o of orders) {
    statuses[o.status] = (statuses[o.status] || 0) + 1;
    const paid = Number(o.amount_paid || 0);
    const tot = Number(o.total_amount || 0);
    totalCollected += paid;
    totalPending += Math.max(0, tot - paid);
    for (const p of o.payments || []) {
      paymentBreakdown[p.method] = Math.round(((paymentBreakdown[p.method] || 0) + Number(p.amount || 0)) * 100) / 100;
    }
  }

  return {
    total_revenue: totalRevenue,
    orders_count: ordersCount,
    ticket_avg: ticketAvg,
    completed,
    pending,
    total_collected: Math.round(totalCollected * 100) / 100,
    total_pending: Math.round(totalPending * 100) / 100,
    orders_by_status: statuses,
    payment_breakdown: paymentBreakdown,
    date_from: fromStr,
    date_to: toStr,
  };
}

export async function reportDailyTrend({ branch_id = null, date_from = "", date_to = "" } = {}) {
  const { fromStr, toStr } = resolveDateRange(date_from, date_to);
  const { bizOrders } = await loadBusinessReportContext(branch_id);
  const byDay = {};
  for (const o of bizOrders) {
    if (!inDateRange(o.order_date, fromStr, toStr)) continue;
    const day = String(o.order_date).slice(0, 10);
    if (!byDay[day]) byDay[day] = { date: day, revenue: 0, orders: 0 };
    byDay[day].revenue = Math.round((byDay[day].revenue + Number(o.total_amount || 0)) * 100) / 100;
    byDay[day].orders += 1;
  }
  return Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));
}

export async function reportTopItems({ branch_id = null, date_from = "", date_to = "" } = {}) {
  const { fromStr, toStr } = resolveDateRange(date_from, date_to);
  const { bizOrders, items } = await loadBusinessReportContext(branch_id);
  const itemsMap = Object.fromEntries(items.map((i) => [Number(i.id), i]));
  const agg = {};

  for (const o of bizOrders) {
    if (!inDateRange(o.order_date, fromStr, toStr)) continue;
    for (const oi of o.items || []) {
      const id = Number(oi.product_service_id || 0);
      const cat = itemsMap[id];
      const units = Number(cat?.units || 1);
      if (!agg[id]) {
        agg[id] = {
          item_id: id,
          item_name: oi.item_name || cat?.name || `Prenda #${id}`,
          total_qty: 0,
          total_revenue: 0,
        };
      }
      agg[id].total_qty += Number(oi.quantity || 1) * units;
      agg[id].total_revenue = Math.round((agg[id].total_revenue + Number(oi.line_total || 0)) * 100) / 100;
    }
  }

  return Object.values(agg)
    .sort((a, b) => b.total_qty - a.total_qty)
    .slice(0, 20);
}

export async function reportByBranch({ date_from = "", date_to = "" } = {}) {
  const { fromStr, toStr } = resolveDateRange(date_from, date_to);
  const { bizBranches, bizOrders } = await loadBusinessReportContext(null);
  return bizBranches.map((b) => {
    const bOrders = bizOrders.filter(
      (o) => Number(o.branch_id) === Number(b.id) && inDateRange(o.order_date, fromStr, toStr)
    );
    const rev = Math.round(bOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0) * 100) / 100;
    const cnt = bOrders.length;
    const delivered = bOrders.filter((o) => ["Entregado", "Entregada"].includes(o.status)).length;
    return {
      branch_id: b.id,
      branch_name: b.name,
      revenue: rev,
      orders: cnt,
      avg_ticket: cnt ? Math.round((rev / cnt) * 100) / 100 : 0,
      delivered,
    };
  });
}

export async function reportAlerts({ branch_id = null } = {}) {
  const { bizOrders } = await loadBusinessReportContext(branch_id);
  const cutoffMs = Date.now() - 48 * 3600 * 1000;
  const delayed = bizOrders.filter(
    (o) =>
      !["Entregado", "Entregada", "Cancelado"].includes(o.status) &&
      o.order_date &&
      new Date(o.order_date).getTime() <= cutoffMs
  ).length;

  const alerts = [];
  if (delayed > 0) {
    alerts.push({ level: "warning", message: `${delayed} orden(es) con más de 48h sin entrega` });
  } else {
    alerts.push({ level: "success", message: "Sin alertas — operación al día" });
  }
  return { alerts };
}

export async function reportOverview({ branch_id = null } = {}) {
  const { bizOrders } = await loadBusinessReportContext(branch_id);
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);
  const cutoffMs = Date.now() - 48 * 3600 * 1000;

  let todayRev = 0;
  let monthRev = 0;
  let monthCount = 0;
  let activeCount = 0;
  let overdueCount = 0;
  let receivable = 0;
  const serviceCounts = {};
  const funnelStatuses = ["Creada", "En proceso", "En Producción", "Listo para posicionar", "Listo", "Entregado"];
  const statusCounts = {};
  let cycleHoursSum = 0;
  let cycleCount = 0;

  for (const o of bizOrders) {
    const dStr = String(o.order_date || "").slice(0, 10);
    const tot = Number(o.total_amount || 0);
    const paid = Number(o.amount_paid || 0);

    if (dStr === todayStr) todayRev += tot;
    if (dStr.startsWith(monthPrefix)) {
      monthRev += tot;
      monthCount += 1;
      for (const oi of o.items || []) {
        const nm = oi.item_name || "Prenda";
        serviceCounts[nm] = (serviceCounts[nm] || 0) + Number(oi.quantity || 1);
      }
    }

    const stNorm = o.status === "Entregada" ? "Entregado" : o.status;
    statusCounts[stNorm] = (statusCounts[stNorm] || 0) + 1;

    if (!["Entregado", "Entregada", "Cancelado"].includes(o.status)) {
      activeCount += 1;
      if (o.order_date && new Date(o.order_date).getTime() <= cutoffMs) {
        overdueCount += 1;
      }
    }

    if (o.payment_status !== "paid") {
      receivable += Math.max(0, tot - paid);
    }

    if (o.delivered_at && o.order_date) {
      const hrs = (new Date(o.delivered_at).getTime() - new Date(o.order_date).getTime()) / 3600000;
      if (hrs >= 0) {
        cycleHoursSum += hrs;
        cycleCount += 1;
      }
    }
  }

  const sortedServices = Object.entries(serviceCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([service, orders]) => ({ service, orders }));

  return {
    today_revenue: Math.round(todayRev * 100) / 100,
    month_revenue: Math.round(monthRev * 100) / 100,
    month_count: monthCount,
    ticket_avg: monthCount ? Math.round((monthRev / monthCount) * 100) / 100 : 0,
    active_count: activeCount,
    overdue_count: overdueCount,
    receivable: Math.round(receivable * 100) / 100,
    top_service: sortedServices[0]?.service || null,
    total_orders: bizOrders.length,
    in_process: (statusCounts["En proceso"] || 0) + (statusCounts["En Producción"] || 0) + (statusCounts["Listo para posicionar"] || 0),
    ready: statusCounts["Listo"] || 0,
    delivered: statusCounts["Entregado"] || 0,
    overdue: overdueCount,
    avg_cycle_hours: cycleCount ? Math.round((cycleHoursSum / cycleCount) * 10) / 10 : null,
    funnel: funnelStatuses
      .filter((st) => (statusCounts[st] || 0) > 0)
      .map((st) => ({ name: st, value: statusCounts[st] })),
    by_service: sortedServices.slice(0, 8),
  };
}

export async function reportReceivable({ branch_id = null } = {}) {
  const { bizBranches, bizOrders, clients } = await loadBusinessReportContext(branch_id);
  const branchMap = Object.fromEntries(bizBranches.map((b) => [Number(b.id), b.name]));
  const clientMap = Object.fromEntries(clients.map((c) => [Number(c.id), c]));

  const pendingOrders = bizOrders.filter(
    (o) => o.payment_status !== "paid" && Number(o.total_amount || 0) > Number(o.amount_paid || 0)
  );

  const list = pendingOrders.map((o) => {
    const tot = Number(o.total_amount || 0);
    const paid = Number(o.amount_paid || 0);
    const balance = Math.round((tot - paid) * 100) / 100;
    const daysOld = o.order_date
      ? Math.max(0, Math.floor((Date.now() - new Date(o.order_date).getTime()) / 86400000))
      : 0;
    const c = clientMap[Number(o.client_id)];
    return {
      folio: o.folio || String(o.id),
      client_name: c ? `${c.full_name || ""} ${c.last_name || ""}`.trim() : o.client_name || "—",
      client_phone: c?.phone || "",
      branch_name: branchMap[Number(o.branch_id)] || "",
      order_date: String(o.order_date || "").slice(0, 10),
      total_amount: tot,
      amount_paid: paid,
      balance,
      days_old: daysOld,
      status: o.status,
    };
  });

  const totalPending = Math.round(list.reduce((s, r) => s + r.balance, 0) * 100) / 100;
  const aging = {
    Hoy: list.filter((r) => r.days_old === 0).reduce((s, r) => s + r.balance, 0),
    "1-7 días": list.filter((r) => r.days_old >= 1 && r.days_old <= 7).reduce((s, r) => s + r.balance, 0),
    "8-30 días": list.filter((r) => r.days_old >= 8 && r.days_old <= 30).reduce((s, r) => s + r.balance, 0),
    "+30 días": list.filter((r) => r.days_old > 30).reduce((s, r) => s + r.balance, 0),
  };

  const totalPaidCount = bizOrders.filter((o) => o.payment_status === "paid").length;
  const pct = bizOrders.length ? Math.round((totalPaidCount / bizOrders.length) * 1000) / 10 : 0;

  return {
    total_pending: totalPending,
    pending_orders: list.length,
    partial_orders: list.filter((r) => r.amount_paid > 0).length,
    pct_paid_on_receive: pct,
    aging,
    pending_list: list,
  };
}

export async function reportClientsDetail({ branch_id = null, date_from = "", date_to = "" } = {}) {
  const { fromStr, toStr } = resolveDateRange(date_from, date_to);
  const { bizOrders, clients } = await loadBusinessReportContext(branch_id);
  const clientMap = Object.fromEntries(clients.map((c) => [Number(c.id), c]));

  const periodOrders = bizOrders.filter((o) => inDateRange(o.order_date, fromStr, toStr));
  const totalOrdersByClient = {};
  const lastOrderByClient = {};
  for (const o of bizOrders) {
    const cid = Number(o.client_id);
    if (!cid) continue;
    totalOrdersByClient[cid] = (totalOrdersByClient[cid] || 0) + 1;
    const d = String(o.order_date || "").slice(0, 10);
    if (!lastOrderByClient[cid] || d > lastOrderByClient[cid]) lastOrderByClient[cid] = d;
  }

  const periodSpend = {};
  for (const o of periodOrders) {
    const cid = Number(o.client_id);
    if (!cid) continue;
    if (!periodSpend[cid]) periodSpend[cid] = { orders: 0, total: 0 };
    periodSpend[cid].orders += 1;
    periodSpend[cid].total = Math.round((periodSpend[cid].total + Number(o.total_amount || 0)) * 100) / 100;
  }

  const topClients = Object.entries(periodSpend)
    .map(([cidStr, info]) => {
      const c = clientMap[Number(cidStr)];
      return {
        client_id: Number(cidStr),
        client_name: c ? `${c.full_name || ""} ${c.last_name || ""}`.trim() : `Cliente #${cidStr}`,
        phone: c?.phone || "",
        orders: info.orders,
        total: info.total,
        points: Number(c?.points_balance || 0),
      };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  const periodClientIds = Object.keys(periodSpend).map(Number);
  const returning = periodClientIds.filter((cid) => (totalOrdersByClient[cid] || 0) >= 2).length;
  const newClients = periodClientIds.length - returning;
  const avgTicket = periodOrders.length
    ? Math.round(
        (periodOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0) / periodOrders.length) * 100
      ) / 100
    : 0;

  const sixtyAgo = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const inactiveClients = Object.entries(lastOrderByClient)
    .filter(([, lastDate]) => lastDate && lastDate < sixtyAgo)
    .map(([cidStr, lastDate]) => {
      const c = clientMap[Number(cidStr)];
      return {
        client_id: Number(cidStr),
        client_name: c ? `${c.full_name || ""} ${c.last_name || ""}`.trim() : `Cliente #${cidStr}`,
        phone: c?.phone || "",
        last_order: lastDate,
        total_orders: totalOrdersByClient[Number(cidStr)] || 0,
      };
    })
    .slice(0, 30);

  return {
    new_clients: newClients,
    returning_clients: returning,
    avg_ticket: avgTicket,
    top_clients: topClients,
    inactive_clients: inactiveClients,
    upcoming_birthdays: [],
  };
}

export async function reportDiscounts({ branch_id = null, date_from = "", date_to = "" } = {}) {
  const { fromStr, toStr } = resolveDateRange(date_from, date_to);
  const { bizOrders, promos, bizId } = await loadBusinessReportContext(branch_id);
  const orders = bizOrders.filter((o) => inDateRange(o.order_date, fromStr, toStr));

  const totalSubtotal = Math.round(orders.reduce((s, o) => s + Number(o.subtotal || 0), 0) * 100) / 100;
  const totalDiscount = Math.round(orders.reduce((s, o) => s + Number(o.discount || 0), 0) * 100) / 100;
  const totalRevenue = Math.round(orders.reduce((s, o) => s + Number(o.total_amount || 0), 0) * 100) / 100;
  const ordersWithDiscount = orders.filter((o) => Number(o.discount || 0) > 0);

  let totalPoints = 0;
  for (const o of orders) {
    for (const p of o.payments || []) {
      totalPoints += Number(p.points_used || 0);
    }
  }

  const activePromos = promos.filter((p) => Number(p.business_id) === Number(bizId) && p.active !== false);
  const byPromo = activePromos.map((p) => ({
    promo_id: p.id,
    promo_title: p.title || p.name || "Promoción",
    times_used: ordersWithDiscount.length,
    total_discount: totalDiscount,
    revenue: Math.round(ordersWithDiscount.reduce((s, o) => s + Number(o.total_amount || 0), 0) * 100) / 100,
  }));

  return {
    gross_revenue: totalSubtotal,
    total_discounted: totalDiscount,
    total_revenue: totalRevenue,
    orders_count: orders.length,
    orders_with_discount: ordersWithDiscount.length,
    discount_pct: totalSubtotal > 0 ? Math.round((totalDiscount / totalSubtotal) * 1000) / 10 : 0,
    points_redeemed: totalPoints,
    points_value: totalPoints,
    by_promotion: byPromo,
  };
}

export async function reportClientBehavior() {
  const { bizOrders, clients, bizId, bizBranches } = await loadBusinessReportContext(null);
  const branchIds = new Set(bizBranches.map((b) => Number(b.id)));
  const bizClients = clients.filter(
    (c) => Number(c.business_id) === Number(bizId) || (c.branch_id && branchIds.has(Number(c.branch_id)))
  );

  const result = bizClients.map((c) => {
    const completed = bizOrders.filter(
      (o) => Number(o.client_id) === Number(c.id) && ["Listo", "Entregado", "Entregada"].includes(o.status)
    );
    const totalOrders = completed.length;
    const avgTicket = totalOrders
      ? Math.round((completed.reduce((s, o) => s + Number(o.total_amount || 0), 0) / totalOrders) * 100) / 100
      : 0;
    const dates = completed.map((o) => o.order_date).filter(Boolean).sort();
    const lastVisit = dates[dates.length - 1] || null;
    const daysInactive = lastVisit
      ? Math.max(0, Math.floor((Date.now() - new Date(lastVisit).getTime()) / 86400000))
      : null;

    let freq = totalOrders;
    if (dates.length >= 2) {
      const spanDays = Math.max(1, (new Date(dates[dates.length - 1]).getTime() - new Date(dates[0]).getTime()) / 86400000);
      freq = Math.round((totalOrders / (spanDays / 30)) * 100) / 100;
    }

    return {
      client_id: c.id,
      full_name: `${c.full_name || ""} ${c.last_name || ""}`.trim(),
      phone: c.phone || "",
      email: c.email || "",
      client_type: c.client_type_name || null,
      total_orders: totalOrders,
      avg_ticket: avgTicket,
      last_visit: lastVisit,
      days_inactive: daysInactive,
      freq_per_month: freq,
    };
  });

  result.sort((a, b) => (a.days_inactive === null ? 1 : b.days_inactive === null ? -1 : b.days_inactive - a.days_inactive));
  return { clients: result };
}
