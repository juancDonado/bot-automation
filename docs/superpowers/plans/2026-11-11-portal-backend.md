# Portal de administración — Backend — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar al backend usuarios, login con cookie, roles con aislamiento por empresa, secretos cifrados, suscripciones manuales y los endpoints `/portal/*` que va a consumir el frontend.

**Architecture:** Capas actuales (`domain → application → infrastructure → interfaces`). El portal es un módulo HTTP nuevo (`src/interfaces/http/portal/`) con un guard único deny-by-default. Lecturas del portal por puertos de consulta propios (no se engordan los puertos que usa el bot). Secretos cifrados/descifrados solo en los adapters de persistencia.

**Tech Stack:** NestJS 10, Prisma 5 (PostgreSQL), BullMQ 5, Jest. Dependencias nuevas: `argon2`, `@nestjs/jwt`, `cookie-parser` (+ `@types/cookie-parser`), `@nestjs/throttler`, `zod`.

**Spec:** `docs/superpowers/specs/2026-11-11-portal-administracion-design.md` (leer antes de cada tarea). El plan del frontend se escribe aparte cuando este esté terminado.

## Global Constraints

- Respetar `.claude/knowledge/arquitectura.md`: `domain` puro; `application` solo `domain` + decoradores de `@nestjs/common`; puertos con `Symbol` en `src/application/ports/injection-tokens.ts`; casos de uso registrados en `src/infrastructure/core/core.module.ts` (o en el módulo que corresponda si hay ciclo, documentado); barrels `index.ts` por capa.
- **Sin git:** el repo no tiene git y la IA no ejecuta operaciones de repositorio. El paso final de cada tarea es `.claude/scripts/check.sh ci` en verde, no un commit.
- **Migraciones:** se generan con `pnpm prisma migrate dev --create-only --name <nombre>`, se edita el SQL si hay migración de datos y se aplican con `pnpm prisma migrate dev`. El guard pide confirmación: el desarrollador aprueba cada una. Nunca `migrate reset` ni `db push --accept-data-loss`.
- **Instalar dependencias** (`pnpm add …`) también pide confirmación del desarrollador.
- Roles: `PLATFORM_ADMIN`, `TENANT_OWNER`, `TENANT_AGENT`. El Administrador no tiene empresa; Dueño y Agente tienen exactamente una.
- Recurso de otra empresa → **404**; rol sin permiso → **403**; sin sesión válida → **401**.
- Cookie de sesión: nombre `portal_session`, `httpOnly`, `SameSite=Strict`, `Secure` cuando `NODE_ENV=production`, sin `Domain`, `Path=/portal`, expira a las **8 h**. JWT firmado con `PORTAL_JWT_SECRET`, payload `{ sub: userId, sv: sessionVersion }`.
- Contraseñas con argon2id. Contraseña temporal: 16 caracteres, base62, de `crypto.randomBytes`.
- Secretos: AES-256-GCM con `CREDENTIALS_ENCRYPTION_KEY` (32 bytes en base64). Formato guardado: `enc:v1:<iv b64>:<tag b64>:<ciphertext b64>`. Enmascarado en respuestas: `••••` + últimos 4 caracteres (`••••` solo si el valor tiene < 8 caracteres). Secreto vacío en un update = no cambiar.
- Suscripción: aviso **7 días** antes de `expiresAt`; gracia `SUBSCRIPTION_GRACE_DAYS` (default **10**).
- Métricas: presets 7/30/90 días, default 30; rango máximo 366 días; `tz` IANA obligatorio.
- Variables de entorno nuevas (requeridas al arrancar, `getOrThrow`): `PORTAL_JWT_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`, `PUBLIC_API_BASE_URL`. Opcional: `SUBSCRIPTION_GRACE_DAYS`.
- Validación de bodies y queries del portal con `zod` en `interfaces/` (helper `parseInput`), igual que hoy `parseReplyText` valida a mano.
- La admin API existente (`/admin/...`, `ADMIN_API_KEY`) no cambia.
- Desviación del spec: en lugar de OpenAPI (`@nestjs/swagger`), el contrato del portal se documenta en el README (tabla de endpoints + formas de request/response). Con zod como validador, swagger obligaría a duplicar cada DTO en decoradores.

## Review Focus

1. **Id de otra empresa dentro de una ruta propia** (p. ej. Dueño de A pide `/portal/tenants/A/conversations/<id de B>`) → 404, nunca los datos. Test en Task 6.
2. **Sesión viva de un usuario desactivado, de una empresa desactivada o con contraseña reseteada** → 401 en el siguiente request. Test en Task 4.
3. **Secretos en respuestas, errores o logs** (respuesta del `PUT` de canal, mensaje de error de descifrado, log de "probar conexión") → nunca el valor completo. Tests en Tasks 8 y 10.
4. **Email con mayúsculas o espacios** (`" Ana@X.com "` vs `ana@x.com`) al crear usuario o loguearse → mismo usuario; duplicado → 409. Tests en Tasks 1 y 12.
5. **Bordes de período en métricas** (`tz` inválida, `from > to`, rango > 366 días, día que cruza medianoche en la zona del usuario) → 400 o el día correcto. Tests en Task 7.

---

## File Structure

```
src/domain/
  users/user-role.enum.ts            UserRole
  users/user.entity.ts               User (invariantes de rol/empresa, email normalizado)
  users/portal-permissions.ts        PortalAction, canPerform(role, action)
  subscriptions/subscription-status.ts   SubscriptionStatus, subscriptionStatusAt(...)
  portal/*.read-model.ts             read models del portal (conversaciones, métricas, empresa, canal)
  ports/user-repository.port.ts, password-hasher.port.ts, credential-generator.port.ts,
  ports/portal-conversation-query.port.ts, portal-metrics-query.port.ts,
  ports/conversation-handoff-repository.port.ts, tenant-admin-repository.port.ts,
  ports/channel-config-repository.port.ts, channel-connection-tester.port.ts,
  ports/workflow-tool-admin-repository.port.ts, subscription-repository.port.ts, plan-repository.port.ts
src/application/
  errors/portal.errors.ts            errores de aplicación del portal
  use-cases/portal-auth/…            login, change-password, session-user, create-first-admin
  use-cases/portal-conversations/…   list + detail
  use-cases/portal-metrics/…         métricas
  use-cases/portal-channels/…        listar, guardar, activar, probar
  use-cases/portal-tenants/…         empresas (admin + vista reducida)
  use-cases/portal-users/…           usuarios
  use-cases/portal-tools/…           tools
  use-cases/subscriptions/…          planes, suscripción, pagos, desactivar vencidas
src/infrastructure/
  auth/argon2-password-hasher.ts, crypto-credential-generator.ts, auth.module.ts
  shared/secret-cipher.ts            AES-256-GCM + mask()
  persistence/prisma-*.repository.ts / prisma-*.query.ts (nuevos)
  channels/shared/graph-api-connection-tester.ts
  queue/subscription-expiry.processor.ts, maintenance queue
src/interfaces/http/portal/
  portal.module.ts, portal-access.decorator.ts, portal-access.guard.ts, portal-error.filter.ts,
  parse-input.util.ts, session-cookie.ts,
  auth.controller.ts, conversations.controller.ts, metrics.controller.ts, channels.controller.ts,
  tenants.controller.ts, users.controller.ts, tools.controller.ts, plans.controller.ts,
  subscriptions.controller.ts
scripts/create-admin.ts, scripts/encrypt-secrets.ts
```

