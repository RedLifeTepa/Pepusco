/* Pepusco · Mezcla Inmobiliaria v1.0.0
 * Capa de datos PepuscoDB — SOLO Firebase (Firestore + Auth).
 *
 * Ya no hay modo demostración ni datos locales: todas las lecturas y
 * escrituras van a Firestore del proyecto configurado en
 * config/firebase-config.js (PEPUSCO_FIREBASE_READY = true).
 * Si el SDK de Firebase no carga o la configuración no está lista, la
 * capa queda en modo "error" y cada operación rechaza con un mensaje
 * claro; las páginas lo muestran en pantalla (nada de datos de prueba
 * silenciosos).
 *
 * Colecciones (ver firebase/firestore.rules): publicProyectos,
 * publicDiagnosticos, publicContacts, proyectos, cotizaciones,
 * crmContacts, crmActivities, publicSettings.
 */
(() => {
  'use strict';

  const cfg = window.PEPUSCO_FIREBASE_CONFIG || {};
  const hasRealConfig = window.PEPUSCO_FIREBASE_READY === true
    && typeof cfg.apiKey === 'string' && cfg.apiKey.length > 10
    && typeof cfg.projectId === 'string' && cfg.projectId.length > 0;

  const VALID_ROLES = ['superadmin', 'admin', 'administrador', 'direccion', 'broker', 'consultor', 'asesor', 'vendedor', 'cobranza', 'consulta'];

  /* ---------------- Inicialización Firebase ---------------- */
  let db = null;
  let auth = null;
  let mode = 'error';
  let initError = '';
  if (!hasRealConfig) {
    initError = 'Falta la configuración de Firebase (config/firebase-config.js).';
  } else if (!window.firebase || !window.firebase.firestore || !window.firebase.auth) {
    initError = 'No se pudo cargar el SDK de Firebase (gstatic). Revisa la conexión a internet.';
  } else {
    try {
      if (!window.firebase.apps || window.firebase.apps.length === 0) {
        window.firebase.initializeApp(cfg);
      }
      db = window.firebase.firestore();
      auth = window.firebase.auth();
      mode = 'firebase';
    } catch (e) {
      initError = 'Firebase no se pudo iniciar: ' + (e && e.message ? e.message : e);
      mode = 'error';
    }
  }

  function requireDb() {
    if (mode !== 'firebase' || !db) {
      throw new Error('Firebase no disponible. ' + (initError || 'Revisa la configuración.'));
    }
    return db;
  }

  function newId(prefix) {
    const random = window.crypto && window.crypto.getRandomValues
      ? window.crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
      : Math.floor(Math.random() * 1e9).toString(36);
    return prefix + '-' + Date.now().toString(36) + '-' + random;
  }

  function makeFolio(prefix) {
    const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const random = window.crypto && window.crypto.getRandomValues
      ? window.crypto.getRandomValues(new Uint32Array(1))[0] % 100000
      : Math.floor(Math.random() * 100000);
    return prefix + '-' + date + '-' + String(random).padStart(5, '0');
  }

  function toDate(v) {
    if (!v) return null;
    if (v.toDate) { try { return v.toDate(); } catch (e) { return null; } }
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(v) {
    const d = toDate(v);
    if (!d) return '—';
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function fsDocs(snap) {
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  function fsStamp() {
    return (window.firebase && window.firebase.firestore && window.firebase.firestore.FieldValue)
      ? window.firebase.firestore.FieldValue.serverTimestamp()
      : new Date().toISOString();
  }

  /* ---------------- Autenticación ---------------- */
  let currentProfile = null;

  async function loadProfile(fbUser) {
    const snap = await db.collection('users').doc(fbUser.uid).get();
    if (!snap.exists) {
      throw new Error('Tu cuenta no tiene perfil autorizado en el panel. Pide que te creen el documento users/' + fbUser.uid + ' con rol.');
    }
    const p = snap.data() || {};
    if (p.active !== true) throw new Error('Tu cuenta está inactiva. Contacta al administrador.');
    if (p.status && p.status !== 'activo') throw new Error('Tu cuenta está suspendida.');
    if (!VALID_ROLES.includes(p.role)) throw new Error('Tu cuenta no tiene un rol autorizado para el panel.');
    return {
      uid: fbUser.uid,
      email: fbUser.email,
      role: p.role,
      name: p.name || '',
      ancestorUids: Array.isArray(p.ancestorUids) ? p.ancestorUids : [],
    };
  }

  function mapAuthError(e) {
    const code = e && e.code ? e.code : '';
    if (code === 'auth/user-not-found' || code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-email') return 'Correo o contraseña incorrectos.';
    if (code === 'auth/too-many-requests') return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    if (code === 'auth/network-request-failed') return 'Sin conexión con Firebase. Revisa tu internet e inténtalo de nuevo.';
    if (code === 'auth/user-disabled') return 'Esta cuenta está deshabilitada.';
    return (e && e.message) ? e.message : 'No se pudo iniciar sesión.';
  }

  const PepuscoDB = {
    mode,
    isFirebase: mode === 'firebase',
    makeFolio,
    createPepFolio: () => makeFolio('PEP'),
    createCotFolio: () => makeFolio('COT'),
    toDate,
    fmtDate,

    status() {
      return {
        mode,
        projectId: mode === 'firebase' ? cfg.projectId : null,
        ready: mode === 'firebase',
        error: mode === 'firebase' ? null : initError,
      };
    },

    /* ---------- Servicios ---------- */
    async listServicios() {
      const d = requireDb();
      const snap = await d.collection('publicSettings').doc('services').get();
      const list = snap.exists && Array.isArray(snap.data().items) ? snap.data().items : [];
      return list.filter((s) => s.active !== false);
    },

    async saveServicio(service) {
      const d = requireDb();
      const snap = await d.collection('publicSettings').doc('services').get();
      const items = snap.exists && Array.isArray(snap.data().items) ? snap.data().items.slice() : [];
      const clean = {
        id: service.id || newId('srv'),
        name: String(service.name || '').trim(),
        pricePerM2: Number(service.pricePerM2 || 0),
        description: String(service.description || ''),
        active: service.active !== false,
      };
      const i = items.findIndex((x) => x.id === clean.id);
      if (i >= 0) items[i] = { ...items[i], ...clean };
      else items.push(clean);
      await d.collection('publicSettings').doc('services').set({ items }, { merge: true });
      return clean;
    },

    async deleteServicio(id) {
      const d = requireDb();
      const snap = await d.collection('publicSettings').doc('services').get();
      const items = snap.exists && Array.isArray(snap.data().items) ? snap.data().items : [];
      await d.collection('publicSettings').doc('services').set({ items: items.filter((x) => x.id !== id) }, { merge: true });
    },

    /* ---------- Proyectos ---------- */
    async listProyectos(publishedOnly = true) {
      const d = requireDb();
      let q = d.collection('publicProyectos').orderBy('order');
      if (publishedOnly) q = q.where('published', '==', true);
      const snap = await q.get();
      return fsDocs(snap).sort((a, b) => (a.order || 0) - (b.order || 0));
    },

    async saveProyecto(p) {
      const d = requireDb();
      const clean = {
        title: String(p.title || '').trim(),
        service: String(p.service || ''),
        category: String(p.category || 'epoxico'),
        space: String(p.space || ''),
        location: String(p.location || ''),
        area: Number(p.area || 0),
        description: String(p.description || ''),
        image: String(p.image || ''),
        published: p.published !== false,
        order: Number(p.order || 99),
      };
      let id = p.id;
      if (!id) {
        const ref = await d.collection('proyectos').add({ ...clean, createdAt: fsStamp() });
        id = ref.id;
      } else {
        await d.collection('proyectos').doc(id).set({ ...clean, updatedAt: fsStamp() }, { merge: true });
      }
      if (clean.published) {
        await d.collection('publicProyectos').doc(id).set({ ...clean, createdAt: fsStamp() }, { merge: true });
      } else {
        await d.collection('publicProyectos').doc(id).delete().catch(() => {});
      }
      return { id, ...clean };
    },

    async deleteProyecto(id) {
      const d = requireDb();
      await d.collection('proyectos').doc(id).delete().catch(() => {});
      await d.collection('publicProyectos').doc(id).delete().catch(() => {});
    },

    /* ---------- Diagnósticos y contactos (leads públicos) ---------- */
    async saveLead(form) {
      const d = requireDb();
      const isDiag = form.area !== undefined && form.area !== null && String(form.area) !== '';
      const base = {
        folio: form.folio || makeFolio('PEP'),
        name: String(form.name || '').trim(),
        phone: String(form.phone || '').replace(/\D/g, ''),
        normalizedPhone: String(form.phone || '').replace(/\D/g, ''),
        email: String(form.email || '').trim(),
        service: String(form.service || 'Asesoría general'),
        details: String(form.details || form.message || ''),
        consent: true,
        source: isDiag ? 'diagnostico' : 'contacto',
        status: 'nuevo',
        createdAt: fsStamp(),
      };
      if (isDiag) {
        base.space = String(form.space || '');
        base.area = Number(form.area || 0);
        base.location = String(form.location || '');
        base.timeline = String(form.timeline || 'Por definir');
      }
      const col = isDiag ? 'publicDiagnosticos' : 'publicContacts';
      const ref = await d.collection(col).add(base);
      return { id: ref.id, ...base };
    },

    async listDiagnosticos() {
      const d = requireDb();
      const [a, b] = await Promise.all([
        d.collection('publicDiagnosticos').orderBy('createdAt', 'desc').limit(200).get(),
        d.collection('publicContacts').orderBy('createdAt', 'desc').limit(200).get(),
      ]);
      return [...fsDocs(a), ...fsDocs(b)].sort((x, y) => {
        const dx = toDate(x.createdAt), dy = toDate(y.createdAt);
        return (dy ? dy.getTime() : 0) - (dx ? dx.getTime() : 0);
      });
    },

    async updateDiagnostico(id, patch) {
      const d = requireDb();
      const col = patch._collection || 'publicDiagnosticos';
      const clean = { ...patch };
      delete clean._collection;
      await d.collection(col).doc(id).update({ ...clean, updatedAt: fsStamp() });
    },

    /* ---------- Cotizaciones ---------- */
    async listCotizaciones() {
      const d = requireDb();
      const snap = await d.collection('cotizaciones').orderBy('createdAt', 'desc').limit(200).get();
      return fsDocs(snap);
    },

    async saveCotizacion(q) {
      const d = requireDb();
      const item = {
        folio: q.folio || makeFolio('COT'),
        client: String(q.client || ''),
        service: String(q.service || ''),
        area: Number(q.area || 0),
        pricePerM2: Number(q.pricePerM2 || 0),
        subtotal: Number(q.subtotal || 0),
        anticipoPct: Number(q.anticipoPct || 0),
        anticipo: Number(q.anticipo || 0),
        saldo: Number(q.saldo || 0),
        months: Number(q.months || 0),
        monthly: Number(q.monthly || 0),
        total: Number(q.total || 0),
        notes: String(q.notes || ''),
        createdAt: fsStamp(),
      };
      const ref = await d.collection('cotizaciones').add(item);
      return { id: ref.id, ...item };
    },

    /* ---------- CRM ---------- */
    async listCrmContacts() {
      const d = requireDb();
      const snap = await d.collection('crmContacts').orderBy('createdAt', 'desc').limit(200).get();
      return fsDocs(snap);
    },

    async saveCrmContact(c) {
      const d = requireDb();
      if (!currentProfile) throw new Error('Inicia sesión para guardar contactos del CRM.');
      const clean = {
        name: String(c.name || '').trim(),
        phone: String(c.phone || ''),
        email: String(c.email || '').trim(),
        service: String(c.service || ''),
        stage: String(c.stage || 'prospecto'),
        notes: String(c.notes || ''),
        originFolio: String(c.originFolio || ''),
      };
      if (c.id) {
        await d.collection('crmContacts').doc(c.id).set({ ...clean, updatedAt: fsStamp() }, { merge: true });
        return { id: c.id, ...clean };
      }
      const ownerUid = currentProfile.uid;
      const teamPath = [...(currentProfile.ancestorUids || []), ownerUid];
      const ref = await d.collection('crmContacts').add({ ...clean, ownerUid, teamPath, createdAt: fsStamp() });
      return { id: ref.id, ...clean, ownerUid, teamPath };
    },

    async addActivity(contactId, activity) {
      const d = requireDb();
      const contactSnap = await d.collection('crmContacts').doc(contactId).get();
      if (!contactSnap.exists) throw new Error('Contacto no encontrado.');
      const cd = contactSnap.data() || {};
      await d.collection('crmActivities').add({
        contactId,
        ...activity,
        ownerUid: cd.ownerUid,
        teamPath: cd.teamPath,
        createdAt: fsStamp(),
      });
    },

    /* ---------- Configuración ---------- */
    async getSettings() {
      const d = requireDb();
      const snap = await d.collection('publicSettings').doc('communication').get();
      const base = { phone: '', email: '', whatsapp: '', address: 'Tepatitlán de Morelos, Jalisco', brandName: 'PepusCo', tagline: 'Soluciones Constructivas' };
      return snap.exists ? { ...base, ...snap.data() } : base;
    },

    async saveSettings(s) {
      const d = requireDb();
      await d.collection('publicSettings').doc('communication').set({ ...s }, { merge: true });
      return s;
    },

    /* ---------- Autenticación ---------- */
    async signIn(email, password) {
      if (mode !== 'firebase' || !auth) throw new Error('Firebase no disponible. ' + (initError || 'Revisa la configuración.'));
      let cred;
      try {
        cred = await auth.signInWithEmailAndPassword(email, password);
      } catch (e) {
        throw new Error(mapAuthError(e));
      }
      try {
        const profile = await loadProfile(cred.user);
        currentProfile = profile;
        return profile;
      } catch (e) {
        try { await auth.signOut(); } catch (_) { /* noop */ }
        currentProfile = null;
        throw e;
      }
    },

    onAuthStateChanged(cb) {
      if (mode !== 'firebase' || !auth) {
        cb(null, new Error('Firebase no disponible. ' + (initError || 'Revisa la configuración.')));
        return () => {};
      }
      return auth.onAuthStateChanged(async (fbUser) => {
        if (!fbUser) { currentProfile = null; cb(null); return; }
        try {
          const profile = await loadProfile(fbUser);
          currentProfile = profile;
          cb(profile);
        } catch (e) {
          try { await auth.signOut(); } catch (_) { /* noop */ }
          currentProfile = null;
          cb(null, e);
        }
      });
    },

    currentUser() {
      return currentProfile;
    },

    async signOut() {
      currentProfile = null;
      if (mode === 'firebase' && auth) { try { await auth.signOut(); } catch (e) { /* noop */ } }
    },
  };

  window.PepuscoDB = PepuscoDB;
})();
