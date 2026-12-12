// src/components/BranchSelector.jsx

import React, { useState, useEffect, useMemo, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { CustomThemeContext } from "./Theme";
import { resolveBrandColor } from "../brand";
import {
  Box,
  Typography,
  Button,
  Paper,
  CircularProgress,
  List,
  ListItemText,
} from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import LogoutIcon from "@mui/icons-material/Logout";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

const getAuthClaims = () => {
  const claimsString = localStorage.getItem("user_claims");
  if (!claimsString) return null;
  try {
    return JSON.parse(claimsString);
  } catch {
    return null;
  }
};

function BranchSelector() {
  const navigate = useNavigate();
  const claims = useMemo(() => getAuthClaims(), []);

  const [businessName, setBusinessName] = useState("");
  const [businessLogo, setBusinessLogo] = useState("");
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const { setThemeConfig } = useContext(CustomThemeContext);

  const business_id = claims?.business_id;

  useEffect(() => {
    if (!claims || claims.role !== "business_admin") {
      navigate("/login");
    }
  }, [claims, navigate]);

  useEffect(() => {
    if (!claims || claims.role !== "business_admin") return;
    const fetchData = async () => {
      const token = localStorage.getItem("access_token");
      if (!token || !business_id) { setLoading(false); return; }

      try {
        const [bizRes, branchRes] = await Promise.all([
          fetch(`${API_BASE_URL}/businesses/${business_id}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE_URL}/businesses/${business_id}/branches`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        const bizData = await bizRes.json();
        const branchData = await branchRes.json();
        if (bizRes.ok) {
          setBusinessName(bizData.name);
          if (bizData.portal_logo_url) setBusinessLogo(bizData.portal_logo_url);
          setThemeConfig({
            primary: resolveBrandColor(bizData.portal_primary_color),
            bg: "#F8FAFC",
          });
        }
        if (branchRes.ok) setBranches((Array.isArray(branchData) ? branchData : (branchData.branches || [])));
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [business_id]);

  const handleLogout = () => {
    localStorage.clear();
    navigate("/login");
  };

  const handleSelectBranch = async (branchId) => {
    try {
      const token = localStorage.getItem("access_token");
      const res = await fetch(`${API_BASE_URL}/auth/select-branch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ branch_id: branchId }),
      });
      if (!res.ok) throw new Error("Error al seleccionar sucursal");
      const data = await res.json();
      // Replace token and update all claims with new branch_id
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("branch_id", String(data.branch_id));
      const updatedClaims = { ...claims, branch_id: data.branch_id, active_branch_id: data.branch_id };
      localStorage.setItem("user_claims", JSON.stringify(updatedClaims));
    } catch {
      // Fallback: update localStorage only
      const nextClaims = { ...claims, branch_id: branchId, active_branch_id: branchId };
      localStorage.setItem("user_claims", JSON.stringify(nextClaims));
      localStorage.setItem("branch_id", String(branchId));
    }
    navigate("/business-admin-dashboard");
  };

  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        minHeight: "100vh",
        p: 2,
      }}
    >
      <Paper elevation={4} sx={{ p: 4, borderRadius: 3, width: 450 }}>
        {businessLogo && (
          <Box display="flex" justifyContent="center" mb={2}>
            <Box
              component="img"
              src={businessLogo}
              alt={businessName || "Logo"}
              sx={{ height: 56, maxWidth: 180, objectFit: "contain" }}
            />
          </Box>
        )}
        <Typography variant="h4" sx={{ mb: 1, fontWeight: 700, textAlign: businessLogo ? "center" : "left" }}>
          Selecciona Sucursal
        </Typography>

        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 3, textAlign: businessLogo ? "center" : "left" }}>
          {loading ? <CircularProgress size={16} /> : businessName}
        </Typography>

        <List>
          {loading ? (
            <Box sx={{ textAlign: "center", py: 2 }}><CircularProgress /></Box>
          ) : branches.length === 0 ? (
            <Typography color="text.secondary" align="center">No hay sucursales disponibles.</Typography>
          ) : (
            branches.map((branch) => (
            <Paper
              key={branch.id}
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                p: 1.5,
                mb: 1,
              }}
            >
              <ListItemText primary={branch.name} />
              <Button
                variant="contained"
                endIcon={<ArrowForwardIcon />}
                onClick={() => handleSelectBranch(branch.id)}
              >
                Entrar
              </Button>
            </Paper>
          ))
          )}
        </List>

        <Button
          variant="outlined"
          color="secondary"
          startIcon={<LogoutIcon />}
          onClick={handleLogout}
          sx={{ mt: 3, width: "100%" }}
        >
          Cerrar Sesión
        </Button>
      </Paper>
    </Box>
  );
}

export default BranchSelector;
