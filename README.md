# Pepusco · Mezcla Inmobiliaria v1.0.0

Mezcla aprobada por Bryan el 4 de diciembre de 2026: el esqueleto
funcional de **Inmobiliaria V12.4.0** (RPM Inmobiliario) con la marca y
el contenido de **PepusCo v0.2.1-SEO** (Soluciones Constructivas).

## Qué es cada parte

| Parte | Origen |
|---|---|
| Páginas públicas (Inicio, Servicios, Proyectos, Asesorías, Contacto, Diagnóstico), `styles.css`, `app.js`, logo y fotos reales | Pepusco v0.2.1-SEO (zip subido por Bryan) |
| Panel admin `confi.html`, cotizador con folio COT- y PDF, CRM con kanban, folios PEP-, reglas de Firestore, backend de equipos | Esqueleto de Inmobiliaria V12.4.0, adaptado a Pepusco |
| `config/firebase-config.js` | Configuración real del proyecto Firebase de Pepusco (conectada el 4 dic 2026) |

## Estructura

```
index.html, servicios.html, proyectos.html, asesorias.html,
contacto.html, diagnostico.html   # portal público Pepusco
styles.css, app.js                # diseño y lógica pública Pepusco
assets/                           # logo y fotos reales de Pepusco
confi.html                        # panel admin (no enlazado desde el portal)
src/js/pepusco-data.js            # capa de datos: solo Firestore + Auth (sin modo demostración)
src/js/proyectos.js               # galería pública desde Firestore
src/js/cotizador.js               # cotizador de superficies (folio COT-, PDF)
src/js/admin.js                   # lógica del panel (solo Firebase Auth)
src/css/admin.css, src/css/extra.css
config/firebase-config.js         # configuración real de Firebase (proyecto de Pepusco)
firebase/firestore.rules, firestore.indexes.json
backend/                          # API de equipos (Node + Firebase Admin, sin desplegar)
_fuente-inmobiliaria/             # copia de referencia del repo (solo lectura)
_fuente-pepusco/                  # copia de referencia del zip (solo lectura)
MAPEO.md                          # decisiones de mapeo Inmobiliaria → Pepusco
```

## Cómo probar (con Firebase real)

Desde esta carpeta:

```bash
python3 -m http.server --bind 127.0.0.1 8080
```

Abrir `http://127.0.0.1:8080/index.html` y `http://127.0.0.1:8080/confi.html`.
No usar `file://`.

- **Portal:** navega las 6 páginas, usa los filtros de proyectos, abre el
  cotizador flotante (calcula por m², guarda con folio COT- y genera PDF),
  envía un diagnóstico: el folio `PEP-AAAAMMDD-XXXXX` se muestra solo
  cuando la solicitud quedó guardada en Firestore.
- **Panel (`confi.html`):** entra solo con una cuenta real de Firebase
  Authentication (correo y contraseña) que tenga su documento
  `users/{uid}` con rol autorizado. Verás el dashboard, el kanban de
  diagnósticos, proyectos, servicios (precio por m²), cotizaciones y CRM.
  Si Firebase no está disponible, la puerta muestra el error y no deja
  entrar.
- **La galería pública empieza vacía:** los proyectos se publican desde
  el panel (`+ Nuevo proyecto`, marcado como publicado). Lo mismo con
  los servicios: si no hay documento `publicSettings/services`, el
  cotizador usa los precios de arranque (epóxico $450, microcemento
  $380, impermeabilización $220).

## Firebase conectado (falta la consola)

La configuración real ya está en `config/firebase-config.js` (proyecto
de Pepusco). Para que funcione de punta a punta falta en la consola de
Firebase:

1. Publicar las reglas e índices:
   `firebase deploy --only firestore:rules,firestore:indexes`
   (o Firestore &gt; Reglas en la consola, pegando
   `firebase/firestore.rules`).
2. Activar Authentication con Email/Password y crear el usuario del
   panel.
3. Crear su documento `users/{uid}` con
   `{ name, email, role, active: true, status: 'activo', ancestorUids: [] }`
   (ver `firebase/README.md`).
4. Definir los datos de contacto en el panel → Configuración
   (teléfono, correo, WhatsApp, domicilio).

Sin las reglas publicadas, Firestore rechaza las lecturas y escrituras
y las páginas muestran el error en pantalla.

## Provisional / pendiente

- **Firebase:** configuración real conectada. Falta en la consola:
  publicar reglas e índices y crear el usuario de Authentication con su
  perfil `users/{uid}` (ver sección anterior). Sin eso, la app muestra
  errores de conexión/permisos en pantalla.
- **Contenido inicial:** la galería y el kanban empiezan vacíos (no hay
  datos de prueba). Los 6 proyectos del sitio y los 3 servicios se
  crean desde el panel.
- **Fotos de proyectos y hero:** las del zip son referencias externas
  (Unsplash) según el README de Pepusco; reemplazar por material
  autorizado de Pepusco antes de producción. El logo, el casco y los
  chalecos sí son archivos reales del zip.
- **Datos de contacto:** teléfono, correo, WhatsApp y redes aún por
  definir (el README de Pepusco lo marca como pendiente). El panel tiene
  la sección Configuración para capturarlos.
- **Pagos (Mercado Pago), agenda de asesorías y EPM completo** (etapas,
  materiales, costos, avance): están en la arquitectura prevista de
  Pepusco (`ARQUITECTURA-CRM-EPM.md` en `_fuente-pepusco/`), no en esta
  mezcla v1.0.0.
- **Folios:** PEP- y COT- se generan en el cliente, no son secuenciales
  ni atómicos (igual que OPE/APA en Inmobiliaria V12.3.0).
- **Backend:** código listo, sin desplegar; requiere HTTPS + Firebase
  Admin (ver `backend/README.md`).
