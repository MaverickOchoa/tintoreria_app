import React, { useState, useRef, useEffect } from "react";
import {
  Box, Paper, Typography, TextField, Button, Chip, Alert,
  Table, TableBody, TableCell, TableHead, TableRow, TableContainer,
  LinearProgress, Divider, CircularProgress, InputAdornment, Tabs, Tab, Stack,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import CelebrationIcon from "@mui/icons-material/Celebration";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import CheckroomIcon from "@mui/icons-material/Checkroom";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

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

export default function ProductionView() {
  const token = localStorage.getItem("access_token");
  const claims = JSON.parse(localStorage.getItem("user_claims") || "{}");

  // 0 = Rack de Ensamblaje (1-scan note), 1 = Empaque y Carrusel (Listo)
  const [stepTab, setStepTab] = useState(0);

  // --- Assembly Rack state ---
  const [assemblyFolioInput, setAssemblyFolioInput] = useState("");
  const [assemblyScanning, setAssemblyScanning] = useState(false);
  const [assemblyAlert, setAssemblyAlert] = useState(null);
  const [assemblyOrders, setAssemblyOrders] = useState([]);
  const [loadingAssemblyList, setLoadingAssemblyList] = useState(false);

  // --- Carousel / Garment Scan state ---
  const [folioInput, setFolioInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [order, setOrder] = useState(null);
  const [tickets, setTickets] = useState([]);

  const [ticketInput, setTicketInput] = useState("");
  const [scanError, setScanError] = useState(null);
  const [scanSuccess, setScanSuccess] = useState(null);
  const [scanning, setScanning] = useState(false);

  const [carouselInput, setCarouselInput] = useState("");
  const [carouselHint, setCarouselHint] = useState("");
  const [requireScan, setRequireScan] = useState(true);
  const [assigningCarousel, setAssigningCarousel] = useState(false);
  const [carouselMsg, setCarouselMsg] = useState(null);

  const assemblyInputRef = useRef(null);
  const folioRef = useRef(null);
  const ticketRef = useRef(null);

  const loadAssemblyOrders = async () => {
    setLoadingAssemblyList(true);
    try {
      const branchId = claims.active_branch_id || claims.branch_id;
      const qs = branchId
        ? `?branch_id=${encodeURIComponent(branchId)}&status=${encodeURIComponent("En Ensamblaje")}`
        : `?status=${encodeURIComponent("En Ensamblaje")}`;
      const res = await fetch(`${API}/orders${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const list = Array.isArray(data) ? data : (data.orders || []);
        setAssemblyOrders(list.filter((o) => o.status === "En Ensamblaje"));
      }
    } catch {
      // ignore
    } finally {
      setLoadingAssemblyList(false);
    }
  };

  useEffect(() => {
    loadAssemblyOrders();
    const branchId = claims.active_branch_id || claims.branch_id;
    if (branchId) {
      fetch(`${API}/branches/${branchId}/config`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json()).then(d => {
        if (d.carousel_format_hint) setCarouselHint(d.carousel_format_hint);
      }).catch(() => {});

      fetch(`${API}/branches/${branchId}/scan-config`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json()).then(d => {
        setRequireScan(d.require_scan !== false);
      }).catch(() => {
        setRequireScan(true);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stepTab === 0 && assemblyInputRef.current) {
      assemblyInputRef.current.focus();
    } else if (stepTab === 1 && !order && folioRef.current) {
      folioRef.current.focus();
    }
  }, [stepTab, order]);

  useEffect(() => {
    if (stepTab === 1 && order && tickets.length > 0 && ticketRef.current) {
      ticketRef.current.focus();
    }
  }, [stepTab, order, tickets]);

  // --- Scan only the order note to place it in "En Ensamblaje" ---
  const handleScanToAssembly = async (folioOverride) => {
    const folio = String(folioOverride ?? assemblyFolioInput).trim().toUpperCase();
    if (!folio) return;
    setAssemblyScanning(true);
    setAssemblyAlert(null);
    try {
      const res = await fetch(`${API}/orders/to-assembly`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ folio }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.order) {
        const ord = data.order;
        const piecesCount = (ord.garment_tickets || []).length ||
          (ord.items || []).reduce((s, it) => s + Number(it.quantity || 1), 0);
        setAssemblyAlert({
          type: data.already_in_assembly ? "info" : "success",
          text: data.already_in_assembly
            ? `La nota ${ord.folio} (${ord.client_name || "Cliente"}) ya estaba En Ensamblaje.`
            : `✓ Nota ${ord.folio} subida al Rack de Ensamblaje — ${ord.client_name || "Cliente"} (${piecesCount} prenda${piecesCount === 1 ? "" : "s"}).`,
        });
        setAssemblyFolioInput("");
        if (order && order.id === ord.id) {
          setOrder(ord);
        }
        await loadAssemblyOrders();
      } else {
        setAssemblyAlert({
          type: "error",
          text: data.message || "No se pudo pasar la nota a En Ensamblaje.",
        });
        setAssemblyFolioInput("");
      }
    } catch {
      setAssemblyAlert({ type: "error", text: "Error de conexión." });
    } finally {
      setAssemblyScanning(false);
      setTimeout(() => {
        if (assemblyInputRef.current) assemblyInputRef.current.focus();
      }, 50);
    }
  };

  const searchFolio = async (folioOverride) => {
    const folio = String(folioOverride ?? folioInput).trim().toUpperCase();
    if (!folio) return;
    setFolioInput(folio);
    setSearching(true);
    setSearchError(null);
    setOrder(null);
    setTickets([]);
    setScanError(null);
    setScanSuccess(null);
    setCarouselMsg(null);
    try {
      const res = await fetch(`${API}/orders/by-folio/${folio}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setOrder(data);
        setTickets(Array.isArray(data) ? data : (data.garment_tickets || []));
      } else {
        setSearchError(data.message || "Orden no encontrada");
      }
    } catch {
      setSearchError("Error de conexión");
    } finally {
      setSearching(false);
    }
  };

  const openOrderInCarouselStation = (ord) => {
    setStepTab(1);
    searchFolio(ord.folio);
  };

  const scanTicket = async () => {
    const code = ticketInput.trim();
    if (!code || !order) return;
    setScanning(true);
    setScanError(null);
    setScanSuccess(null);
    try {
      const res = await fetch(`${API}/orders/${order.id}/scan-garment`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ticket_code: code }),
      });
      const data = await res.json();
      if (res.ok && data.error !== "prenda_equivocada") {
        setTickets(data.tickets);
        if (data.order) {
          setOrder(data.order);
          loadAssemblyOrders();
        }
        const scannedTicket = data.tickets.find(t => t.ticket_code === code);
        setScanSuccess(`✓ ${scannedTicket?.item_name || "Prenda"} escaneada correctamente`);
        setTicketInput("");
        if (ticketRef.current) ticketRef.current.focus();
      } else if (data.error === "prenda_equivocada") {
        setScanError(`⚠ Esta prenda pertenece a la orden: ${data.belongs_to}`);
        setTicketInput("");
      } else {
        setScanError(data.message || "Ticket no encontrado");
        setTicketInput("");
      }
    } catch {
      setScanError("Error de conexión");
    } finally {
      setScanning(false);
    }
  };

  const assignCarousel = async () => {
    const pos = carouselInput.trim();
    if (!pos || !order) return;
    setAssigningCarousel(true);
    setCarouselMsg(null);
    try {
      const res = await fetch(`${API}/orders/${order.id}/assign-carousel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ carousel_position: pos }),
      });
      const data = await res.json();
      if (res.ok) {
        setOrder(data.order);
        setCarouselInput("");
        setCarouselMsg({ type: "success", text: `🎉 ¡Orden lista! Posición: ${pos}` });
        loadAssemblyOrders();
      } else {
        setCarouselMsg({ type: "error", text: data.message });
      }
    } catch {
      setCarouselMsg({ type: "error", text: "Error de conexión" });
    } finally {
      setAssigningCarousel(false);
    }
  };

  const scannedCount = tickets.filter(t => t.scanned).length;
  const totalCount = tickets.length;
  const allScanned = totalCount > 0 && scannedCount === totalCount;

  return (
    <Box sx={{ p: 3, maxWidth: 1200, mx: "auto" }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2} mb={2}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Producción</Typography>
          <Typography variant="body2" color="text.secondary">
            1) Escanea la nota al salir la primera prenda para subirla a <strong>En Ensamblaje</strong> · 2) Asigna <strong>Carrusel</strong> cuando estén todas listas.
          </Typography>
        </Box>
      </Box>

      <Paper elevation={1} sx={{ mb: 3, borderRadius: 2.5 }}>
        <Tabs
          value={stepTab}
          onChange={(_, v) => setStepTab(v)}
          variant="fullWidth"
          sx={{ borderBottom: 1, borderColor: "divider" }}
        >
          <Tab
            icon={<CheckroomIcon fontSize="small" />}
            iconPosition="start"
            label={`1. Rack de Ensamblaje (${assemblyOrders.length})`}
            sx={{ fontWeight: 700, textTransform: "none" }}
          />
          <Tab
            icon={<CelebrationIcon fontSize="small" />}
            iconPosition="start"
            label="2. Empaque y Carrusel (Marcar Listo)"
            sx={{ fontWeight: 700, textTransform: "none" }}
          />
        </Tabs>
      </Paper>

      {/* ==================== PASO 1: RACK DE ENSAMBLAJE ==================== */}
      {stepTab === 0 && (
        <Box>
          <Paper elevation={2} sx={{ p: 3, borderRadius: 3, mb: 3 }}>
            <Typography variant="subtitle1" fontWeight={700} mb={0.5}>
              Subir nota al Rack de Ensamblaje
            </Typography>
            <Typography variant="body2" color="text.secondary" mb={2}>
              Cuando la primera prenda de una orden salga lista para embolsar, escanea únicamente el código de barras de la nota (o escribe su folio) para ponerla <strong>En Ensamblaje</strong> mientras se juntan las demás prendas.
            </Typography>

            <Box display="flex" gap={1.5} maxWidth={520}>
              <TextField
                inputRef={assemblyInputRef}
                fullWidth
                size="small"
                placeholder="Escanear código de la nota (ej. MAV0001)..."
                value={assemblyFolioInput}
                onChange={(e) => setAssemblyFolioInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleScanToAssembly();
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <QrCodeScannerIcon color="primary" fontSize="small" />
                    </InputAdornment>
                  ),
                }}
              />
              <Button
                variant="contained"
                color="primary"
                onClick={() => handleScanToAssembly()}
                disabled={assemblyScanning || !assemblyFolioInput.trim()}
                sx={{ whiteSpace: "nowrap", fontWeight: 700, px: 2.5 }}
              >
                {assemblyScanning ? <CircularProgress size={18} color="inherit" /> : "Subir a Rack"}
              </Button>
            </Box>

            {assemblyAlert && (
              <Alert
                severity={assemblyAlert.type}
                sx={{ mt: 2 }}
                onClose={() => setAssemblyAlert(null)}
              >
                {assemblyAlert.text}
              </Alert>
            )}
          </Paper>

          <Paper elevation={1} sx={{ p: 3, borderRadius: 3 }}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="subtitle1" fontWeight={700}>
                Notas actualmente En Ensamblaje ({assemblyOrders.length})
              </Typography>
              <Button size="small" onClick={loadAssemblyOrders} disabled={loadingAssemblyList}>
                Actualizar
              </Button>
            </Box>

            {loadingAssemblyList ? (
              <Box textAlign="center" py={4}><CircularProgress size={28} /></Box>
            ) : assemblyOrders.length === 0 ? (
              <Typography variant="body2" color="text.secondary" textAlign="center" py={4}>
                No hay órdenes esperando en el Rack de Ensamblaje en este momento.
              </Typography>
            ) : (
              <TableContainer sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: "grey.100" }}>
                    <TableRow>
                      <TableCell><strong>Folio</strong></TableCell>
                      <TableCell><strong>Cliente</strong></TableCell>
                      <TableCell align="center"><strong>Prendas</strong></TableCell>
                      <TableCell><strong>En Rack desde</strong></TableCell>
                      <TableCell><strong>Entrega Prometida</strong></TableCell>
                      <TableCell align="right"><strong>Acción</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {assemblyOrders.map((ao) => {
                      const tList = ao.garment_tickets || [];
                      const scanned = tList.filter((t) => t.scanned).length;
                      const totalPieces =
                        tList.length ||
                        (ao.items || []).reduce((s, it) => s + Number(it.quantity || 1), 0);
                      return (
                        <TableRow key={ao.id} hover>
                          <TableCell sx={{ fontFamily: "monospace", fontWeight: 700 }}>
                            {ao.folio}
                          </TableCell>
                          <TableCell>{ao.client_name || "—"}</TableCell>
                          <TableCell align="center">
                            <Chip
                              size="small"
                              color="primary"
                              variant="outlined"
                              label={
                                requireScan && tList.length > 0
                                  ? `${scanned}/${totalPieces} escaneadas`
                                  : `${totalPieces} pza(s)`
                              }
                            />
                          </TableCell>
                          <TableCell sx={{ fontSize: 12.5 }}>
                            {ao.assembly_at
                              ? new Date(ao.assembly_at).toLocaleTimeString("es-MX", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "Hoy"}
                          </TableCell>
                          <TableCell sx={{ fontSize: 12.5 }}>
                            {ao.delivery_date
                              ? new Date(ao.delivery_date).toLocaleDateString("es-MX")
                              : "—"}
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              endIcon={<ArrowForwardIcon />}
                              onClick={() => openOrderInCarouselStation(ao)}
                              sx={{ textTransform: "none", fontWeight: 700 }}
                            >
                              Pasar a Carrusel
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Box>
      )}

      {/* ==================== PASO 2: EMPAQUE Y CARRUSEL ==================== */}
      {stepTab === 1 && (
        <Box>
          <Box display="flex" justifyContent="flex-end" alignItems="center" mb={2} gap={1}>
            <TextField
              inputRef={folioRef}
              size="small"
              placeholder="Buscar o escanear folio..."
              value={folioInput}
              onChange={e => setFolioInput(e.target.value.toUpperCase())}
              onKeyDown={e => { if (e.key === "Enter") searchFolio(); }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <QrCodeScannerIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ width: 250, bgcolor: "#fff" }}
            />
            <Button variant="contained" onClick={() => searchFolio()} disabled={searching} size="small">
              {searching ? <CircularProgress size={16} /> : <SearchIcon />}
            </Button>
          </Box>

          {searchError && <Alert severity="error" sx={{ mb: 2 }}>{searchError}</Alert>}

          {!order && !searchError && (
            <Paper elevation={1} sx={{ p: 6, textAlign: "center", borderRadius: 3 }}>
              <QrCodeScannerIcon sx={{ fontSize: 64, color: "text.disabled", mb: 2 }} />
              <Typography color="text.secondary">
                Escanea el folio de una nota (o elígela desde el Rack de Ensamblaje) para verificar sus prendas y asignarle lugar en el carrusel
              </Typography>
            </Paper>
          )}

          {order && (
            <Box display="flex" gap={3} flexWrap="wrap">
              {/* INFO PANEL */}
              <Paper elevation={2} sx={{ p: 3, borderRadius: 3, minWidth: 260, flex: "0 0 auto" }}>
                <Typography variant="subtitle1" fontWeight={700} mb={2}>
                  Nota {order.folio}
                </Typography>
                <Box display="flex" flexDirection="column" gap={1}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Cliente</Typography>
                    <Typography fontWeight={600}>{order.client_name || "—"}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Total</Typography>
                    <Typography fontWeight={600}>${parseFloat(order.total_amount).toFixed(2)}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Entrega</Typography>
                    <Typography variant="body2">
                      {order.delivery_date ? new Date(order.delivery_date).toLocaleDateString("es-MX") : "—"}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Estatus</Typography>
                    <Box mt={0.5}>
                      <Chip
                        label={order.status}
                        color={STATUS_COLORS[order.status] || "default"}
                        size="small"
                      />
                    </Box>
                  </Box>
                  {order.carousel_position && (
                    <Box>
                      <Typography variant="caption" color="text.secondary">Posición carrusel</Typography>
                      <Typography fontWeight={700} color="success.main">{order.carousel_position}</Typography>
                    </Box>
                  )}
                  {order.created_by_name && (
                    <Box>
                      <Typography variant="caption" color="text.secondary">Creado por</Typography>
                      <Typography variant="body2">{order.created_by_name}</Typography>
                    </Box>
                  )}
                </Box>

                <Stack spacing={1} mt={2}>
                  {["Creada", "En proceso", "En Proceso", "Pendiente"].includes(order.status) && (
                    <Button
                      variant="contained"
                      color="primary"
                      size="small"
                      startIcon={<CheckroomIcon />}
                      onClick={() => handleScanToAssembly(order.folio)}
                    >
                      Pasar a En Ensamblaje
                    </Button>
                  )}

                  <Button
                    variant="outlined"
                    size="small"
                    fullWidth
                    onClick={() => {
                      setOrder(null);
                      setTickets([]);
                      setFolioInput("");
                      setScanError(null);
                      setScanSuccess(null);
                      setCarouselMsg(null);
                      setTimeout(() => { if (folioRef.current) folioRef.current.focus(); }, 100);
                    }}
                  >
                    Nueva búsqueda
                  </Button>
                </Stack>
              </Paper>

              {/* SCAN PANEL */}
              <Paper elevation={2} sx={{ p: 3, borderRadius: 3, flex: 1, minWidth: 300 }}>
                {requireScan ? (
                  <>
                    <Typography variant="subtitle1" fontWeight={700} mb={2}>
                      Escaneo de prendas
                    </Typography>

                    <Box display="flex" gap={1} mb={2}>
                      <TextField
                        inputRef={ticketRef}
                        size="small"
                        placeholder="Escanear o ingresar código de ticket..."
                        value={ticketInput}
                        onChange={e => setTicketInput(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") scanTicket(); }}
                        fullWidth
                        disabled={order.status === "Listo" || order.status === "Entregado"}
                        InputProps={{
                          startAdornment: (
                            <InputAdornment position="start">
                              <QrCodeScannerIcon fontSize="small" />
                            </InputAdornment>
                          ),
                        }}
                      />
                      <Button
                        variant="contained"
                        onClick={scanTicket}
                        disabled={scanning || !ticketInput.trim() || order.status === "Listo" || order.status === "Entregado"}
                      >
                        {scanning ? <CircularProgress size={16} /> : "OK"}
                      </Button>
                    </Box>

                    {scanError && (
                      <Alert severity="error" icon={<WarningAmberIcon />} sx={{ mb: 1 }} onClose={() => setScanError(null)}>
                        {scanError}
                      </Alert>
                    )}
                    {scanSuccess && (
                      <Alert severity="success" sx={{ mb: 1 }} onClose={() => setScanSuccess(null)}>
                        {scanSuccess}
                      </Alert>
                    )}

                    <Box mb={2}>
                      <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5}>
                        <Typography variant="body2" color="text.secondary">
                          Progreso: {scannedCount} / {totalCount} prendas
                        </Typography>
                        <Typography variant="body2" fontWeight={600} color={allScanned ? "success.main" : "text.secondary"}>
                          {totalCount > 0 ? Math.round((scannedCount / totalCount) * 100) : 0}%
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={totalCount > 0 ? (scannedCount / totalCount) * 100 : 0}
                        color={allScanned ? "success" : "primary"}
                        sx={{ height: 8, borderRadius: 4 }}
                      />
                    </Box>

                    <TableContainer sx={{ overflowX: "auto" }}>
                      <Table size="small" stickyHeader>
                        <TableHead>
                          <TableRow>
                            <TableCell>#</TableCell>
                            <TableCell>Prenda</TableCell>
                            <TableCell>Código</TableCell>
                            <TableCell align="center">Estado</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {tickets.map(t => (
                            <TableRow
                              key={t.id}
                              sx={{ bgcolor: t.scanned ? "success.50" : "inherit" }}
                            >
                              <TableCell>{t.quantity_index}</TableCell>
                              <TableCell>{t.item_name}</TableCell>
                              <TableCell sx={{ fontFamily: "monospace", fontSize: "11px" }}>{t.ticket_code}</TableCell>
                              <TableCell align="center">
                                {t.scanned
                                  ? <CheckCircleIcon color="success" fontSize="small" />
                                  : <RadioButtonUncheckedIcon color="disabled" fontSize="small" />
                                }
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>

                    {allScanned && order.status !== "Listo" && order.status !== "Entregado" && (
                      <>
                        <Divider sx={{ my: 2 }} />
                        <Box display="flex" alignItems="center" gap={1} mb={1}>
                          <CelebrationIcon color="success" />
                          <Typography fontWeight={700} color="success.main">
                            ¡Todas las prendas escaneadas!
                          </Typography>
                        </Box>
                        <Typography variant="body2" color="text.secondary" mb={1}>
                          Asigna la posición en el carrusel para marcar la orden como lista.
                        </Typography>
                        <Box display="flex" gap={1}>
                          <TextField
                            size="small"
                            placeholder={carouselHint || "Ej. A-42, 105, B-7..."}
                            value={carouselInput}
                            onChange={e => setCarouselInput(e.target.value.toUpperCase())}
                            onKeyDown={e => { if (e.key === "Enter") assignCarousel(); }}
                            fullWidth
                            label="Posición en carrusel"
                            autoFocus
                          />
                          <Button
                            variant="contained"
                            color="success"
                            onClick={assignCarousel}
                            disabled={assigningCarousel || !carouselInput.trim()}
                          >
                            {assigningCarousel ? <CircularProgress size={16} /> : "Asignar"}
                          </Button>
                        </Box>
                        {carouselMsg && (
                          <Alert severity={carouselMsg.type} sx={{ mt: 1 }}>
                            {carouselMsg.text}
                          </Alert>
                        )}
                      </>
                    )}

                    {order.status === "Listo" && (
                      <Alert severity="success" icon={<CelebrationIcon />} sx={{ mt: 2 }}>
                        Orden en posición <strong>{order.carousel_position}</strong> — Lista para entrega
                      </Alert>
                    )}
                  </>
                ) : (
                  <>
                    <Typography variant="subtitle1" fontWeight={700} mb={2}>
                      Asignar posición en Carrusel
                    </Typography>
                    {order.status !== "Listo" && order.status !== "Entregado" ? (
                      <>
                        <Typography variant="body2" color="text.secondary" mb={2}>
                          Cuando todas las prendas estén reunidas y embolsadas, asigna la posición en el carrusel para marcar la orden como <strong>Listo</strong>.
                        </Typography>
                        <Box display="flex" gap={1} mb={1}>
                          <TextField
                            size="small"
                            placeholder={carouselHint || "Ej. A-42, 105, B-7..."}
                            value={carouselInput}
                            onChange={e => setCarouselInput(e.target.value.toUpperCase())}
                            onKeyDown={e => { if (e.key === "Enter") assignCarousel(); }}
                            fullWidth
                            label="Posición en carrusel"
                            autoFocus
                          />
                          <Button
                            variant="contained"
                            color="success"
                            onClick={assignCarousel}
                            disabled={assigningCarousel || !carouselInput.trim()}
                            startIcon={assigningCarousel ? <CircularProgress size={16} color="inherit" /> : <CelebrationIcon />}
                          >
                            Listo
                          </Button>
                        </Box>
                        {carouselMsg && (
                          <Alert severity={carouselMsg.type} sx={{ mt: 1 }}>
                            {carouselMsg.text}
                          </Alert>
                        )}
                      </>
                    ) : (
                      <Alert severity="success" icon={<CelebrationIcon />}>
                        Orden en posición <strong>{order.carousel_position}</strong> — Lista para entrega
                      </Alert>
                    )}
                  </>
                )}
              </Paper>
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
