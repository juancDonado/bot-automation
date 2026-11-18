# Portal Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La SPA del portal de administración ("Bot Portal") que consume la API `/portal/*` del backend: login, dashboard, conversaciones, canales, empresas, suscripciones, planes, usuarios y configuración del bot, con menús y guards por rol.

**Architecture:** React + Vite en capas limpias (`domain → application → infrastructure`, `ui` arriba). `infrastructure` habla HTTP same-origin y valida cada respuesta con Zod; `application` define los puertos que la UI consume desde un contenedor de servicios (React context); `domain` es TS puro con roles, permisos (`can`) y reglas de fechas/suscripción. React Query cachea por `tenantId`.

**Tech Stack:** React 18.3, Vite 6, TypeScript 5 strict, pnpm 11, Node 24, TanStack Router 1 (rutas por código, tipadas), TanStack Query 5, Tailwind 3.4 + shadcn/ui, Recharts 2, react-hook-form 7 + Zod 3, Vitest 2 + Testing Library + MSW 2 + jsdom, ESLint 9 (flat) + Prettier.

**Spec:** `C:\Users\jcdon\Documents\projects\bot-automation-boilerplate\docs\superpowers\specs\2026-11-11-portal-administracion-design.md` (§3 roles, §4.7 suscripciones, §5 frontend). Contrato de API: sección **"Admin portal API"** del `README.md` del backend (misma carpeta). Boceto aprobado: `...\bot-automation-boilerplate\docs\superpowers\specs\assets\portal-v1.html`. Referencias visuales: `C:\Users\jcdon\Documents\projects\designs\bot-automation-boilerplate\*.png`.

## Global Constraints

- Repo: `~/Documents/projects/bot-automation-boilerplate-frontend`. La IA nunca ejecuta git; da los comandos (spec §5.1, §6).
- Harness copiado y adaptado del backend: `.claude/CLAUDE.md`, `.claude/knowledge/arquitectura.md` propio, `.claude/hooks/guard_bash.mjs`, hook typecheck + ESLint + Prettier al editar, `.claude/scripts/check.sh` (`types | lint | test | ci`), skills `implement`, `review_changes`, `ci`, `handoff`, `analyze`. Handoff en `~/.claude/handoff/bot-automation-boilerplate-frontend/`.
- Capas: `ui → application → domain`; `infrastructure` implementa puertos de `application`. Lo hacen cumplir reglas `no-restricted-imports` de ESLint por carpeta (como en el backend).
- Las respuestas de la API se validan con Zod en `infrastructure`; fuera de ahí solo tipos de dominio (fechas como `Date`, dinero como string decimal `"49.90"`).
- Permisos de UI: una sola función de dominio `can(user, action)`, espejo de `portal-permissions.ts` del backend. La UI oculta lo que el rol no puede hacer; la seguridad real está en el backend.
- Same origin: el navegador llama a `/portal/*` relativo (sin CORS). En desarrollo, proxy de Vite `/portal` → `VITE_API_PROXY_TARGET` (default `http://localhost:3010`). Cookie `portal_session` httpOnly: el front nunca la lee.
- Copy en español rioplatense con voseo, como el boceto ("Conectá los canales por donde te escriben tus clientes"). Marca "Bot Portal".
- Estilo (spec §5.5): tema oscuro; tokens del boceto como variables CSS: `--bg #070b1f`, `--panel #0b1330`, `--line #1c2a55`, `--text #e7ebff`, `--muted #8a95c2`, `--pri #c13cf5`, `--cy #2ec5f2`, `--ok #22c58b`, `--warn #f5a524`, `--bad #f2556b`; acento en degradé `--pri → --cy`. Desktop primero, usable en tablet; en móvil el sidebar se colapsa.
- Desactivar una empresa: confirmación fuerte que explica que el bot dejará de contestar y exige escribir el nombre de la empresa (spec §3).
- Instalar dependencias pide confirmación (guard); se instalan todas en la Task 1.

## Review Focus

