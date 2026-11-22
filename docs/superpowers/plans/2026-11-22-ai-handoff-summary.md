# Resumen con IA de la conversación — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resumen corto de la conversación generado al derivar (job en segundo plano) y con el botón "Resumir", visible arriba del chat.

**Architecture:** `SummarizeConversationUseCase` arma turnos desde el detalle del portal (timeline) y llama al motor del tenant (`AiEngineResolver.resolve(tenantId).decide` sin tools); guarda en `ConversationSummary`. `HandOffToHumanUseCase` encola por un puerto (`SummaryQueuePort`) a la cola BullMQ `summaries`; un processor llama al caso de uso y notifica `conversation.summarized`. El portal lee el último resumen en el detalle y lo pide con `POST .../summary`.

**Tech Stack:** NestJS 10, Prisma 5, BullMQ 5, Jest · React 18, TanStack Query, Zod, Vitest + MSW.

**Spec:** `docs/superpowers/specs/2026-11-22-resumen-ia-derivacion-design.md`

## Global Constraints

- Rama `feat/ai-handoff-summary`. Commits y migración los ejecuta el desarrollador.
- Texto ≤ 600 caracteres; contexto: últimos 40 mensajes; freno del botón: 60 s.
- Prompt fijo (copia exacta del spec): "Resumí en español, en máximo 3 líneas y sin inventar: 1) qué quiere el cliente, 2) qué hizo el bot (incluidas acciones como registrar un lead o consultar un pedido), 3) datos que el cliente ya dio. Sin saludos ni formato extra."
- Nunca se usa `aiSystemPrompt` del negocio ni tools en el resumen.
- La derivación nunca espera ni falla por el resumen (encolado best effort).
- Permiso del botón: `conversations.reply`. Mensajes al usuario en español.
- DoD: `.claude/scripts/check.sh all ci` verde.

## Review Focus

1. Conversación sin mensajes del cliente (solo del bot) → el botón responde 409 "Esta conversación todavía no tiene mensajes del cliente", no llama al motor (Task 2).
2. El motor devuelve `TOOL_CALL` o `NO_ACTION` pese a no tener tools → error de resumen, nada se guarda (Task 2).
3. Respuesta del motor con más de 600 caracteres o con espacios/saltos de más → recortada y `trim` (Task 2).
4. Dos clics seguidos en "Resumir" → el segundo devuelve el mismo resumen sin llamar al motor (Task 4).
5. Redis caído al derivar → la derivación devuelve `HANDED_OFF` igual (Task 3).

---

### Task 1: Modelo y persistencia

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (model `ConversationSummary`, enum `SummaryTrigger { HANDOFF MANUAL }`)
- Create: `apps/api/src/domain/conversation/conversation-summary.ts`, `apps/api/src/domain/ports/conversation-summary-repository.port.ts`, `apps/api/src/infrastructure/persistence/prisma-conversation-summary.repository.ts` (+ `.spec.ts`)
- Modify: `domain/index.ts`, `application/ports/injection-tokens.ts`, `persistence.module.ts`

**Interfaces:**
- Produces:
  - `type SummaryTrigger = 'HANDOFF' | 'MANUAL'`; `interface ConversationSummaryRecord { tenantId; conversationId; text: string; trigger: SummaryTrigger; requestedByUserId: string | null; requestedByName: string | null; at: Date }`.
  - `ConversationSummaryRepositoryPort { save(record): Promise<void>; latest(tenantId: string, conversationId: string): Promise<ConversationSummaryRecord | null> }`; token `CONVERSATION_SUMMARY_REPOSITORY_PORT`.

- [ ] **Step 1:** Tests del repo (estilo `prismaMock`): `latest` consulta `where: { tenantId, conversationId }, orderBy: { createdAt: 'desc' }` y mapea a `ConversationSummaryRecord` (`createdAt` → `at`); `null` si no hay; `save` crea con todos los campos.
- [ ] **Step 2:** FAIL. **Step 3:** esquema (`text String`, índice `[tenantId, conversationId, createdAt]`, `@@map("conversation_summaries")`), puerto, repo, cableado. **Step 4:** PASS; `check.sh api prisma` verde; pedir al desarrollador `prisma migrate dev --name conversation_summaries`.

