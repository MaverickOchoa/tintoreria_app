// Vercel Serverless Function — Zentro AI Assistant (Gemini 2.5 Flash + Data-Grounded Fallback)

function formatMoney(n) {
  const val = Number(n || 0);
  return `$${val.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;
}

function buildStainAdvice(question) {
  const q = question.toLowerCase();
  if (q.includes("vino") || q.includes("tinto")) {
    return "🍷 **Primeros auxilios (Vino tinto):** NO frotes ni apliques agua caliente ni sal (la sal puede fijar el pigmento en ciertas fibras). Absorbe suavemente con una servilleta blanca seca presionando sin tallar y tráela lo antes posible para desmanchado profesional.";
  }
  if (q.includes("grasa") || q.includes("aceite") || q.includes("mantequilla") || q.includes("salsa")) {
    return "🫒 **Primeros auxilios (Grasa / Aceite):** NO le pongas agua (el agua encapsula la grasa en la tela) ni la metas a secadora. Retira el exceso sólido con cuidado, puedes poner un poco de fécula de maíz/talco sin frotar para absorber y tráela a Tintorería en seco.";
  }
  if (q.includes("sangre")) {
    return "🩸 **Primeros auxilios (Sangre):** Regla de oro: **NUNCA uses agua tibia ni caliente** (coagula la proteína y fija la mancha permanentemente). Solo presiona con un paño humedecido en agua fría si es tela lavable, o tráela directo sin tocar si es seda/lana/traje.";
  }
  if (q.includes("tinta") || q.includes("pluma") || q.includes("plumon") || q.includes("marcador")) {
    return "🖊️ **Primeros auxilios (Tinta):** NO talles ni apliques alcohol o acetona en casa (disuelve la tinta y extiende la aureola, además de quemar acetatos o sedas). Déjala seca tal cual y tráela a mostrador para aplicar solvente selectivo.";
  }
  if (q.includes("cafe") || q.includes("café") || q.includes("te ") || q.includes("chocolate")) {
    return "☕ **Primeros auxilios (Café / Chocolate):** Absorbe el exceso con servilleta seca sin frotar y evita aplicar jabón de barra (fija los taninos amarillos). Tráela pronto para tratamiento enzimático.";
  }
  if (q.includes("maquillaje") || q.includes("labial") || q.includes("base")) {
    return "💄 **Primeros auxilios (Maquillaje / Labial):** Tiene base grasa y pigmento; NO talles con toallitas húmedas porque empujan el pigmento dentro del tejido. Tráela sin frotar para lavado en seco.";
  }
  if (q.includes("mancha") || q.includes("cera") || q.includes("chicle") || q.includes("seda") || q.includes("lana") || q.includes("lino")) {
    return "✨ **Consejo de cuidado:** Evita frotar la mancha, no uses agua caliente ni cloro/quitamanchas caseros y nunca planches sobre una mancha (el calor la sella). Tráela tal cual a sucursal e indícale al mostrador de qué es la mancha.";
  }
  return "";
}

function generateSmartLocalReply(messages, ctx = {}) {
  const lastUserMsg =
    [...(messages || [])].reverse().find((m) => m.role === "user")?.content || "";
  const q = String(lastUserMsg).toLowerCase();
  const mode = ctx.mode || "business";

  if (mode === "promo_draft") {
    const bizName = ctx.business_name || "nuestra tintorería";
    const channel = ctx.channel || "email";
    const goal = String(ctx.goal || "").trim();
    if (channel === "email") {
      return JSON.stringify({
        subject: `✨ Un beneficio especial para ti en ${bizName}`,
        body:
          `Hola {nombre},\n\n` +
          (goal
            ? `${goal}\n\n`
            : `Queremos consentir tus prendas favoritas en ${bizName}. Aprovecha esta semana nuestra promoción especial en servicios seleccionados y deja tu ropa impecable.\n\n`) +
          `Consulta tus órdenes, puntos y beneficios en tu portal:\n{portal}\n\n¡Te esperamos en sucursal!`,
      });
    }
    return (
      `Hola {nombre} 👋 En *${bizName}* tenemos algo especial para ti: ` +
      (goal || "aprovecha nuestra promoción de la semana y deja tus prendas como nuevas.") +
      ` Revisa tus beneficios en {portal} ¡Te esperamos!`
    );
  }

  if (mode === "client") {
    const client = ctx.client || {};
    const orders = Array.isArray(ctx.orders) ? ctx.orders : [];
    const catalog = Array.isArray(ctx.catalog) ? ctx.catalog : [];
    const hoursSummary = ctx.hours_summary || "Lunes a Sábado";
    const holidays = Array.isArray(ctx.active_holidays) ? ctx.active_holidays : [];
    const bizName = ctx.business_name || "la tintorería";
    const parts = [];

    const stainTip = buildStainAdvice(q);
    if (stainTip) parts.push(stainTip);

    // Match catalog items if asking price / quote / stain on garment
    const matchedItems = catalog.filter((it) => {
      const name = String(it.name || "").toLowerCase();
      return (
        name &&
        name.split(/\s+/).some((word) => word.length >= 4 && q.includes(word))
      );
    });
    if (
      matchedItems.length > 0 ||
      q.includes("precio") ||
      q.includes("cuanto") ||
      q.includes("cuánto") ||
      q.includes("cuesta") ||
      q.includes("cotiza")
    ) {
      const sample = (matchedItems.length > 0 ? matchedItems : catalog).slice(0, 5);
      if (sample.length > 0) {
        const lines = sample
          .map((it) => `• **${it.name}** (${it.service}): desde **${formatMoney(it.price)}**`)
          .join("\n");
        parts.push(
          `📋 **Precios estimados en ${bizName}:**\n${lines}\n*(El precio final se confirma al revisar la prenda en mostrador).*`
        );
      }
    }

    if (
      q.includes("orden") ||
      q.includes("ropa") ||
      q.includes("prenda") ||
      q.includes("list") ||
      q.includes("debo") ||
      q.includes("saldo") ||
      parts.length === 0
    ) {
      const active = orders.filter(
        (o) => !["DELIVERED", "ENTREGADO", "ENTREGADA", "CANCELLED", "CANCELADO"].includes(String(o.status || "").toUpperCase())
      );
      if (active.length === 0) {
        parts.push(
          `👕 Hola **${client.name || "cliente"}**, actualmente no tienes órdenes pendientes por recoger. Llevas **${client.points || 0} puntos** acumulados.`
        );
      } else {
        const totalDue = active.reduce((s, o) => s + Number(o.balance_due || 0), 0);
        const listTxt = active
          .slice(0, 5)
          .map(
            (o) =>
              `• Orden **#${o.folio}**: **${o.status_label || o.status}** — Saldo pendiente: **${formatMoney(o.balance_due)}**${
                o.promised_date ? ` (entrega est.: ${String(o.promised_date).slice(0, 10)})` : ""
              }`
          )
          .join("\n");
        parts.push(
          `👕 **Estado de tus órdenes activas (${active.length}):**\n${listTxt}\n\n💰 **Saldo total por liquidar:** ${formatMoney(totalDue)}`
        );
      }
    }

    if (
      q.includes("horari") ||
      q.includes("abren") ||
      q.includes("abierto") ||
      q.includes("cierran") ||
      q.includes("festiv") ||
      q.includes("puente") ||
      q.includes("lunes") ||
      q.includes("sabado") ||
      q.includes("sábado") ||
      q.includes("domingo")
    ) {
      const holTxt =
        holidays.length > 0
          ? `\n📅 **Días festivos sin servicio:** ${holidays.slice(0, 6).join(", ")}.`
          : "";
      parts.push(`🕒 **Horario de atención en ${bizName}:**\n${hoursSummary}${holTxt}`);
    }

    return parts.join("\n\n");
  }

  // Business Copilot fallback
  const snap = ctx.snapshot || {};
  const stuck = snap.stuck_orders || {};
  const pulse = snap.sales_pulse || {};
  const cash = snap.cash_alerts || {};
  const dormant = snap.dormant_clients || {};

  if (q.includes("promo") || q.includes("estrategia") || q.includes("martes") || q.includes("bajo") || q.includes("flojo")) {
    const day = pulse.slowest_day_name || "Martes";
    return (
      `📈 **Estrategia sugerida para tu día más bajo (${day}):**\n` +
      `1. Lanza un **"${day} de Planchado o 3x2 en Camisas/Pantalones"** exclusivo para clientes frecuentes.\n` +
      `2. Mensaje listo para enviar:\n` +
      `> *"Hola {nombre}, este ${day} aprovecha 20% de descuento en Planchado y Tintorería presentando tu portal {portal}. ¡Te esperamos!"*`
    );
  }

  if (q.includes("corte") || q.includes("caja") || q.includes("gasto") || q.includes("diferencia")) {
    return (
      `🧾 **Auditoría de Caja y Gastos (últimos 7 días):**\n` +
      `• Cortes con diferencia registrada: **${cash.discrepancies_count || 0}**.\n` +
      `• Gastos operativos de la semana: **${formatMoney(cash.week_expenses || 0)}**.\n` +
      (cash.latest_discrepancy
        ? `• Última diferencia detectada: **${formatMoney(cash.latest_discrepancy.difference)}** (${cash.latest_discrepancy.date}).`
        : "• Todos tus cortes recientes cuadraron sin diferencias.")
    );
  }

  if (q.includes("frecuente") || q.includes("client") || q.includes("dejaron") || q.includes("inactiv")) {
    const list = (dormant.top_list || [])
      .slice(0, 5)
      .map((c) => `• **${c.name}** (${c.visits} visitas, última hace ${c.days_since} días)`)
      .join("\n");
    return (
      `👥 **Clientes Frecuentes por Reactivar (+30 días sin visita): ${dormant.count || 0}**\n` +
      (list || "• Aún no hay clientes frecuentes inactivos con más de 30 días.") +
      `\n\n💡 *Tip:* Ve a **Promociones y Mensajes** para enviarles una campaña de regreso.`
    );
  }

  const stuckList = (stuck.top_orders || [])
    .slice(0, 5)
    .map(
      (o) =>
        `• **#${o.folio}** — ${o.client_name} (${o.days_waiting} días lista, saldo: **${formatMoney(o.balance_due)}**)`
    )
    .join("\n");

  return (
    `📊 **Resumen Ejecutivo de ${ctx.business_name || "tu tintorería"}:**\n` +
    `• **Dinero en órdenes listas sin recoger:** **${formatMoney(stuck.ready_balance_due || 0)}** por cobrar en **${stuck.ready_count || 0}** órdenes listas (${stuck.stuck_7d_count || 0} llevan +7 días en carrusel).\n` +
    (stuckList ? `${stuckList}\n` : "") +
    `• **Ventas últimos 7 días:** **${formatMoney(pulse.current_week_sales || 0)}** (${pulse.pct_change >= 0 ? "+" : ""}${pulse.pct_change || 0}% vs. semana anterior). Día más flojo: **${pulse.slowest_day_name || "Martes"}**.\n` +
    `• **Caja y gastos:** **${cash.discrepancies_count || 0}** cortes con diferencia · Gastos semana: **${formatMoney(cash.week_expenses || 0)}**.`
  );
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ message: "Method not allowed" });
  }

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const { systemPrompt = "", messages = [], fallbackContext = {} } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ message: "Se requiere al menos un mensaje." });
  }

  // If GEMINI_API_KEY is not set yet, respond with the data-grounded local engine so UI works out of the box
  if (!geminiKey) {
    const reply = generateSmartLocalReply(messages, fallbackContext);
    return res.status(200).json({
      reply,
      provider: "local-smart-engine",
      missing_key: true,
    });
  }

  try {
    const contents = messages.slice(-10).map((m) => ({
      role: m.role === "assistant" || m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.content || "") }],
    }));

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`;

    const gRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(systemPrompt
          ? { systemInstruction: { parts: [{ text: String(systemPrompt) }] } }
          : {}),
        contents,
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 900,
        },
      }),
    });

    if (!gRes.ok) {
      const errBody = await gRes.text().catch(() => "");
      console.error("Gemini API error:", gRes.status, errBody);
      const fallbackReply = generateSmartLocalReply(messages, fallbackContext);
      return res.status(200).json({
        reply: fallbackReply,
        provider: "local-smart-engine",
        gemini_error: `Gemini HTTP ${gRes.status}`,
      });
    }

    const data = await gRes.json();
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || generateSmartLocalReply(messages, fallbackContext);

    return res.status(200).json({
      reply,
      provider: "gemini-2.5-flash",
      missing_key: false,
    });
  } catch (err) {
    const fallbackReply = generateSmartLocalReply(messages, fallbackContext);
    return res.status(200).json({
      reply: fallbackReply,
      provider: "local-smart-engine",
      gemini_error: err?.message || "Error de red",
    });
  }
}