1. **Sesión que vence a mitad de uso** (cualquier request devuelve 401) → se limpia la caché, va a `/login` con "Tu sesión terminó, ingresá de nuevo", sin loops ni datos del usuario anterior. Test en Task 4.
2. **El Administrador cambia de empresa** → nunca se ve un dato de la empresa anterior (claves de query con `tenantId`, la página no muestra el cache viejo). Test en Task 6.
3. **Secretos**: dejar un secreto vacío lo conserva; tras guardar, el formulario se vacía y nunca muestra el valor tipeado; los campos enmascarados se ven como placeholder. Test en Task 8.
4. **Errores del servidor en formularios**: 400 con `errors[]` se pinta en el campo; 409 (email repetido, nombre de tool o plan) se muestra en el formulario sin cerrarlo. Tests en Tasks 3 y 10.
5. **Fechas y zona horaria**: el período del dashboard se calcula en la zona del navegador; el pago propone `periodFrom` = vencimiento actual (o hoy si ya venció) y `periodTo` = un mes después (spec §4.7). Tests en Tasks 2 y 9.

---

## Estructura de archivos

```
src/
  domain/          user.ts, permissions.ts, subscription.ts, period.ts, metrics.ts, money.ts,
                   conversation.ts, channel.ts, tenant.ts, tool.ts, plan.ts   (+ *.test.ts)
  application/     ports/*.port.ts, services.ts (tipo Services), errors.ts (ApiError)
  infrastructure/  http/api-client.ts, http/<recurso>.api.ts, http/dto/<recurso>.schema.ts,
                   create-services.ts
  ui/              main.tsx, router.tsx, services-context.tsx, query-client.ts,
                   layout/*, pages/<pantalla>/*, components/ui/* (shadcn), lib/format.ts
  test/            setup.ts, msw-server.ts, render.tsx (render con router + query + services)
```

---

### Task 1: Scaffold, tooling y harness

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `tailwind.config.ts`, `postcss.config.js`, `components.json`, `src/ui/main.tsx`, `src/ui/styles.css`, `eslint.config.mjs`, `.prettierrc.json`, `vitest.config.ts` (o en `vite.config.ts`), `src/test/setup.ts`, `src/test/msw-server.ts`, `.env.example`, `.gitignore`, `README.md`
- Create (harness, copiado del backend y adaptado): `.claude/CLAUDE.md`, `.claude/knowledge/arquitectura.md`, `.claude/hooks/{guard_bash.mjs,typecheck_on_edit.mjs,session_context.sh}`, `.claude/scripts/check.sh`, `.claude/settings.json`, `.claude/skills/{implement,review_changes,ci,handoff,analyze}/SKILL.md`, `.claude/.gitignore`
- Test: `src/ui/app.smoke.test.tsx`

**Interfaces:**
- Produces: scripts `dev`, `build`, `preview`, `typecheck` (`tsc -b --noEmit`), `lint`, `format`, `format:check`, `test` (`vitest run`); alias `@/` → `src/`; `check.sh types|lint|test|ci`.

- [ ] **Step 1:** Crear el proyecto con Vite (template react-ts) y pnpm, instalar todas las dependencias del Tech Stack (pide confirmación), inicializar shadcn/ui (estilo `new-york`, color base `slate`, CSS variables) y agregar los componentes `button input label textarea card table dialog alert-dialog select badge tabs dropdown-menu switch sonner skeleton tooltip`.
- [ ] **Step 2:** `styles.css`: tokens del Global Constraints como variables CSS y mapeo a las de shadcn (`--background`, `--card`, `--border`, `--primary`…) para tema oscuro único.
- [ ] **Step 3:** ESLint con `typescript-eslint` type-checked + reglas de capa con `no-restricted-imports` por carpeta: `src/domain` no importa React, TanStack, zod-de-infra ni otras capas; `src/application` solo importa `domain`; `src/infrastructure` no importa `ui`; `src/ui` no importa `infrastructure/http/*` salvo `infrastructure/create-services.ts` desde `main.tsx`.
- [ ] **Step 4:** Vite: proxy `/portal` → `process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3010'` con `changeOrigin: false` (así la cookie `Path=/portal` funciona). Vitest con jsdom, `setupFiles: src/test/setup.ts` (jest-dom + MSW `onUnhandledRequest: 'error'`).
- [ ] **Step 5:** Harness: copiar del backend y adaptar. `CLAUDE.md` con las mismas políticas de seguridad, flujo y comunicación (sin Prisma/BullMQ; fuentes de verdad = README del frontend + contrato del backend). `typecheck_on_edit.mjs` actúa sobre `src/**/*.{ts,tsx}` (Prettier + ESLint del archivo + `tsc --noEmit`), sin rama de Prisma. `check.sh`: `types | lint | test | ci` (sin `prisma`). `guard_bash.mjs` igual (correr `--self-test`). `settings.json`: mismos deny (git, `.env`) y allow de `check.sh`. `arquitectura.md`: las capas, el contenedor de servicios, Zod solo en infra, `can()` como única fuente de permisos, claves de query con `tenantId`, Definition of Done = `check.sh ci` verde.
- [ ] **Step 6: Test** `app.smoke.test.tsx`: `it('renders the login screen at /login')` — render del router en `/login` → `getByRole('heading', { name: 'Ingresá a Bot Portal' })`. (Falla hasta tener router; en esta task basta un `App` que renderiza ese heading; la Task 4 lo reemplaza.)
- [ ] **Step 7:** Verificar que una importación prohibida falla: crear temporalmente `src/domain/_bad.ts` con `import React from 'react'`, `pnpm lint` → error de `no-restricted-imports`; borrarlo.
- [ ] **Step 8:** `.claude/scripts/check.sh ci` → verde. `node .claude/hooks/guard_bash.mjs --self-test` → OK.
- [ ] **Step 9:** Dar al desarrollador: `git add -A && git commit -m "chore: scaffold portal frontend and harness"`.

