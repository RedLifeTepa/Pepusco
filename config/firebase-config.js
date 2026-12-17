/* Pepusco · Mezcla Inmobiliaria v1.0.0
 * CONFIGURACIÓN DE FIREBASE — CONECTADA
 *
 * Proyecto: pepusco-1c0d5 (configuración web pasada por Bryan el 4 dic 2026).
 * La app usa el SDK compat (v10.12.2) cargado por CDN en index.html y
 * confi.html, así que la configuración va en este objeto global y el
 * resto del código la lee desde window.PEPUSCO_FIREBASE_CONFIG.
 *
 * PENDIENTE en la consola de Firebase de este proyecto:
 * - Publicar las reglas de firebase/firestore.rules (Firestore > Reglas).
 * - Crear el usuario de Firebase Authentication para entrar al panel
 *   (confi.html) y darle su perfil users/{uid} con rol autorizado.
 * Mientras eso no esté, el panel pedirá login real y el modo
 * demostración ya no está activo.
 */
window.PEPUSCO_FIREBASE_CONFIG = {
  apiKey: "AIzaSyBf4Yhz2Q17CNPeILJ6jOTC-Aa-y-lCfAY",
  authDomain: "pepusco-1c0d5.firebaseapp.com",
  projectId: "pepusco-1c0d5",
  storageBucket: "pepusco-1c0d5.firebasestorage.app",
  messagingSenderId: "372779372410",
  appId: "1:372779372410:web:2976470c02a18add24d0c3",
};

/* Configuración real pegada: Firebase activo. */
window.PEPUSCO_FIREBASE_READY = true;
