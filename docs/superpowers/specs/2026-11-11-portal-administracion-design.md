# Portal de administración — diseño

Fecha: 2026-11-11 · Estado: borrador para aprobación

Abarca dos repos:

- **Backend** (este repo, `bot-automation-boilerplate`): usuarios, login, roles, aislamiento
  por empresa y los endpoints del portal.
- **Frontend** (repo nuevo, `~/Documents/projects/bot-automation-boilerplate-frontend`): la SPA
  del portal.

Bocetos aprobados: `portal-v1.html` (sesión de brainstorming del 2026-11-11; copia en
`docs/superpowers/specs/assets/portal-v1.html`). Referencia visual del usuario:
`~/Documents/projects/designs/bot-automation-boilerplate/*.png`.

Las decisiones marcadas **(decisión de Claude)** las tomó el diseñador, no el usuario; se pueden
revisar al aprobar.

---

## 1. Intención

El bot hoy se configura tocando la base o la admin API con una key única. Para vender el
boilerplate a empresas ("quiero un chatbot…") hace falta un portal donde:

- **el administrador de la plataforma** (el usuario, dueño del producto) da de alta empresas,
  crea sus usuarios y configura el bot de cada una;
- **cada empresa** conecta sus canales cargando credenciales ("pongo las credenciales y sale")
  y ve qué está haciendo el bot: métricas y conversaciones.

**Éxito:** dar de alta una empresa nueva, crearle un usuario dueño, que ese usuario conecte
WhatsApp desde el portal y vea sus conversaciones y métricas, sin que nadie toque la base ni
use curl.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos (v1)**

- Login con email y contraseña; tres roles: Administrador, Dueño, Agente.
- Administrador: CRUD de empresas, de usuarios y de la configuración del bot de cada empresa.
- Dueño: conectar/editar canales WhatsApp e Instagram con credenciales.
- Dueño y Agente: dashboard de métricas y conversaciones de su empresa (solo lectura).

**No-objetivos (v1)** — quedan para etapas siguientes:

- Responder a clientes desde el portal (la derivación a humano sigue por la admin API / n8n).
- Embedded Signup de Meta ("Conectar con Facebook").
- Canal Facebook Messenger (aparece como "Próximamente").
- Auto-registro de empresas.
- Cobro automático (tarjeta / pasarela de pago, renovación y suspensión por pago fallido):
  proyecto aparte, después del portal. En v1 las suscripciones son manuales (ver 4.7).
- Límites por plan (canales, mensajes): el plan es solo una etiqueta comercial en v1.
- Emails (invitaciones, recuperar contraseña): el administrador entrega la contraseña temporal
  y la resetea a pedido.
- Un usuario en varias empresas (un usuario pertenece a una sola empresa o es administrador).
- Idiomas: la interfaz es solo en español.

**Anti-objetivos** — si pasa algo de esto, el portal fracasó aunque funcione:

- Un usuario de una empresa ve o modifica datos de otra (por UI, API o manipulando ids/URLs).
- Un secreto (token, app secret) se puede leer completo después de cargado, por UI, API o logs.
- Un cliente rompe el comportamiento de su bot: el prompt, las tools y los webhooks son solo del
  administrador.
- El portal enlentece o tumba el procesamiento de mensajes del bot.

## 3. Roles y permisos

| Permiso | Administrador | Dueño | Agente |
|---|---|---|---|
| Ver empresas | todas | la suya | la suya |
| Crear / editar / desactivar empresas | ✔ | — | — |
| Crear / editar / desactivar usuarios, resetear contraseña | ✔ (cualquier empresa) | — | — |
| Ver dashboard y conversaciones | todas las empresas | la suya | la suya |
| Conectar / editar canales | ✔ | ✔ (la suya) | — |
| Prompt, tools, webhook de derivación | ✔ | — | — |

- El Administrador es un usuario con rol `PLATFORM_ADMIN` y sin empresa. En las pantallas por
  empresa elige la empresa con el selector del sidebar.