---

### Task 2: Dominio

**Files:**
- Create: `src/domain/{user,permissions,subscription,period,metrics,money}.ts` y sus `*.test.ts`

**Interfaces:**
- Produces:
  - `enum Role { PLATFORM_ADMIN='PLATFORM_ADMIN', TENANT_OWNER='TENANT_OWNER', TENANT_AGENT='TENANT_AGENT' }`; `interface SessionUser { id; email; name; role: Role; tenantId: string | null; mustChangePassword: boolean }`
  - `type PortalAction` = las 10 del backend (`'tenant.read' | 'tenant.manage' | 'users.manage' | 'conversations.read' | 'metrics.read' | 'channels.manage' | 'bot.manage' | 'plans.manage' | 'subscription.manage' | 'subscription.read'`); `can(user: SessionUser, action: PortalAction): boolean` con la misma tabla que `portal-permissions.ts`
  - `homePath(user: SessionUser): string` — admin → `/companies`; dueño/agente → `/t/${tenantId}/dashboard`
  - `enum SubscriptionStatus { ACTIVE, EXPIRING, GRACE, EXPIRED }` (strings iguales al backend); `interface SubscriptionSummary { planName; expiresAt: Date; status; suspendsAt: Date }`
  - `subscriptionBanner(user, summary: SubscriptionSummary | null): { tone: 'warning' | 'danger'; message: string } | null` — solo si `can(user,'subscription.read')` y no es admin; `EXPIRING` → warning "Tu suscripción vence el {fecha}"; `GRACE`/`EXPIRED` → danger "Tu servicio se suspenderá el {suspendsAt}"; resto `null`
  - `defaultPaymentPeriod(expiresAt: Date, now: Date): { periodFrom: Date; periodTo: Date }` — `periodFrom` = `expiresAt` si es futura, si no `now` truncado al inicio del día UTC; `periodTo` = mismo día del mes siguiente
  - `interface MetricsPeriodInput { from: string; to: string; tz: string }` (`YYYY-MM-DD`); `lastDays(days: number, now: Date, tz: string): MetricsPeriodInput` — `to` = hoy en `tz`, `from` = `to − (days−1)`
  - `percentChange(current: number, previous: number): number | null` — `null` si `previous === 0`; redondeado a entero
  - `isMoney(value: string): boolean` (`/^\d{1,8}(\.\d{1,2})?$/`), `formatMoney(amount: string, currency: string): string` con `Intl.NumberFormat('es-AR')`