### Task 2: `SummarizeConversationUseCase`

**Files:**
- Create: `apps/api/src/application/use-cases/conversation-summary/summarize-conversation.use-case.ts` (+ `.spec.ts`)
- Modify: `application/errors/application.error.ts`, `application/index.ts`, `infrastructure/core/portal-core.module.ts` y `core.module.ts` (lo usan portal y worker)

**Interfaces:**
- Consumes: Task 1; `PortalConversationQueryPort.detail`; `AiEngineResolver.resolve(tenantId): Promise<AIEnginePort>`.
- Produces:
  - `execute(input: { tenantId: string; conversationId: string; trigger: SummaryTrigger; actor?: { userId: string; name: string } }): Promise<ConversationSummaryRecord>`
  - Constantes exportadas: `SUMMARY_PROMPT` (texto del spec), `SUMMARY_MAX_CHARS = 600`, `SUMMARY_CONTEXT_MESSAGES = 40`.
  - Errores: `NothingToSummarizeError` → `Esta conversación todavía no tiene mensajes del cliente.`; `SummaryFailedError(reason: string)` → `No pudimos resumir la conversación: ${reason}`.
- Turnos: mensajes del timeline → `USER` (cliente) / `ASSISTANT` (bot o persona, con prefijo `[Ana] ` si `sentBy`); tool runs → turno `SYSTEM` `Acción del bot: <toolName> (<ok|falló>)`. Solo los últimos 40 mensajes y las tool runs posteriores al primero de ellos. `incomingMessage` = un `NormalizedMessage` sintético con el texto del último mensaje del cliente (`decide` lo exige).

- [ ] **Step 1:** Tests: usa `resolver.resolve('tenant_1')`; llama `decide` con `systemPrompt: SUMMARY_PROMPT` y `availableTools: []`; con 45 mensajes pasa 40 + las tools del rango; respuesta `MESSAGE` con 700 chars y espacios → guarda `text.length === 600` y sin espacios en los bordes, `trigger` y actor; `TOOL_CALL` → `SummaryFailedError` y no guarda; sin mensajes del cliente → `NothingToSummarizeError` y no llama al motor; detalle `null` → `ConversationNotFoundError`; `AIEngineError` → `SummaryFailedError` con su mensaje.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.

### Task 3: Disparador al derivar (cola `summaries`)

**Files:**
- Create: `apps/api/src/domain/ports/summary-queue.port.ts`, `apps/api/src/infrastructure/queue/bullmq-summary-queue.adapter.ts` (+ spec), `apps/api/src/infrastructure/queue/summary.processor.ts` (+ spec), `apps/api/src/infrastructure/queue/summary-queue.module.ts`
- Modify: `queue-names.constant.ts` (`SUMMARIES_QUEUE = 'summaries'`, `SUMMARIZE_CONVERSATION_JOB = 'summarize-conversation'`), `hand-off-to-human.use-case.ts` (+ spec), `handoff.module.ts`, `queue.module.ts`, `domain/ports/handoff-notifier.port.ts`, `infrastructure/handoff/webhook-handoff-notifier.ts` si filtra tipos.

**Interfaces:**
- Produces: `SummaryQueuePort { enqueue(job: { tenantId: string; conversationId: string }): Promise<void> }`, token `SUMMARY_QUEUE_PORT`; evento `ConversationSummarizedEvent { type: 'conversation.summarized'; summary: string } & HandoffEventBase` en la unión `HandoffEvent`.
- Cableado: `SummaryQueueModule` registra la cola y exporta `SUMMARY_QUEUE_PORT`; lo importa `HandoffModule`. El processor vive en `QueueModule` (worker) junto al inbound.
- Job: `attempts: 2`, backoff exponencial 10 s, `jobId: summary:<conversationId>:<epoch ms>`, `removeOnComplete: true`.