---

### Task 1: Dominio de usuarios y permisos

**Files:**
- Create: `src/domain/users/user-role.enum.ts`, `src/domain/users/user.entity.ts`, `src/domain/users/portal-permissions.ts`
- Modify: `src/domain/index.ts` (exportar los tres)
- Test: `src/domain/users/user.entity.spec.ts`, `src/domain/users/portal-permissions.spec.ts`

**Interfaces:**
- Produces:
  - `enum UserRole { PLATFORM_ADMIN = 'PLATFORM_ADMIN', TENANT_OWNER = 'TENANT_OWNER', TENANT_AGENT = 'TENANT_AGENT' }`
  - `normalizeEmail(email: string): string` (trim + lowercase)
  - `interface UserProps { id; email; name; passwordHash; role: UserRole; tenantId: string | null; isActive: boolean; mustChangePassword: boolean; sessionVersion: number; lastLoginAt: Date | null; createdAt: Date }`
  - `class User` con `static create(props: UserProps): User`, getters de todos los props, `get isPlatformAdmin(): boolean`, `belongsTo(tenantId: string): boolean`
  - `type PortalAction = 'tenant.read' | 'tenant.manage' | 'users.manage' | 'conversations.read' | 'metrics.read' | 'channels.manage' | 'bot.manage' | 'plans.manage' | 'subscription.manage' | 'subscription.read'`
  - `canPerform(role: UserRole, action: PortalAction): boolean`

- [ ] **Step 1: Escribir los tests que fallan**

`user.entity.spec.ts`:
- `it('normalizes the email to trimmed lowercase')` → `User.create({...email: '  Ana@X.com '}).email === 'ana@x.com'`
- `it('rejects a tenant role without tenantId')` → `TENANT_OWNER` y `TENANT_AGENT` con `tenantId: null` lanzan `DomainError`
- `it('rejects a platform admin with a tenantId')` → lanza `DomainError`
- `it('rejects an empty name or an email without @')`
- `it('belongsTo is true only for its own tenant and false for admins')`

`portal-permissions.spec.ts` — tabla completa con `it.each`, que copia la tabla de permisos del spec §3:

| acción | ADMIN | OWNER | AGENT |
|---|---|---|---|
| tenant.read | ✔ | ✔ | ✔ |
| tenant.manage, users.manage, bot.manage, plans.manage, subscription.manage | ✔ | — | — |
| conversations.read, metrics.read | ✔ | ✔ | ✔ |
| channels.manage | ✔ | ✔ | — |
| subscription.read | ✔ | ✔ | — |

- [ ] **Step 2: Correr y verificar que fallan**

Run: `.claude/scripts/check.sh test src/domain/users`
Expected: FAIL (módulos inexistentes)

- [ ] **Step 3: Implementar** los tres archivos. `canPerform` es un `Record<PortalAction, readonly UserRole[]>`.

- [ ] **Step 4: Correr y verificar que pasan**

Run: `.claude/scripts/check.sh test src/domain/users` → PASS

- [ ] **Step 5: Validar**

Run: `.claude/scripts/check.sh ci` → verde

---

### Task 2: Persistencia de usuarios, hashing y primer administrador

**Files:**
- Modify: `prisma/schema.prisma` (enum `UserRole`, modelo `User` → tabla `users`; relación `Tenant.users`)
- Create: migración `portal_users`
- Create: `src/domain/ports/user-repository.port.ts`, `src/domain/ports/password-hasher.port.ts`, `src/domain/ports/credential-generator.port.ts`
- Create: `src/infrastructure/persistence/prisma-user.repository.ts`, `src/infrastructure/persistence/mappers/user.mapper.ts`
- Create: `src/infrastructure/auth/argon2-password-hasher.ts`, `src/infrastructure/auth/crypto-credential-generator.ts`, `src/infrastructure/auth/auth.module.ts`
- Create: `src/application/use-cases/portal-auth/create-first-admin.use-case.ts`, `scripts/create-admin.ts`
- Modify: `injection-tokens.ts`, `persistence.module.ts`, `package.json` (script `admin:create`), `src/domain/index.ts`, `src/application/index.ts`
- Test: `crypto-credential-generator.spec.ts`, `argon2-password-hasher.spec.ts`, `create-first-admin.use-case.spec.ts`, `user.mapper.spec.ts`

**Interfaces:**
- Consumes: `User`, `UserRole`, `normalizeEmail` (Task 1)
- Produces:
  - Prisma `User`: `id cuid`, `email @unique`, `name`, `passwordHash`, `role UserRole`, `tenantId String?` (FK `onDelete: Cascade`), `isActive @default(true)`, `mustChangePassword @default(true)`, `sessionVersion Int @default(0)`, `lastLoginAt DateTime?`, timestamps; `@@index([tenantId])`
  - `interface UserRepositoryPort { findById(id: string): Promise<User | null>; findByEmail(email: string): Promise<User | null>; list(filter: { tenantId?: string }): Promise<readonly User[]>; create(user: NewUser): Promise<User>; save(user: User): Promise<void>; countPlatformAdmins(): Promise<number> }` donde `NewUser = Omit<UserProps, 'id' | 'createdAt' | 'sessionVersion' | 'lastLoginAt'>`
  - `create` lanza `EmailAlreadyInUseError` (Task 4 lo mapea a 409) ante violación de único `P2002`
  - `interface PasswordHasherPort { hash(plain: string): Promise<string>; verify(hash: string, plain: string): Promise<boolean> }`
  - `interface CredentialGeneratorPort { temporaryPassword(): string; verifyToken(): string }` (verifyToken: 32 bytes hex)
  - Tokens: `USER_REPOSITORY_PORT`, `PASSWORD_HASHER_PORT`, `CREDENTIAL_GENERATOR_PORT`
  - `AuthModule` provee y exporta `PASSWORD_HASHER_PORT` y `CREDENTIAL_GENERATOR_PORT`
  - `CreateFirstAdminUseCase.execute(input: { email: string; name: string; password: string }): Promise<User>` — crea `PLATFORM_ADMIN` con `mustChangePassword: false`; lanza `AdminAlreadyExistsError` si `countPlatformAdmins() > 0`; exige contraseña ≥ 12 caracteres
  - `pnpm admin:create` → `ts-node --transpile-only scripts/create-admin.ts`, lee `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` del entorno, levanta un contexto Nest standalone (`NestFactory.createApplicationContext`) con los módulos necesarios y llama al caso de uso

- [ ] **Step 1: Instalar `argon2`** (`pnpm add argon2`, lo aprueba el desarrollador)
- [ ] **Step 2: Modelo Prisma + migración** `pnpm prisma migrate dev --create-only --name portal_users`, revisar el SQL, aplicar (aprobación del desarrollador). Verificar con `.claude/scripts/check.sh prisma`.
- [ ] **Step 3: Tests que fallan**
  - `crypto-credential-generator.spec.ts`: `temporaryPassword()` mide 16 y matchea `/^[A-Za-z0-9]{16}$/`; dos llamadas difieren; `verifyToken()` matchea `/^[0-9a-f]{64}$/`
  - `argon2-password-hasher.spec.ts`: `verify(await hash('s3cret-pass'), 's3cret-pass')` true, con otra contraseña false; el hash empieza con `$argon2id$`
  - `create-first-admin.use-case.spec.ts`: crea con rol `PLATFORM_ADMIN`, `tenantId: null`, `mustChangePassword: false` y contraseña hasheada; lanza `AdminAlreadyExistsError` si ya hay uno; lanza ante contraseña de 11 caracteres
  - `user.mapper.spec.ts`: fila Prisma → `User` con todos los campos