- [ ] **Step 1: Tests que fallan**
  - `can`: Agente no puede `channels.manage`; Dueño sí; Dueño no puede `bot.manage`; Admin puede todo (tabla completa con `it.each`).
  - `subscriptionBanner`: Agente con `EXPIRING` → `null`; Dueño `EXPIRING` 2026-12-31 → warning con "31/12/2026"; Dueño `GRACE` → danger con la fecha de `suspendsAt`; Admin → `null`.
  - `defaultPaymentPeriod(new Date('2026-12-31T00:00Z'), new Date('2026-12-20T10:00Z'))` → `{ 2026-12-31, 2027-01-31 }`; vencida `('2026-11-03T00:00Z', '2026-11-14T15:00Z')` → `{ 2026-11-14T00:00Z, 2026-12-14T00:00Z }`.
  - `lastDays(30, new Date('2026-11-15T02:00Z'), 'America/Bogota')` → `{ from: '2026-10-16', to: '2026-11-14', tz }` (en Bogotá todavía es 14).
  - `percentChange(12, 10)` → 20; `(5, 0)` → `null`.
- [ ] **Step 2:** `check.sh test src/domain` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `check.sh test src/domain` → PASS.
- [ ] **Step 5:** Commit (`feat(domain): roles, permissions, subscription and period rules`).

---

### Task 3: Cliente HTTP, errores y contenedor de servicios

**Files:**
- Create: `src/application/errors.ts`, `src/application/services.ts`, `src/application/ports/auth.port.ts`, `src/infrastructure/http/api-client.ts`, `src/infrastructure/http/dto/{session,common}.schema.ts`, `src/infrastructure/http/auth.api.ts`, `src/infrastructure/create-services.ts`, `src/ui/services-context.tsx`, `src/test/render.tsx`
- Test: `src/infrastructure/http/api-client.test.ts`, `src/infrastructure/http/auth.api.test.ts`

**Interfaces:**
- Produces:
  - `class ApiError extends Error { status: number; code: string | null; fieldErrors: Record<string, string> }` — `code` de `{code}` (ej. `PASSWORD_CHANGE_REQUIRED`); `fieldErrors` de `errors[{field,message}]`
  - `createApiClient(onUnauthorized: () => void)` → `{ get<T>(path, schema, query?), post<T>(path, schema, body?), put, patch, delete }` — `fetch` relativo con `credentials: 'same-origin'`, JSON; `204` → `undefined`; respuesta inválida para el schema → `ApiError(status 0, code 'BAD_RESPONSE')`; `401` llama `onUnauthorized()` antes de lanzar (salvo en `/portal/auth/login`, `/portal/auth/me` y `/portal/auth/change-password`)
  - `interface AuthPort { me(): Promise<SessionUser | null>; login(email, password): Promise<SessionUser>; logout(): Promise<void>; changePassword(current, next): Promise<SessionUser> }` — `me()` devuelve `null` ante 401
  - `interface Services { auth: AuthPort; /* cada task suma su puerto */ }`; `createServices(onUnauthorized): Services`; `ServicesProvider`, `useServices(): Services`
  - `renderWithApp(ui | route, { services?: Partial<Services>, user?: SessionUser, path?: string })` en `src/test/render.tsx`

- [ ] **Step 1: Tests que fallan** (MSW)
  - `api-client`: 400 `{message, errors:[{field:'email',message:'Invalid email'}]}` → `ApiError` con `fieldErrors.email`; 403 `{code:'PASSWORD_CHANGE_REQUIRED'}` → `code`; 401 en `/portal/tenants` llama `onUnauthorized` una vez; 401 en `/portal/auth/login` no lo llama; respuesta que no cumple el schema → `code 'BAD_RESPONSE'`; `DELETE` 204 → `undefined`.
  - `auth.api`: `me()` con 401 → `null`; `login` manda `{email,password}` y mapea `{user}` a `SessionUser`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit.

---

### Task 4: Sesión, rutas y layout

**Files:**
- Create: `src/ui/router.tsx`, `src/ui/query-client.ts`, `src/ui/session.ts` (hook `useSession`), `src/ui/pages/auth/{login-page,change-password-page}.tsx`, `src/ui/layout/{app-layout,sidebar,company-switcher,subscription-banner}.tsx`, `src/ui/pages/forbidden-page.tsx`
- Modify: `src/ui/main.tsx`, `src/ui/app.smoke.test.tsx`
- Test: `src/ui/router.test.tsx`, `src/ui/pages/auth/login-page.test.tsx`, `src/ui/layout/sidebar.test.tsx`