- Dueño (`TENANT_OWNER`) y Agente (`TENANT_AGENT`) tienen exactamente una empresa.
- Usuario desactivado o empresa desactivada → no puede iniciar sesión y su sesión vigente deja
  de valer en el siguiente request.
- **Desactivar una empresa apaga todo (decidido por el usuario):** sus usuarios pierden acceso
  y su bot deja de responder (comportamiento actual de `isActive`). El portal pide una
  confirmación fuerte: explica que el bot dejará de contestar a los clientes de la empresa y
  exige escribir el nombre de la empresa para confirmar. Reactivarla devuelve ambas cosas.
- El primer Administrador se crea con un comando (`pnpm admin:create`) que lee email y
  contraseña de variables de entorno o argumentos **(decisión de Claude)**.

## 4. Backend

Respeta `.claude/knowledge/arquitectura.md` (capas, puertos con tokens, casos de uso cableados
en `core.module.ts`, Definition of Done con `check.sh ci`).

### 4.1 Modelo de datos (Prisma)

- **`User`** (nuevo): `id`, `email` (único, normalizado a minúsculas), `name`, `passwordHash`,
  `role` (`PLATFORM_ADMIN | TENANT_OWNER | TENANT_AGENT`), `tenantId` (nullable; obligatorio
  salvo para `PLATFORM_ADMIN`, validado en dominio), `isActive`, `mustChangePassword`,
  `lastLoginAt`, timestamps.
- **`ConversationHandoff`** (nuevo): `id`, `tenantId`, `conversationId`, `createdAt`. Lo
  escribe `HandOffToHumanUseCase` (único camino a `WAITING_HUMAN`; hoy solo lo dispara la tool
  `escalate_to_human`) para poder contar derivaciones en el tiempo; el estado actual de la
  conversación no alcanza. Sin campo de origen en v1: no se agrega ninguna acción de "tomar
  conversación" **(decisión de Claude)**. Migración de datos: se completa con las ejecuciones
  exitosas de `escalate_to_human` de `ai_tool_execution_logs`, para que la métrica tenga
  historia **(decisión de Claude)**.
- **`TenantWorkflowTool.countsAsLead`** (nuevo, boolean, default `false`): marca las tools cuyas
  ejecuciones exitosas cuentan como lead. Migración: `true` para las tools llamadas
  `registrar_lead` **(decisión de Claude)**.
- **`AiToolExecutionLog.countedAsLead`** (nuevo, boolean, default `false`): se fija al
  registrar la ejecución, copiando `countsAsLead` de la tool en ese momento. Así renombrar,
  desmarcar o borrar una tool no cambia los leads pasados. Migración: `true` para las
  ejecuciones exitosas de `registrar_lead` **(decisión de Claude)**.
- **Prompt por empresa** **(decisión de Claude)**: `aiSystemPrompt` pasa de
  `TenantChannelConfig` a `Tenant`, porque el negocio es uno aunque tenga varios canales y así
  un canal nuevo que conecta el Dueño no arranca con el prompt vacío. Migración: copiar el
  prompt del canal WhatsApp (o del primero que exista) a la empresa. `TenantChannelContext`
  sigue exponiendo `aiSystemPrompt` (ahora leído de la empresa), así los adapters no cambian.
- **Secretos cifrados** (ver 4.3): `TenantChannelConfig.credentials`,
  `Tenant.handoffWebhookSecret` y `TenantWorkflowTool.webhookSecret`.

### 4.2 Autenticación y sesión

- Contraseñas con argon2id.
- Login `POST /portal/auth/login` → cookie `httpOnly`, `Secure` (en producción),
  `SameSite=Strict`, con un JWT firmado (`PORTAL_JWT_SECRET`) que lleva `userId`, rol,
  `tenantId` y la versión de sesión del usuario. Expira a las 8 h; sin refresh token en v1:
  al vencer, vuelve a loguearse **(decisión de Claude)**.
