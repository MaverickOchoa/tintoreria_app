import React, { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Paper, Typography, TextField, Button, Grid,
  Divider, Alert, CircularProgress, Snackbar, Stack,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SaveIcon from "@mui/icons-material/Save";
import BusinessIcon from "@mui/icons-material/Business";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { isValidPhone, isValidEmail } from "../utils";
import { CustomThemeContext } from "./Theme";
import { resolveBrandColor } from "../brand";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

const emptyForm = {
  name: "", phone: "", email: "",
  rfc: "", curp: "", sime: "",
  street: "", ext_num: "", int_num: "",
  colonia: "", zip_code: "", alcaldia: "", city: "",
  regimen_fiscal: "",
  country: "México",
  portal_primary_color: "#0F172A",
  portal_slogan: "",
  portal_logo_url: "",
};

export default function BusinessInfo() {
  const navigate = useNavigate();
  const token = localStorage.getItem("access_token");
  const claims = JSON.parse(localStorage.getItem("user_claims") || "{}");
  const businessId = claims.business_id;

  const [form, setForm] = useState(emptyForm);
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const { setThemeConfig } = useContext(CustomThemeContext);

  useEffect(() => {
    if (!businessId) return;
    fetch(`${API}/businesses/${businessId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(d => {
        setForm({
          name: d.name || "",
          phone: d.phone || "",
          email: d.email || "",
          rfc: d.rfc || "",
          curp: d.curp || "",
          sime: d.sime || "",
          street: d.street || "",
          ext_num: d.ext_num || "",
          int_num: d.int_num || "",
          colonia: d.colonia || "",
          zip_code: d.zip_code || "",
          alcaldia: d.alcaldia || "",
          city: d.city || "",
          regimen_fiscal: d.regimen_fiscal || "",
          country: d.country || "México",
          portal_primary_color: resolveBrandColor(d.portal_primary_color),
          portal_slogan: d.portal_slogan || "",
          portal_logo_url: d.portal_logo_url || "",
        });
        setLogoPreview(d.portal_logo_url || "");
      })
      .catch(() => setError("Error al cargar información del negocio"))
      .finally(() => setLoading(false));
  }, [businessId]);

  const handleChange = (field) => (e) => {
    setForm(p => ({ ...p, [field]: e.target.value }));
  };

  const handleCapitalize = (field) => (e) => {
    const val = e.target.value.replace(/\b\w/g, c => c.toUpperCase());
    setForm(p => ({ ...p, [field]: val }));
  };

  const handleUpper = (field) => (e) => {
    setForm(p => ({ ...p, [field]: e.target.value.toUpperCase() }));
  };

  const handleSave = async () => {
    if (form.phone && !isValidPhone(form.phone)) {
      setError("El teléfono debe tener exactamente 10 dígitos.");
      return;
    }
    if (form.email && !isValidEmail(form.email)) {
      setError("El formato del correo electrónico no es válido.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let nextLogoUrl = form.portal_logo_url;
      if (logoFile) {
        const fd = new FormData();
        fd.append("file", logoFile);
        const logoRes = await fetch(`${API}/businesses/${businessId}/logo`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        });
        const logoData = await logoRes.json().catch(() => ({}));
        if (!logoRes.ok) {
          throw new Error(logoData.message || "Error al subir el logotipo");
        }
        nextLogoUrl = logoData.portal_logo_url || logoData.logo_url || nextLogoUrl;
        setLogoFile(null);
      }

      const res = await fetch(`${API}/businesses/${businessId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          ...form,
          portal_logo_url: nextLogoUrl,
          address: `${form.street} ${form.ext_num}`.trim(),
        }),
      });
      if (res.status === 401 || res.status === 422) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user_claims");
        navigate("/login");
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setForm((p) => ({ ...p, portal_logo_url: nextLogoUrl }));
        setThemeConfig({
          primary: resolveBrandColor(form.portal_primary_color),
          bg: "#F8FAFC",
        });
        setSuccess(true);
      } else {
        setError(data.message || "Error al guardar");
      }
    } catch (e) {
      setError(e?.message || "Error de conexión");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", p: { xs: 2, md: 4 } }}>
      <Box sx={{ maxWidth: 860, mx: "auto" }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/business-admin-dashboard")} sx={{ mb: 2 }}>
          Regresar al Dashboard
        </Button>

        <Paper elevation={4} sx={{ p: { xs: 2, md: 4 }, borderRadius: 3 }}>
          <Box display="flex" alignItems="center" gap={1.5} mb={1}>
            <BusinessIcon color="primary" fontSize="large" />
            <Typography variant="h5" fontWeight={700}>Información del Negocio</Typography>
          </Box>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Esta información aparecerá en las notas y documentos fiscales.
          </Typography>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {/* IDENTIDAD VISUAL (LOGO Y COLOR DE MARCA) */}
          <Typography variant="subtitle1" fontWeight={700} mb={1}>
            Identidad Visual (Logotipo y Color de Marca)
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" mb={2}>
            Tu logotipo y color se mostrarán en el sistema operativo, notas impresas, correos a clientes y Portal de Clientes PWA.
          </Typography>
          <Grid container spacing={2.5} alignItems="center" mb={3}>
            <Grid item xs={12} sm={5}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Box
                  sx={{
                    width: 78,
                    height: 78,
                    borderRadius: 2,
                    border: "1px dashed",
                    borderColor: "divider",
                    bgcolor: "#F8FAFC",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    p: 0.75,
                    flexShrink: 0,
                  }}
                >
                  {logoPreview ? (
                    <Box
                      component="img"
                      src={logoPreview}
                      alt="Logo"
                      sx={{ width: "100%", height: "100%", objectFit: "contain" }}
                    />
                  ) : (
                    <Typography variant="caption" color="text.disabled" align="center">
                      Sin logo
                    </Typography>
                  )}
                </Box>
                <Stack spacing={0.75}>
                  <Button
                    variant="outlined"
                    size="small"
                    component="label"
                    startIcon={<UploadFileIcon />}
                  >
                    Subir logotipo
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setLogoFile(f);
                        setLogoPreview(URL.createObjectURL(f));
                      }}
                    />
                  </Button>
                  {logoPreview && (
                    <Button
                      size="small"
                      color="error"
                      onClick={() => {
                        setLogoFile(null);
                        setLogoPreview("");
                        setForm((p) => ({ ...p, portal_logo_url: "" }));
                      }}
                      sx={{ justifyContent: "flex-start", p: 0 }}
                    >
                      Quitar logo
                    </Button>
                  )}
                </Stack>
              </Stack>
            </Grid>

            <Grid item xs={12} sm={3}>
              <Typography variant="caption" color="text.secondary" display="block" mb={0.5}>
                Color de tu Marca
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box
                  component="input"
                  type="color"
                  value={form.portal_primary_color || "#0F172A"}
                  onChange={(e) => setForm((p) => ({ ...p, portal_primary_color: e.target.value }))}
                  sx={{
                    width: 44,
                    height: 38,
                    p: 0,
                    border: "1px solid #cbd5e1",
                    borderRadius: 1.5,
                    cursor: "pointer",
                    bgcolor: "transparent",
                  }}
                />
                <TextField
                  size="small"
                  value={form.portal_primary_color || "#0F172A"}
                  onChange={handleChange("portal_primary_color")}
                  sx={{ width: 110 }}
                />
              </Stack>
            </Grid>

            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                size="small"
                label="Eslogan / Frase comercial"
                placeholder="Ej. Cuidado experto para tus prendas"
                value={form.portal_slogan}
                onChange={handleChange("portal_slogan")}
              />
            </Grid>
          </Grid>

          <Divider sx={{ mb: 3 }} />

          {/* DATOS GENERALES */}
          <Typography variant="subtitle1" fontWeight={600} mb={1}>Datos Generales</Typography>
          <Grid container spacing={2} mb={3}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Nombre del Negocio" value={form.name}
                onChange={handleCapitalize("name")} required />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField fullWidth label="Teléfono" value={form.phone}
                onChange={handleChange("phone")} inputProps={{ maxLength: 10 }}
                helperText="10 dígitos" />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField fullWidth label="Correo Electrónico" value={form.email}
                onChange={handleChange("email")} type="email" />
            </Grid>
          </Grid>

          <Divider sx={{ mb: 3 }} />

          {/* DATOS FISCALES */}
          <Typography variant="subtitle1" fontWeight={600} mb={1}>Datos Fiscales</Typography>
          <Grid container spacing={2} mb={2}>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="RFC" value={form.rfc}
                onChange={handleUpper("rfc")} inputProps={{ maxLength: 13 }}
                helperText="Ej. XAXX010101000" />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="CURP" value={form.curp}
                onChange={handleUpper("curp")} inputProps={{ maxLength: 18 }}
                helperText="Ej. XEXX010101HNEXXXA4" />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="SIME" value={form.sime}
                onChange={handleChange("sime")} inputProps={{ maxLength: 50 }} />
            </Grid>
          </Grid>
          <Grid container spacing={2} mb={3}>
            <Grid item xs={12}>
              <TextField fullWidth label="Régimen Fiscal" value={form.regimen_fiscal}
                onChange={handleChange("regimen_fiscal")} inputProps={{ maxLength: 150 }} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth label="País" value={form.country}
                onChange={handleChange("country")} inputProps={{ maxLength: 60 }} />
            </Grid>
          </Grid>

          <Divider sx={{ mb: 3 }} />

          {/* DIRECCIÓN */}
          <Typography variant="subtitle1" fontWeight={600} mb={1}>Dirección del Negocio</Typography>
          <Grid container spacing={2} mb={2}>
            <Grid item xs={12}>
              <TextField fullWidth label="Calle" value={form.street}
                onChange={handleCapitalize("street")} />
            </Grid>
          </Grid>
          <Grid container spacing={2} mb={3}>
            <Grid item xs={6} sm={2}>
              <TextField fullWidth label="Núm. Exterior" value={form.ext_num}
                onChange={handleChange("ext_num")} />
            </Grid>
            <Grid item xs={6} sm={2}>
              <TextField fullWidth label="Núm. Interior" value={form.int_num}
                onChange={handleChange("int_num")} helperText="Opcional" />
            </Grid>
            <Grid item xs={12} sm={2}>
              <TextField fullWidth label="C.P." value={form.zip_code}
                onChange={handleChange("zip_code")} inputProps={{ maxLength: 5 }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Colonia" value={form.colonia}
                onChange={handleCapitalize("colonia")} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Alcaldía / Municipio" value={form.alcaldia}
                onChange={handleCapitalize("alcaldia")} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ciudad" value={form.city}
                onChange={handleCapitalize("city")} />
            </Grid>
          </Grid>

          <Box display="flex" justifyContent="flex-end" gap={2} mt={1}>
            <Button variant="outlined" onClick={() => navigate("/business-admin-dashboard")}>
              Cancelar
            </Button>
            <Button
              variant="contained" startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
              onClick={handleSave} disabled={saving || !form.name}
            >
              Guardar Información
            </Button>
          </Box>
        </Paper>
      </Box>

      <Snackbar open={success} autoHideDuration={3000} onClose={() => setSuccess(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" onClose={() => setSuccess(false)}>
          Información guardada correctamente
        </Alert>
      </Snackbar>
    </Box>
  );
}