**Interfaces:**
- Consumes: `AuthPort`, `can`, `homePath`, `subscriptionBanner`
- Produces:
  - Rutas: `/login`, `/change-password`, `/` (redirige a `homePath`), `/companies`, `/companies/$tenantId`, `/users`, `/plans`, `/t/$tenantId/dashboard`, `/t/$tenantId/conversations`, `/t/$tenantId/conversations/$conversationId`, `/t/$tenantId/channels`, `/t/$tenantId/bot`, `/forbidden`
  - Guard en `beforeLoad` (contexto del router = `{ queryClient, services }`): sin sesión → `/login?redirect=…`; `mustChangePassword` → `/change-password`; acción requerida por ruta (`requireAction(action)`) que el rol no tiene → `/forbidden`; Dueño/Agente con `$tenantId` ajeno → su propio `homePath`
  - `useSession()` → `{ user: SessionUser }` (query `['session']`); `onUnauthorized` del cliente: `queryClient.clear()` + navegar a `/login?expired=1`
  - Menú: Dashboard, Conversaciones (`conversations.read`), Canales (`channels.manage`), Configuración del bot (`bot.manage`), Empresas (`tenant.manage`), Usuarios (`users.manage`), Planes (`plans.manage`). `CompanySwitcher` solo si `can(user,'tenant.manage')`: lista `GET /portal/tenants` y al elegir navega a la misma sección con el nuevo `tenantId`.
  - Login: heading "Ingresá a Bot Portal"; 401 → "Email o contraseña incorrectos"; 429 → "Demasiados intentos, esperá unos minutos"; `?expired=1` → "Tu sesión terminó, ingresá de nuevo". Tras login: `queryClient.clear()` y navegar a `redirect` o `homePath`.
  - Cambiar contraseña: nueva ≥ 12 caracteres y confirmación igual (Zod); un 400 del backend (contraseña débil o igual a la actual) muestra su `message` en el campo "Contraseña nueva"; un 401 (contraseña actual incorrecta) en "Contraseña actual" sin cerrar la sesión (`/portal/auth/change-password` tampoco dispara `onUnauthorized`).

- [ ] **Step 1: Tests que fallan**
  - `router`: sin sesión en `/t/t1/dashboard` → `/login?redirect=%2Ft%2Ft1%2Fdashboard`; `mustChangePassword` → `/change-password`; Agente en `/t/t1/channels` → `/forbidden`; Dueño de `t1` en `/t/t2/dashboard` → `/t/t1/dashboard`; Admin en `/` → `/companies`.
  - **Review Focus 1:** una query que recibe 401 lleva a `/login?expired=1`, muestra "Tu sesión terminó, ingresá de nuevo" y la caché queda vacía (`queryClient.getQueryCache().getAll()` sin `['session']`).
  - `login-page`: 401 → mensaje; 429 → mensaje; éxito → navega a `homePath`.
  - `sidebar`: Agente ve Dashboard y Conversaciones, no Canales; Dueño ve Canales; Admin ve el selector de empresa y Empresas/Usuarios/Planes/Configuración del bot.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar (layout con sidebar fijo; colapsable con botón en `< md`). **Step 4:** PASS. **Step 5:** Commit.

---

### Task 5: Dashboard

**Files:**
- Create: `src/application/ports/metrics.port.ts`, `src/infrastructure/http/{metrics.api.ts,dto/metrics.schema.ts}`, `src/ui/pages/dashboard/{dashboard-page,kpi-card,messages-chart,outcomes-chart,channel-table,period-select}.tsx`
- Test: `src/ui/pages/dashboard/dashboard-page.test.tsx`

**Interfaces:**
- Produces: `interface MetricsPort { get(tenantId, period: MetricsPeriodInput): Promise<PortalMetrics> }` con `PortalMetrics` en `domain/metrics.ts` (`totals {conversations, inboundMessages, leads, handoffs}`, `previousTotals`, `messagesPerDay [{day: 'YYYY-MM-DD', inbound, botReplies}]`, `outcomes {handedOff, lead, resolvedByBot}`, `perChannel [{channel, conversations, leads, medianResponseSeconds: number | null}]`) — espejo de `src/domain/portal/metrics.read-model.ts` del backend; los días sin mensajes ya vienen en cero; query key `['metrics', tenantId, period]`. Selector de período: 7 / 30 / 90 días (`lastDays`, tz = `Intl.DateTimeFormat().resolvedOptions().timeZone`), default 30.
- KPIs: "Conversaciones", "Mensajes recibidos", "Leads registrados", "Derivadas a humano", con variación `percentChange` ("+20%" verde, "−5%" rojo, "—" si `null`). Barras "Mensajes por día", dona "Cómo terminan las conversaciones", tabla por canal.

