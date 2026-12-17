# Firebase — Pepusco · Mezcla v1.0.0

Reglas e índices adaptados de RPM Inmobiliario V12.2.8 al dominio Pepusco.

## Colecciones

| Colección | Lectura pública | Escritura |
|---|---|---|
| `publicProyectos` | sí (catálogo) | equipo con rol escritor |
| `publicDiagnosticos` | no | cualquier visitante (validado: folio PEP-, teléfono 10 dígitos, consentimiento, estado `nuevo`) |
| `publicContacts` | no | cualquier visitante (validado, origen `contacto`) |
| `proyectos` | no (equipo) | equipo con rol escritor |
| `cotizaciones` | no (equipo) | cualquier visitante (validado) o equipo |
| `crmContacts` / `crmActivities` | equipo con acceso al equipo | equipo con propiedad válida |
| `publicSettings` (`communication`, `branding`, `services`) | sí | admin |
| `users` | el propio perfil o admin | nunca desde el navegador (solo backend) |
| `counters`, `teamAudit` | no | nunca desde el navegador |

## Despliegue (Firebase ya conectado; falta publicar reglas y crear el usuario)

```bash
firebase use <proyecto-pepusco>
firebase deploy --only firestore:rules,firestore:indexes
```

Antes: crear en Authentication el método Email/Password, y en Firestore
un documento `users/{uid}` por cada miembro del equipo con
`{ name, email, role, active: true, status: 'activo', ancestorUids: [] }`.
Roles válidos: `superadmin`, `admin`, `administrador`, `direccion`,
`broker`, `consultor`, `asesor`, `vendedor`, `cobranza`, `consulta`.

## Notas

- Las reglas del portal validan el folio (`PEP-…`), el teléfono
  normalizado (7–15 dígitos) y que `consent` sea `true`. El navegador
  nunca otorga permisos por sí solo: cada lectura/escritura se valida aquí.
- Los folios COT- de cotizaciones se generan en el cliente; no son
  secuenciales ni atómicos (igual que los folios OPE/APA de Inmobiliaria
  V12.3.0). No usarlos como reserva exclusiva sin validar esa función.
