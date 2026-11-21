# Motor de IA por empresa — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que cada empresa pueda usar su propio proveedor y modelo de IA (OpenAI, Claude, Gemini, Groq, OpenRouter, Ollama u otro compatible) con sus credenciales, configurado y probado desde el portal.

**Architecture:** tabla `TenantAiConfig` 1 a 1 con `Tenant`; el singleton `AI_ENGINE_PORT` se reemplaza por un `AiEngineResolver` que, por mensaje, devuelve el motor de la empresa (o el de la plataforma si no tiene). Dos familias de motor: compatible con OpenAI (el adaptador actual, ahora con conexión por constructor) y Anthropic nativo. Portal: 3 endpoints admin y una tarjeta "Motor de IA" en Configuración del bot.

**Tech Stack:** NestJS 10, Prisma 5, `openai` SDK, `@anthropic-ai/sdk` (nuevo), Jest; React 18 + TanStack Query + Zod + Vitest/MSW.

**Spec:** `docs/superpowers/specs/2026-11-18-motor-ia-por-empresa-design.md`

## Global Constraints

- Capas y reglas de `.claude/knowledge/arquitectura-api.md` y `arquitectura-web.md`; tests junto al archivo; test primero.
- Empresas sin `TenantAiConfig`: comportamiento idéntico al actual, incluido `AI_ENGINE_PROVIDER=mock`.
- API key cifrada con `SecretCipher`; respuestas solo con `maskSecret` (`••••` + últimos 4); key vacía/ausente al guardar conserva la guardada; nunca en logs, URLs, caché del front ni `localStorage`.
- La key se lee en el worker: nunca viaja en el job de BullMQ.
- URL base solo para `OLLAMA` y `OPENAI_COMPATIBLE`; `https://` y host público; `AI_ALLOW_PRIVATE_BASE_URLS=true` la habilita para desarrollo.
- Claude: adaptador nativo, sin `temperature`/`top_p`, `tool_choice` `auto`; `stop_reason: "refusal"` → `NO_ACTION`.
- Sin fallback al motor de la plataforma cuando falla el de la empresa.
- Solo el admin: acción de permisos `bot.manage` (ya existe en ambos espejos).
- **La IA no commitea, no migra y no instala dependencias**: los pasos "Checkpoint" listan los comandos para el desarrollador (`prisma migrate dev`, `pnpm add`, `git`).
- Validación final: `.claude/scripts/check.sh all ci` en verde.

## Review Focus

- **Key que el proveedor rechaza al primer mensaje real** (no en la prueba): se registra `lastError` y el portal lo muestra; el mensaje queda sin respuesta, no se reintenta 5 veces. → test en Task 5.
- **Cambiar de proveedor sin re-escribir la key** (p. ej. de OpenAI a Claude dejando la key vacía): se rechaza con 400 en `apiKey`, la key de un proveedor no se reutiliza en otro. → test en Task 6.
- **Volver a "Plataforma"** borra la fila y el próximo mensaje usa el `.env` (sin caché vieja). → tests en Tasks 3 y 6.
- **URL base con hostname que resuelve a IP interna** (p. ej. `https://interno.miempresa.com` → `10.0.0.5`): se rechaza al guardar y al llamar. → tests en Task 2.
- **Historial con resultados de tools al usar Claude** (segunda vuelta del loop de tools): el request es válido para la API de Anthropic. → test en Task 4.

---

## Archivos