- [ ] **Step 1: Tests que fallan:** muestra "+20%" con `totals.conversations 12` y `previous 10`; cambiar a "7 días" pide `from`/`to` nuevos (MSW recibe `from` = hoy−6); sin datos (todo 0) muestra "Todavía no hay conversaciones en este período" en lugar de gráficos vacíos.
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** Commit.

---

### Task 6: Conversaciones

**Files:**
- Create: `src/domain/conversation.ts`, `src/application/ports/conversations.port.ts`, `src/infrastructure/http/{conversations.api.ts,dto/conversations.schema.ts}`, `src/ui/pages/conversations/{conversations-page,conversation-list,conversation-filters,conversation-detail,timeline-item}.tsx`
- Test: `src/ui/pages/conversations/conversations-page.test.tsx`

**Interfaces:**
- Produces: `interface ConversationsPort { list(tenantId, filter: { search?; status?; channel?; onlyLeads?; cursor?; limit? }): Promise<{ items: ConversationSummary[]; nextCursor: string | null }>; detail(tenantId, id): Promise<{ conversation: ConversationSummary; timeline: TimelineItem[] }> }`; `TimelineItem` unión `message | tool | handoff` como en el backend. Lista con `useInfiniteQuery` (key `['conversations', tenantId, filter]`), búsqueda con debounce 300 ms, filtros estado/canal/"Solo leads", botón "Cargar más". Detalle tipo chat (entrantes a la izquierda, bot a la derecha), tool → marca "Lead registrado" si `countedAsLead`, si no "Tool {nombre}"; handoff → "Derivada a humano". Aviso fijo: "Vista de solo lectura: las respuestas las maneja el bot".

- [ ] **Step 1: Tests que fallan:** filtro "Solo leads" manda `onlyLeads=true`; "Cargar más" manda el `cursor`; el detalle muestra la marca "Lead registrado"; **Review Focus 2:** con la lista de `t1` cargada, navegar a `/t/t2/conversations` (respuesta de `t2` demorada con `delay`) nunca muestra un nombre de contacto de `t1` (muestra skeleton hasta que llega `t2`).
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** Commit.

---

### Task 7: Base de formularios

**Files:**
- Create: `src/ui/lib/form-errors.ts`, `src/ui/components/{copy-button,confirm-by-typing-dialog,secret-input}.tsx`, `src/ui/lib/format.ts`
- Test: `src/ui/lib/form-errors.test.ts`, `src/ui/components/confirm-by-typing-dialog.test.tsx`

**Interfaces:**
- Produces:
  - `applyApiError(error: unknown, setError: UseFormSetError<any>): string | null` — pinta `fieldErrors` en los campos y devuelve el mensaje general para mostrar arriba del formulario (409 → el `message` del backend; otro → "No se pudo guardar, probá de nuevo")
  - `ConfirmByTypingDialog({ title, description, expected, confirmLabel, onConfirm })` — el botón se habilita solo si lo tipeado === `expected` (sin trim de mayúsculas)
  - `SecretInput({ masked, ...field })` — `type=password`, placeholder = `masked ?? ''`, texto de ayuda "Dejalo vacío para conservar el actual" cuando hay `masked`
  - `CopyButton({ value })` — `navigator.clipboard.writeText`, toast "Copiado"
  - `formatDate(d)`, `formatDateTime(d)` en `es-AR` y zona del navegador

- [ ] **Step 1: Tests que fallan:** `applyApiError` con 400 `fieldErrors.email` llama `setError('email', …)`; 409 devuelve el mensaje; `ConfirmByTypingDialog` deshabilitado con "casa nébula" si `expected` es "Casa Nébula", habilitado con el texto exacto.
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** Commit.

---

### Task 8: Canales

**Files:**
- Create: `src/domain/channel.ts`, `src/application/ports/channels.port.ts`, `src/infrastructure/http/{channels.api.ts,dto/channels.schema.ts}`, `src/ui/pages/channels/{channels-page,channel-card,webhook-setup}.tsx`
- Test: `src/ui/pages/channels/channels-page.test.tsx`

