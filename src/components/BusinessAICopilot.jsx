import React, { useEffect, useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Button,
  Chip,
  Stack,
  TextField,
  CircularProgress,
  Alert,
  Collapse,
  Divider,
  IconButton,
} from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import SendIcon from "@mui/icons-material/Send";
import MarkEmailReadIcon from "@mui/icons-material/MarkEmailRead";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import RefreshIcon from "@mui/icons-material/Refresh";

const API = import.meta.env.VITE_API_URL || "";

const QUICK_PROMPTS = [
  "¿Qué órdenes listas llevan más días sin recogerse y cuánto deben?",
  "¿Qué clientes frecuentes dejaron de venir este mes?",
  "¿Cómo estuvieron los cortes de caja y gastos de esta semana?",
  "Dame una promo lista para subir ventas en mi día más bajo",
];

function fmtMoney(n) {
  return `$${Number(n || 0).toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function BusinessAICopilot({ branchId }) {
  const token = localStorage.getItem("access_token");
  const [briefing, setBriefing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadBriefing = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : "";
      const res = await fetch(`${API}/ai/business-briefing${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setBriefing(data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBriefing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  if (loading || !briefing) return null;

  // If AI is disabled for this tenant, show a subtle non-intrusive badge so Super Admin can upsell it
  if (!briefing.ai_enabled) {
    return (
      <Paper
        variant="outlined"
        sx={{
          p: 1.75,
          mb: 3,
          borderRadius: 3,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1,
          bgcolor: "grey.50",
          borderStyle: "dashed",
        }}
      >
        <Box display="flex" alignItems="center" gap={1}>
          <AutoAwesomeIcon fontSize="small" color="disabled" />
          <Typography variant="body2" color="text.secondary">
            <strong>Zentro Copilot IA</strong> (Briefing financiero, cobro de órdenes rezagadas y Asistente 24/7 para clientes) está desactivado en tu plan actual.
          </Typography>
        </Box>
        <Chip size="small" label="Módulo Pro" variant="outlined" />
      </Paper>
    );
  }

  const stuck = briefing.stuck_orders || {};
  const pulse = briefing.sales_pulse || {};
  const cash = briefing.cash_alerts || {};
  const dormant = briefing.dormant_clients || {};

  const handleSendReminders = async () => {
    setReminding(true);
    setNotice(null);
    try {
      const minDays = stuck.stuck_7d_count > 0 ? 7 : 0;
      const res = await fetch(`${API}/ai/remind-stuck-orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ branch_id: branchId, min_days: minDays }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || "No se pudieron enviar los recordatorios");
      setNotice({
        type: "success",
        text: `Recordatorio enviado a ${d.total_orders} órdenes listas (${d.portal_notified} avisos en Portal${
          d.email_sent ? ` · ${d.email_sent} correos enviados` : ""
        }).`,
      });
    } catch (e) {
      setNotice({ type: "error", text: e.message });
    } finally {
      setReminding(false);
    }
  };

  const handleAsk = async (questionText) => {
    const q = String(questionText ?? input).trim();
    if (!q || asking) return;
    setChatOpen(true);
    setInput("");
    const nextHistory = [...messages, { role: "user", content: q }];
    setMessages(nextHistory);
    setAsking(true);
    setNotice(null);

    try {
      const res = await fetch(`${API}/ai/business-chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: q,
          history: messages,
          branch_id: branchId,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || "Error al consultar Zentro Copilot");

      setMessages((prev) => [...prev, { role: "assistant", content: d.reply }]);
      if (d.ai_usage_count !== undefined) {
        setBriefing((prev) => ({
          ...prev,
          ai_usage_count: d.ai_usage_count,
          ai_monthly_limit: d.ai_monthly_limit ?? prev.ai_monthly_limit,
        }));
      }
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `⚠️ ${e.message}` },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <Paper
      elevation={3}
      sx={{
        p: { xs: 2, md: 3 },
        mb: 3.5,
        borderRadius: 3,
        border: "1px solid",
        borderColor: "secondary.light",
        background: "linear-gradient(135deg, #ffffff 0%, #f8f5ff 100%)",
      }}
    >
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={2}>
        <Box display="flex" alignItems="center" gap={1}>
          <AutoAwesomeIcon color="secondary" />
          <Box>
            <Typography variant="subtitle1" fontWeight={800} lineHeight={1.2}>
              Zentro Copilot — Briefing Inteligente del Día
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Diagnóstico en vivo de flujo de efectivo, operación y clientes de {briefing.business_name}
            </Typography>
          </Box>
        </Box>

        <Stack direction="row" spacing={1} alignItems="center">
          <Chip
            size="small"
            color="secondary"
            variant="outlined"
            label={`IA: ${briefing.ai_usage_count || 0}/${briefing.ai_monthly_limit || 500} mes`}
          />
          <IconButton size="small" onClick={loadBriefing} title="Actualizar diagnóstico">
            <RefreshIcon fontSize="small" />
          </IconButton>
          <Button
            size="small"
            variant="contained"
            color="secondary"
            endIcon={chatOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            onClick={() => setChatOpen((v) => !v)}
            sx={{ borderRadius: 2, textTransform: "none", fontWeight: 700 }}
          >
            {chatOpen ? "Ocultar Chat IA" : "Preguntar a Copilot"}
          </Button>
        </Stack>
      </Box>

      {notice && (
        <Alert severity={notice.type} sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      {/* 3 Actionable Executive Metrics */}
      <Box
        display="grid"
        sx={{
          gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
          gap: 1.5,
        }}
      >
        {/* 1. Stuck Money in Carousel */}
        <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, bgcolor: "#fff" }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary">
            💰 DINERO EN ÓRDENES LISTAS SIN RECOGER
          </Typography>
          <Typography variant="h6" fontWeight={800} color={stuck.ready_balance_due > 0 ? "warning.dark" : "success.main"} mt={0.5}>
            {fmtMoney(stuck.ready_balance_due)}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            {stuck.ready_count || 0} órdenes listas en carrusel ({stuck.stuck_7d_count || 0} llevan +7 días)
          </Typography>
          {stuck.ready_count > 0 && (
            <Button
              size="small"
              variant="outlined"
              color="warning"
              startIcon={reminding ? <CircularProgress size={14} /> : <MarkEmailReadIcon />}
              disabled={reminding}
              onClick={handleSendReminders}
              sx={{ mt: 1, textTransform: "none", fontSize: 12, py: 0.25 }}
            >
              Recordar a clientes ({stuck.stuck_7d_count > 0 ? `${stuck.stuck_7d_count} rezagadas` : `${stuck.ready_count}`})
            </Button>
          )}
        </Paper>

        {/* 2. Weekly Pulse & Slowest Day */}
        <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, bgcolor: "#fff" }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary">
            📈 PULSO SEMANAL Y DÍA FLOJO
          </Typography>
          <Box display="flex" alignItems="baseline" gap={1} mt={0.5}>
            <Typography variant="h6" fontWeight={800} color="primary.main">
              {fmtMoney(pulse.current_week_sales)}
            </Typography>
            <Chip
              size="small"
              color={pulse.pct_change >= 0 ? "success" : "warning"}
              label={`${pulse.pct_change >= 0 ? "+" : ""}${pulse.pct_change || 0}%`}
              sx={{ height: 20, fontSize: 11 }}
            />
          </Box>
          <Typography variant="caption" color="text.secondary" display="block">
            Día con menor movimiento: <strong>{pulse.slowest_day_name || "Martes"}</strong>
          </Typography>
          <Button
            size="small"
            color="secondary"
            onClick={() => handleAsk(`Dame una promoción atractiva para subir mis ventas los días ${pulse.slowest_day_name || "Martes"}.`)}
            sx={{ mt: 0.75, textTransform: "none", fontSize: 12, p: 0 }}
          >
            ✨ Sugerir promo para el {pulse.slowest_day_name || "Martes"}
          </Button>
        </Paper>

        {/* 3. Cash Audits & Dormant Frequent Clients */}
        <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, bgcolor: "#fff" }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary">
            🧾 AUDITORÍA DE CAJA Y RETENCIÓN
          </Typography>
          <Typography
            variant="subtitle1"
            fontWeight={800}
            color={cash.discrepancies_count > 0 ? "error.main" : "success.main"}
            mt={0.5}
          >
            {cash.discrepancies_count > 0
              ? `${cash.discrepancies_count} corte(s) con diferencia`
              : "Cortes de caja al 100%"}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            Gastos 7d: <strong>{fmtMoney(cash.week_expenses)}</strong> · Frecuentes inactivos (+30d): <strong>{dormant.count || 0}</strong>
          </Typography>
        </Paper>
      </Box>

      {/* Collapsible Natural Language Business Chat */}
      <Collapse in={chatOpen} unmountOnExit>
        <Divider sx={{ my: 2 }} />
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" mb={1.5}>
          {QUICK_PROMPTS.map((qp) => (
            <Chip
              key={qp}
              label={qp}
              size="small"
              onClick={() => handleAsk(qp)}
              clickable
              color="secondary"
              variant="outlined"
            />
          ))}
        </Stack>

        {messages.length > 0 && (
          <Box
            sx={{
              maxHeight: 280,
              overflowY: "auto",
              bgcolor: "#fff",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              p: 1.5,
              mb: 1.5,
            }}
          >
            <Stack spacing={1.25}>
              {messages.map((m, idx) => (
                <Box
                  key={idx}
                  sx={{
                    alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                    maxWidth: "88%",
                    bgcolor: m.role === "user" ? "secondary.main" : "grey.100",
                    color: m.role === "user" ? "#fff" : "text.primary",
                    px: 1.75,
                    py: 1,
                    borderRadius: 2,
                    whiteSpace: "pre-line",
                    fontSize: 13.5,
                  }}
                >
                  {m.content}
                </Box>
              ))}
              {asking && (
                <Box display="flex" alignItems="center" gap={1} px={1}>
                  <CircularProgress size={16} color="secondary" />
                  <Typography variant="caption" color="text.secondary">
                    Analizando datos de tu tintorería...
                  </Typography>
                </Box>
              )}
            </Stack>
          </Box>
        )}

        <Box display="flex" gap={1}>
          <TextField
            fullWidth
            size="small"
            placeholder="Pregúntale a Zentro Copilot sobre tus ventas, órdenes pendientes, clientes o promociones..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAsk()}
            sx={{ bgcolor: "#fff" }}
          />
          <Button
            variant="contained"
            color="secondary"
            onClick={() => handleAsk()}
            disabled={asking || !input.trim()}
            endIcon={<SendIcon />}
            sx={{ textTransform: "none", fontWeight: 700 }}
          >
            Enviar
          </Button>
        </Box>
      </Collapse>
    </Paper>
  );
}