**Backend (`apps/api`)**
- `prisma/schema.prisma` — enum `AiProvider`, modelo `TenantAiConfig`, relación en `Tenant`.
- `src/domain/ai/ai-provider.ts` — `AiProvider`, `AI_PROVIDER_BASE_URL`, `providerNeedsBaseUrl`, `providerNeedsApiKey`, `providerFamily`.
- `src/domain/ai/ai-engine-connection.ts` — `AiEngineConnection`.
- `src/domain/ports/tenant-ai-config-repository.port.ts` — `StoredTenantAiConfig`, `TenantAiConfigRepositoryPort`.
- `src/infrastructure/persistence/prisma-tenant-ai-config.repository.ts`.
- `src/infrastructure/ai/network/public-base-url.ts` — guard SSRF + `fetch` con verificación.
- `src/infrastructure/ai/openai/openai-compatible.engine.ts` — reemplaza a `openai-ai-engine.adapter.ts`.
- `src/infrastructure/ai/anthropic/anthropic.engine.ts`, `anthropic-message.mapper.ts`, `anthropic-error.util.ts`.
- `src/infrastructure/ai/ai-engine.factory.ts` — `AiEngineFactory` (implementa `AiEngineFactoryPort`).
- `src/application/services/ai-engine-resolver.service.ts` — `AiEngineResolver` + caché.
- `src/application/services/error-recording-engine.ts` — decorador que registra `lastError`.
- `src/application/use-cases/portal-ai-engine/` — `get-ai-engine`, `save-ai-engine`, `test-ai-engine` + `ai-engine-view.ts`.
- `src/interfaces/http/portal/ai-engine.controller.ts`.
- `src/infrastructure/ai/ai.module.ts`, `process-inbound-message.use-case.ts`, `portal.module.ts`, `README.md`.

**Frontend (`apps/web`)**
- `src/domain/ai-engine.ts` (+ test), `src/application/ports/ai-engine.port.ts`, `services.ts`.
- `src/infrastructure/http/dto/ai-engine.schema.ts`, `ai-engine.api.ts`, `create-services.ts`.
- `src/ui/pages/bot/ai-engine-form.tsx`, `bot-page.tsx`, `bot-page.test.tsx`, `src/test/api-mocks.ts`.

---

### Task 1: Modelo de datos, dominio y repositorio

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `src/domain/ai/ai-provider.ts`, `src/domain/ai/ai-provider.spec.ts`, `src/domain/ai/ai-engine-connection.ts`, `src/domain/ports/tenant-ai-config-repository.port.ts`, `src/infrastructure/persistence/prisma-tenant-ai-config.repository.ts`
- Modify: barrels de `domain`, `application/ports/injection-tokens.ts` (`TENANT_AI_CONFIG_REPOSITORY_PORT`), módulo de persistencia que registra repositorios.

**Interfaces:**
- Produces:
  - `enum AiProvider { OPENAI, ANTHROPIC, GEMINI, GROQ, OPENROUTER, OLLAMA, OPENAI_COMPATIBLE }` (valores string iguales a la clave).
  - `AI_PROVIDER_BASE_URL: Readonly<Partial<Record<AiProvider, string>>>` con las URLs del spec §4.2 (OpenAI, Gemini, Groq, OpenRouter; Anthropic sin entrada: usa la del SDK).
  - `providerNeedsBaseUrl(p): boolean` — `true` solo OLLAMA y OPENAI_COMPATIBLE.
  - `providerNeedsApiKey(p): boolean` — `false` solo OLLAMA y OPENAI_COMPATIBLE.
  - `providerFamily(p): 'openai-compatible' | 'anthropic'`.
  - `interface AiEngineConnection { provider: AiProvider; model: string; baseUrl: string | null; apiKey: string | null }` (readonly).
  - `interface StoredTenantAiConfig extends AiEngineConnection { tenantId: string; lastError: { at: Date; message: string } | null; updatedAt: Date }`.
  - `TenantAiConfigRepositoryPort`: `find(tenantId): Promise<StoredTenantAiConfig | null>` (key descifrada), `upsert(tenantId, input: { provider; model; baseUrl: string | null; apiKey?: string }): Promise<StoredTenantAiConfig>` (sin `apiKey` conserva la guardada; limpia `lastError`), `remove(tenantId): Promise<void>`, `recordError(tenantId, message: string): Promise<void>`.