**Interfaces:**
- Produces: `interface ChannelsPort { list(tenantId): Promise<ChannelView[]>; save(tenantId, channel, { publicFields, secrets }): Promise<ChannelView>; setActive(tenantId, channel, isActive): Promise<ChannelView>; test(tenantId, channel): Promise<{ ok: true } | { ok: false; reason: string }> }`. Campos por canal (espejo del backend `CHANNEL_CREDENTIAL_FIELDS`): WhatsApp "ID del número de teléfono" (`phoneNumberId`), "Access token", "App secret"; Instagram "Access token", "App secret". Tarjetas WhatsApp, Instagram y Facebook Messenger (badge "Próximamente", sin formulario). Estado: "Conectado" (configurado y activo), "Desactivado", "Sin configurar". Bloque "Configurar el webhook en Meta" con `callbackUrl` y `verifyToken` + `CopyButton`. Botones Guardar, Probar conexión (resultado en línea: "Conexión correcta" / "Meta respondió: {reason}"), switch Activo.

- [ ] **Step 1: Tests que fallan:** **Review Focus 3:** con `maskedSecrets.accessToken '••••oken'`, guardar cambiando solo `phoneNumberId` manda `secrets: {}` (sin claves vacías); tras guardar, los inputs de secretos quedan vacíos y el placeholder muestra el nuevo enmascarado; canal nuevo sin `appSecret` → error del formulario (no llama a la API); "Probar conexión" con `{ok:false, reason:'Invalid OAuth access token'}` muestra "Meta respondió: Invalid OAuth access token".
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** Commit.

---

### Task 9: Empresas, suscripción y planes (Administrador)

**Files:**
- Create: `src/domain/{tenant,plan}.ts`, `src/application/ports/{tenants,subscriptions,plans}.port.ts`, `src/infrastructure/http/{tenants,subscriptions,plans}.api.ts` + DTOs, `src/ui/pages/companies/{companies-page,company-form-dialog,company-detail-page,subscription-section,record-payment-dialog,payments-table}.tsx`, `src/ui/pages/plans/{plans-page,plan-form-dialog}.tsx`
- Test: `src/ui/pages/companies/companies-page.test.tsx`, `src/ui/pages/companies/company-detail-page.test.tsx`, `src/ui/pages/plans/plans-page.test.tsx`

**Interfaces:**
- Produces:
  - `TenantsPort { list(); create({name}); get(tenantId); update(tenantId, patch) }` (vistas admin/miembro según contrato); `SubscriptionsPort { set(tenantId, {planId, startsAt, expiresAt, notes}); payments(tenantId); recordPayment(tenantId, input) }`; `PlansPort { list(); create(input); update(planId, patch) }`
  - Empresas: tabla Nombre, Canales, Usuarios, Conversaciones (30 d), Vencimiento (estado con color + fecha, "Sin suscripción"), Estado; filtros "Por vencer", "En gracia", "Vencidas"; "+ Nueva empresa".
  - Detalle `/companies/$tenantId`: datos (nombre, activa) y sección Suscripción: plan + fechas (PUT), estado, "Registrar pago" (diálogo con `defaultPaymentPeriod`, monto default = precio del plan, moneda del plan) e historial de pagos. Desactivar → `ConfirmByTypingDialog` con texto "El bot dejará de contestar a los clientes de {nombre} y sus usuarios no podrán entrar. Escribí el nombre de la empresa para confirmar." Reactivar sin confirmación fuerte. Registrar pago no reactiva (mostrar nota "Registrar un pago no reactiva la empresa").
  - Planes: tabla Nombre, Precio mensual (`formatMoney`), Activo; crear/editar (monto validado con `isMoney`).

- [ ] **Step 1: Tests que fallan:** filtro "Vencidas" muestra solo `status EXPIRED`; desactivar exige escribir el nombre exacto y luego manda `PATCH {isActive:false}`; **Review Focus 5:** con suscripción vencida el 2026-11-03 y hoy 2026-11-14 (fake timers), el diálogo propone desde 14/11/2026 hasta 14/12/2026; con vencimiento 31/12/2026 propone desde 31/12/2026; plan con nombre repetido → 409 mostrado en el diálogo sin cerrarlo.
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** Commit.

---

### Task 10: Usuarios (Administrador)

