import { doc, runTransaction } from "firebase/firestore";
import { db } from "../config";
import {
  assertFirebase,
  getAllDocs,
  getById,
  getClientSession,
  getSessionClaims,
  normId,
} from "../helpers";
import { getBusinessHours, listHolidays } from "./tenantService";
import { sendClientMessage } from "./clientService";

const DAY_NAMES_ES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

function currentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

function isOrderReadyStatus(status) {
  const s = String(status || "").trim().toLowerCase();
  return s === "lista" || s === "listo" || s === "ready" || s.includes("lista para");
}

function isOrderDeliveredOrCancelled(status) {
  const s = String(status || "").trim().toLowerCase();
  return (
    s.includes("entregad") ||
    s.includes("delivered") ||
    s.includes("cancel")
  );
}

function isOrderCancelled(status) {
  return String(status || "").trim().toLowerCase().includes("cancel");
}

function computeBalanceDue(order) {
  const total = Number(order?.total_amount || 0);
  const paid = Number(order?.amount_paid ?? order?.paid_amount ?? 0);
  if (String(order?.payment_status || "").toLowerCase() === "paid") return 0;
  return Math.max(0, Math.round((total - paid) * 100) / 100);
}

function daysBetween(isoDate, nowMs = Date.now()) {
  if (!isoDate) return 0;
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((nowMs - ts) / (1000 * 60 * 60 * 24)));
}

async function assertAndConsumeAIQuota(businessId) {
  assertFirebase();
  const bId = normId(businessId);
  if (!bId) throw new Error("Negocio no identificado.");

  const bizRef = doc(db, "businesses", String(bId));
  const ym = currentMonthKey();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(bizRef);
    if (!snap.exists()) throw new Error("Negocio no encontrado.");
    const biz = snap.data();

    if (!biz.ai_enabled) {
      throw new Error(
        "El Asistente de IA no está habilitado para este negocio. Actívalo desde Super Admin."
      );
    }

    const limit = Number(biz.ai_monthly_limit ?? 500);
    const used = biz.ai_usage_month === ym ? Number(biz.ai_usage_count || 0) : 0;

    if (limit > 0 && used >= limit) {
      throw new Error(
        `Se alcanzó el límite mensual de consultas de IA (${used}/${limit}). Contacta al administrador para ampliar tu plan.`
      );
    }

    const nextCount = used + 1;
    tx.update(bizRef, {
      ai_usage_month: ym,
      ai_usage_count: nextCount,
    });

    return {
      business: biz,
      ai_usage_count: nextCount,
      ai_monthly_limit: limit,
    };
  });
}