- [ ] **Step 1: Schema.** Enum `AiProvider` y modelo `TenantAiConfig` exactamente como el spec §4.1; `Tenant.aiConfig TenantAiConfig?`. El hook corre `prisma format` + `prisma validate`.
- [ ] **Step 2: Checkpoint (desarrollador).** `pnpm --filter @bot-automation/api exec prisma migrate dev --name tenant_ai_config`. Esperar confirmación antes de seguir.
- [ ] **Step 3: Test que falla** `ai-provider.spec.ts`:
  - `providerNeedsBaseUrl(OLLAMA)` y `(OPENAI_COMPATIBLE)` → `true`; `(ANTHROPIC)`, `(GEMINI)` → `false`.
  - `providerNeedsApiKey(OLLAMA)` → `false`; `(ANTHROPIC)` → `true`.
  - `providerFamily(ANTHROPIC)` → `'anthropic'`; `(GEMINI)` → `'openai-compatible'`.
  - `AI_PROVIDER_BASE_URL[GEMINI]` → `'https://generativelanguage.googleapis.com/v1beta/openai/'`.
- [ ] **Step 4:** correr `pnpm --filter @bot-automation/api test -- ai-provider` → FAIL.
- [ ] **Step 5:** implementar `ai-provider.ts`, `ai-engine-connection.ts`, el puerto y `PrismaTenantAiConfigRepository` (patrón de `PrismaChannelConfigRepository`: `SecretCipher.encrypt/decrypt`, mapper de enum Prisma ↔ dominio).
- [ ] **Step 6:** test en verde; `.claude/scripts/check.sh api types`.
- [ ] **Step 7: Checkpoint (desarrollador):** commit `feat(api): tenant AI config model`.

### Task 2: Guard de URL base (SSRF)

**Files:**
- Create: `src/infrastructure/ai/network/public-base-url.ts`, `public-base-url.spec.ts`

**Interfaces:**
- Produces:
  - `isPrivateAddress(ip: string): boolean` — IPv4 `0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.168/16`; IPv6 `::`, `::1`, `fc00::/7`, `fe80::/10` e IPv4 mapeadas (`::ffff:10.0.0.1`).
  - `class UnsafeBaseUrlError extends Error`.
  - `assertPublicBaseUrl(url: string, opts: { allowPrivate: boolean; lookup?: (host: string) => Promise<string[]> }): Promise<void>` — exige `https:` (salvo `allowPrivate`), resuelve el host (por defecto `dns.promises.lookup(host, { all: true })`) y lanza `UnsafeBaseUrlError` si alguna IP es privada.
  - `guardedFetch(opts): typeof fetch` — llama `assertPublicBaseUrl` con la URL de cada request y delega en `fetch` global (es lo que se pasa como `fetch` a los clientes de OpenAI y Anthropic).

- [ ] **Step 1: Test que falla:**
  - `isPrivateAddress('10.0.0.5')`, `('127.0.0.1')`, `('169.254.169.254')`, `('::1')`, `('::ffff:192.168.1.1')` → `true`; `('8.8.8.8')`, `('2606:4700::1')` → `false`.
  - `assertPublicBaseUrl('http://api.example.com/v1', { allowPrivate: false, lookup: async () => ['93.184.216.34'] })` → rechaza (no https).
  - `assertPublicBaseUrl('https://interno.miempresa.com', { allowPrivate: false, lookup: async () => ['10.0.0.5'] })` → rechaza con `UnsafeBaseUrlError`.
  - `assertPublicBaseUrl('http://localhost:11434/v1', { allowPrivate: true, lookup: async () => ['127.0.0.1'] })` → resuelve.
  - `guardedFetch` con un `lookup` que devuelve `10.0.0.5` → la promesa rechaza y el `fetch` subyacente (mock) no se llama.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** en verde.
- [ ] **Step 5: Checkpoint:** commit `feat(api): guard AI base URLs against private networks`.

