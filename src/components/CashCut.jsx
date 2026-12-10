import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Paper, Grid, Card, CardContent,
  TextField, Button, Divider, Alert, CircularProgress,
  Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Chip, IconButton, Dialog, DialogTitle,
  DialogContent, DialogActions, MenuItem,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import PointOfSaleIcon from "@mui/icons-material/PointOfSale";
import HistoryIcon from "@mui/icons-material/History";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import WarningIcon from "@mui/icons-material/Warning";
import AddIcon from "@mui/icons-material/Add";
import LockClockIcon from "@mui/icons-material/LockClock";
import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";
import ArrowBackIosNewIcon from "@mui/icons-material/ArrowBackIosNew";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";
const PAGE_SIZE = 10;

function fmt(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
}

function fmtMoney(val) {
  return `$${parseFloat(val || 0).toFixed(2)}`;
}

function DiffChip({ value }) {
  const v = parseFloat(value || 0);
  if (v > 0) return <Chip size="small" icon={<CheckCircleIcon />} label={`+${fmtMoney(v)}`} color="success" />;
  if (v < 0) return <Chip size="small" icon={<WarningIcon />} label={fmtMoney(v)} color="error" />;
  return <Chip size="small" label="$0.00" sx={{ bgcolor: "#f0f0f0", color: "#666" }} />;
}