- [ ] **Step 4: Verificar que fallan** — `.claude/scripts/check.sh test src/infrastructure/auth src/application/use-cases/portal-auth src/infrastructure/persistence/mappers` → FAIL
- [ ] **Step 5: Implementar** puertos, adapters, mapper, repositorio, caso de uso, errores (`AdminAlreadyExistsError`, `EmailAlreadyInUseError` en `src/application/errors/portal.errors.ts`, exportado en el barrel) y el script.
- [ ] **Step 6: Verificar que pasan** — mismo comando → PASS
- [ ] **Step 7: Probar contra el stack** — `ADMIN_EMAIL=admin@local.test ADMIN_NAME=Admin ADMIN_PASSWORD=<12+> pnpm admin:create` crea la fila; segunda ejecución falla con `AdminAlreadyExistsError`.
- [ ] **Step 8: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 3: Login, sesión y cambio de contraseña

**Files:**
- Create: `src/application/use-cases/portal-auth/login.use-case.ts`, `change-password.use-case.ts`, `resolve-session-user.use-case.ts`
- Create: `src/interfaces/http/portal/portal.module.ts`, `session-cookie.ts`, `auth.controller.ts`, `parse-input.util.ts`
- Modify: `src/main.ts` (`app.use(cookieParser())`), `src/app.module.ts` (importar `PortalModule`), `core.module.ts` (registrar los casos de uso; importar `AuthModule`)
- Test: specs de los tres casos de uso, `session-cookie.spec.ts`, `auth.controller.spec.ts`, `parse-input.util.spec.ts`

**Interfaces:**
- Consumes: `UserRepositoryPort`, `PasswordHasherPort` (Task 2); `TenantRepositoryPort.findById`
- Produces:
  - `LoginUseCase.execute(email: string, password: string): Promise<User>` — normaliza email; usuario inexistente, contraseña incorrecta, usuario inactivo o empresa inactiva → `InvalidCredentialsError` (mismo error para no revelar cuál falló); si el usuario no existe igual corre un `verify` contra un hash fijo para igualar tiempos; actualiza `lastLoginAt`
  - `ResolveSessionUserUseCase.execute(userId: string, sessionVersion: number): Promise<User>` — lanza `SessionInvalidError` si no existe, está inactivo, su empresa está inactiva o `sessionVersion` no coincide
  - `ChangePasswordUseCase.execute(userId: string, currentPassword: string, newPassword: string): Promise<User>` — verifica la actual (`InvalidCredentialsError`), exige ≥ 12 caracteres y distinta de la actual (`WeakPasswordError`), guarda hash nuevo, `mustChangePassword = false`, **incrementa `sessionVersion`** (el controller emite cookie nueva)
  - `session-cookie.ts`: `SESSION_COOKIE = 'portal_session'`, `issueSessionCookie(res: Response, jwt: JwtService, user: User): Promise<void>`, `clearSessionCookie(res: Response): void`, `readSessionToken(req: Request): string | undefined`
  - `parseInput<T>(schema: ZodType<T>, value: unknown): T` → `BadRequestException` con los mensajes de zod
  - `toSessionView(user: User)` → `{ id, email, name, role, tenantId, mustChangePassword }` (exportada, la usan Tasks 4 y 12)
  - Endpoints (controller `portal/auth`):
    - `POST /portal/auth/login` body `{ email, password }` → 200 `{ user: SessionView }` + cookie. `@Throttle`: **10 / 15 min por IP** y **5 / 15 min por email** (tracker propio que usa `body.email` normalizado)
    - `POST /portal/auth/logout` → 204, borra cookie (sin sesión también responde 204)
    - `GET /portal/auth/me` → `{ user: SessionView }`
    - `POST /portal/auth/change-password` body `{ currentPassword, newPassword }` → `{ user }` + cookie nueva
  - `PortalModule` registra `JwtModule.registerAsync` (secret `PORTAL_JWT_SECRET`, `expiresIn: '8h'`) y `ThrottlerModule`

- [ ] **Step 1: Instalar** `pnpm add @nestjs/jwt cookie-parser @nestjs/throttler zod` y `pnpm add -D @types/cookie-parser` (aprobación del desarrollador)
- [ ] **Step 2: Tests que fallan**
  - `login.use-case.spec.ts`: ok devuelve el usuario y guarda `lastLoginAt`; email `' ANA@x.com '` encuentra `ana@x.com`; contraseña mala, usuario inactivo, empresa inactiva y usuario inexistente lanzan **todos** `InvalidCredentialsError`; con usuario inexistente se llama `hasher.verify` igual
  - `resolve-session-user.use-case.spec.ts`: ok; `sessionVersion` distinta, usuario inactivo, empresa inactiva → `SessionInvalidError`
  - `change-password.use-case.spec.ts`: ok baja `mustChangePassword` y sube `sessionVersion` en 1; actual incorrecta → `InvalidCredentialsError`; nueva de 11 caracteres o igual a la actual → `WeakPasswordError`
  - `session-cookie.spec.ts`: la cookie sale con `httpOnly: true`, `sameSite: 'strict'`, `path: '/portal'`, `maxAge: 8 * 60 * 60 * 1000`, `secure` solo con `NODE_ENV=production`, sin `domain`
  - `parse-input.util.spec.ts`: valor válido devuelve el parseado; inválido lanza `BadRequestException`
  - `auth.controller.spec.ts`: login responde `{ user }` sin `passwordHash`; logout sin cookie → 204
- [ ] **Step 3: Verificar que fallan** — `.claude/scripts/check.sh test portal-auth src/interfaces/http/portal` → FAIL
- [ ] **Step 4: Implementar** casos de uso, errores (`InvalidCredentialsError`, `SessionInvalidError`, `WeakPasswordError`), cookie, controller y módulo. `me` y `change-password` quedan protegidos recién en Task 4; mientras tanto el controller resuelve la sesión con `ResolveSessionUserUseCase`.
- [ ] **Step 5: Verificar que pasan** → PASS
- [ ] **Step 6: Probar contra el stack** con el admin de Task 2: `curl -c jar -H 'Content-Type: application/json' --data-binary @login.json localhost:3010/portal/auth/login` → 200 y `Set-Cookie: portal_session=…; Path=/portal; HttpOnly; SameSite=Strict`; `curl -b jar …/portal/auth/me` → el usuario.
- [ ] **Step 7: Validar** — `.claude/scripts/check.sh ci` → verde. Agregar `PORTAL_JWT_SECRET` a `.env.example`.

---

### Task 4: Guard de acceso (roles + aislamiento) y filtro de errores

**Files:**
- Create: `src/interfaces/http/portal/portal-access.decorator.ts`, `portal-access.guard.ts`, `portal-error.filter.ts`
- Modify: `portal.module.ts` (guard como `APP_GUARD` **solo** para controllers del portal: el guard ignora handlers sin metadata `PORTAL_CONTROLLER`), `auth.controller.ts` (aplicar el decorador)
- Test: `portal-access.guard.spec.ts`, `portal-error.filter.spec.ts`