### Task 3: Resolver de motores y refactor del adaptador OpenAI

**Files:**
- Create: `src/infrastructure/ai/openai/openai-compatible.engine.ts` (mueve el cuerpo de `openai-ai-engine.adapter.ts`), `src/infrastructure/ai/ai-engine.factory.ts`, `src/application/services/ai-engine-resolver.service.ts` + `.spec.ts`
- Delete (con confirmación del desarrollador): `src/infrastructure/ai/openai/openai-ai-engine.adapter.ts`
- Modify: `src/domain/ports` (`AiEngineFactoryPort`), `injection-tokens.ts` (`AI_ENGINE_FACTORY_PORT`, `PLATFORM_AI_ENGINE`), `src/infrastructure/ai/ai.module.ts`, `process-inbound-message.use-case.ts` + su spec, `.env.example` (`AI_ALLOW_PRIVATE_BASE_URLS`)

**Interfaces:**
- Consumes: Task 1 (`TenantAiConfigRepositoryPort`, `AiEngineConnection`, `providerFamily`, `AI_PROVIDER_BASE_URL`), Task 2 (`guardedFetch`).
- Produces:
  - `class OpenAiCompatibleEngine implements AIEnginePort { constructor(connection: AiEngineConnection, opts: { fetch?: typeof fetch }) }` — misma lógica de `decide` que hoy; `baseURL` = `connection.baseUrl ?? AI_PROVIDER_BASE_URL[provider]`; `apiKey` = `connection.apiKey ?? 'ollama'` (el SDK exige un valor).
  - `interface AiEngineFactoryPort { create(connection: AiEngineConnection): AIEnginePort }` — elige familia; pasa `guardedFetch({ allowPrivate })` solo si `providerNeedsBaseUrl`.
  - `PLATFORM_AI_ENGINE` (token) — el motor del `.env`: `mock` si `AI_ENGINE_PROVIDER=mock`, si no `OpenAiCompatibleEngine` con `OPENAI_*` (sin guard: lo configura el operador).
  - `class AiEngineResolver { resolve(tenantId: string): Promise<AIEnginePort>; invalidate(tenantId: string): void }` — sin config → `PLATFORM_AI_ENGINE`; con config → `factory.create(...)` envuelto en `ErrorRecordingEngine` (Task 5; en esta task, sin envolver). Caché `Map<tenantId, { updatedAt: number; engine }>`: reutiliza si `updatedAt` coincide.
  - `ProcessInboundMessageUseCase` deja de inyectar `AI_ENGINE_PORT` y pide `await this.aiEngineResolver.resolve(tenantContext.tenantId)` en `requestDecision`.

- [ ] **Step 1: Test que falla** `ai-engine-resolver.service.spec.ts` (repositorio y fábrica mockeados):
  - sin config → devuelve el motor de plataforma y no llama a la fábrica;
  - con config ANTHROPIC → `factory.create` recibe `{ provider: ANTHROPIC, model, baseUrl: null, apiKey }`;
  - dos `resolve` con el mismo `updatedAt` → `factory.create` una sola vez;
  - `updatedAt` distinto → crea de nuevo; config borrada (`find` → `null`) → vuelve a la plataforma.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3:** implementar resolver, fábrica, `OpenAiCompatibleEngine`, cableado en `AiModule` y uso en `ProcessInboundMessageUseCase`. Ajustar su spec para inyectar un resolver real con fábrica mockeada.
- [ ] **Step 4:** `check.sh api test` en verde (todas las suites existentes incluidas).
- [ ] **Step 5: Checkpoint:** commit `refactor(api): resolve the AI engine per tenant`.

### Task 4: Motor de Claude

**Files:**
- Create: `src/infrastructure/ai/anthropic/anthropic-message.mapper.ts` + `.spec.ts`, `anthropic-error.util.ts` + `.spec.ts`, `anthropic.engine.ts`
- Modify: `ai-engine.factory.ts` (familia `anthropic`)

