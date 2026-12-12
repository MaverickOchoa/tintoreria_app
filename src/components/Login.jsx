import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { BRAND } from "../brand";
import { isFirebaseConfigured } from "../firebase/config";
import { hasAnyUsers, bootstrapSuperAdmin, loginStaff } from "../firebase/services/authService";

import {
  Box,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Paper,
  InputAdornment,
  IconButton,
  Divider,
} from "@mui/material";

import LoginIcon from "@mui/icons-material/Login";
import RocketLaunchIcon from "@mui/icons-material/RocketLaunch";
import LocalLaundryServiceIcon from "@mui/icons-material/LocalLaundryService";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { CustomThemeContext } from "./Theme";
import PersonIcon from "@mui/icons-material/Person";
import LockIcon from "@mui/icons-material/Lock";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

const Login = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [infoMsg, setInfoMsg] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [firestoreHint, setFirestoreHint] = useState(null);
  const navigate = useNavigate();

  const { setThemeConfig } = React.useContext(CustomThemeContext);
  const fbReady = isFirebaseConfigured();

  useEffect(() => {
    setThemeConfig({ primary: "#0F172A", bg: "#F8FAFC" });
    const link = document.getElementById("manifest-link");
    if (link) link.href = "/manifest.json";

    if (fbReady) {
      hasAnyUsers()
        .then((exists) => {
          setNeedsBootstrap(!exists);
          setFirestoreHint(null);
        })
        .catch((err) => {
          setNeedsBootstrap(true);
          const code = err?.code || "";
          if (code === "permission-denied") {
            setFirestoreHint(
              "Firestore está bloqueando lecturas por sus reglas iniciales (Production Mode). Ve a Firebase Console → Firestore Database → Rules y publica las reglas para poder guardar datos."
            );
          } else {
            setFirestoreHint(
              `Aviso al conectar con Firestore (${code || err?.message || "verifica que Firestore Database esté creada"}).`
            );
          }
        });
    }
  }, [fbReady, setThemeConfig]);

  const clearAuthStorage = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    localStorage.removeItem("business_id");
    localStorage.removeItem("branch_id");
    localStorage.removeItem("user_claims");
  };

  const handleBootstrap = async () => {
    setError(null);
    setInfoMsg(null);
    if (!username.trim() || password.length < 6) {
      setError("Escribe un usuario y una contraseña de mínimo 6 caracteres para crear el Super Admin inicial.");
      return;
    }
    setIsSubmitting(true);
    try {
      await bootstrapSuperAdmin({
        username: username.trim(),
        password,
        full_name: "Super Administrador",
      });
      setNeedsBootstrap(false);
      setInfoMsg("Super Admin y Catálogo de Tintorería inicializados. Ahora haz clic en Entrar.");
    } catch (err) {
      setError(err.message || "No se pudo inicializar el Super Admin.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setIsSubmitting(true);

    try {
      const data = await loginStaff({ username, password });

      if (!data?.access_token) {
        throw new Error("Login OK, pero no llegó token de sesión.");
      }

      clearAuthStorage();
      localStorage.setItem("access_token", data.access_token);

      if (data.business_id !== undefined && data.business_id !== null) {
        localStorage.setItem("business_id", String(data.business_id));
      }

      if (data.branch_id !== undefined && data.branch_id !== null) {
        localStorage.setItem("branch_id", String(data.branch_id));
      }

      const claimsPayload = {
        role: data.role || null,
        business_id: data.business_id ?? null,
        branch_id: data.branch_id ?? null,
        active_branch_id: data.branch_id ?? null,
        branches: Array.isArray(data.branches) ? data.branches : [],
        is_superadmin: data.is_superadmin ?? null,
        user_id: data.user_id ?? null,
        username: data.username ?? username,
        full_name: data.full_name || null,
        agency_id: data.agency_id ?? null,
        vertical_type: "laundry",
      };

      localStorage.setItem("user_claims", JSON.stringify(claimsPayload));
      localStorage.setItem("role", data.role || "");
      localStorage.setItem("vertical_type", "laundry");

      switch (data.role) {
        case "super_admin":
          navigate("/super-admin-dashboard");
          break;
        case "agency_admin":
          navigate("/agency-admin-dashboard");
          break;
        case "business_admin":
          navigate("/select-branch");
          break;
        case "branch_manager":
          navigate("/business-admin-dashboard");
          break;
        case "employee":
          navigate("/panel-operativo");
          break;
        default:
          throw new Error(`Rol de usuario no reconocido: ${data.role}`);
      }
    } catch (err) {
      setError(err.message || "Error inesperado.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        minHeight: "100vh",
        backgroundColor: "background.default",
        p: 2,
      }}
    >
      <Paper
        elevation={6}
        sx={{
          p: { xs: 3, md: 5 },
          borderRadius: 3,
          width: "100%",
          maxWidth: 420,
        }}
      >
        <Box display="flex" justifyContent="center" mb={1}>
          <LocalLaundryServiceIcon sx={{ fontSize: 42, color: BRAND.color }} />
        </Box>
        <Typography
          variant="h4"
          component="h1"
          gutterBottom
          align="center"
          sx={{ mb: 0.5, fontWeight: 900, letterSpacing: -0.5, color: BRAND.color }}
        >
          {BRAND.name}
        </Typography>
        <Typography variant="body2" align="center" color="text.secondary" sx={{ mb: 3 }}>
          {BRAND.tagline}
        </Typography>

        {!fbReady && (
          <Alert severity="warning" sx={{ mb: 3 }}>
            Falta configurar las llaves <strong>VITE_FIREBASE_*</strong> en tu archivo <code>.env</code> para conectar con Firebase.
          </Alert>
        )}

        {firestoreHint && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {firestoreHint}
          </Alert>
        )}

        {needsBootstrap && fbReady && (
          <Alert severity="info" sx={{ mb: 3 }}>
            Base de datos nueva detectada. Ingresa abajo tu usuario y contraseña (mín. 6 caracteres) y pulsa{" "}
            <strong>Inicializar Super Admin</strong> para sembrar tu cuenta maestra y el catálogo de tintorería.
          </Alert>
        )}

        {infoMsg && (
          <Alert severity="success" sx={{ mb: 3 }}>
            {infoMsg}
          </Alert>
        )}

        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
            <TextField
              fullWidth
              label="Usuario o Correo"
              type="text"
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              variant="outlined"
              disabled={isSubmitting || !fbReady}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <PersonIcon color="action" />
                  </InputAdornment>
                ),
              }}
            />

            <TextField
              fullWidth
              label="Contraseña"
              type={showPassword ? "text" : "password"}
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              variant="outlined"
              disabled={isSubmitting || !fbReady}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <LockIcon color="action" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword((prev) => !prev)}
                      edge="end"
                      size="small"
                      tabIndex={-1}
                    >
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Button
              type="submit"
              variant="contained"
              color="primary"
              disabled={isSubmitting || !fbReady || !username.trim() || !password.trim()}
              startIcon={
                isSubmitting ? (
                  <CircularProgress size={20} color="inherit" />
                ) : (
                  <LoginIcon />
                )
              }
              sx={{ width: "100%", mt: 1, py: 1.4, fontWeight: 700 }}
            >
              {isSubmitting ? "Autenticando..." : "Entrar"}
            </Button>

            {needsBootstrap && fbReady && (
              <Button
                type="button"
                variant="outlined"
                color="secondary"
                disabled={isSubmitting}
                startIcon={<RocketLaunchIcon />}
                onClick={handleBootstrap}
                sx={{ width: "100%", py: 1.2 }}
              >
                Inicializar Super Admin + Catálogo
              </Button>
            )}
          </Box>
        </form>

        <Divider sx={{ my: 3 }} />

        <Box textAlign="center">
          <Typography variant="body2" color="text.secondary" mb={1}>
            ¿Quieres consultar el estado de tus prendas?
          </Typography>
          <Button
            variant="outlined"
            fullWidth
            onClick={() => navigate("/client-portal")}
            sx={{ py: 1, borderRadius: 2 }}
          >
            Ir al Portal de Clientes
          </Button>
        </Box>
      </Paper>
      <Typography variant="caption" color="text.disabled" sx={{ mt: 2, display: "block", textAlign: "center" }}>
        {BRAND.footer} · © {BRAND.year}
      </Typography>
    </Box>
  );
};

export default Login;