**Files:**
- Create: `src/application/ports/users.port.ts`, `src/infrastructure/http/{users.api.ts,dto/users.schema.ts}`, `src/ui/pages/users/{users-page,user-form-dialog,temporary-password-dialog}.tsx`
- Test: `src/ui/pages/users/users-page.test.tsx`

**Interfaces:**
- Produces: `UsersPort { list({tenantId?}); create({email,name,role,tenantId}); update(userId, patch); resetPassword(userId) }`. Tabla Nombre, Email, Empresa, Rol ("Administrador", "Dueño", "Agente"), Último ingreso, Estado; filtro por empresa. Formulario: rol "Dueño — configura canales, ve mensajes y métricas" / "Agente — ve mensajes y métricas" / "Administrador"; empresa obligatoria salvo Administrador (oculta). Contraseña temporal: diálogo "Contraseña temporal" con el valor, `CopyButton` y aviso "No se vuelve a mostrar"; al cerrarlo se descarta. Reset con confirmación simple. El admin no ve "Desactivar" en su propia fila.

- [ ] **Step 1: Tests que fallan:** crear muestra la contraseña temporal una vez y al cerrar ya no está en el DOM; **Review Focus 4:** email repetido (409 `The email "…" is already in use.`) se muestra en el formulario abierto; elegir rol Administrador oculta Empresa y manda `tenantId: null`; la fila propia no tiene "Desactivar".
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** Commit.

---

### Task 11: Configuración del bot (Administrador)

**Files:**
- Create: `src/domain/tool.ts`, `src/application/ports/tools.port.ts`, `src/infrastructure/http/{tools.api.ts,dto/tools.schema.ts}`, `src/ui/pages/bot/{bot-page,prompt-editor,handoff-webhook-form,tools-table,tool-form-dialog}.tsx`
- Test: `src/ui/pages/bot/bot-page.test.tsx`

**Interfaces:**
- Produces: `ToolsPort { list(tenantId); create(tenantId, input); update(tenantId, toolId, patch); remove(tenantId, toolId) }`. Prompt: textarea con contador "{n} / 20000", Guardar manda `PATCH tenants {aiSystemPrompt}`. Webhook de derivación: URL + `SecretInput` (`handoffWebhookSecretMasked`). Tools: tabla Nombre, Descripción, Webhook, Cuenta como lead, Activa; "+ Agregar tool"; formulario con `parametersSchema` como JSON en textarea (Zod: JSON válido y `type === 'object'`), timeout 1000–30000 ms (default 10000), secreto obligatorio al crear y `SecretInput` al editar; eliminar con confirmación.

- [ ] **Step 1: Tests que fallan:** JSON inválido o `{"type":"array"}` → error en el campo y no llama a la API; contador muestra "20001 / 20000" en rojo y deshabilita Guardar; editar una tool sin tocar el secreto no manda `webhookSecret`.
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** Commit.

---

### Task 12: Banner, pulido, documentación y prueba de punta a punta

**Files:**
- Modify: `src/ui/layout/subscription-banner.tsx` (si quedó mínimo), `README.md`, `.claude/knowledge/arquitectura.md`
- Test: `src/ui/layout/subscription-banner.test.tsx`

- [ ] **Step 1: Test que falla:** Dueño con `subscription.status GRACE` ve el banner rojo "Tu servicio se suspenderá el …" en todas las pantallas; Agente no lo ve.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** README: requisitos, `pnpm dev` con el backend en `:3010` (`VITE_API_PROXY_TARGET`), scripts, estructura y reglas; despliegue = `pnpm build` y Caddy sirve `dist/` + proxy `/portal/*` (spec §6). `arquitectura.md` con lo aprendido.
- [ ] **Step 6: Recorrido contra el stack real** (backend en `:3010`, `pnpm dev`), con navegador: login admin → Empresas → crear empresa → suscripción + pago → usuario Dueño (copiar temporal) → logout → login Dueño → cambio de contraseña → Dashboard → Conversaciones → Canales (guardar, probar) → Agente: sin Canales → admin desactiva la empresa con confirmación → el Dueño vuelve a `/login?expired=1`.
- [ ] **Step 7:** `check.sh ci` → verde; `pnpm build` sin errores.
- [ ] **Step 8:** Handoff con la skill `handoff`; dar el commit al desarrollador.
