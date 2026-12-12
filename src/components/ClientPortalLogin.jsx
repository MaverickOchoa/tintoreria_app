import React, { useState, useEffect, useContext } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Box, Paper, Typography, TextField, Button, Alert, CircularProgress, Divider,
} from "@mui/material";
import LocalLaundryServiceIcon from "@mui/icons-material/LocalLaundryService";
import { CustomThemeContext } from "./Theme";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

export default function ClientPortalLogin() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [business, setBusiness] = useState(null);
  const [themeLoading, setThemeLoading] = useState(!!searchParams.get("c"));
  const { setThemeConfig } = useContext(CustomThemeContext);

  useEffect(() => {
    const c = searchParams.get("c");
    const link = document.getElementById("manifest-link");
    if (link && !c) {
      link.href = "/manifest-client.json";
    }

    if (c) {
      fetch(`${API}/businesses/${c}/public`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) {
            setBusiness(d);
            setThemeConfig({
              primary: d.portal_primary_color || "#0F172A",
              bg: d.portal_bg_color || "#F8FAFC",
            });
            if (link) {
              const dynamicManifest = {
                name: d.name || "Mi Tintorería",
                short_name: d.name || "Tintorería",
                start_url: `${window.location.origin}/#/client-portal?c=${c}`,
                display: "standalone",
                theme_color: d.portal_primary_color || "#0F172A",
                background_color: d.portal_bg_color || "#F8FAFC",
                icons: [
                  {
                    src: d.portal_logo_url || `${window.location.origin}/vite.svg`,
                    sizes: "512x512",
                    type: d.portal_logo_url ? "image/png" : "image/svg+xml",
                  },
                ],
              };
              const blob = new Blob([JSON.stringify(dynamicManifest)], {
                type: "application/manifest+json",
              });
              link.href = URL.createObjectURL(blob);
            }
          }
        })
        .catch(() => {})
        .finally(() => setThemeLoading(false));
    } else {
      setThemeLoading(false);
    }
  }, [searchParams, setThemeConfig]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/client-auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem("client_access_token", data.access_token);
        localStorage.setItem(
          "client_info",
          JSON.stringify({
            full_name: data.full_name,
            client_id: data.client_id,
            business_id: data.business_id,
          })
        );
        navigate("/client-portal/dashboard");
      } else {
        setError(data.message || "Usuario o contraseña incorrectos.");
      }
    } catch {
      setError("Error de conexión. Intenta más tarde.");
    } finally {
      setLoading(false);
    }
  };

  if (themeLoading) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: "background.default",
        }}
      >
        <CircularProgress size={48} sx={{ color: "#9ca3af", mb: 2 }} />
        <Typography color="text.secondary">Preparando el portal...</Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "background.default",
        p: 2,
      }}
    >
      <Paper elevation={4} sx={{ p: 4, borderRadius: 3, width: "100%", maxWidth: 400 }}>
        <Box display="flex" flexDirection="column" alignItems="center" mb={3}>
          {business?.portal_logo_url ? (
            <img
              src={business.portal_logo_url}
              alt={business.name || "Logo"}
              style={{ width: 120, height: 120, objectFit: "contain", marginBottom: 8 }}
            />
          ) : (
            <LocalLaundryServiceIcon color="primary" sx={{ fontSize: 48, mb: 1 }} />
          )}
          <Typography variant="h5" fontWeight={700} align="center">
            {business?.name ? `Portal ${business.name}` : "Portal del Cliente"}
          </Typography>
          <Typography variant="body2" color="text.secondary" align="center">
            {business?.portal_slogan || "Consulta el estado de tus prendas, puntos y descuentos"}
          </Typography>
        </Box>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Box component="form" onSubmit={handleLogin}>
          <TextField
            fullWidth
            label="Teléfono o Usuario"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            sx={{ mb: 2 }}
            required
            autoFocus
          />
          <TextField
            fullWidth
            label="Contraseña"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            sx={{ mb: 3 }}
            required
          />
          <Button fullWidth type="submit" variant="contained" size="large" disabled={loading}>
            {loading ? <CircularProgress size={22} color="inherit" /> : "Iniciar Sesión"}
          </Button>
        </Box>

        {!searchParams.get("c") && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Button fullWidth variant="text" size="small" onClick={() => navigate("/login")}>
              Acceso para personal de sucursal
            </Button>
          </>
        )}
      </Paper>
    </Box>
  );
}