- [ ] **Step 1:** Tests: hand-off — tras `HANDED_OFF` llama `enqueue({ tenantId, conversationId })`; `enqueue` rechaza → igual `{ outcome: 'HANDED_OFF' }`; `ALREADY_WITH_HUMAN`/`NOT_ALLOWED` → no encola. Processor — éxito: `execute({ ..., trigger: 'HANDOFF' })` y `notify({ type: 'conversation.summarized', summary })`; `SummaryFailedError` cuya causa es 4xx no reintentable → lanza `UnrecoverableError`; `NothingToSummarizeError` → termina sin error ni aviso. Adapter — `add('summarize-conversation', job, { attempts: 2, ... })`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (`SummaryFailedError` lleva `retryable` según el `AIEngineError` de origen). **Step 4:** PASS; `check.sh api ci` verde.

### Task 4: Endpoint del portal y lectura

**Files:** Modify `conversations.controller.ts` (+ spec), `portal-error.filter.ts` (+ spec), `get-portal-conversation.use-case.ts` o el controller (sumar el último resumen al detalle), `apps/api/README.md`.

**Interfaces:**
- Produces HTTP: `POST /portal/tenants/:t/conversations/:id/summary` (`conversations.reply`) → `{ summary: SummaryView }`; detalle suma `summary: SummaryView | null`; `SummaryView = { text, trigger, requestedByName: string | null, at: string }`.
- Freno: si `latest()` tiene `at` de hace < 60 000 ms → se devuelve sin llamar al caso de uso.
- Filtro: `NothingToSummarizeError` → 409; `SummaryFailedError` → 502; ambos con su mensaje.

- [ ] **Step 1:** Tests: freno de 60 s (último hace 30 s → no llama a `execute`, devuelve ese); último hace 90 s → llama `execute({ trigger: 'MANUAL', actor: { userId, name } })`; detalle incluye `summary` con `at` ISO; filtro mapea 409/502 con mensajes en español.
- [ ] **Step 2:** FAIL. **Step 3:** implementar; README (fila nueva, campo `summary` en el detalle, evento `conversation.summarized` en la sección de avisos). **Step 4:** PASS; `check.sh api ci` verde.

### Task 5: Web

**Files:** Modify `apps/web/src/domain/conversation.ts`, `application/ports/conversations.port.ts`, `infrastructure/http/conversations.api.ts`, `infrastructure/http/dto/conversations.schema.ts` (+ test), `ui/pages/conversations/conversation-detail.tsx`, `conversations-page.test.tsx`; Create `ui/pages/conversations/summary-card.tsx`.

**Interfaces:**
- Produces: `ConversationSummaryView = { text: string; trigger: 'HANDOFF' | 'MANUAL'; requestedByName: string | null; at: Date }`; `ConversationDetail.summary: ConversationSummaryView | null`; puerto `summarize(tenantId, conversationId): Promise<ConversationSummaryView>`.
- Tarjeta: título "Resumen", subtítulo `al derivar` o `pedido por <nombre>` + `formatDateTime(at)`; botón "Resumir" (o "Resumir con IA" sin resumen); "Resumiendo…" deshabilitado mientras pide; error con `role="alert"`.

- [ ] **Step 1:** Tests (renderApp + MSW): detalle con resumen muestra el texto y "al derivar"; sin resumen, clic en "Resumir con IA" → "Resumiendo…" y luego el texto devuelto; 502 → muestra el mensaje y el botón vuelve a estar habilitado; sin `conversations.reply`… (todos los roles lo tienen: omitir).
- [ ] **Step 2:** FAIL. **Step 3:** implementar (la mutación invalida el detalle). **Step 4:** PASS; `check.sh all ci` verde.

### Task 6: Cierre

- [ ] Knowledge: regla reutilizable en `arquitectura-api.md` (llamadas a IA auxiliares: motor del tenant, sin tools ni `aiSystemPrompt`, en cola propia, best effort respecto del flujo principal).
- [ ] `check.sh all ci` verde; revisión independiente de la rama; verificación contra el backend local (botón "Resumir" en una conversación existente).