**Interfaces:**
- Consumes: `ResolveSessionUserUseCase`, `readSessionToken`, `canPerform`, `PortalAction`
- Produces:
  - `@PortalController(path: string)` = `@Controller(path)` + metadata que marca el controller como del portal + `@UseFilters(PortalErrorFilter)`
  - `@PortalAccess(...actions: PortalAction[])`, `@PortalPublic()` (solo `login` y `logout`), `@AllowPendingPasswordChange()` (solo `me` y `change-password`)
  - El guard deja en `request.portalUser: User` el usuario resuelto; decorador de parámetro `@CurrentUser()` lo lee
  - Reglas del guard, en este orden:
    1. Handler de un controller del portal sin `@PortalAccess` ni `@PortalPublic` → **403** (deny-by-default)
    2. `@PortalPublic` → pasa
    3. Sin cookie, JWT inválido o vencido, `SessionInvalidError` → **401**
    4. `mustChangePassword` y el handler no tiene `@AllowPendingPasswordChange` → **403** `{ code: 'PASSWORD_CHANGE_REQUIRED' }`
    5. Alguna acción de `@PortalAccess` que el rol no puede → **403**
    6. Ruta con `:tenantId` y el usuario no es admin y `!user.belongsTo(tenantId)` → **404**
  - `PortalErrorFilter` mapea: `TenantNotFoundError`, `ConversationNotFoundError`, `UserNotFoundError`, `PlanNotFoundError`, `ToolNotFoundError` → 404; `EmailAlreadyInUseError`, `ToolNameTakenError`, `AdminAlreadyExistsError` → 409; `InvalidCredentialsError`, `SessionInvalidError` → 401; `WeakPasswordError`, `DomainError` → 400; resto → sin cambio

- [ ] **Step 1: Tests que fallan** (`portal-access.guard.spec.ts`, con `Reflector` real y un `ExecutionContext` armado a mano):
  - `it('denies with 403 a portal handler that declares no access')`
  - `it('lets @PortalPublic through without a cookie')`
  - `it('answers 401 without cookie, with a bad JWT and when the session is invalid')`
  - `it('answers 401 when the user was deactivated after login')` — `ResolveSessionUserUseCase` real con repo mock que devuelve el usuario inactivo
  - `it('answers 401 when the tenant was deactivated after login')`
  - `it('answers 401 when sessionVersion changed (password reset)')`
  - `it('answers 403 PASSWORD_CHANGE_REQUIRED unless the handler allows it')`
  - `it('answers 403 when an agent calls a channels.manage handler')`
  - `it('answers 404 when an owner of tenant A calls a route of tenant B')`
  - `it('lets a platform admin into any tenant route')`
  - `portal-error.filter.spec.ts`: un caso por fila del mapeo
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar** decoradores, guard y filtro; aplicar a `AuthController`.
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 5: Datos para métricas — derivaciones y leads

**Files:**
- Modify: `prisma/schema.prisma` (modelo `ConversationHandoff` → tabla `conversation_handoffs` con `@@index([tenantId, createdAt])`; `TenantWorkflowTool.countsAsLead Boolean @default(false)`; `AiToolExecutionLog.countedAsLead Boolean @default(false)` + `@@index([tenantId, createdAt])`)
- Create: migración `portal_metrics_data` con migración de datos en el SQL:
  - `UPDATE tenant_workflow_tools SET "countsAsLead" = true WHERE name = 'registrar_lead';`
  - `UPDATE ai_tool_execution_logs SET "countedAsLead" = true WHERE "toolName" = 'registrar_lead' AND succeeded;`
  - `INSERT INTO conversation_handoffs (id, "tenantId", "conversationId", "createdAt") SELECT id, "tenantId", "conversationId", "createdAt" FROM ai_tool_execution_logs WHERE "toolName" = 'escalate_to_human' AND succeeded;`
- Create: `src/domain/ports/conversation-handoff-repository.port.ts`, `src/infrastructure/persistence/prisma-conversation-handoff.repository.ts`
- Modify: `hand-off-to-human.use-case.ts`, `handoff.module.ts`, `ai-tool-handler.port.ts`, `http-workflow.tool.ts`, `workflow-tool-config.interface.ts` + su mapper, `ai-tool-execution-log-repository.port.ts`, `prisma-ai-tool-execution-log.repository.ts`, `execute-ai-tool-call.use-case.ts`
- Test: specs existentes de esos archivos + `prisma-conversation-handoff.repository.spec.ts` no hace falta (sin lógica)

**Interfaces:**
- Produces:
  - `interface ConversationHandoffRepositoryPort { record(entry: { tenantId: string; conversationId: string }): Promise<void> }`, token `CONVERSATION_HANDOFF_REPOSITORY_PORT`
  - `AIToolHandlerPort` gana `readonly countsAsLead?: boolean`; `HttpWorkflowTool` lo toma de `WorkflowToolConfig.countsAsLead: boolean`
  - `AIToolExecutionLogEntry` gana `readonly countedAsLead: boolean`
  - `ExecuteAIToolCallUseCase` registra `countedAsLead = result.succeeded && handler?.countsAsLead === true`

- [ ] **Step 1: Schema + migración** (create-only, pegar el SQL de datos de arriba al final, aplicar con aprobación)
- [ ] **Step 2: Tests que fallan**
  - `hand-off-to-human.use-case.spec.ts`: `HANDED_OFF` llama `handoffs.record({ tenantId: 'tenant_1', conversationId: 'conv_1' })` una vez; `ALREADY_WITH_HUMAN`, `NOT_FOUND` y `NOT_ALLOWED` no la llaman
  - `execute-ai-tool-call.use-case.spec.ts`: handler con `countsAsLead: true` y resultado exitoso → log con `countedAsLead: true`; mismo handler con resultado fallido → `false`; handler sin la propiedad → `false`; tool desconocida → `false`
  - `http-workflow.tool.spec.ts`: `countsAsLead` refleja la config
- [ ] **Step 3: Verificar que fallan** → FAIL
- [ ] **Step 4: Implementar** (actualizar los mocks de `HandOffToHumanUseCase` en specs que lo construyen)
- [ ] **Step 5: Verificar que pasan** → PASS
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 6: Conversaciones del portal

**Files:**
- Create: `src/domain/portal/conversation.read-model.ts`, `src/domain/ports/portal-conversation-query.port.ts`
- Create: `src/infrastructure/persistence/prisma-portal-conversation.query.ts`
- Create: `src/application/use-cases/portal-conversations/list-portal-conversations.use-case.ts`, `get-portal-conversation.use-case.ts`
- Create: `src/interfaces/http/portal/conversations.controller.ts`
- Test: specs de casos de uso, `prisma-portal-conversation.query.spec.ts` (con `PrismaService` mock: verifica que **todas** las consultas filtran por `tenantId`), `conversations.controller.spec.ts`