**Interfaces:**
- Consumes: Task 3 (`AiEngineFactoryPort`), Task 2 (`guardedFetch` no aplica: URL fija).
- Produces:
  - `toAnthropicMessages(history: readonly ConversationTurn[]): Anthropic.MessageParam[]` — `USER` → user; `ASSISTANT` → assistant; `TOOL` y `SYSTEM` → bloque de texto **user** `Resultado de la herramienta: <content>` / `Nota del sistema: <content>` (**decisión**: el historial no guarda el `tool_use` original, y un `tool_result` sin su `tool_use` es un 400 en Anthropic); turnos iniciales que no sean user se descartan.
  - `toAnthropicTools(defs: readonly AIToolDefinition[]): Anthropic.Tool[] | undefined` — `input_schema` = `parametersSchema`.
  - `fromAnthropicMessage(message: Anthropic.Message): AIDecisionResult` — bloques `tool_use` → `TOOL_CALL` (`id`, `name`, `arguments` = `input`); si no, texto concatenado → `MESSAGE`; `stop_reason === 'refusal'` → `NO_ACTION` con motivo `refusal`; vacío → `NO_ACTION`.
  - `toAIEngineErrorFromAnthropic(error: unknown): AIEngineError` — `Anthropic.APIError` con status 400/401/403/404 → `retryable: false`; 408/429/≥500 y `APIConnectionError` → `true`.
  - `class AnthropicEngine implements AIEnginePort { constructor(connection: AiEngineConnection) }` — `client.messages.create({ model, max_tokens: 1024, system, messages, tools, tool_choice: tools ? { type: 'auto' } : undefined })`; arma el input igual que `OpenAiCompatibleEngine` (prompt de la empresa + historial + mensaje entrante).

- [ ] **Step 1: Checkpoint (desarrollador):** `pnpm --filter @bot-automation/api add @anthropic-ai/sdk`.
- [ ] **Step 2: Tests que fallan:**
  - historial `[USER 'hola', ASSISTANT 'consulto', TOOL 'stock: 3' (toolCallId 'c1'), USER '¿y?']` → mensajes `user, assistant, user, user` sin bloques `tool_result` (Review Focus);
  - historial que empieza con `ASSISTANT` → el primero queda `user`;
  - respuesta con `tool_use { id: 'tu_1', name: 'registrar_lead', input: { name: 'Ana' } }` → `{ type: 'TOOL_CALL', toolCalls: [{ id: 'tu_1', name: 'registrar_lead', arguments: { name: 'Ana' } }] }`;
  - `stop_reason: 'refusal'` → `NO_ACTION`;
  - `AuthenticationError` (401) → `retryable: false`; `RateLimitError` (429) → `true`.
- [ ] **Step 3:** correr → FAIL.
- [ ] **Step 4:** implementar mapper, util de errores, motor y la rama en la fábrica.
- [ ] **Step 5:** en verde.
- [ ] **Step 6: Checkpoint:** commit `feat(api): Claude engine`.

### Task 5: Registro del último error

**Files:**
- Create: `src/application/services/error-recording-engine.ts` + `.spec.ts`
- Modify: `ai-engine-resolver.service.ts` (envuelve los motores de empresa)

**Interfaces:**
- Consumes: Task 1 (`recordError`), Task 3 (resolver).
- Produces:
  - `sanitizeEngineError(message: string): string` — reemplaza `sk-…`, `sk-ant-…`, `Bearer …` y credenciales en URLs (`//user:pass@`) por `••••`; máximo 300 caracteres.
  - `class ErrorRecordingEngine implements AIEnginePort { constructor(inner: AIEnginePort, tenantId: string, repo: TenantAiConfigRepositoryPort) }` — si `inner.decide` lanza `AIEngineError` con `retryable: false`, llama `recordError(tenantId, sanitizeEngineError(message))` y relanza; retryable → solo relanza.

