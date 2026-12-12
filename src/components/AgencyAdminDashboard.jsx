import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Grid, Paper, Chip, Avatar, IconButton,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Divider, Tooltip, CircularProgress,
} from "@mui/material";
import BusinessIcon from "@mui/icons-material/Business";
import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";
import StorefrontIcon from "@mui/icons-material/Storefront";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import LogoutIcon from "@mui/icons-material/Logout";
import PeopleIcon from "@mui/icons-material/People";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

function StatCard({ icon, label, value, color }) {
  return (
    <Paper elevation={0} sx={{ border: "1px solid #e8eaed", borderRadius: 3, p: 2.5, display: "flex", alignItems: "center", gap: 2 }}>
      <Box sx={{ bgcolor: color + "18", borderRadius: 2, p: 1.2, "& svg": { fontSize: 28, color } }}>{icon}</Box>
      <Box>
        <Typography fontSize={22} fontWeight={800} color={color}>{value}</Typography>
        <Typography fontSize={12} color="text.secondary">{label}</Typography>
      </Box>
    </Paper>
  );
}

export default function AgencyAdminDashboard() {
  const navigate = useNavigate();
  const token = localStorage.getItem("access_token");
  const claims = JSON.parse(localStorage.getItem("user_claims") || "{}");
  const agencyId = claims.agency_id;

  const [agency, setAgency] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!agencyId) {
      setLoading(false);
      return;
    }
    Promise.all([
      fetch(`${API}/agencies/${agencyId}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
      fetch(`${API}/agencies/${agencyId}/businesses`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
    ])
      .then(([ag, biz]) => {
        setAgency(ag);
        setBusinesses(Array.isArray(biz) ? biz : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [agencyId, token]);

  const handleLogout = () => {
    localStorage.clear();
    navigate("/login");
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height="100vh">
        <CircularProgress />
      </Box>
    );
  }

  const activeCount = businesses.filter((b) => b.is_active !== false).length;
  const totalBranches = businesses.reduce((acc, b) => acc + (b.branches?.length || 0), 0);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#f0f2f5" }}>
      <Box sx={{ bgcolor: "#0F172A", color: "#fff", px: 4, py: 2, display: "flex", alignItems: "center", gap: 2 }}>
        <BusinessIcon sx={{ color: "#818CF8" }} />
        <Box>
          <Typography fontWeight={800} fontSize={18}>{agency?.name || "Mi Agencia"}</Typography>
          <Typography fontSize={12} color="#9ea3b0">Panel de Agencia · {claims.username}</Typography>
        </Box>
        <Box sx={{ ml: "auto" }}>
          <Tooltip title="Cerrar sesión">
            <IconButton onClick={handleLogout} sx={{ color: "#9ea3b0" }}>
              <LogoutIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      <Box sx={{ p: { xs: 2, md: 4 }, maxWidth: 1100, mx: "auto" }}>
        <Grid container spacing={2} mb={4}>
          <Grid item xs={12} sm={4}>
            <StatCard icon={<StorefrontIcon />} label="Tintorerías" value={businesses.length} color="#0F172A" />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard icon={<CheckCircleOutlineIcon />} label="Activas" value={activeCount} color="#2e7d32" />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard icon={<PeopleIcon />} label="Sucursales Totales" value={totalBranches} color="#f77f00" />
          </Grid>
        </Grid>

        <Paper elevation={0} sx={{ border: "1px solid #e8eaed", borderRadius: 3, overflow: "hidden" }}>
          <Box sx={{ px: 3, py: 2, display: "flex", alignItems: "center" }}>
            <Typography fontWeight={800} fontSize={16}>Mis Tintorerías</Typography>
            <Chip label="CRM" size="small" sx={{ ml: 1.5, bgcolor: "#EEF2FF", color: "#4F46E5", fontWeight: 700 }} />
          </Box>
          <Divider />
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: "#f8f9fa" }}>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Tintorería</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Sucursales</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Contacto</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Estado</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {businesses.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 5, color: "text.secondary" }}>
                      No hay tintorerías asignadas a esta agencia
                    </TableCell>
                  </TableRow>
                ) : (
                  businesses.map((b) => (
                    <TableRow key={b.id} hover>
                      <TableCell>
                        <Box display="flex" alignItems="center" gap={1.5}>
                          <Avatar src={b.portal_logo_url || undefined} sx={{ width: 32, height: 32, bgcolor: "#EEF2FF" }}>
                            <StorefrontIcon sx={{ color: "#4F46E5" }} />
                          </Avatar>
                          <Box>
                            <Typography fontSize={13} fontWeight={600}>{b.name}</Typography>
                            <Typography fontSize={11} color="text.secondary">{b.address || "—"}</Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ fontSize: 13 }}>{b.branches?.length || 0}</TableCell>
                      <TableCell>
                        <Typography fontSize={12}>{b.phone || "—"}</Typography>
                        <Typography fontSize={11} color="text.secondary">{b.email || ""}</Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={b.is_active !== false ? "Activo" : "Inactivo"}
                          size="small"
                          color={b.is_active !== false ? "success" : "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <IconButton size="small">
                          <ArrowForwardIosIcon sx={{ fontSize: 13 }} />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      </Box>
    </Box>
  );
}