**Interfaces:**
- Produces:
  - `ConversationListFilter { search?: string; status?: ConversationStatus; channel?: ChannelType; onlyLeads?: boolean; cursor?: string; limit: number }` (limit 1–50, default 20)
  - `ConversationSummary { id; channel; contact: { externalId; displayName }; status; lastMessageAt: Date; lastMessagePreview: string | null; hasLead: boolean; hasHandoff: boolean }`
  - `ConversationTimelineItem = { kind: 'message'; id; direction; content: MessageContent; deliveryStatus; at: Date } | { kind: 'tool'; toolName; succeeded; countedAsLead; at: Date } | { kind: 'handoff'; at: Date }`
  - `interface PortalConversationQueryPort { list(tenantId: string, filter: ConversationListFilter): Promise<{ items: readonly ConversationSummary[]; nextCursor: string | null }>; detail(tenantId: string, conversationId: string): Promise<{ summary: ConversationSummary; timeline: readonly ConversationTimelineItem[] } | null> }`, token `PORTAL_CONVERSATION_QUERY_PORT`
  - Cursor: base64url de `${lastMessageAt.toISOString()}|${id}`, orden `lastMessageAt desc, id desc`; búsqueda `ILIKE` sobre `contactDisplayName` y `contactExternalId`
  - `GetPortalConversationUseCase` lanza `ConversationNotFoundError` cuando `detail` devuelve `null`
  - Endpoints `@PortalAccess('conversations.read')`: `GET /portal/tenants/:tenantId/conversations` (query validada con zod) y `GET /portal/tenants/:tenantId/conversations/:conversationId` → `{ conversation, timeline }` con fechas ISO

- [ ] **Step 1: Tests que fallan**
  - `list-portal-conversations.use-case.spec.ts`: aplica default `limit: 20`; rechaza `limit: 0` y `51`
  - `get-portal-conversation.use-case.spec.ts`: `null` → `ConversationNotFoundError`
  - `prisma-portal-conversation.query.spec.ts`: `detail('tenant_A', '<id de B>')` consulta con `where: { id, tenantId: 'tenant_A' }` y devuelve `null` cuando Prisma no encuentra (**Review Focus 1**); `list` incluye `tenantId` en el `where`; el timeline mezcla mensajes, tools y derivaciones ordenados por fecha
  - `conversations.controller.spec.ts`: query `onlyLeads=true` llega como boolean; `status=FOO` → 400
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — con el admin, `GET /portal/tenants/tenant_test_1/conversations?search=Laura` devuelve la conversación de Laura Gómez con `hasLead: true`; el detalle muestra el mensaje, la tool `registrar_lead` y la respuesta del bot.
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 7: Métricas

**Files:**
- Create: `src/domain/portal/metrics.read-model.ts`, `src/domain/ports/portal-metrics-query.port.ts`
- Create: `src/infrastructure/persistence/prisma-portal-metrics.query.ts` (SQL con `$queryRaw`)
- Create: `src/application/use-cases/portal-metrics/get-portal-metrics.use-case.ts`
- Create: `src/interfaces/http/portal/metrics.controller.ts`
- Test: `get-portal-metrics.use-case.spec.ts`, `metrics.controller.spec.ts`

**Interfaces:**
- Produces:
  - `MetricsPeriod { from: Date; to: Date; tz: string }`
  - `MetricsTotals { conversations: number; inboundMessages: number; leads: number; handoffs: number }`
  - `interface PortalMetricsQueryPort { totals(tenantId, period): Promise<MetricsTotals>; messagesPerDay(tenantId, period): Promise<readonly { day: string /* YYYY-MM-DD en tz */; inbound: number; botReplies: number }[]>; outcomes(tenantId, period): Promise<{ handedOff: number; lead: number; resolvedByBot: number }>; perChannel(tenantId, period): Promise<readonly { channel: ChannelType; conversations: number; leads: number; medianResponseSeconds: number | null }[]> }`, token `PORTAL_METRICS_QUERY_PORT`
  - Definiciones exactas: las de la tabla del spec §4.6 (copiarlas al JSDoc del puerto)
  - `GetPortalMetricsUseCase.execute(tenantId, period): Promise<PortalMetrics>` con `PortalMetrics = { period; totals; previousTotals; messagesPerDay; outcomes; perChannel }`; `previousTotals` = mismo largo inmediatamente antes de `from`
  - Endpoint `@PortalAccess('metrics.read')`: `GET /portal/tenants/:tenantId/metrics?from=YYYY-MM-DD&to=YYYY-MM-DD&tz=America/Mexico_City`. `from`/`to` son días en `tz`, ambos inclusive.
  - Validación (400): `tz` que `Intl.DateTimeFormat(undefined, { timeZone })` rechaza; `from > to`; rango > 366 días

- [ ] **Step 1: Tests que fallan** (**Review Focus 5**)
  - use case: `previousTotals` usa `[from − largo, from)`; pasa el período tal cual al puerto
  - controller: `tz=Mars/Base` → 400; `from` posterior a `to` → 400; 367 días → 400; `from=2026-11-01&to=2026-11-01&tz=America/Mexico_City` → período `2026-11-01T06:00:00Z` a `2026-11-02T06:00:00Z` (exclusivo)
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar.** Agrupar por día con `date_trunc('day', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE $tz)`. Mediana con `percentile_cont(0.5)`. Cada SQL filtra por `"tenantId" = $1`.
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — `GET …/tenant_test_1/metrics?from=…&to=…&tz=America/Mexico_City` devuelve números coherentes con los datos de prueba (contar a mano con `psql` una métrica: mensajes `INBOUND` del período). Medir el tiempo: < 1 s.
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 8: Cifrado de secretos

**Files:**
- Create: `src/infrastructure/shared/secret-cipher.ts`, `scripts/encrypt-secrets.ts`
- Modify: `src/infrastructure/persistence/mappers/tenant.mapper.ts` (descifrar credenciales), `mappers/workflow-tool-config.mapper.ts` (descifrar `webhookSecret`), `src/infrastructure/handoff/webhook-handoff-notifier.adapter.ts` (descifrar `handoffWebhookSecret`), repos que los usan (inyectar `SecretCipher`), `prisma/seed.ts` (guardar cifrado), `package.json` (`secrets:encrypt`), `.env.example`
- Test: `secret-cipher.spec.ts`, specs existentes de mappers/notifier

**Interfaces:**
- Produces:
  - `@Injectable() class SecretCipher { encrypt(plain: string): string; decrypt(stored: string): string; isEncrypted(stored: string): boolean }` — clave de `CREDENTIALS_ENCRYPTION_KEY` (`getOrThrow`, debe decodificar a 32 bytes o falla al arrancar). `decrypt` de un valor sin prefijo `enc:v1:` lo devuelve tal cual y loguea un warning **sin el valor** (filas viejas hasta correr el script).
  - `encryptCredentials(c: Record<string, string>, cipher): Record<string, string>` y `decryptCredentials(...)` — cifran cada valor, las claves quedan en claro
  - `maskSecret(value: string): string` (regla de Global Constraints)
  - `SharedModule` (o `PersistenceModule`) provee y exporta `SecretCipher`
  - `pnpm secrets:encrypt` → cifra credenciales de canal, `handoffWebhookSecret` y `webhookSecret` que todavía no tengan prefijo; idempotente; imprime cuántas filas tocó, nunca valores