- [ ] **Step 1: Test que falla:**
  - `AIEngineError('401 invalid x-api-key sk-ant-abc123', false)` → `recordError('t1', …)` sin `sk-ant-abc123`, y el error se relanza (Review Focus: no se reintenta porque el procesador ya trata `retryable: false` como irrecuperable);
  - `AIEngineError('timeout', true)` → no llama `recordError`;
  - `sanitizeEngineError('x'.repeat(500)).length` → `300`.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3:** implementar y envolver en el resolver.
- [ ] **Step 4:** en verde.
- [ ] **Step 5: Checkpoint:** commit `feat(api): record tenant AI engine errors`.

### Task 6: Endpoints del portal

**Files:**
- Create: `src/application/use-cases/portal-ai-engine/ai-engine-view.ts`, `get-ai-engine.use-case.ts`, `save-ai-engine.use-case.ts` + `.spec.ts`, `test-ai-engine.use-case.ts` + `.spec.ts`, `src/interfaces/http/portal/ai-engine.controller.ts` + `.spec.ts`
- Modify: barrels de `application`, `application/errors/application.error.ts`, `portal-error.filter.ts` + su spec, `portal.module.ts`, `apps/api/README.md` ("Admin portal API", variables de entorno, nota de Ollama con HTTPS público)

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces:
  - `type AiEngineView = { provider: 'PLATFORM' | AiProvider; model: string; baseUrl: string | null; apiKeyMasked: string | null; lastError: { at: string; message: string } | null }` (fecha ISO en la vista HTTP).
  - `GetAiEngineUseCase.execute(tenantId): Promise<AiEngineView>` — sin fila: `{ provider: 'PLATFORM', model: <OPENAI_MODEL o 'mock'>, baseUrl: null, apiKeyMasked: null, lastError: null }`.
  - `SaveAiEngineUseCase.execute(tenantId, input: { provider: 'PLATFORM' | AiProvider; model?: string; baseUrl?: string | null; apiKey?: string }): Promise<AiEngineView>` — `PLATFORM` → `remove`; si no, valida y hace `upsert`; siempre `resolver.invalidate(tenantId)`. Una regla incumplida lanza `AiEngineConfigInvalidError(field: 'model' | 'baseUrl' | 'apiKey', message: string)` (nueva, en `application/errors`); `PortalErrorFilter` la mapea a 400 con el mismo cuerpo que `parseInput`: `{ errors: [{ field, message }] }`. Mensajes: `Completá este campo`, `La URL tiene que ser https:// y pública`, `Este proveedor no usa URL base`.
  - `TestAiEngineUseCase.execute(tenantId): Promise<{ ok: true; supportsTools: boolean; latencyMs: number } | { ok: false; reason: string }>` — `decide` con historial `[USER 'Llamá a la herramienta ping.']`, tool `{ name: 'ping', description: 'Responde pong.', parametersSchema: { type: 'object', properties: {} } }`; `supportsTools` = la decisión es `TOOL_CALL` con `ping`; errores → `ok: false` con `sanitizeEngineError`. Sin config: prueba el motor de plataforma.
  - `AiEngineController` en `portal/tenants/:tenantId/ai-engine`, todo con `@PortalAccess('bot.manage')`: `GET`, `PUT` (zod: `provider` enum o `'PLATFORM'`, `model` ≤ 200, `baseUrl` url ≤ 500 nullable, `apiKey` ≤ 1000), `POST test` con `@HttpCode(200)`.