async function buildBusinessSnapshot(businessId, branchId = null) {
  const bId = normId(businessId);
  const brId = branchId ? normId(branchId) : null;
  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const [biz, allOrders, allClients, allCuts, allExpenses, hours] = await Promise.all([
    getById("businesses", bId),
    getAllDocs("orders"),
    getAllDocs("clients"),
    getAllDocs("cash_cuts"),
    getAllDocs("expenses"),
    getBusinessHours(bId).catch(() => []),
  ]);

  if (!biz) throw new Error("Negocio no encontrado");

  const scopeFilter = (row) => {
    if (Number(row.business_id) !== Number(bId)) return false;
    if (brId && row.branch_id && Number(row.branch_id) !== Number(brId)) return false;
    return true;
  };

  const orders = allOrders.filter(scopeFilter);
  const clients = allClients.filter((c) => Number(c.business_id) === Number(bId));
  const clientsMap = Object.fromEntries(clients.map((c) => [Number(c.id), c]));
  const cuts = allCuts.filter(scopeFilter);
  const expenses = allExpenses.filter(scopeFilter);

  // 1. Stuck / Ready uncollected orders
  const readyOrders = orders
    .filter((o) => isOrderReadyStatus(o.status))
    .map((o) => {
      const refDate = o.ready_at || o.delivery_date || o.order_date;
      const daysWaiting = daysBetween(refDate, nowMs);
      const clientDoc = clientsMap[Number(o.client_id)] || null;
      return {
        id: o.id,
        folio: o.folio || String(o.id),
        client_id: o.client_id,
        client_name: o.client_name || clientDoc?.full_name || "Cliente",
        client_email: clientDoc?.email || "",
        client_phone: clientDoc?.phone || "",
        carousel_position: o.carousel_position || "",
        days_waiting: daysWaiting,
        total_amount: Number(o.total_amount || 0),
        balance_due: computeBalanceDue(o),
      };
    })
    .sort((a, b) => b.days_waiting - a.days_waiting || b.balance_due - a.balance_due);

  const stuck7d = readyOrders.filter((o) => o.days_waiting >= 7);

  // 2. Sales pulse (last 7 days vs previous 7 days) + slowest open day
  let currentWeekSales = 0;
  let prevWeekSales = 0;
  const salesByDow = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  for (const o of orders) {
    if (isOrderCancelled(o.status)) continue;
    const ts = new Date(o.order_date || o.created_at || 0).getTime();
    const amt = Number(o.total_amount || 0);
    if (!Number.isNaN(ts) && ts > 0) {
      const age = nowMs - ts;
      if (age <= sevenDaysMs) currentWeekSales += amt;
      else if (age <= sevenDaysMs * 2) prevWeekSales += amt;

      if (age <= sevenDaysMs * 4) {
        const jsDay = new Date(ts).getDay();
        const pyDow = jsDay === 0 ? 6 : jsDay - 1;
        salesByDow[pyDow] = (salesByDow[pyDow] || 0) + amt;
      }
    }
  }

  const openDays = hours.filter((h) => h.is_open !== false).map((h) => Number(h.day_of_week));
  const candidateDows = openDays.length > 0 ? openDays : [0, 1, 2, 3, 4, 5];
  let slowestDow = candidateDows[1] ?? 1; // default Martes if tie/zero
  let minDowVal = Infinity;
  for (const dow of candidateDows) {
    const val = salesByDow[dow] ?? 0;
    if (val < minDowVal) {
      minDowVal = val;
      slowestDow = dow;
    }
  }

  const pctChange =
    prevWeekSales > 0
      ? Math.round(((currentWeekSales - prevWeekSales) / prevWeekSales) * 100)
      : currentWeekSales > 0
      ? 100
      : 0;

  // 3. Cash cuts discrepancies & weekly expenses
  const recentCuts = cuts.filter((c) => {
    const ts = new Date(c.created_at || c.cut_date || 0).getTime();
    return !Number.isNaN(ts) && nowMs - ts <= sevenDaysMs;
  });
  const discrepancies = recentCuts.filter((c) => Math.abs(Number(c.difference || 0)) >= 1);
  const latestDisc = discrepancies.sort((a, b) =>
    String(b.created_at || "").localeCompare(String(a.created_at || ""))
  )[0];

  const weekExpenses = expenses
    .filter((e) => {
      const ts = new Date(e.expense_date || e.created_at || 0).getTime();
      return !Number.isNaN(ts) && nowMs - ts <= sevenDaysMs;
    })
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  // 4. Dormant frequent clients (+30 days since last order)
  const lastOrderByClient = {};
  for (const o of orders) {
    if (isOrderCancelled(o.status)) continue;
    const cid = Number(o.client_id);
    const ts = new Date(o.order_date || o.created_at || 0).getTime();
    if (!Number.isNaN(ts) && (!lastOrderByClient[cid] || ts > lastOrderByClient[cid])) {
      lastOrderByClient[cid] = ts;
    }
  }

  const dormantList = clients
    .filter((c) => {
      const isFreq =
        Number(c.visits_count || 0) >= 3 ||
        String(c.client_type_name || "").toLowerCase() === "frecuente";
      if (!isFreq) return false;
      const lastTs = lastOrderByClient[Number(c.id)];
      if (!lastTs) return false;
      return daysBetween(new Date(lastTs).toISOString(), nowMs) >= 30;
    })
    .map((c) => ({
      id: c.id,
      name: `${c.full_name || ""} ${c.last_name || ""}`.trim(),
      visits: Number(c.visits_count || 0),
      days_since: daysBetween(new Date(lastOrderByClient[Number(c.id)]).toISOString(), nowMs),
      email: c.email || "",
      phone: c.phone || "",
    }))
    .sort((a, b) => b.visits - a.visits);

  const ym = currentMonthKey();
  const usageCount = biz.ai_usage_month === ym ? Number(biz.ai_usage_count || 0) : 0;

  return {
    business_id: biz.id,
    business_name: biz.name,
    ai_enabled: Boolean(biz.ai_enabled),
    ai_monthly_limit: Number(biz.ai_monthly_limit ?? 500),
    ai_usage_count: usageCount,
    stuck_orders: {
      ready_count: readyOrders.length,
      ready_balance_due: Math.round(readyOrders.reduce((s, o) => s + o.balance_due, 0) * 100) / 100,
      ready_total_value: Math.round(readyOrders.reduce((s, o) => s + o.total_amount, 0) * 100) / 100,
      stuck_7d_count: stuck7d.length,
      stuck_7d_balance_due: Math.round(stuck7d.reduce((s, o) => s + o.balance_due, 0) * 100) / 100,
      top_orders: readyOrders.slice(0, 8),
    },
    sales_pulse: {
      current_week_sales: Math.round(currentWeekSales * 100) / 100,
      prev_week_sales: Math.round(prevWeekSales * 100) / 100,
      pct_change: pctChange,
      slowest_day_name: DAY_NAMES_ES[slowestDow] || "Martes",
    },
    cash_alerts: {
      discrepancies_count: discrepancies.length,
      latest_discrepancy: latestDisc
        ? {
            difference: Number(latestDisc.difference || 0),
            date: String(latestDisc.created_at || latestDisc.cut_date || "").slice(0, 10),
          }
        : null,
      week_expenses: Math.round(weekExpenses * 100) / 100,
    },
    dormant_clients: {
      count: dormantList.length,
      top_list: dormantList.slice(0, 8),
    },
  };
}