- Cada request recarga el usuario (o lo cachea pocos segundos) para cortar acceso de usuarios o
  empresas desactivados y de contraseñas reseteadas (`sessionVersion` incrementado).
- `POST /portal/auth/logout`, `GET /portal/auth/me`, `POST /portal/auth/change-password`.
  Con `mustChangePassword` el único endpoint permitido además de `me`/`logout` es
  `change-password`.
- Rate limit en login (por IP y por email) para frenar fuerza bruta.
- **Mismo origen, sin CORS** **(decisión de Claude)**: en producción Caddy sirve la SPA y hace
  reverse proxy de `/portal/*` a la API en el mismo host (p. ej. `app.dominio.com`); en
  desarrollo, el dev server de Vite hace el mismo proxy. El cliente HTTP usa rutas relativas
  (`/portal/...`), la cookie no lleva `Domain` y el backend no habilita CORS con credenciales.
  Los webhooks de Meta siguen en el host público de la API (`PUBLIC_API_BASE_URL`).
- Protección CSRF: `SameSite=Strict` + mismo origen.
- La admin API actual (`/admin/...` con `ADMIN_API_KEY`) **se mantiene** sin cambios: la usan
  n8n y scripts. Es un camino de máquina a máquina, distinto del portal.

### 4.3 Credenciales y secretos

- Cifrado AES-256-GCM a nivel de aplicación con `CREDENTIALS_ENCRYPTION_KEY` (env). Los
  adapters de persistencia cifran al guardar y descifran al leer; dominio y adapters de canal
  siguen viendo los valores en claro. Migración de datos que cifra las filas existentes.
- Aplica a **todos** los secretos que el portal toca: credenciales de canal, secreto del
  webhook de derivación y secreto del webhook de cada tool **(decisión de Claude)**. Las mismas
  reglas de enmascarado y de "campo vacío = no cambiar" valen para los tres.
- Campos por canal (los que usan los adapters hoy):
  - WhatsApp: `phoneNumberId`, `accessToken`, `appSecret`, `verifyToken`.
  - Instagram: `accessToken`, `appSecret`, `verifyToken` (+ el id de cuenta si el adapter lo
    necesita al implementar).
- `verifyToken` lo genera el sistema al crear el canal; el portal lo muestra para copiar en Meta.
- Las respuestas de la API nunca devuelven secretos: solo `••••` + últimos 4 caracteres.
  `phoneNumberId` y los ids de cuenta no son secretos y se muestran completos.
- Al editar, un campo secreto vacío significa "no cambiar".
- La URL de callback que muestra el portal se arma con `PUBLIC_API_BASE_URL` (env) +
  `/webhooks/<canal>/<tenantId>`.
- "Probar conexión": una llamada de lectura a la Graph API con las credenciales guardadas
  (p. ej. `GET /<phoneNumberId>`) que devuelve ok / error legible. No envía mensajes.

### 4.4 Autorización y aislamiento

- Todos los endpoints por empresa viven bajo `/portal/tenants/:tenantId/...`.
- Un guard único resuelve el usuario de la cookie y valida: rol permitido para el endpoint y,
  si no es Administrador, `user.tenantId === :tenantId`. Si no coincide → **404** (no revelar
  que la empresa existe).
- Defensa en profundidad: los casos de uso y repositorios siguen recibiendo `tenantId` y
  filtran siempre por él (patrón actual del repo). Nunca se busca una conversación, usuario o
  canal solo por su id.
- Tests obligatorios de aislamiento: para cada endpoint por empresa, un usuario de la empresa A
  pidiendo recursos de B recibe 404, y un Agente pidiendo endpoints de Dueño recibe 403.

### 4.5 Endpoints del portal (v1)

Auth: `login`, `logout`, `me`, `change-password` (ver 4.2).

Administrador:

