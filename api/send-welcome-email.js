// Vercel Serverless Function — Sends automated business emails (Welcome, Frequent Client, Order Ready) via SendGrid
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ message: "Method not allowed" });
  }

  const sendgridKey = process.env.SENDGRID_API_KEY || "";
  const senderEmail = process.env.SENDGRID_FROM_EMAIL || "huttmanochoa@gmail.com";

  if (!sendgridKey) {
    return res.status(200).json({
      sent: false,
      reason: "SENDGRID_API_KEY no configurada aún en Vercel.",
    });
  }

  const {
    email,
    full_name,
    username,
    password,
    business_name = "Zentro Cleaner",
    business_email = "",
    primary_color = "#0F172A",
    logo_url = "",
    portal_url = "",
    custom_subject = "",
    custom_body = "",
  } = req.body || {};

  if (!email) {
    return res.status(400).json({ sent: false, message: "Correo del destinatario requerido." });
  }

  const rawColor =
    !primary_color || String(primary_color).toLowerCase() === "#0096c7"
      ? "#0F172A"
      : primary_color;
  const cleanColor = /^#[0-9A-Fa-f]{3,8}$/.test(rawColor) ? rawColor : "#0F172A";
  const safeLogoHtml =
    logo_url && /^https?:\/\//i.test(String(logo_url))
      ? `<div style="margin-bottom:12px"><img src="${logo_url}" alt="${business_name}" style="max-height:54px;max-width:180px;object-fit:contain;display:block" /></div>`
      : "";
  const subject = custom_subject || `Bienvenido a ${business_name} — Tus credenciales de acceso`;

  const innerHtml = custom_body
    ? `<div style="background:#fff;border-radius:8px;padding:20px;margin:20px 0;border:1px solid #e0e0e0;white-space:pre-line;color:#333;line-height:1.5">${custom_body}</div>`
    : `
      <p style="color:#555">Hola <strong>${full_name || "Cliente"}</strong>, tu perfil de cliente ha sido creado.</p>
      <div style="background:#fff;border-radius:8px;padding:20px;margin:20px 0;border:1px solid #e0e0e0">
        <p style="margin:0 0 8px;color:#333;font-size:15px"><strong>Tus datos de acceso al Portal de Clientes:</strong></p>
        <p style="margin:4px 0;color:#555">Usuario: <strong>${username}</strong></p>
        <p style="margin:4px 0;color:#555">Contraseña temporal: <strong>${password}</strong></p>
        <p style="margin:12px 0 0;color:#888;font-size:12px">
          En tu portal podrás consultar el estatus de tus prendas, tus puntos acumulados y promociones. Te recomendamos cambiar tu contraseña después de tu primer acceso.
        </p>
      </div>
    `;

  const htmlContent = `
    <div style="font-family:Georgia,'Times New Roman',Arial,sans-serif;max-width:520px;margin:auto;padding:32px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0">
      ${safeLogoHtml}
      <h2 style="color:${cleanColor};margin:0 0 6px">${business_name}</h2>
      ${innerHtml}
      ${
        portal_url
          ? `<a href="${portal_url}" style="display:inline-block;background:${cleanColor};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700">Acceder a mi portal</a>`
          : ""
      }
      <p style="color:#aaa;font-size:12px;margin-top:24px">${business_name} – Powered by Zentro Cleaner</p>
    </div>
  `;

  const sgPayload = {
    personalizations: [{ to: [{ email }] }],
    from: { email: senderEmail, name: business_name },
    ...(business_email ? { reply_to: { email: business_email } } : {}),
    subject,
    content: [{ type: "text/html", value: htmlContent }],
  };

  try {
    const sgRes = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sendgridKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(sgPayload),
    });

    if (!sgRes.ok) {
      const errTxt = await sgRes.text().catch(() => "");
      return res.status(502).json({
        sent: false,
        message: "Error de SendGrid al enviar el correo.",
        detail: errTxt,
      });
    }

    return res.status(200).json({ sent: true, message: "Correo enviado." });
  } catch (err) {
    return res.status(500).json({ sent: false, message: err?.message || "Error interno." });
  }
}
