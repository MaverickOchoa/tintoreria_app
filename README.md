# Zentro Cleaner — SaaS de Tintorería & Lavandería (Vercel + Firebase)

Aplicación independiente para gestión operativa, POS con turnos de caja obligatorios, códigos de barras, planta/producción, reportes financieros y portal de clientes para tintorerías.

## Arquitectura (2 servicios: Vercel + Firebase)
- **Frontend & Hosting:** React 19 + Vite + Material UI (PWA) desplegado en **Vercel**.
- **Autenticación, Base de Datos y Archivos:** **Firebase Auth**, **Cloud Firestore** (con caché offline y transacciones atómicas para folios) y **Firebase Storage**.
- **0 servidores en Render / 0 backends en Python.**

## Puesta en marcha rápida

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/):
   - Activa **Authentication → Sign-in method → Correo electrónico/contraseña**.
   - Activa **Firestore Database** y publica las reglas de `firestore.rules`.
2. Copia `.env.example` a `.env` y pega las llaves `VITE_FIREBASE_*` de tu Web App de Firebase.
3. Ejecuta en local:
   ```bash
   npm install
   npm run dev
   ```
4. En la pantalla de Login, ingresa tu usuario/contraseña deseados y haz clic en **"Inicializar Super Admin + Catálogo"** para sembrar automáticamente tu cuenta maestra y el catálogo base de tintorería.
5. Para producción, conecta este repositorio en **Vercel** agregando las mismas variables `VITE_FIREBASE_*`.
