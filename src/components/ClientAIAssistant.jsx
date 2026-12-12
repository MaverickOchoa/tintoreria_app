import React, { useState } from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Fab,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CloseIcon from "@mui/icons-material/Close";
import SendIcon from "@mui/icons-material/Send";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

const CLIENT_QUICK_QUESTIONS = [
  "¿Cómo van mis prendas y cuánto debo?",
  "¿Cuáles son sus horarios y días festivos?",
  "¿Cuánto cuesta lavar un traje o vestido?",
  "Se me cayó vino tinto en una prenda, ¿qué hago?",
];

export default function ClientAIAssistant({ brand, clientName, openExternal, onOpenChange }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openExternal !== undefined ? openExternal : internalOpen;
  const setOpen = (val) => {
    if (onOpenChange) onOpenChange(val);
    else setInternalOpen(val);
  };

  const primaryColor = brand?.portal_primary_color || "#0096c7";
  const businessName = brand?.name || "Tu Tintorería";

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: `¡Hola${clientName ? ` ${clientName}` : ""}! 👋 Soy el asistente virtual 24/7 de ${businessName}.\n\nPuedo ayudarte a revisar el estatus y saldo de tus órdenes, consultar horarios o festivos, cotizar prendas y darte primeros auxilios si tuviste un accidente con una mancha.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  if (!brand?.ai_enabled) return null;

  const handleSend = async (textOverride) => {
    const q = String(textOverride ?? input).trim();
    if (!q || sending) return;
    setInput("");
    const userMsg = { role: "user", content: q };
    const prevHistory = messages;
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const token = localStorage.getItem("client_access_token");
      const res = await fetch(`${API}/client-portal/ai-chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: q,
          history: prevHistory.slice(-8),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "El asistente no está disponible en este momento.");

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply || "Con gusto te ayudamos en sucursal." },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `⚠️ ${e.message}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Fab
        variant="extended"
        onClick={() => setOpen(true)}
        sx={{
          position: "fixed",
          bottom: 72,
          right: 16,
          zIndex: 1250,
          bgcolor: primaryColor,
          color: "#fff",
          fontWeight: 700,
          textTransform: "none",
          boxShadow: 4,
          "&:hover": { bgcolor: primaryColor, filter: "brightness(0.92)" },
        }}
      >
        <AutoAwesomeIcon sx={{ mr: 0.75, fontSize: 19 }} />
        Asistente 24/7
      </Fab>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="sm"
        PaperProps={{ sx: { borderRadius: 3, overflow: "hidden" } }}
      >
        <DialogTitle
          sx={{
            bgcolor: primaryColor,
            color: "#fff",
            py: 1.5,
            px: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Box display="flex" alignItems="center" gap={1}>
            <AutoAwesomeIcon fontSize="small" />
            <Box>
              <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2}>
                Asistente Virtual — {businessName}
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.9 }}>
                Órdenes · Precios · Horarios · Auxilio de manchas
              </Typography>
            </Box>
          </Box>
          <IconButton size="small" onClick={() => setOpen(false)} sx={{ color: "#fff" }}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ p: 2, bgcolor: "#f8fafc" }}>
          <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" mb={1.5} mt={0.5}>
            {CLIENT_QUICK_QUESTIONS.map((qq) => (
              <Chip
                key={qq}
                label={qq}
                size="small"
                clickable
                onClick={() => handleSend(qq)}
                sx={{
                  bgcolor: "#fff",
                  border: "1px solid",
                  borderColor: "divider",
                  fontSize: 11.5,
                }}
              />
            ))}
          </Stack>

          <Box
            sx={{
              height: 320,
              overflowY: "auto",
              bgcolor: "#fff",
              borderRadius: 2,
              border: "1px solid",
              borderColor: "divider",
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
                    bgcolor: m.role === "user" ? primaryColor : "#f1f5f9",
                    color: m.role === "user" ? "#fff" : "text.primary",
                    px: 1.75,
                    py: 1,
                    borderRadius: 2.5,
                    whiteSpace: "pre-line",
                    fontSize: 13.5,
                  }}
                >
                  {m.content}
                </Box>
              ))}
              {sending && (
                <Box display="flex" alignItems="center" gap={1} px={1}>
                  <CircularProgress size={16} sx={{ color: primaryColor }} />
                  <Typography variant="caption" color="text.secondary">
                    Consultando tu información...
                  </Typography>
                </Box>
              )}
            </Stack>
          </Box>

          <Box display="flex" gap={1}>
            <TextField
              fullWidth
              size="small"
              placeholder="Escribe tu duda (ej. ¿ya está mi ropa?, ¿cómo cuido una mancha?)..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              sx={{ bgcolor: "#fff" }}
            />
            <Button
              variant="contained"
              disabled={sending || !input.trim()}
              onClick={() => handleSend()}
              endIcon={<SendIcon />}
              sx={{
                bgcolor: primaryColor,
                textTransform: "none",
                fontWeight: 700,
                "&:hover": { bgcolor: primaryColor, filter: "brightness(0.92)" },
              }}
            >
              Enviar
            </Button>
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
}
