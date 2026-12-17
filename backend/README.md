# Servicio de usuarios y equipos · Pepusco Mezcla v1.0.0

Adaptado del servicio RPM 12.2.8 de Inmobiliaria. NO desplegado: es solo
el código listo para cuando Bryan decida el hosting.

Mantén el servicio detrás del mismo dominio HTTPS que `confi.html`. El
portal público no enlaza al panel. Este backend no se ejecuta en GitHub
Pages ni en un hosting estático sin un servidor adicional.

1. Configura el proyecto Firebase nuevo de Pepusco con Authentication por
   correo/contraseña y Firestore. Usa ese mismo proyecto para el SDK web y
   el servidor. Define `GCLOUD_PROJECT`, y usa identidad de aplicación del
   servidor (ADC) autorizada en ese proyecto. Nunca publiques una cuenta de
   servicio, claves o archivos de configuración del servidor en el sitio.
2. Fuera del directorio servido: `cd backend && npm ci && npm start`. El
   servidor escucha en localhost:8080 de forma predeterminada. Configura el
   proxy HTTPS para conservar la ruta completa y el encabezado Authorization
   de `/api/team/*`. Publica sólo los HTML, `src/`, `assets/` y la
   configuración SDK pública de `config/`.
3. Si el proyecto no tiene administración, el operador autorizado crea la
   cuenta en Authentication y registra su UID exacto en `users/{uid}` con
   `name`, `email`, `role: "superadmin"`, `active: true`,
   `status: "activo"` y `ancestorUids: []`. La cuenta inicial no se crea
   desde un navegador anónimo.
4. Desde **Usuarios y equipos**, crea un broker, después un consultor bajo
   el broker y un vendedor bajo ese consultor. Administración puede elegir
   un superior válido ya existente. Para un equipo nuevo, crearlos en ese
   orden. Comparte el enlace de activación por un medio privado; el sistema
   no envía correo ni expone la contraseña.
5. Los nombres de roles y las jerarquías para cuentas existentes no cambian
   por instalar esta versión. Las reasignaciones de un expediente ya abierto
   quedan reservadas a una migración revisada; no se hacen mediante cambios
   de campos aislados.
6. Usa `node plan-ownership.cjs PROJECT_ID --confirm-live-read` únicamente
   con autorización y en el entorno aprobado para inventariar datos
   legados. El script es de sólo lectura; no asigna responsables ni
   modifica datos.