- [ ] **Step 1: Tests que fallan** (`save-ai-engine.use-case.spec.ts`, repositorio en memoria):
  - ANTHROPIC sin `apiKey` y sin fila previa → error de campo `apiKey`;
  - fila OPENAI con key guardada + guardar ANTHROPIC sin `apiKey` → error de campo `apiKey` (Review Focus: la key no pasa de un proveedor a otro);
  - OPENAI → OPENAI sin `apiKey` → conserva la guardada; la vista trae `apiKeyMasked` terminado en los últimos 4;
  - OLLAMA sin `baseUrl` → error de campo `baseUrl`; GEMINI con `baseUrl` → error de campo `baseUrl`;
  - OLLAMA con `baseUrl` que resuelve a `10.0.0.5` y `allowPrivate: false` → error de campo `baseUrl` (Review Focus);
  - `PLATFORM` → `remove` llamado y `resolver.invalidate('t1')` llamado (Review Focus).
- [ ] **Step 2: Tests que fallan** (`test-ai-engine.use-case.spec.ts`): motor que devuelve `TOOL_CALL ping` → `supportsTools: true`; `MESSAGE` → `ok: true, supportsTools: false`; motor que lanza → `ok: false` con el motivo sanitizado.
- [ ] **Step 3: Test que falla** (`ai-engine.controller.spec.ts`): el schema del `PUT` rechaza `provider: 'FOO'` y `model` de 201 caracteres.
- [ ] **Step 4:** correr → FAIL.
- [ ] **Step 5:** implementar use cases, vista, controller, registro en `portal.module.ts`; actualizar README.
- [ ] **Step 6:** `check.sh api ci` en verde.
- [ ] **Step 7: Checkpoint:** commit `feat(api): portal endpoints for the tenant AI engine`.

### Task 7: Frontend — dominio, puerto y API

**Files:**
- Create: `apps/web/src/domain/ai-engine.ts` + `ai-engine.test.ts`, `src/application/ports/ai-engine.port.ts`, `src/infrastructure/http/dto/ai-engine.schema.ts`, `src/infrastructure/http/ai-engine.api.ts`
- Modify: `src/application/services.ts` (`aiEngine: AiEnginePort`), `src/infrastructure/create-services.ts`

**Interfaces:**
- Consumes: contrato HTTP de Task 6.
- Produces:
  - `type AiProviderChoice = 'PLATFORM' | 'OPENAI' | 'ANTHROPIC' | 'GEMINI' | 'GROQ' | 'OPENROUTER' | 'OLLAMA' | 'OPENAI_COMPATIBLE'`.
  - `AI_PROVIDER_LABEL: Record<AiProviderChoice, string>` — `Plataforma`, `OpenAI`, `Claude (Anthropic)`, `Gemini`, `Groq`, `OpenRouter`, `Ollama`, `Otro compatible con OpenAI`.
  - `AI_MODEL_SUGGESTIONS: Partial<Record<AiProviderChoice, readonly string[]>>` — OpenAI `['gpt-4o-mini']`; Claude `['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']`.
  - `needsBaseUrl(p)`, `needsApiKey(p)` (espejo del backend).
  - `buildAiEngineSave(current: AiEngineView, form: { provider; model; baseUrl; apiKey }): { ok: true; input: AiEngineSaveInput } | { ok: false; missing: ('model' | 'baseUrl' | 'apiKey')[] }` — misma regla que el backend: key obligatoria si el proveedor la pide y (no hay guardada **o** cambió el proveedor); `PLATFORM` → `{ provider: 'PLATFORM' }`; no envía `apiKey` vacía.
  - `AiEnginePort`: `get(tenantId): Promise<AiEngineView>`, `save(tenantId, input): Promise<AiEngineView>`, `test(tenantId): Promise<AiEngineTestResult>`; `lastError.at` como `Date`.

- [ ] **Step 1: Test que falla** `ai-engine.test.ts`: los casos de key/URL/proveedor de Task 6 Step 1 sobre `buildAiEngineSave`, más `PLATFORM` → `{ ok: true, input: { provider: 'PLATFORM' } }`.
- [ ] **Step 2:** `pnpm --filter @bot-automation/web test -- ai-engine` → FAIL.
- [ ] **Step 3:** implementar dominio, puerto, schema Zod, API y registro.
- [ ] **Step 4:** en verde; `check.sh web types`.
- [ ] **Step 5: Checkpoint:** commit `feat(web): AI engine domain and API`.