- `GET/POST /portal/tenants`, `GET/PATCH /portal/tenants/:id` (nombre, activa, webhook de
  derivación y su secreto, prompt).
- `GET/POST /portal/users`, `PATCH /portal/users/:id` (nombre, rol, empresa, activo),
  `POST /portal/users/:id/reset-password` → devuelve una contraseña temporal una única vez.
  Crear usuario también devuelve la contraseña temporal una única vez.
- `GET/POST /portal/tenants/:tenantId/tools`, `PATCH/DELETE .../tools/:toolId`
  (`TenantWorkflowTool`, incluido `countsAsLead`).

Dueño, Agente y Administrador:

- `GET /portal/tenants/:tenantId` con una vista reducida para Dueño y Agente (nombre, estado,
  canales conectados), que el sidebar necesita **(decisión de Claude)**. Prompt, tools y
  webhooks solo en la vista de Administrador.

Dueño y Administrador:

- `GET /portal/tenants/:tenantId/channels`, `PUT .../channels/:channel` (crear o actualizar),
  `POST .../channels/:channel/test`, `PATCH .../channels/:channel` (activar/desactivar).

Dueño, Agente y Administrador:

- `GET /portal/tenants/:tenantId/metrics?from&to` (ver 4.6).
- `GET /portal/tenants/:tenantId/conversations?search&status&channel&onlyLeads&cursor` —
  paginado por cursor, orden `lastMessageAt desc`; búsqueda por nombre o teléfono del contacto.
- `GET /portal/tenants/:tenantId/conversations/:id` — mensajes en orden + ejecuciones de tools
  y derivaciones intercaladas por fecha.

Errores con la forma estándar de NestJS; validación de entrada con DTOs. Se documenta con
OpenAPI (`@nestjs/swagger`) para que el frontend tenga el contrato a la vista.

### 4.6 Métricas

Calculadas al vuelo con agregaciones SQL sobre las tablas existentes, filtradas por empresa y
período (presets 7 / 30 / 90 días; default 30). Sin tablas precalculadas en v1. Comparación
contra el período anterior de igual duración para el porcentaje de variación.

| Métrica | Definición |
|---|---|
| Conversaciones | conversaciones con ≥1 mensaje entrante en el período |
| Mensajes recibidos | mensajes `INBOUND` del período |
| Leads registrados | ejecuciones exitosas con `countedAsLead` en el período |
| Derivadas a humano | filas de `ConversationHandoff` en el período |
| Mensajes por día | por día: entrantes vs. respuestas del bot `OUTBOUND` `SENT` |
| Cómo terminan | de las conversaciones del período: con derivación → "Derivadas"; si no, con lead → "Lead"; si no → "Resueltas por el bot" |
| Por canal | conversaciones, leads y mediana del tiempo de respuesta (respuesta `createdAt` − entrante `createdAt`, unidas por `inReplyToExternalMessageId`) |

Zona horaria para agrupar por día: la del navegador, enviada como parámetro `tz`
**(decisión de Claude)**.

Las consultas pesadas no deben competir con el worker: si una consulta supera ~1 s con datos
reales, se agregan índices o una tabla diaria (fuera de v1).

### 4.7 Suscripciones manuales (decidido con el usuario)

El cobro es por fuera (transferencia, link de pago); el portal lleva el registro y apaga a
quien no pagó.

**Modelo**

- **`Plan`**: `id`, `name`, `monthlyPrice` (decimal + moneda, solo informativo), `description`,
  `isActive`, timestamps. Los crea el Administrador.
- **`TenantSubscription`** (una por empresa): `tenantId` (único), `planId`, `startsAt`,
  `expiresAt`, `notes`, timestamps.
- **`SubscriptionPayment`** (historial): `id`, `tenantId`, `amount`, `currency`, `paidAt`,
  `periodFrom`, `periodTo`, `note`, `recordedByUserId`, `createdAt`.