- [ ] **Step 1: Tests que fallan**
  - `secret-cipher.spec.ts`: ida y vuelta; dos `encrypt` del mismo texto difieren (IV aleatorio); el resultado empieza con `enc:v1:`; ciphertext alterado → lanza un error **cuyo mensaje no contiene** el texto plano ni la clave (**Review Focus 3**); clave de 31 bytes → el constructor lanza; valor legado sin prefijo → se devuelve tal cual
  - `maskSecret`: `'abcd1234efgh'` → `'••••efgh'`; `'short'` → `'••••'`
  - mappers/notifier: reciben el valor cifrado y entregan el plano al dominio / al header
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — generar clave (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`), agregarla al `.env` (lo hace el desarrollador), `pnpm secrets:encrypt` (tocó N filas), segunda corrida (0 filas), mandar el mensaje firmado del README y comprobar que el bot responde y que `registrar_lead` llega a n8n (descifrado correcto en webhook, firma y tool).
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 9: Prompt por empresa

**Files:**
- Modify: `prisma/schema.prisma` (`Tenant.aiSystemPrompt String @default("")`; quitar de `TenantChannelConfig`)
- Create: migración `tenant_ai_prompt`:
  1. `ALTER TABLE tenants ADD COLUMN "aiSystemPrompt" TEXT NOT NULL DEFAULT '';`
  2. `UPDATE tenants t SET "aiSystemPrompt" = c."aiSystemPrompt" FROM (SELECT DISTINCT ON ("tenantId") "tenantId", "aiSystemPrompt" FROM tenant_channel_configs ORDER BY "tenantId", (channel = 'WHATSAPP') DESC, "createdAt") c WHERE c."tenantId" = t.id;`
  3. `ALTER TABLE tenant_channel_configs DROP COLUMN "aiSystemPrompt";`
- Modify: `prisma-tenant.repository.ts` (`findChannelContext` incluye `tenant` y toma el prompt de ahí), `tenant.mapper.ts`, `prisma/seed.ts`
- Test: `tenant.mapper.spec.ts` / `prisma-tenant.repository.spec.ts`

**Interfaces:**
- Consumes/Produces: `TenantChannelContext.aiSystemPrompt` sin cambios de forma (ahora viene de la empresa)

- [ ] **Step 1: Test que falla** — el contexto de canal toma `aiSystemPrompt` de la fila de empresa incluida
- [ ] **Step 2: Verificar que falla** → FAIL
- [ ] **Step 3: Schema + migración** (create-only, reemplazar el SQL por los 3 pasos, **probar antes sobre una copia de la base**: `pg_dump` de `bot_automation` restaurado en `bot_automation_copy` — comandos para el desarrollador). Aplicar con aprobación.
- [ ] **Step 4: Implementar** repo/mapper/seed
- [ ] **Step 5: Verificar que pasa** → PASS
- [ ] **Step 6: Probar contra el stack** — prueba de aceptación de 6 preguntas del README (sección "Business knowledge") con el modelo del piloto: mismas respuestas que antes.
- [ ] **Step 7: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 10: Canales del portal

**Files:**
- Create: `src/domain/portal/channel.read-model.ts`, `src/domain/ports/channel-config-repository.port.ts`, `src/domain/ports/channel-connection-tester.port.ts`
- Create: `src/infrastructure/persistence/prisma-channel-config.repository.ts`, `src/infrastructure/channels/shared/graph-api-connection-tester.ts`
- Create: `src/application/use-cases/portal-channels/list-channels.use-case.ts`, `save-channel.use-case.ts`, `set-channel-active.use-case.ts`, `test-channel-connection.use-case.ts`
- Create: `src/interfaces/http/portal/channels.controller.ts`
- Test: specs de cada caso de uso, `graph-api-connection-tester.spec.ts`, `channels.controller.spec.ts`

**Interfaces:**
- Produces:
  - Campos por canal (constante en dominio `CHANNEL_CREDENTIAL_FIELDS`): `WHATSAPP: { public: ['phoneNumberId'], secret: ['accessToken', 'appSecret'] }`, `INSTAGRAM: { public: ['instagramAccountId'], secret: ['accessToken', 'appSecret'] }`. `verifyToken` lo genera el sistema y no se edita.
  - `ChannelView { channel; isConfigured: boolean; isActive: boolean; publicFields: Record<string, string>; maskedSecrets: Record<string, string>; webhook: { callbackUrl: string; verifyToken: string } | null }` — `callbackUrl = ${PUBLIC_API_BASE_URL}/webhooks/${channel.toLowerCase()}/${tenantId}`; `verifyToken` se muestra completo (lo necesita Meta y no da acceso a nada)
  - `interface ChannelConfigRepositoryPort { list(tenantId): Promise<readonly StoredChannelConfig[]>; find(tenantId, channel): Promise<StoredChannelConfig | null>; upsert(tenantId, channel, credentials: Record<string, string>): Promise<void>; setActive(tenantId, channel, isActive): Promise<void> }` con `StoredChannelConfig { channel; credentials: Record<string, string> /* descifradas */; isActive }`
  - `SaveChannelUseCase.execute(tenantId, channel, input: { publicFields: Record<string,string>; secrets: Record<string,string> }): Promise<ChannelView>` — canal nuevo: todos los campos obligatorios y se genera `verifyToken`; existente: secreto vacío o ausente = conservar
  - `interface ChannelConnectionTesterPort { test(channel, credentials): Promise<{ ok: true } | { ok: false; reason: string }> }` — WhatsApp `GET ${GRAPH_API_BASE_URL}/${phoneNumberId}?fields=id` con `Authorization: Bearer`; Instagram `GET …/${instagramAccountId}?fields=id`; timeout 10 s; `reason` es el mensaje de error de Graph (sin token)
  - Endpoints `@PortalAccess('channels.manage')`: `GET /portal/tenants/:tenantId/channels` → `{ channels: ChannelView[] }` (siempre WHATSAPP e INSTAGRAM, configurados o no); `PUT …/channels/:channel`; `PATCH …/channels/:channel` body `{ isActive }`; `POST …/channels/:channel/test`
  - Antes de implementar, verificar en `instagram-channel.adapter.ts` qué id usa para enviar; si no es `instagramAccountId`, usar ese nombre y ajustar la constante

- [ ] **Step 1: Tests que fallan**
  - `save-channel.use-case.spec.ts`: canal nuevo sin `appSecret` → `DomainError`; canal nuevo genera `verifyToken` con `CredentialGeneratorPort`; update con `accessToken: ''` conserva el anterior y cambia `phoneNumberId`; la `ChannelView` devuelta trae `maskedSecrets.accessToken === '••••' + últimos 4` y **ningún campo con el secreto completo** (**Review Focus 3**: serializar a JSON y verificar que no contiene el token)
  - `list-channels.use-case.spec.ts`: devuelve los dos canales; uno sin configurar con `isConfigured: false` y `webhook: null`
  - `graph-api-connection-tester.spec.ts`: 200 → ok; 401 de Graph → `{ ok: false, reason }` y `reason` no contiene el token
  - `channels.controller.spec.ts`: `:channel` inválido → 400
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — listar canales de `tenant_test_1`; actualizar `phoneNumberId` con secretos vacíos y comprobar que el bot sigue respondiendo el mensaje firmado (secretos conservados). `PUBLIC_API_BASE_URL` al `.env.example`.
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 11: Empresas

**Files:**
- Create: `src/domain/portal/tenant.read-model.ts`, `src/domain/ports/tenant-admin-repository.port.ts`
- Create: `src/infrastructure/persistence/prisma-tenant-admin.repository.ts`
- Create: `src/application/use-cases/portal-tenants/list-tenants.use-case.ts`, `create-tenant.use-case.ts`, `get-tenant.use-case.ts`, `update-tenant.use-case.ts`
- Create: `src/interfaces/http/portal/tenants.controller.ts`
- Test: specs de casos de uso y controller

**Interfaces:**
- Produces:
  - `TenantListItem { id; name; isActive; channels: ChannelType[]; userCount: number; conversationsLast30Days: number; subscription: SubscriptionSummary | null }` (`SubscriptionSummary` la define Task 14; hasta entonces `null`)
  - `TenantAdminView { id; name; isActive; aiSystemPrompt; handoffWebhookUrl: string | null; handoffWebhookSecretMasked: string | null; channels: ChannelType[]; subscription: SubscriptionSummary | null }`
  - `TenantMemberView { id; name; isActive; channels: ChannelType[]; subscription: SubscriptionSummary | null }` — `subscription` va solo si el rol puede `subscription.read` (Dueño sí, Agente `null`)
  - `interface TenantAdminRepositoryPort { list(): Promise<readonly TenantListItem[]>; findDetails(tenantId): Promise<TenantAdminView | null>; create(input: { name: string }): Promise<{ id: string }>; update(tenantId, patch: TenantPatch): Promise<void> }`, `TenantPatch { name?; isActive?; aiSystemPrompt?; handoffWebhookUrl?: string | null; handoffWebhookSecret?: string }` (secreto vacío = conservar; cifrado en el repo)
  - `GetTenantUseCase.execute(user: User, tenantId): Promise<TenantAdminView | TenantMemberView>` — admin recibe la vista completa
  - Endpoints: `GET /portal/tenants` y `POST /portal/tenants` (`tenant.manage`); `GET /portal/tenants/:tenantId` (`tenant.read`); `PATCH /portal/tenants/:tenantId` (`tenant.manage`; `handoffWebhookUrl` debe ser `https://` o `http://localhost…`, `aiSystemPrompt` ≤ 20000 caracteres)
  - Desactivar no necesita lógica extra: `isActive=false` ya corta bot (`ResolveTenantContextUseCase`) y portal (`ResolveSessionUserUseCase`). La confirmación fuerte es del frontend.

- [ ] **Step 1: Tests que fallan**
  - `get-tenant.use-case.spec.ts`: admin → vista con `aiSystemPrompt`; Dueño → vista sin `aiSystemPrompt` ni webhook (verificar que las claves no existen) y con `subscription`; Agente → `subscription: null`
  - `update-tenant.use-case.spec.ts`: `handoffWebhookSecret: ''` no se envía al repo; nombre vacío → `DomainError`
  - `tenants.controller.spec.ts`: `handoffWebhookUrl: 'ftp://x'` → 400; la respuesta de admin trae `handoffWebhookSecretMasked`, nunca el secreto
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — crear "Empresa prueba portal", desactivarla y reactivarla; desactivar `tenant_test_1` hace que el mensaje firmado no reciba respuesta (log `TenantInactiveError`); reactivarla.
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 12: Usuarios

**Files:**
- Create: `src/application/use-cases/portal-users/list-users.use-case.ts`, `create-user.use-case.ts`, `update-user.use-case.ts`, `reset-password.use-case.ts`
- Create: `src/interfaces/http/portal/users.controller.ts`
- Test: specs de casos de uso y controller

**Interfaces:**
- Consumes: `UserRepositoryPort`, `PasswordHasherPort`, `CredentialGeneratorPort`, `TenantRepositoryPort.findById`
- Produces:
  - `UserView { id; email; name; role; tenantId; tenantName: string | null; isActive; mustChangePassword; lastLoginAt: string | null }`
  - `CreateUserUseCase.execute(input: { email; name; role; tenantId: string | null }): Promise<{ user: User; temporaryPassword: string }>` — empresa inexistente → `TenantNotFoundError`; `mustChangePassword: true`
  - `UpdateUserUseCase.execute(actor: User, userId, patch: { name?; role?; tenantId?: string | null; isActive? })` — revalida invariantes con `User.create`; el actor no puede desactivarse ni quitarse el rol admin a sí mismo (`DomainError`); cambiar rol/empresa/desactivar **incrementa `sessionVersion`**
  - `ResetPasswordUseCase.execute(userId): Promise<{ temporaryPassword: string }>` — nuevo hash, `mustChangePassword: true`, `sessionVersion + 1`
  - Endpoints `@PortalAccess('users.manage')`: `GET /portal/users?tenantId=`, `POST /portal/users` → `{ user: UserView, temporaryPassword }`, `PATCH /portal/users/:userId` → `{ user }`, `POST /portal/users/:userId/reset-password` → `{ temporaryPassword }`

- [ ] **Step 1: Tests que fallan**
  - `create-user.use-case.spec.ts`: devuelve contraseña temporal y guarda solo el hash; email `' Ana@X.com '` se guarda `ana@x.com`; repo que lanza `EmailAlreadyInUseError` se propaga (**Review Focus 4**); Dueño sin empresa → `DomainError`
  - `update-user.use-case.spec.ts`: desactivar sube `sessionVersion`; el admin desactivándose a sí mismo → `DomainError`
  - `reset-password.use-case.spec.ts`: `mustChangePassword: true`, `sessionVersion + 1`
  - `users.controller.spec.ts`: ninguna respuesta incluye `passwordHash`
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — crear un Dueño de `tenant_test_1`, loguearse con la temporal (`me` ok, `GET …/conversations` → 403 `PASSWORD_CHANGE_REQUIRED`), cambiar contraseña, ver conversaciones; pedir `/portal/tenants/<otra empresa>/conversations` → 404; crear Agente y pedir `GET …/channels` → 403; resetear la contraseña del Dueño → su cookie vieja da 401.
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 13: Tools de cada empresa

**Files:**
- Create: `src/domain/ports/workflow-tool-admin-repository.port.ts`, `src/infrastructure/persistence/prisma-workflow-tool-admin.repository.ts`
- Create: `src/application/use-cases/portal-tools/list-tools.use-case.ts`, `save-tool.use-case.ts`, `delete-tool.use-case.ts`
- Create: `src/interfaces/http/portal/tools.controller.ts`
- Test: specs de casos de uso y controller

**Interfaces:**
- Produces:
  - `ToolView { id; name; description; parametersSchema; webhookUrl; webhookSecretMasked; timeoutMs; isActive; countsAsLead }`
  - `interface WorkflowToolAdminRepositoryPort { list(tenantId); find(tenantId, toolId); create(tenantId, input: ToolInput); update(tenantId, toolId, patch: Partial<ToolInput>); delete(tenantId, toolId) }` — `ToolInput { name; description; parametersSchema; webhookUrl; webhookSecret; timeoutMs; isActive; countsAsLead }`; nombre duplicado → `ToolNameTakenError`; no encontrado → `ToolNotFoundError`
  - Validaciones en `SaveToolUseCase`: `name` `/^[a-zA-Z0-9_-]{1,64}$/`; no puede ser el nombre de una tool built-in (agregar `AiToolHandlerRegistryService.builtInToolNames(): readonly string[]`, con test); `parametersSchema.type === 'object'`; `timeoutMs` 1000–30000; secreto vacío en update = conservar
  - Endpoints `@PortalAccess('bot.manage')`: `GET/POST /portal/tenants/:tenantId/tools`, `PATCH/DELETE /portal/tenants/:tenantId/tools/:toolId`

- [ ] **Step 1: Tests que fallan** — nombre `'escalate_to_human'` → `DomainError`; `'mi tool'` → `DomainError`; schema `type: 'array'` → `DomainError`; update con secreto vacío lo conserva; la vista nunca trae el secreto completo; `toolId` de otra empresa → `ToolNotFoundError` (repo filtra por `tenantId`)
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — listar tools de `tenant_test_1` (`registrar_lead` con `countsAsLead: true`)
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 14: Planes, suscripciones y pagos

**Files:**
- Create: `src/domain/subscriptions/subscription-status.ts`, `src/domain/ports/plan-repository.port.ts`, `src/domain/ports/subscription-repository.port.ts`
- Modify: `prisma/schema.prisma` (modelos `Plan`/`plans`, `TenantSubscription`/`tenant_subscriptions` con `tenantId @unique`, `SubscriptionPayment`/`subscription_payments` con `@@index([tenantId, paidAt])`); migración `subscriptions`
- Create: repos Prisma, casos de uso en `src/application/use-cases/subscriptions/` (`manage-plans`, `set-subscription`, `record-payment`, `list-payments`), `plans.controller.ts`, `subscriptions.controller.ts`
- Modify: `prisma-tenant-admin.repository.ts` y `get-tenant.use-case.ts` (llenar `subscription`)
- Test: `subscription-status.spec.ts`, specs de casos de uso y controllers

**Interfaces:**
- Produces:
  - `enum SubscriptionStatus { ACTIVE = 'ACTIVE', EXPIRING = 'EXPIRING', GRACE = 'GRACE', EXPIRED = 'EXPIRED' }`
  - `subscriptionStatusAt(expiresAt: Date, now: Date, graceDays: number, warnDays = 7): SubscriptionStatus` — reglas exactas de la tabla del spec §4.7
  - `SubscriptionSummary { planName: string; expiresAt: string; status: SubscriptionStatus; suspendsAt: string /* expiresAt + graceDays */ }`
  - Prisma: `Plan { id; name @unique; monthlyPrice Decimal(10,2); currency String @default("USD"); description String @default(""); isActive; timestamps }`; `TenantSubscription { id; tenantId @unique; planId; startsAt; expiresAt; notes String @default(""); timestamps }`; `SubscriptionPayment { id; tenantId; amount Decimal(10,2); currency; paidAt; periodFrom; periodTo; note String @default(""); recordedByUserId; createdAt }`
  - `RecordPaymentUseCase.execute(actor: User, tenantId, input: { amount; currency; paidAt; periodFrom; periodTo; note? })` — exige suscripción existente (`SubscriptionNotFoundError` → 404 agregado al filtro); `periodTo > periodFrom`; en una transacción guarda el pago y pone `expiresAt = periodTo`; **no** toca `Tenant.isActive`
  - `graceDays` de `SUBSCRIPTION_GRACE_DAYS` (default 10), inyectado como valor (`SUBSCRIPTION_GRACE_DAYS` token con `useFactory` en el módulo)
  - Endpoints: `GET/POST /portal/plans`, `PATCH /portal/plans/:planId` (`plans.manage`); `PUT /portal/tenants/:tenantId/subscription` body `{ planId, startsAt, expiresAt, notes? }` y `GET/POST /portal/tenants/:tenantId/subscription/payments` (`subscription.manage`)

- [ ] **Step 1: Tests que fallan**
  - `subscription-status.spec.ts` con `expiresAt = 2026-12-31T00:00Z`, gracia 10: `2026-12-23` → `ACTIVE`; `2026-12-24T00:00Z` → `EXPIRING`; `2026-12-31T00:00Z` → `GRACE`; `2027-01-09T23:59Z` → `GRACE`; `2027-01-10T00:00Z` → `EXPIRED`
  - `record-payment.use-case.spec.ts`: mueve `expiresAt` a `periodTo`; `periodTo <= periodFrom` → `DomainError`; no llama a nada que reactive la empresa; sin suscripción → `SubscriptionNotFoundError`
  - `get-tenant.use-case.spec.ts` (ampliar): Dueño recibe `subscription.status` calculado; empresa sin suscripción → `subscription: null`
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Schema + migración** (create-only, aplicar con aprobación)
- [ ] **Step 4: Implementar**
- [ ] **Step 5: Verificar que pasan** → PASS
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 15: Desactivación automática por vencimiento

**Files:**
- Create: `src/application/use-cases/subscriptions/deactivate-expired-tenants.use-case.ts`
- Create: `src/infrastructure/queue/subscription-expiry.processor.ts`; constante `MAINTENANCE_QUEUE = 'maintenance'` en `queue-names.constant.ts`
- Modify: `queue.module.ts` (registrar la cola, el processor y el scheduler en `onModuleInit`)
- Test: `deactivate-expired-tenants.use-case.spec.ts`, `subscription-expiry.processor.spec.ts`

**Interfaces:**
- Consumes: `SubscriptionRepositoryPort.listTenantsExpiredBefore(cutoff: Date): Promise<readonly { tenantId: string; expiresAt: Date }[]>` (agregar al puerto de Task 14; solo empresas **activas**), `TenantAdminRepositoryPort.update`
- Produces:
  - `DeactivateExpiredTenantsUseCase.execute(now: Date): Promise<{ deactivated: readonly string[] }>` — `cutoff = now − graceDays`; desactiva cada empresa devuelta y loguea `Tenant <id> deactivated: subscription expired on <fecha>, grace of <n> days elapsed.`
  - Scheduler: `queue.upsertJobScheduler('subscription-expiry', { pattern: '0 6 * * *' }, { name: 'deactivate-expired' })` (06:00 UTC, una vez al día)

- [ ] **Step 1: Tests que fallan** — con gracia 10 y `now = 2027-01-10T06:00Z` pide `cutoff = 2026-12-31T06:00Z` y desactiva las devueltas; sin empresas no llama `update`; correrlo dos veces con el repo ya actualizado no desactiva nada nuevo (idempotente); el processor llama al caso de uso con la hora actual
- [ ] **Step 2: Verificar que fallan** → FAIL
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Verificar que pasan** → PASS
- [ ] **Step 5: Probar contra el stack** — crear plan y suscripción para "Empresa prueba portal" con `expiresAt` hace 11 días, disparar el job a mano (`queue.add('deactivate-expired', {})` desde un script o adelantar el patrón) y verificar que la empresa quedó inactiva y que el log tiene la línea; `tenant_test_1` (sin suscripción) sigue activa.
- [ ] **Step 6: Validar** — `.claude/scripts/check.sh ci` → verde

---

### Task 16: Documentación y prueba de punta a punta

**Files:**
- Modify: `README.md` (sección "Admin portal API": roles, cookie, tabla de endpoints con request/response, errores 401/403/404/409; variables nuevas; `pnpm admin:create`, `pnpm secrets:encrypt`), `.env.example`, `.claude/knowledge/arquitectura.md` (reglas: deny-by-default del guard, 404 para otra empresa, secretos solo se descifran en persistencia y salen enmascarados, puertos de consulta del portal separados de los del bot)

- [ ] **Step 1: Escribir la documentación**
- [ ] **Step 2: Recorrido de punta a punta contra el stack** con un Dueño y un Agente nuevos: login → cambio de contraseña → métricas → conversaciones → canales (Dueño) → 403 de canales (Agente) → 404 de otra empresa → desactivar la empresa → 401.
- [ ] **Step 3: Validar** — `.claude/scripts/check.sh ci` → verde
- [ ] **Step 4: Actualizar el handoff** con la skill `handoff`