### Task 8: Frontend — tarjeta "Motor de IA"

**Files:**
- Create: `apps/web/src/ui/pages/bot/ai-engine-form.tsx`
- Modify: `bot-page.tsx` (columna derecha: Motor de IA arriba de Derivación a humano), `bot-page.test.tsx`, `src/test/api-mocks.ts` (`aiEngineIs(view)`), `src/ui/pages/dashboard/dashboard-page.tsx` + `dashboard-page.test.tsx` (aviso del último error, solo admin)

**Interfaces:**
- Consumes: Task 7.
- Produces: `AiEngineForm({ tenantId })` — `Card` con `role="region"` y nombre "Motor de IA"; query key `['ai-engine', tenantId]`; campos: `select` "Proveedor", `Input` "Modelo" con `datalist`, `Input` "URL base" (solo si `needsBaseUrl`), `SecretField` "API key" (solo si el proveedor admite key); botones "Guardar motor" y "Probar conexión"; `lastError` como `FormAlert` arriba del formulario.

- [ ] **Step 1: Tests que fallan** (`bot-page.test.tsx`, MSW):
  - con `aiEngineIs({ provider: 'PLATFORM', model: 'gpt-4o-mini', … })` la región muestra "Plataforma" y no muestra "API key";
  - elegir "Claude (Anthropic)", escribir modelo y key, "Guardar motor" → el `PUT` recibe `{ provider: 'ANTHROPIC', model: 'claude-haiku-5-5', apiKey: 'sk-ant-…' }` y el campo queda vacío con placeholder `••••` + últimos 4;
  - elegir "Ollama" → aparece "URL base"; guardar sin URL → "Completá este campo";
  - "Probar conexión" con `{ ok: true, supportsTools: false }` → alerta "Conectado, pero este modelo no usa herramientas: no va a poder registrar leads ni derivar a humano";
  - vista con `lastError` → alerta con el mensaje y "Último error";
  - Dueño en `/t/tenant_1/bot` sigue sin acceso (regresión de permisos);
  - Dashboard como admin con `lastError` → alerta "El motor de IA de esta empresa está fallando: <mensaje>" con link a Configuración del bot; como Dueño no se pide `/ai-engine` (MSW sin handler: el test falla si se pide).
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3:** implementar con los primitivos existentes (`Field`, `SecretField`, `FormAlert`, `Button`) y los estilos del boceto.
- [ ] **Step 4:** `check.sh web ci` en verde.
- [ ] **Step 5: Checkpoint:** commit `feat(web): AI engine card`.

### Task 9: Verificación contra el stack local y cierre

- [ ] **Step 1:** con `AI_ALLOW_PRIVATE_BASE_URLS=true` en el `.env`, desde el portal: "Mi Negocio" → Ollama local (`http://localhost:11434/v1`, un modelo con tools); "Probar conexión" OK.
- [ ] **Step 2:** `node apps/api/scripts/dev/send-whatsapp.cjs` a esa empresa → respuesta generada por Ollama en el log y en Conversaciones; "Casa Nébula" sigue usando la plataforma.
- [ ] **Step 3:** si el desarrollador aporta una key de Anthropic en el `.env` de prueba o desde el portal: misma prueba con Claude, incluida una conversación que dispare `registrar_lead`. Si no hay key, verificar que una key inválida deja `lastError` visible en el portal.
- [ ] **Step 4:** `check.sh all ci` en verde.
- [ ] **Step 5:** actualizar `.claude/knowledge/arquitectura-api.md` (patrón "motor de IA por empresa": resolver + fábrica + guard de URL) y el handoff.
- [ ] **Step 6: Checkpoint (desarrollador):** commit final y push.