- Registrar un pago crea la fila de historial y mueve `expiresAt` a `periodTo` (el formulario
  propone por defecto `periodFrom` = vencimiento actual, o hoy si ya venció, y `periodTo` = un
  mes después) **(decisión de Claude)**.
- Una empresa sin suscripción no vence nunca (empresas internas o de prueba como
  `tenant_test_1`) **(decisión de Claude)**.

**Estados derivados** (se calculan, no se guardan):

| Estado | Condición |
|---|---|
| Al día | hoy < `expiresAt` − 7 días |
| Por vencer | faltan 7 días o menos para `expiresAt` |
| En gracia | `expiresAt` ≤ hoy < `expiresAt` + 10 días |
| Vencida | pasaron los 10 días de gracia → se desactiva la empresa |

- **Plazo de gracia: 10 días (decidido por el usuario)**, configurable por variable de entorno
  `SUBSCRIPTION_GRACE_DAYS` (default 10). Aviso previo: 7 días **(decisión de Claude)**.
- **Desactivación automática:** un job diario (BullMQ repeatable job, ya hay Redis) desactiva
  las empresas cuya suscripción superó la gracia, con el mismo efecto que desactivarla a mano
  (sin portal y sin bot). Registra en el log qué empresa apagó y por qué. Es idempotente.
- Registrar un pago **no** reactiva sola una empresa desactivada: el Administrador la reactiva
  a mano, con lo que nunca se prende un bot sin que él lo decida **(decisión de Claude)**.

**Avisos**

- Administrador: en Empresas, columna de vencimiento con el estado y filtros "Por vencer",
  "En gracia" y "Vencidas".
- Dueño: banner en el portal desde "Por vencer" ("Tu suscripción vence el …") y en rojo durante
  la gracia ("Tu servicio se suspenderá el …"). El Agente no lo ve.

**Endpoints**

- Administrador: `GET/POST /portal/plans`, `PATCH /portal/plans/:id`;
  `PUT /portal/tenants/:tenantId/subscription` (plan, fechas, notas);
  `GET/POST /portal/tenants/:tenantId/subscription/payments`.
- Dueño: el estado y la fecha de vencimiento vienen en `GET /portal/tenants/:tenantId`.

## 5. Frontend

### 5.1 Repo y reglas

- Ruta: `~/Documents/projects/bot-automation-boilerplate-frontend`. El desarrollador hace el
  `git init` y los commits (política de seguridad del repo).
- Copia adaptada del harness de este repo: `.claude/CLAUDE.md` (mismas políticas de seguridad,
  flujo, comunicación), `.claude/knowledge/arquitectura.md` propio del frontend,
  `.claude/hooks/guard_bash.mjs`, hook de typecheck + ESLint + Prettier al editar,
  `.claude/scripts/check.sh` (`types | lint | test | ci`) y skills equivalentes (`implement`,
  `review_changes`, `ci`, `handoff`, `analyze`). Handoff en `~/.claude/handoff/<repo-frontend>/`.

### 5.2 Stack (decidido con el usuario)

React + Vite + TypeScript strict, pnpm, TanStack Router (rutas tipadas, guards por rol),
TanStack Query, Tailwind + shadcn/ui, Recharts, react-hook-form + Zod, Vitest + Testing Library,
ESLint + Prettier.

### 5.3 Arquitectura

```
src/
  domain/          entidades, roles y reglas de permiso (puro TS, sin React)
  application/     casos de uso y puertos (p. ej. ConversationsPort)
  infrastructure/  cliente HTTP de la API (fetch con credentials), DTOs con Zod
  ui/              rutas, páginas, componentes, hooks de React Query
```

- Dependencias solo hacia adentro (`ui → application → domain`; `infrastructure` implementa
  puertos de `application`), controladas con reglas de ESLint como en el backend.
- Las respuestas de la API se validan con Zod en `infrastructure`; el resto de la app usa
  tipos de dominio.
- Permisos de UI derivados de una sola función de dominio (`can(user, action)`); la UI oculta
  lo que el rol no puede hacer, pero la seguridad real está en el backend.