export default function CashCut() {
  const navigate = useNavigate();
  const token = localStorage.getItem("access_token");
  const branchId = localStorage.getItem("branch_id");
  const role = localStorage.getItem("role");
  const canManageRegisters = role === "business_admin" || role === "branch_manager";

  const [preview, setPreview] = useState(null);
  const [selectedShiftId, setSelectedShiftId] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState("");

  const [countedCash, setCountedCash] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [submitError, setSubmitError] = useState("");

  const [newRegDialog, setNewRegDialog] = useState(false);
  const [newRegName, setNewRegName] = useState("");
  const [creatingReg, setCreatingReg] = useState(false);

  const [history, setHistory] = useState([]);
  const [histTotal, setHistTotal] = useState(0);
  const [histPage, setHistPage] = useState(0);
  const [loadingHist, setLoadingHist] = useState(false);

  const loadPreview = useCallback((shiftIdParam = "") => {
    setLoadingPreview(true);
    setPreviewError("");
    const qs = new URLSearchParams();
    if (branchId) qs.set("branch_id", branchId);
    if (shiftIdParam) qs.set("shift_id", shiftIdParam);
    fetch(`${API}/cash-cuts/preview?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.message && !d.period_to) throw new Error(d.message);
        setPreview(d);
        if (d.active_shift && !shiftIdParam) {
          setSelectedShiftId(String(d.active_shift.id));
        }
      })
      .catch((e) => setPreviewError(e.message))
      .finally(() => setLoadingPreview(false));
  }, [token, branchId]);

  const loadHistory = useCallback(() => {
    setLoadingHist(true);
    const params = new URLSearchParams({ limit: PAGE_SIZE, offset: histPage * PAGE_SIZE });
    if (branchId) params.set("branch_id", branchId);
    fetch(`${API}/cash-cuts?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        setHistory(Array.isArray(d) ? d : d.items || []);
        setHistTotal(d.total || 0);
      })
      .catch(console.error)
      .finally(() => setLoadingHist(false));
  }, [token, branchId, histPage]);

  useEffect(() => { loadPreview(); }, [loadPreview]);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  const handleSubmit = () => {
    if (countedCash === "") return;
    setSubmitting(true);
    setSubmitError("");
    setLastResult(null);
    fetch(`${API}/cash-cuts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        branch_id: branchId ? parseInt(branchId, 10) : undefined,
        shift_id: selectedShiftId ? parseInt(selectedShiftId, 10) : undefined,
        counted_cash: parseFloat(countedCash),
        notes: notes || null,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.message && !d.id) throw new Error(d.message);
        setLastResult(d);
        setCountedCash("");
        setNotes("");
        setSelectedShiftId("");
        loadPreview();
        setHistPage(0);
        loadHistory();
      })
      .catch((e) => setSubmitError(e.message))
      .finally(() => setSubmitting(false));
  };

  const handleCreateRegister = async () => {
    if (!newRegName.trim()) return;
    setCreatingReg(true);
    try {
      const res = await fetch(`${API}/cash-registers`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ branch_id: branchId ? parseInt(branchId, 10) : undefined, name: newRegName.trim() }),
      });
      if (res.ok) {
        setNewRegName("");
        setNewRegDialog(false);
        loadPreview(selectedShiftId);
      }
    } finally {
      setCreatingReg(false);
    }
  };

  const totalPages = Math.ceil(histTotal / PAGE_SIZE);

  return (
    <Box>
      {/* Header */}
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3} flexWrap="wrap" gap={1}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton onClick={() => navigate("/panel-operativo")} size="small">
            <ArrowBackIcon />
          </IconButton>
          <PointOfSaleIcon color="primary" />
          <Typography variant="h5" fontWeight={700}>Corte y Cierre de Turno</Typography>
        </Box>

        {canManageRegisters && (
          <Button
            variant="outlined"
            size="small"
            startIcon={<AddIcon />}
            onClick={() => setNewRegDialog(true)}
          >
            Agregar Cajón / Caja
          </Button>
        )}
      </Box>

      <Grid container spacing={3}>
        {/* LEFT — resumen del turno + cierre */}
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper sx={{ p: 3, borderRadius: 3 }}>
            <Typography variant="subtitle1" fontWeight={700} mb={1.5}>
              Estado del Turno Actual
            </Typography>

            {loadingPreview ? (
              <Box display="flex" justifyContent="center" py={4}><CircularProgress /></Box>
            ) : previewError ? (
              <Alert severity="error">{previewError}</Alert>
            ) : preview && (
              <>
                {lastResult && (
                  <Alert severity={parseFloat(lastResult.difference) < 0 ? "warning" : "success"} sx={{ mb: 2 }}>
                    Turno cerrado ({lastResult.register_name || "Caja"}) — Diferencia:{" "}
                    <strong>
                      {parseFloat(lastResult.difference) >= 0 ? "+" : ""}
                      {fmtMoney(lastResult.difference)}
                    </strong>
                  </Alert>
                )}

                {!preview.has_active_shift ? (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    No hay ningún turno abierto en este momento. Al volver al{" "}
                    <strong>Panel Operativo</strong> el sistema pedirá abrir caja para el siguiente turno.
                  </Alert>
                ) : (
                  <>
                    {preview.open_shifts?.length > 1 && (
                      <TextField
                        select
                        label="Seleccionar Turno Abierto"
                        fullWidth
                        size="small"
                        value={selectedShiftId}
                        onChange={(e) => {
                          setSelectedShiftId(e.target.value);
                          loadPreview(e.target.value);
                        }}
                        sx={{ mb: 2 }}
                      >
                        {preview.open_shifts.map((s) => (
                          <MenuItem key={s.id} value={String(s.id)}>
                            {s.register_name} — {s.opened_by_name}
                          </MenuItem>
                        ))}
                      </TextField>
                    )}

                    <Box
                      sx={{
                        bgcolor: "#e0f2fe",
                        border: "1px solid #bae6fd",
                        borderRadius: 2,
                        p: 1.5,
                        mb: 2,
                        display: "flex",
                        alignItems: "center",
                        gap: 1.5,
                      }}
                    >
                      <LockClockIcon color="primary" />
                      <Box>
                        <Typography variant="subtitle2" fontWeight={700}>
                          {preview.active_shift?.register_name} — Turno Abierto
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          Responsable: <strong>{preview.active_shift?.opened_by_name}</strong> · Inicio: {fmt(preview.period_from)}
                        </Typography>
                      </Box>
                    </Box>

                    <Grid container spacing={1.5} mb={2}>
                      {[
                        { label: "Fondo inicial", value: fmtMoney(preview.opening_balance) },
                        { label: "+ Cobros efectivo", value: fmtMoney(preview.cash_sales), color: "success.main" },
                        { label: "− Gastos de caja", value: fmtMoney(preview.cash_expenses), color: "error.main" },
                        { label: "= Efectivo esperado", value: fmtMoney(preview.expected_cash), color: "primary.main", bold: true },
                        { label: "Tarjeta (ref.)", value: fmtMoney(preview.card_total) },
                        { label: "Órdenes del turno", value: preview.orders_count, mono: true },
                      ].map((item) => (
                        <Grid key={item.label} size={{ xs: 6 }}>
                          <Card variant="outlined" sx={{ borderRadius: 2, bgcolor: item.bold ? "#f8fafc" : "#fff" }}>
                            <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                              <Typography variant="caption" color="text.secondary">{item.label}</Typography>
                              <Typography
                                variant="h6"
                                fontWeight={700}
                                color={item.color || "text.primary"}
                                sx={item.mono ? { fontFamily: "monospace" } : {}}
                              >
                                {item.value}
                              </Typography>
                            </CardContent>
                          </Card>
                        </Grid>
                      ))}
                    </Grid>

                    <Divider sx={{ mb: 2 }} />
                    <Typography variant="subtitle2" fontWeight={700} mb={1.5}>
                      Arqueo y Cierre de Caja
                    </Typography>

                    {submitError && <Alert severity="error" sx={{ mb: 2 }}>{submitError}</Alert>}

                    <TextField
                      label="Efectivo físico contado en cajón ($)"
                      type="number"
                      fullWidth
                      value={countedCash}
                      onChange={(e) => setCountedCash(e.target.value)}
                      sx={{ mb: 2 }}
                      inputProps={{ min: 0, step: "0.01" }}
                    />
                    <TextField
                      label="Observaciones del turno (opcional)"
                      multiline
                      rows={2}
                      fullWidth
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      sx={{ mb: 2 }}
                    />

                    {countedCash !== "" && (
                      <Box sx={{ bgcolor: "#f9f9f9", border: "1px solid #e0e0e0", borderRadius: 2, p: 1.5, mb: 2 }}>
                        <Typography variant="body2">
                          Efectivo esperado en cajón: <strong>{fmtMoney(preview.expected_cash)}</strong>
                        </Typography>
                        <Typography variant="body2">
                          Efectivo contado: <strong>{fmtMoney(countedCash)}</strong>
                        </Typography>
                        <Typography
                          variant="body2"
                          color={parseFloat(countedCash) - parseFloat(preview.expected_cash) < 0 ? "error.main" : "success.main"}
                          fontWeight={700}
                        >
                          Diferencia:{" "}
                          {parseFloat(countedCash) - parseFloat(preview.expected_cash) >= 0 ? "+" : ""}
                          {fmtMoney(parseFloat(countedCash) - parseFloat(preview.expected_cash))}
                        </Typography>
                      </Box>
                    )}

                    <Button
                      variant="contained"
                      color="primary"
                      fullWidth
                      size="large"
                      onClick={handleSubmit}
                      disabled={submitting || countedCash === ""}
                      startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <PointOfSaleIcon />}
                      sx={{ fontWeight: 700, py: 1.4 }}
                    >
                      {submitting ? "Cerrando Turno..." : "Cerrar Turno y Registrar Corte"}
                    </Button>
                  </>
                )}
              </>
            )}
          </Paper>
        </Grid>

        {/* RIGHT — historial */}
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper sx={{ p: 3, borderRadius: 3 }}>
            <Box display="flex" alignItems="center" gap={1} mb={2}>
              <HistoryIcon fontSize="small" color="action" />
              <Typography variant="subtitle1" fontWeight={700}>Historial de turnos cerrados</Typography>
              <Typography variant="caption" color="text.secondary" ml="auto">
                {histTotal} corte{histTotal !== 1 ? "s" : ""} en total
              </Typography>
            </Box>

            {loadingHist ? (
              <Box display="flex" justifyContent="center" py={4}><CircularProgress /></Box>
            ) : history.length === 0 ? (
              <Typography color="text.secondary" textAlign="center" py={4}>Sin cortes registrados</Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell><strong>Cierre</strong></TableCell>
                      <TableCell><strong>Caja / Cajero</strong></TableCell>
                      <TableCell align="right"><strong>Fondo</strong></TableCell>
                      <TableCell align="right"><strong>Esperado</strong></TableCell>
                      <TableCell align="right"><strong>Contado</strong></TableCell>
                      <TableCell align="center"><strong>Diferencia</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {history.map((cut) => (
                      <TableRow key={cut.id} hover>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{fmt(cut.cut_at)}</TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{cut.register_name || "Caja Principal"}</Typography>
                          <Typography variant="caption" color="text.secondary">{cut.created_by_name || "—"}</Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: "monospace" }}>
                          {fmtMoney(cut.opening_balance)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: "monospace" }}>
                          {fmtMoney(cut.expected_cash)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: "monospace", fontWeight: 700 }}>
                          {fmtMoney(cut.counted_cash)}
                        </TableCell>
                        <TableCell align="center">
                          <DiffChip value={cut.difference} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {totalPages > 1 && (
              <Box display="flex" alignItems="center" justifyContent="center" gap={2} mt={2}>
                <IconButton size="small" disabled={histPage === 0} onClick={() => setHistPage((p) => p - 1)}>
                  <ArrowBackIosNewIcon fontSize="inherit" />
                </IconButton>
                <Typography variant="caption">
                  Página {histPage + 1} de {totalPages}
                </Typography>
                <IconButton size="small" disabled={histPage >= totalPages - 1} onClick={() => setHistPage((p) => p + 1)}>
                  <ArrowForwardIosIcon fontSize="inherit" />
                </IconButton>
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* Modal para agregar un segundo cajón/caja en sucursales grandes */}
      <Dialog open={newRegDialog} onClose={() => setNewRegDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle fontWeight={700}>Agregar Nuevo Cajón / Caja</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={2}>
            Útil para sucursales con más de una caja física operando al mismo tiempo (ej. Caja 2, Mostrador Express).
          </Typography>
          <TextField
            autoFocus
            label="Nombre de la Caja"
            placeholder="Ej. Caja 2"
            fullWidth
            value={newRegName}
            onChange={(e) => setNewRegName(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setNewRegDialog(false)}>Cancelar</Button>
          <Button variant="contained" onClick={handleCreateRegister} disabled={creatingReg || !newRegName.trim()}>
            {creatingReg ? "Guardando..." : "Crear Caja"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