export async function getBusinessAIBriefing(query = {}) {
  const claims = getSessionClaims();
  const bizId = normId(query.business_id ?? claims.business_id);
  const brId = query.branch_id ? normId(query.branch_id) : null;
  if (!bizId) throw new Error("Negocio no identificado");
  return buildBusinessSnapshot(bizId, brId);
}

export async function sendStuckOrdersReminders(payload = {}) {
  const claims = getSessionClaims();
  const bizId = normId(payload.business_id ?? claims.business_id);
  const minDays = Number(payload.min_days ?? 0);
  if (!bizId) throw new Error("Negocio no identificado");

  const [biz, snapshot] = await Promise.all([
    getById("businesses", bizId),
    buildBusinessSnapshot(bizId, payload.branch_id),
  ]);

  if (!biz?.ai_enabled) {
    throw new Error("El módulo Zentro AI no está habilitado para este negocio.");
  }

  const allReady = snapshot.stuck_orders.top_orders || [];
  const targets = allReady.filter((o) => o.days_waiting >= minDays);

  let emailSent = 0;
  let portalNotified = 0;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const portalUrl = `${origin}/#/client-portal?c=${bizId}`;

  for (const ord of targets) {
    const dueTxt =
      ord.balance_due > 0
        ? ` Saldo pendiente por liquidar: $${ord.balance_due.toFixed(2)} MXN.`
        : " Tu orden ya se encuentra pagada.";

    if (ord.client_id) {
      await sendClientMessage(
        ord.client_id,
        `Recordatorio: Tu orden #${ord.folio} está lista`,
        `Hola ${ord.client_name}, te recordamos que tus prendas de la orden #${ord.folio} están listas para entrega en ${biz.name}.${dueTxt}`
      ).catch(() => {});
      portalNotified++;
    }

    if (ord.client_email) {
      try {
        const res = await fetch("/api/send-welcome-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: ord.client_email,
            full_name: ord.client_name,
            business_name: biz.name || "Zentro Cleaner",
            business_email: biz.email || "",
            primary_color: biz.portal_primary_color || "#0F172A",
            logo_url: biz.portal_logo_url || "",
            portal_url: portalUrl,
            custom_subject: `Recordatorio amable: Tu orden #${ord.folio} te espera en ${biz.name}`,
            custom_body: `Hola ${ord.client_name},\n\nTe recordamos que tu orden #${ord.folio} ya está lista en sucursal para cuando gustes pasar a recogerla.${dueTxt}\n\nPuedes revisar el detalle en tu portal.`,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (d?.sent) emailSent++;
      } catch {
        // Non-blocking
      }
    }
  }

  return {
    total_orders: targets.length,
    email_sent: emailSent,
    portal_notified: portalNotified,
  };
}

export async function askBusinessAICopilot(payload = {}) {
  const claims = getSessionClaims();
  if (claims.role === "employee") {
    throw new Error("Zentro Copilot financiero es exclusivo para dueños y gerentes.");
  }
  const bizId = normId(payload.business_id ?? claims.business_id);
  const message = String(payload.message || "").trim();
  if (!message) throw new Error("Escribe una consulta para Zentro Copilot.");

  const quotaInfo = await assertAndConsumeAIQuota(bizId);
  const snapshot = await buildBusinessSnapshot(bizId, payload.branch_id);

  const systemPrompt = [
    `Eres "Zentro Copilot", el asesor financiero y operativo experto en tintorerías, lavanderías, planchadurías y sastrerías para el negocio "${snapshot.business_name}" en México.`,
    `Responde siempre en español claro, directo, ejecutivo y accionable (usa viñetas cortas y montos en MXN).`,
    `NUNCA inventes cifras que contradigan estos datos reales del negocio en Firestore:`,
    JSON.stringify(snapshot),
    `Si el dueño pide una promoción o mensaje, incluye el texto listo para copiar usando variables como {nombre} y {portal}.`,
  ].join("\n\n");

  const history = Array.isArray(payload.history) ? payload.history.slice(-8) : [];
  const messages = [...history, { role: "user", content: message }];

  const res = await fetch("/api/ai-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemPrompt,
      messages,
      fallbackContext: {
        mode: "business",
        business_name: snapshot.business_name,
        snapshot,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Error al consultar Zentro Copilot.");

  return {
    reply: data.reply || "Sin respuesta.",
    provider: data.provider,
    missing_key: Boolean(data.missing_key),
    ai_usage_count: quotaInfo.ai_usage_count,
    ai_monthly_limit: quotaInfo.ai_monthly_limit,
  };
}

export async function draftPromotionWithAI(payload = {}) {
  const claims = getSessionClaims();
  const bizId = normId(payload.business_id ?? claims.business_id);
  const channel = payload.channel === "whatsapp" ? "whatsapp" : "email";
  const goal = String(payload.goal || "").trim();
  const triggerType = String(payload.trigger_type || "").trim();

  const quotaInfo = await assertAndConsumeAIQuota(bizId);
  const biz = quotaInfo.business;

  const systemPrompt =
    channel === "email"
      ? `Eres experto en marketing para tintorerías en México ("${biz.name}"). Redacta un correo breve, cálido y persuasivo. RESPONDE ESTRICTAMENTE EN JSON PURO sin backticks con las llaves {"subject": "...", "body": "..."}. Respeta variables dinámicas útiles como {nombre} y {portal}${
          triggerType === "order_ready" ? " y {folio}" : ""
        }${triggerType === "client_welcome" ? ", {usuario} y {contrasena}" : ""}.`
      : `Eres experto en marketing por WhatsApp para tintorerías en México ("${biz.name}"). Redacta un mensaje corto, amigable, con 2-3 emojis máximo y llamado a la acción claro. Respeta variables dinámicas como {nombre} y {portal}${
          triggerType === "order_ready" ? " y {folio}" : ""
        }. Devuelve solo el texto del mensaje.`;

  const userPrompt = goal
    ? `Objetivo del mensaje: ${goal}`
    : `Redacta una plantilla atractiva para ${triggerType || "promoción semanal de tintorería y planchado"}.`;

  const res = await fetch("/api/ai-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
      fallbackContext: {
        mode: "promo_draft",
        business_name: biz.name,
        channel,
        goal,
        trigger_type: triggerType,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "No se pudo generar el borrador.");

  let subject = "";
  let body = String(data.reply || "").trim();

  if (channel === "email") {
    const cleaned = body.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    try {
      const parsed = JSON.parse(cleaned);
      subject = parsed.subject || `Novedades para ti en ${biz.name}`;
      body = parsed.body || body;
    } catch {
      subject = `✨ Un mensaje especial de ${biz.name}`;
    }
  }

  return {
    subject,
    body,
    provider: data.provider,
    missing_key: Boolean(data.missing_key),
    ai_usage_count: quotaInfo.ai_usage_count,
    ai_monthly_limit: quotaInfo.ai_monthly_limit,
  };
}

export async function askClientPortalAI(payload = {}) {
  const sess = getClientSession();
  if (!sess?.client_id) {
    throw new Error("Inicia sesión nuevamente en tu portal para usar el asistente.");
  }

  const message = String(payload.message || "").trim();
  if (!message) throw new Error("Escribe tu pregunta.");

  const client = await getById("clients", sess.client_id);
  if (!client) throw new Error("Cliente no encontrado.");

  let bizId = normId(sess.business_id ?? client.business_id);
  if (!bizId && client.branch_id) {
    const br = await getById("branches", client.branch_id);
    bizId = normId(br?.business_id);
  }
  if (!bizId) throw new Error("Tintorería no identificada.");

  const quotaInfo = await assertAndConsumeAIQuota(bizId);
  const biz = quotaInfo.business;

  const [allOrders, hours, holidays, services, categories, items, allPromos] = await Promise.all([
    getAllDocs("orders"),
    getBusinessHours(bizId).catch(() => []),
    listHolidays(bizId).catch(() => []),
    getAllDocs("services"),
    getAllDocs("categories"),
    getAllDocs("items"),
    getAllDocs("promotions"),
  ]);

  // STRICT ISOLATION: Only this client's orders
  const clientOrders = allOrders
    .filter((o) => Number(o.client_id) === Number(client.id))
    .sort((a, b) => String(b.order_date || "").localeCompare(String(a.order_date || "")))
    .slice(0, 12)
    .map((o) => ({
      folio: o.folio || String(o.id),
      status: o.status || "Pendiente",
      order_date: String(o.order_date || "").slice(0, 10),
      promised_date: String(o.delivery_date || "").slice(0, 10),
      delivered_at: o.delivered_at ? String(o.delivered_at).slice(0, 10) : null,
      total_amount: Number(o.total_amount || 0),
      amount_paid: Number(o.amount_paid || 0),
      balance_due: isOrderDeliveredOrCancelled(o.status) ? 0 : computeBalanceDue(o),
      garments: (o.items || []).map((it) => `${it.quantity || 1}x ${it.product_name || it.item_name || "Prenda"}`),
    }));

  // Real business catalog prices (scoped or global items)
  const svcMap = Object.fromEntries(services.map((s) => [Number(s.id), s.name]));
  const catMap = Object.fromEntries(categories.map((c) => [Number(c.id), c]));
  const catalogItems = items
    .filter((it) => !it.business_id || Number(it.business_id) === Number(bizId))
    .slice(0, 120)
    .map((it) => {
      const cat = catMap[Number(it.category_id)];
      const svcName = svcMap[Number(it.service_id || cat?.service_id)] || "Tintorería";
      return {
        name: it.name,
        service: svcName,
        category: cat?.name || "",
        price: Number(it.price ?? it.base_price ?? 0),
      };
    });

  const hoursSummary = hours
    .sort((a, b) => Number(a.day_of_week) - Number(b.day_of_week))
    .map((h) => {
      const dayName = DAY_NAMES_ES[Number(h.day_of_week)] || "";
      return h.is_open ? `${dayName}: ${h.open_time} a ${h.close_time}` : `${dayName}: Cerrado`;
    })
    .join(" | ");

  const activeHolidayLabels = holidays
    .filter((h) => h.is_active !== false)
    .map((h) => `${h.name} (${h.label_date || h.specific_date || h.date || "oficial"})`);

  const todayStr = new Date().toLocaleDateString("es-MX", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const activePromos = allPromos
    .filter(
      (p) =>
        Number(p.business_id) === Number(bizId) &&
        p.active !== false &&
        (!p.ends_at || String(p.ends_at).slice(0, 10) >= todayIso)
    )
    .map((p) => p.title);

  const clientContext = {
    today: todayStr,
    business_name: biz.name,
    client: {
      name: `${client.full_name || ""} ${client.last_name || ""}`.trim(),
      type: client.client_type_name || "Cliente",
      points: Number(client.points_balance || 0),
      visits: Number(client.visits_count || 0),
    },
    hours_summary: hoursSummary,
    active_holidays: activeHolidayLabels,
    active_promotions: activePromos,
    orders: clientOrders,
    catalog: catalogItems,
  };

  const systemPrompt = [
    `Eres el Asistente Virtual 24/7 de la tintorería "${biz.name}". Atiendes exclusivamente al cliente "${clientContext.client.name}".`,
    `Reglas estrictas:`,
    `1. Responde en español amable, breve y muy útil.`,
    `2. Para órdenes y saldos, usa ÚNICAMENTE las órdenes de este cliente incluidas en el contexto.`,
    `3. Para precios o cotizaciones, usa ÚNICAMENTE la lista "catalog" del contexto (aclarando que es un estimado sujeto a revisión física de la prenda en mostrador). Si una prenda no aparece con precio aún, invítalo amablemente a cotizarla en mostrador.`,
    `4. Si el cliente pregunta por una MANCHA (vino, sangre, grasa, aceite, tinta, café, maquillaje, cera, etc.) o tela delicada (seda, lino, lana, gamuza), dale primero una guía experta de "Primeros Auxilios" de qué NO hacer en casa para no fijar la mancha ni dañar la prenda, y luego invítalo a traerla indicando horarios y precio estimado si existe en catálogo.`,
    `5. Respeta los horarios de atención y días festivos cerrados del contexto (Hoy es ${todayStr}).`,
    `Contexto verificado:`,
    JSON.stringify(clientContext),
  ].join("\n\n");

  const history = Array.isArray(payload.history) ? payload.history.slice(-8) : [];
  const messages = [...history, { role: "user", content: message }];

  const res = await fetch("/api/ai-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemPrompt,
      messages,
      fallbackContext: {
        mode: "client",
        ...clientContext,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "El asistente no está disponible en este momento.");

  return {
    reply: data.reply || "Con gusto te ayudo en sucursal.",
    provider: data.provider,
    missing_key: Boolean(data.missing_key),
  };
}