### 5.4 Pantallas (según `portal-v1.html`)

- **Login** y **Cambiar contraseña** (forzado en el primer ingreso).
- **Layout:** sidebar con logo, selector de empresa (solo Administrador; Dueño/Agente ven su
  empresa fija), menú según rol, usuario y logout.
- **Dashboard:** 4 KPIs con variación, barras de mensajes por día, dona de "cómo terminan",
  tabla por canal, selector de período.
- **Conversaciones:** lista con búsqueda y filtros (estado, canal, leads) + detalle tipo chat,
  con eventos del bot (tool ejecutada, lead, derivación) como marcas en la línea de tiempo.
  Aviso de solo lectura.
- **Canales:** tarjeta por canal (WhatsApp, Instagram, Facebook "Próximamente") con estado,
  formulario de credenciales enmascaradas, Guardar, Probar conexión, y bloque "Configurar el
  webhook en Meta" con URL de callback y token de verificación copiables.
- **Empresas** (Administrador): tabla con canales, usuarios, conversaciones 30 d, estado;
  crear/editar.
- **Suscripción de una empresa** (Administrador, dentro del detalle de la empresa): plan,
  vencimiento con su estado, botón "Registrar pago" e historial de pagos.
- **Planes** (Administrador): tabla y formulario de planes.
- **Banner de vencimiento** (Dueño): arriba de todas las pantallas cuando corresponde.
- **Usuarios** (Administrador): tabla + formulario (nombre, email, empresa, rol); al crear o
  resetear muestra la contraseña temporal una vez, con botón copiar.
- **Configuración del bot** (Administrador): prompt de la empresa, tools (CRUD con
  `countsAsLead`), webhook de derivación.

### 5.5 Estilo visual

Tomado de las referencias del usuario: tema oscuro azul marino, acentos violeta/magenta en
degradé con cian, tarjetas con borde sutil, tablas densas, sidebar fijo. Marca propia (nombre
provisorio "Bot Portal"); no se copia la marca de la plantilla de referencia. Desktop primero,
usable en tablet; en móvil el sidebar se colapsa.

## 6. Restricciones

- Política de seguridad de los repos: la IA no ejecuta operaciones de git, migraciones
  destructivas ni cambios de infraestructura; entrega los comandos.
- Migraciones nuevas son aditivas salvo el movimiento del prompt; la migración de datos de
  credenciales y prompt se prueba antes en una copia de la base.
- Variables de entorno nuevas en el backend: `PORTAL_JWT_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`,
  `PUBLIC_API_BASE_URL`, `SUBSCRIPTION_GRACE_DAYS`. Documentadas en el README y en `.env.example`.
- Despliegue (Fase 6): Caddy sirve la SPA como estáticos y hace proxy de `/portal/*` a la API
  en el mismo host (ver 4.2).

## 7. Orden sugerido

1. Backend: `User`, hashing, login/sesión, guard de rol + empresa, `pnpm admin:create`.
2. Backend: lectura para el portal (conversaciones, detalle, métricas + `ConversationHandoff`
   + `countsAsLead`).
3. Backend: canales con cifrado, prompt a empresa, probar conexión.
4. Backend: CRUD de administrador (empresas, usuarios, tools).
5. Backend: planes, suscripciones, pagos y job diario de vencimiento.
6. Frontend: scaffold + harness + login + layout por rol.
7. Frontend: Dashboard, Conversaciones, Canales, pantallas de Administrador y suscripciones.

Cada paso deja el backend verde (`check.sh ci`) y probado contra el stack local.

## 8. Lo que queda al implementador

- Librerías concretas de JWT, rate limit y argon2; forma exacta de los DTOs.
- Estructura interna de módulos NestJS del portal, respetando las capas.
- Componentes exactos de shadcn/ui y detalles de layout dentro del estilo descrito.
- Índices adicionales que pidan las consultas de métricas.
