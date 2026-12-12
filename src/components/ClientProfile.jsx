import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box, Paper, Typography, Divider, CircularProgress, Alert,
  Button, Grid, Chip, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, IconButton, Collapse,
  TextField, Dialog, DialogTitle, DialogContent, DialogActions, MenuItem,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import EmailIcon from "@mui/icons-material/Email";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import LockIcon from "@mui/icons-material/Lock";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";
const getToken = () => localStorage.getItem("access_token");
const getClaims = () => { try { return JSON.parse(localStorage.getItem("user_claims") || "{}"); } catch { return {}; } };

const MONTHS = ["","Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

const STATUS_COLORS = {
  "Creada": "secondary",
  "En proceso": "warning",
  "En Proceso": "warning",
  "En Producción": "warning",
  "Pendiente": "warning",
  "En Ensamblaje": "primary",
  "Listo": "info",
  "Entregada": "success",
  "Entregado": "success",
  "Cancelada": "error",
  "Cancelado": "error",
};

function OrderRow({ order }) {
  const [open, setOpen] = useState(false);
  const fmt = (d) => d ? new Date(d).toLocaleDateString("es-MX") : "—";
  return (
    <>
      <TableRow hover sx={{ cursor: "pointer" }} onClick={() => setOpen(o => !o)}>
        <TableCell>{order.folio || order.id}</TableCell>
        <TableCell>{fmt(order.order_date)}</TableCell>
        <TableCell>{fmt(order.delivery_date)}</TableCell>
        <TableCell>{fmt(order.delivered_at)}</TableCell>
        <TableCell>
          <Chip label={order.status} color={STATUS_COLORS[order.status] || "default"} size="small" />
        </TableCell>
        <TableCell align="right">${parseFloat(order.total_amount || 0).toFixed(2)}</TableCell>
        <TableCell>{open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}</TableCell>
      </TableRow>
      <TableRow>
        <TableCell colSpan={7} sx={{ p: 0, border: 0 }}>
          <Collapse in={open} unmountOnExit>
            <Box sx={{ p: 2, bgcolor: "#fafafa" }}>
              {order.items && order.items.length > 0 ? (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Prenda / Artículo</TableCell>
                      <TableCell align="center">Cant.</TableCell>
                      <TableCell align="right">Precio unit.</TableCell>
                      <TableCell align="right">Total línea</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {order.items.map((it, i) => (
                      <TableRow key={i}>
                        <TableCell>{it.product_name || it.item_name || "—"}</TableCell>
                        <TableCell align="center">{it.quantity}</TableCell>
                        <TableCell align="right">${parseFloat(it.unit_price || it.price || 0).toFixed(2)}</TableCell>
                        <TableCell align="right">${parseFloat(it.line_total || 0).toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <Typography variant="body2" color="text.secondary">Sin detalle disponible</Typography>
              )}
              <Box sx={{ mt: 1.5, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.25 }}>
                <Typography variant="body2">Subtotal: ${parseFloat(order.subtotal || 0).toFixed(2)}</Typography>
                {parseFloat(order.discount || 0) > 0 && (
                  <Typography variant="body2" color="success.main">Descuento: -${parseFloat(order.discount).toFixed(2)}</Typography>
                )}
                {parseFloat(order.tax || 0) > 0 && (
                  <Typography variant="body2">IVA: ${parseFloat(order.tax).toFixed(2)}</Typography>
                )}
                <Typography variant="body2" fontWeight="bold">Total: ${parseFloat(order.total_amount || 0).toFixed(2)}</Typography>
                <Chip size="small" sx={{ mt: 0.5 }}
                  label={order.payment_status === "paid" ? "Pagado" : order.payment_status === "partial" ? "Pago parcial" : "Pendiente"}
                  color={order.payment_status === "paid" ? "success" : order.payment_status === "partial" ? "warning" : "error"}
                />
                {order.promo_name && (
                  <Typography variant="body2" color="success.main">
                    Promo: {order.promo_name} — Ahorraste ${parseFloat(order.promo_discount || 0).toFixed(2)}
                  </Typography>
                )}
              </Box>
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  );
}

function ChangePasswordDialog({ open, onClose, clientId }) {
  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const token = getToken();

  const handleSave = async () => {
    if (!pwd || pwd.length < 4) { setMsg({ type: "error", text: "Mínimo 4 caracteres" }); return; }
    if (pwd !== confirm) { setMsg({ type: "error", text: "Las contraseñas no coinciden" }); return; }
    setSaving(true);
    try {
      const r = await fetch(`${API}/clients/${clientId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ password: pwd }),
      });
      if (r.ok) { setMsg({ type: "success", text: "Contraseña actualizada" }); setPwd(""); setConfirm(""); }
      else setMsg({ type: "error", text: "Error al actualizar" });
    } catch { setMsg({ type: "error", text: "Error de conexión" }); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Cambiar contraseña del cliente</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2 }}>
        {msg && <Alert severity={msg.type}>{msg.text}</Alert>}
        <TextField label="Nueva contraseña" type="password" value={pwd} onChange={e => setPwd(e.target.value)} size="small" />
        <TextField label="Confirmar contraseña" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} size="small" />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button onClick={handleSave} variant="contained" disabled={saving}>Guardar</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function ClientProfile() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const token = getToken();
  const claims = getClaims();

  const [client, setClient] = useState(null);
  const [clientTypes, setClientTypes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [emailMsg, setEmailMsg] = useState(null);

  useEffect(() => {
    setLoading(true);
    const h = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch(`${API}/clients/${clientId}`, { headers: h }).then(r => r.json()),
      fetch(`${API}/orders?client_id=${clientId}`, { headers: h }).then(r => r.json()).catch(() => ({ orders: [] })),
      fetch(`${API}/clients/${clientId}/discounts`, { headers: h }).then(r => r.json()).catch(() => ({ discounts: [] })),
      fetch(`${API}/client-types`, { headers: h }).then(r => r.json()).catch(() => []),
    ]).then(([c, o, d, ct]) => {
      setClient(c);
      setOrders(((Array.isArray(o) ? o : (o.orders || []))).sort((a, b) => b.id - a.id));
      setDiscounts((Array.isArray(d) ? d : (d.discounts || [])));
      setClientTypes(Array.isArray(ct) ? ct : (ct.client_types || []));
      setLoading(false);
    }).catch(() => { setError("Error al cargar los datos del cliente"); setLoading(false); });
  }, [clientId, token]);

  const handleChangeClientType = async (newTypeId) => {
    try {
      const res = await fetch(`${API}/clients/${clientId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ client_type_id: Number(newTypeId) }),
      });
      const data = await res.json();
      if (res.ok) {
        setClient(data.client || data);
      }
    } catch {
      // ignore
    }
  };

  const handleResendWelcome = async () => {
    setResendingEmail(true);
    setEmailMsg(null);
    try {
      const res = await fetch(`${API}/clients/${clientId}/resend-welcome`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "No se pudo reenviar el correo.");
      setEmailMsg({ type: "success", text: `Correo de acceso enviado a ${client.email}` });
    } catch (e) {
      setEmailMsg({ type: "warning", text: e.message });
    } finally {
      setResendingEmail(false);
    }
  };

  if (loading) return <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}><CircularProgress /></Box>;
  if (error) return <Box sx={{ p: 3 }}><Alert severity="error">{error}</Alert></Box>;
  if (!client) return null;

  const canManage = ["business_admin", "super_admin", "branch_manager"].includes(claims.role);

  return (
    <Box sx={{ p: 3, maxWidth: 1100, mx: "auto" }}>
      <Stack direction="row" alignItems="center" spacing={1} mb={3}>
        <IconButton onClick={() => navigate(-1)}><ArrowBackIcon /></IconButton>
        <Typography variant="h5" fontWeight={700}>
          {client.full_name} {client.last_name || ""}
        </Typography>
        <Chip
          label={client.client_type_name || "Nuevo"}
          color={client.client_type_name === "Frecuente" ? "success" : (client.client_type_name || "Nuevo") === "Nuevo" ? "info" : "secondary"}
          size="small"
        />
        <Chip label={`${orders.filter(o => !["Cancelado", "Cancelada"].includes(o.status)).length} visita(s)`} variant="outlined" size="small" />
        {canManage && clientTypes.length > 0 && (
          <TextField
            select
            size="small"
            label="Cambiar Tipo"
            value={client.client_type_id || ""}
            onChange={(e) => handleChangeClientType(e.target.value)}
            sx={{ minWidth: 160, ml: 1 }}
          >
            {clientTypes.map((t) => (
              <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
            ))}
          </TextField>
        )}
      </Stack>

      <Grid container spacing={3}>
        {/* Datos del cliente */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>Datos</Typography>
            <Divider sx={{ mb: 1 }} />
            <Stack spacing={0.5}>
              <Typography variant="body2"><b>Teléfono:</b> {client.phone || "—"}</Typography>
              <Typography variant="body2"><b>Email:</b> {client.email || "—"}</Typography>
              <Typography variant="body2"><b>Usuario portal:</b> {client.username || "—"}</Typography>
              <Box sx={{ mt: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
                  Permisos de comunicación
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap">
                  <Chip
                    size="small"
                    icon={<WhatsAppIcon sx={{ fontSize: 16 }} />}
                    label="WhatsApp"
                    color={client.whatsapp_consent ? "success" : "default"}
                    variant={client.whatsapp_consent ? "filled" : "outlined"}
                    deleteIcon={client.whatsapp_consent
                      ? <CheckCircleIcon sx={{ fontSize: 14 }} />
                      : <CancelIcon sx={{ fontSize: 14 }} />}
                    onDelete={() => {}}
                    sx={{ cursor: "default" }}
                  />
                  <Chip
                    size="small"
                    icon={<EmailIcon sx={{ fontSize: 16 }} />}
                    label="Email"
                    color={client.email_consent ? "primary" : "default"}
                    variant={client.email_consent ? "filled" : "outlined"}
                    deleteIcon={client.email_consent
                      ? <CheckCircleIcon sx={{ fontSize: 14 }} />
                      : <CancelIcon sx={{ fontSize: 14 }} />}
                    onDelete={() => {}}
                    sx={{ cursor: "default" }}
                  />
                </Stack>
              </Box>
              {client.date_of_birth_month && client.date_of_birth_day && (
                <Typography variant="body2"><b>Cumpleaños:</b> {MONTHS[client.date_of_birth_month]} {client.date_of_birth_day}</Typography>
              )}
              {client.street_and_number && (
                <Typography variant="body2"><b>Dirección:</b> {client.street_and_number}</Typography>
              )}
              {client.neighborhood && <Typography variant="body2"><b>Colonia:</b> {client.neighborhood}</Typography>}
              {client.zip_code && <Typography variant="body2"><b>C.P.:</b> {client.zip_code}</Typography>}
              {client.notes && <Typography variant="body2"><b>Notas:</b> {client.notes}</Typography>}
              <Divider sx={{ my: 1 }} />
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, bgcolor: "primary.50", borderRadius: 1, px: 1.5, py: 1, border: "1px solid", borderColor: "primary.200" }}>
                <Typography variant="body2" fontWeight={700} color="primary.main">Puntos acumulados:</Typography>
                <Typography variant="body2" fontWeight={700} color="primary.main">{(client.points_balance || 0).toFixed(0)} pts</Typography>
              </Box>
            </Stack>
            {canManage && (
              <Stack direction="row" spacing={1} mt={2} flexWrap="wrap" useFlexGap>
                <Button size="small" variant="outlined" startIcon={<LockIcon />} onClick={() => setPwdOpen(true)}>
                  Cambiar contraseña
                </Button>
                {client.email && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="info"
                    disabled={resendingEmail}
                    startIcon={resendingEmail ? <CircularProgress size={14} /> : <EmailIcon />}
                    onClick={handleResendWelcome}
                  >
                    Reenviar accesos
                  </Button>
                )}
              </Stack>
            )}
            {emailMsg && (
              <Alert severity={emailMsg.type} sx={{ mt: 1.5 }} onClose={() => setEmailMsg(null)}>
                {emailMsg.text}
              </Alert>
            )}
          </Paper>

          {/* Descuentos */}
          <Paper sx={{ p: 2, mt: 2 }}>
            <Stack direction="row" alignItems="center" spacing={1} mb={1}>
              <LocalOfferIcon fontSize="small" color="success" />
              <Typography variant="subtitle1" fontWeight={700}>Descuentos</Typography>
            </Stack>
            <Divider sx={{ mb: 1 }} />
            {discounts.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Sin descuentos activos</Typography>
            ) : (
              <Stack spacing={1}>
                {discounts.map(d => (
                  <Box key={d.id} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <Typography variant="body2">{d.reason || "Descuento especial"}</Typography>
                    <Chip label={`${d.discount_pct}%`} color="success" size="small" />
                  </Box>
                ))}
              </Stack>
            )}
          </Paper>
        </Grid>

        {/* Historial de órdenes */}
        <Grid item xs={12} md={8}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>
              Historial de órdenes ({orders.length})
            </Typography>
            <Divider sx={{ mb: 1 }} />
            {orders.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Sin órdenes registradas</Typography>
            ) : (
<TableContainer sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Folio</TableCell>
                      <TableCell>Creada</TableCell>
                      <TableCell>Entrega</TableCell>
                      <TableCell>Entregada</TableCell>
                      <TableCell>Estatus</TableCell>
                      <TableCell align="right">Total</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {orders.map(o => <OrderRow key={o.id} order={o} />)}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Grid>
      </Grid>

      <ChangePasswordDialog open={pwdOpen} onClose={() => setPwdOpen(false)} clientId={clientId} />
    </Box>
  );
}
