# Etiquetado automático con IA — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** la IA de cada empresa etiqueta sola las conversaciones con las etiquetas que la empresa ya
definió, para que ningún prospecto quede fuera de las futuras campañas.

**Architecture:** clasificación en segundo plano. Cada mensaje entrante programa (con debounce de
10 min de silencio) una tarea en la cola BullMQ `conversation-tagging`; el worker pide al motor IA de
la empresa (sin prompt de negocio ni herramientas, como el resumen) qué etiquetas con descripción
aplican, y solo **agrega** las que faltan y no fueron descartadas por un usuario. Un endpoint
owner/admin encola las conversaciones existentes.

**Tech Stack:** NestJS 10, Prisma 5 (PostgreSQL), BullMQ 5.81 (`deduplication` en modo debounce),
React 18 + TanStack Query + Zod + Vitest, Jest en la API.

**Spec:** diseño corto aprobado en el chat del 2026-11-28 (resumido aquí):
- `ConversationTag.aiDescription` (opcional, ≤ 200): "cuándo se aplica". Solo las etiquetas con
  descripción las usa el bot (ese es el interruptor; no hay otro ajuste).
- `ConversationTagLink.source` `USER | BOT`. Si un usuario quita una etiqueta puesta por el bot, se
  guarda en `ConversationTagDismissal` y el bot no la vuelve a poner.
- `Conversation.autoTaggedAt`: no reclasificar si no hubo mensajes del cliente después.
- Disparo: cada inbound → tarea tras **10 min** sin mensajes nuevos. El bot nunca quita etiquetas.
- Fallo de IA: 3 intentos y se descarta (log, sin error visible).
- Backfill: `POST /portal/tenants/:tenantId/tags/auto-tag` (owner/admin), conversaciones con
  actividad en los **últimos 90 días**, tope **500**, responde `{ queued }`.
- Web: campo "Cuándo la usa el bot", botón "Etiquetar conversaciones existentes", ícono de bot en
  las etiquetas puestas por el bot.
- Fuera: campañas, importar CSV, que el bot cree o quite etiquetas.

## Global Constraints

- Constantes (API, `domain/conversation/conversation-tag.ts`): `TAG_AI_DESCRIPTION_MAX = 200`,
  `AUTO_TAG_SILENCE_MS = 10 * 60_000`, `AUTO_TAG_BACKFILL_DAYS = 90`, `AUTO_TAG_BACKFILL_LIMIT = 500`.
- Copy en español neutro latinoamericano con tú (nunca voseo); formatos es-CO.
- Error nuevo `AUTO_TAG_NOT_READY` (400, sin detalle): ninguna etiqueta tiene descripción. Va en la
  tabla "Errors" de `apps/api/README.md` **y** en `apiErrors` de `es.ts`/`en.ts` en el mismo trabajo.
- Contrato nuevo/cambiado documentado en "Admin portal API" de `apps/api/README.md`; pantalla en
  `apps/web/README.md`.
- Validar con `.claude/scripts/check.sh [api|web] <types|prisma|lint|test|ci>`. La IA nunca toca git:
  en cada paso "Commit" da los comandos y el usuario los ejecuta. Rama: `feat/ai-auto-tagging`.
- Migraciones: `pnpm --filter api exec prisma migrate dev --name ai_auto_tagging` (el hook pide
  confirmación). En local, `CHANNEL_OUTBOUND_MODE=mock`.

## Review Focus

1. La IA responde texto que no es JSON, JSON envuelto en ```` ```json ````, o nombres con otra
   mayúscula/espacios → se interpreta lo que se pueda; nombres desconocidos se ignoran; nunca lanza.
2. Un usuario guarda las etiquetas del chat (`PUT …/tags`) sin tocar una puesta por el bot → esa
   etiqueta sigue con `source = BOT` (no pasa a USER) y no se crea descarte.
3. Un usuario vuelve a agregar a mano una etiqueta que había descartado → queda `USER` y se borra
   el descarte (si después la quita, se descarta de nuevo).
4. Fallo al encolar (Redis caído) durante el procesamiento de un inbound → el bot responde igual;
   solo queda un warning en el log.
5. `PATCH /tags/:id` sin `aiDescription` (cliente viejo) → la descripción no cambia.

---

### Task 1: Modelo de datos, descripción de etiquetas y origen en el chat (API)

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (`ConversationTag`, `ConversationTagLink`, `Conversation`, nuevo enum y modelo)
- Create: migración `apps/api/prisma/migrations/<ts>_ai_auto_tagging/`
- Modify: `apps/api/src/domain/conversation/conversation-tag.ts`
- Modify: `apps/api/src/domain/ports/conversation-tag-repository.port.ts`
- Modify: `apps/api/src/domain/portal/conversation.read-model.ts` (`tags` del resumen)
- Modify: `apps/api/src/infrastructure/persistence/prisma-conversation-tag.repository.ts`
- Modify: `apps/api/src/infrastructure/persistence/prisma-portal-conversation.query.ts:375`
- Modify: `apps/api/src/application/use-cases/conversation-tags/conversation-tags.use-case.ts`
- Modify: `apps/api/src/interfaces/http/portal/tags.controller.ts` (schema Zod de entrada)
- Modify: `apps/api/README.md` (contrato de tags y de `tags` en conversaciones)
- Test: `*.spec.ts` junto a cada archivo modificado

**Interfaces:**
- Produces (Prisma):
  - `enum TagSource { USER BOT }`; `ConversationTagLink.source TagSource @default(USER)`.
  - `ConversationTag.aiDescription String?`.
  - `model ConversationTagDismissal { conversationId, tagId, createdAt; @@id([conversationId, tagId]); @@index([tagId]) }`
    con `onDelete: Cascade` hacia `Conversation` y `ConversationTag`; `@@map("conversation_tag_dismissals")`.
  - `Conversation.autoTaggedAt DateTime?`.
- Produces (dominio):
  - `ConversationTag { id; name; color; aiDescription: string | null }`.
  - `ConversationTagInput { name; color; aiDescription?: string | null }`.
  - `cleanTagInput(input) → { name; color; aiDescription?: string | null }`: trim, vacío → `null`,
    `> TAG_AI_DESCRIPTION_MAX` → `DomainError('INVALID_INPUT')`; `undefined` se conserva (= sin cambio).
  - `AppliedTag extends ConversationTag { byBot: boolean }`; `ConversationSummary.tags: readonly AppliedTag[]`.
  - Port: `setForConversation(conversationId, tagIds)` pasa a conservar el origen (ver Step 3);
    nuevos `listForAutoTagging(tenantId): Promise<readonly ConversationTag[]>` (solo con descripción).

- [ ] **Step 1: Schema + migración.** Editar `schema.prisma` como arriba (el hook corre `prisma format`
  + `validate`). Pedir al usuario que corra la migración con el comando de Global Constraints.
  Expected: migración creada y aplicada; `check.sh api prisma` OK.

- [ ] **Step 2: Tests que fallan** (en `conversation-tag.spec.ts`, `conversation-tags.use-case.spec.ts`,
  `prisma-conversation-tag.repository.spec.ts`, `prisma-portal-conversation.query.spec.ts`,
  `tags.controller.spec.ts`):
  - `cleanTagInput({ name:'Crédito', color:'blue', aiDescription:'  Pregunta por cuotas  ' }).aiDescription === 'Pregunta por cuotas'`; `'   '` → `null`; 201 caracteres → `INVALID_INPUT`; sin la clave → `undefined`.
  - Repo `update` sin `aiDescription` no toca la columna (Review Focus 5).
  - `setForConversation`: links previos `[A:BOT, B:USER]`, nuevos `[A, C]` → `A` sigue `BOT`, `C` es `USER`, `B` borrado sin descarte (era USER); con previos `[A:BOT]` y nuevos `[]` → descarte `(conv, A)` creado (Review Focus 2).
  - Descarte previo de `A` y nuevos `[A]` → `A` es `USER` y el descarte desaparece (Review Focus 3).
  - Query: `tags` de cada conversación traen `byBot: true` para links `BOT`.
  - Controller: `POST /tags` acepta `aiDescription` y la devuelve; `GET /tags` trae `aiDescription`.

- [ ] **Step 3: Implementar.** `setForConversation` en una transacción: lee links actuales; borra los
  que salen y, de esos, los `BOT` generan `ConversationTagDismissal` (`createMany skipDuplicates`);
  crea los nuevos como `USER`; borra descartes de los `tagIds` pedidos. `TAG_SELECT` incluye
  `aiDescription`. Schema Zod del controller: `aiDescription: z.string().max(200).nullable().optional()`.

- [ ] **Step 4: Verificar.** Run: `.claude/scripts/check.sh api ci` → Expected: todo verde.

- [ ] **Step 5: README API.** Documentar `aiDescription` en `GET/POST/PATCH /tags` (PATCH sin la
  clave = sin cambio) y `byBot` en los `tags` de conversaciones y en la respuesta de `PUT …/tags`.

- [ ] **Step 6: Commit** (lo ejecuta el usuario)

```bash
git add apps/api
git commit -m "feat(api): tag descriptions for the bot and tag origin on conversations"
```

---

### Task 2: Clasificación de una conversación (API)

**Files:**
- Create: `apps/api/src/application/use-cases/auto-tagging/auto-tag-conversation.use-case.ts`
- Create: `apps/api/src/application/use-cases/auto-tagging/parse-tag-answer.ts`
- Test: `…/auto-tagging/auto-tag-conversation.use-case.spec.ts`, `…/auto-tagging/parse-tag-answer.spec.ts`
- Modify: `apps/api/src/domain/ports/conversation-tag-repository.port.ts` + repo Prisma (+ spec)
- Modify: `apps/api/src/application/index.ts`, `apps/api/src/infrastructure/core/portal-core.module.ts`

**Interfaces:**
- Consumes: `listForAutoTagging` (Task 1), `AiEngineResolver`, `PortalConversationQueryPort.detail`,
  `transcriptTurns` / `standInIncoming` de `conversation-summary/conversation-transcript.ts`.
- Produces:
  - Port: `autoTagState(conversationId): Promise<{ tenantId: string; autoTaggedAt: Date | null; appliedTagIds: readonly string[]; dismissedTagIds: readonly string[] } | null>`;
    `addBotTags(conversationId: string, tagIds: readonly string[], at: Date): Promise<void>` (crea links
    `BOT` con `skipDuplicates` y fija `autoTaggedAt = at`, en transacción; con `tagIds` vacío solo fija `autoTaggedAt`).
  - `parseTagAnswer(answer: string, tags: readonly ConversationTag[]): string[]` → ids.
  - `AutoTagConversationUseCase.execute({ tenantId, conversationId }): Promise<AutoTagOutcome>` con
    `type AutoTagOutcome = 'TAGGED' | 'NOTHING_NEW' | 'NO_TAGS' | 'NOT_FOUND'`.
  - Errores: relanza `AIEngineError` tal cual (el processor decide el reintento).
  - `AUTO_TAG_PROMPT_HEADER` exportado (copy fijo abajo).

- [ ] **Step 1: Tests que fallan.**
  - `parseTagAnswer('{"tags":["Crédito"]}', tags)` → `[idCredito]`; con fences ```` ```json … ``` ````
    → igual; `'{"tags":[" crédito "]}'` → `[idCredito]` (sin distinguir mayúsculas, trim);
    `'no sé'` → `[]`; `'{"tags":["Inventada"]}'` → `[]`; `'{"tags":"Crédito"}'` → `[]` (Review Focus 1).
  - Use case: sin etiquetas con descripción → `'NO_TAGS'` y no llama al motor; conversación de otra
    empresa o inexistente → `'NOT_FOUND'`; último inbound anterior a `autoTaggedAt` → `'NOTHING_NEW'`
    sin llamar al motor; respuesta con `[A, B]` donde `A` ya aplicada y `B` descartada → `addBotTags`
    con `[]` y `'TAGGED'`; respuesta `[C]` → `addBotTags(conv, [idC], now)`.
  - El `systemPrompt` enviado contiene cada `- <nombre>: <descripción>` y `availableTools` es `[]`.

- [ ] **Step 2: Run** `pnpm --filter api test -- auto-tagging` → FAIL (módulos no existen).

- [ ] **Step 3: Implementar.** Historial con `SUMMARY_CONTEXT_MESSAGES` (40). Prompt =
  `AUTO_TAG_PROMPT_HEADER` + lista + pie. Copy exacto:

```ts
export const AUTO_TAG_PROMPT_HEADER =
  'Clasifica esta conversación con las etiquetas de la empresa. Usa solo nombres de la lista y solo cuando la descripción se cumpla claramente:';
export const AUTO_TAG_PROMPT_FOOTER =
  'Responde únicamente con JSON: {"tags": ["Nombre"]}. Si ninguna aplica: {"tags": []}.';
```

  `parseTagAnswer`: quita fences, toma el primer `{…}` y `JSON.parse` en try/catch; exige array de strings.

- [ ] **Step 4: Run** `.claude/scripts/check.sh api ci` → verde.

- [ ] **Step 5: Commit** (usuario)

```bash
git add apps/api
git commit -m "feat(api): classify a conversation with the company's tags using its AI engine"
```

---

### Task 3: Cola, disparo por inbound y etiquetado de lo existente (API)

**Files:**
- Create: `apps/api/src/domain/ports/tagging-queue.port.ts` (+ export en `domain/index.ts`)
- Create: `apps/api/src/infrastructure/queue/bullmq-tagging-queue.adapter.ts` (+ spec)
- Create: `apps/api/src/infrastructure/queue/tagging-queue.module.ts`
- Create: `apps/api/src/infrastructure/queue/tagging.processor.ts` (+ spec)
- Create: `apps/api/src/application/use-cases/auto-tagging/request-auto-tagging.use-case.ts` (+ spec)
- Modify: `queue-names.constant.ts`, `queue.module.ts`, `core.module.ts` (importa `TaggingQueueModule`),
  `injection-tokens.ts` (`TAGGING_QUEUE_PORT`), `portal.errors.ts`, `portal-error.filter.ts`
- Modify: `process-inbound-message.use-case.ts:79` (+ spec)
- Modify: `tags.controller.ts` (+ spec), `apps/api/README.md`

**Interfaces:**
- Consumes: `AutoTagConversationUseCase` (Task 2), `listForAutoTagging` (Task 1).
- Produces:
  - `interface TaggingJob { tenantId: string; conversationId: string }`;
    `TaggingQueuePort { afterSilence(job: TaggingJob): Promise<void>; now(job: TaggingJob): Promise<void> }`.
  - Constantes `TAGGING_QUEUE = 'conversation-tagging'`, `AUTO_TAG_CONVERSATION_JOB = 'auto-tag-conversation'`.
  - Port de tags: `recentConversationIds(tenantId: string, since: Date, limit: number): Promise<readonly string[]>` (por `lastMessageAt` desc).
  - `RequestAutoTaggingUseCase.execute(tenantId): Promise<{ queued: number }>`; lanza
    `AutoTagNotReadyError` (código `AUTO_TAG_NOT_READY`, 400) sin etiquetas con descripción.
  - `POST /portal/tenants/:tenantId/tags/auto-tag` con `@PortalAccess('tags.manage')` → `{ queued }`.
  - `GET /tags` trae `conversationCount: number` por etiqueta (para la pantalla Etiquetas):
    `ConversationTag` gana `conversationCount?: number`, que solo llena `list` (Prisma `_count: { select: { links: true } }`).

- [ ] **Step 1: Tests que fallan.**
  - Adapter: `afterSilence` llama `add(AUTO_TAG_CONVERSATION_JOB, job, …)` con
    `delay: AUTO_TAG_SILENCE_MS`, `deduplication: { id: 'autotag-<conversationId>', ttl: AUTO_TAG_SILENCE_MS, extend: true, replace: true }`,
    `attempts: 3`, `backoff: { type: 'exponential', delay: 30_000 }`, `removeOnComplete: true`, `removeOnFail: 100`;
    `now` igual pero `delay: 0` y `deduplication: { id: 'autotag-<conversationId>', replace: true }`.
  - Inbound: tras guardar el mensaje llama `afterSilence({ tenantId, conversationId })` también en
    `WAITING_HUMAN`; si rechaza, el resultado del turno no cambia y hay `logger.warn` (Review Focus 4).
  - Processor: `AIEngineError` con `retryable: false` → `UnrecoverableError`; retryable → relanza;
    outcomes `'NO_TAGS' | 'NOTHING_NEW' | 'NOT_FOUND'` → termina sin error.
  - Request: sin etiquetas con descripción → `AUTO_TAG_NOT_READY`; con 3 ids recientes → 3 `now()` y
    `{ queued: 3 }`; `recentConversationIds` recibe `now - 90 días` y `500`.
  - Controller: `POST tags/auto-tag` → `{ queued }`; un `member` → 403.
  - Repo: `list` devuelve `conversationCount` con el conteo de links de cada etiqueta.

- [ ] **Step 2: Run** `pnpm --filter api test -- tagging auto-tag process-inbound` → FAIL.

- [ ] **Step 3: Implementar** siguiendo `SummaryQueueModule` / `SummaryProcessor` (productor en su
  módulo, worker registrado en `QueueModule`). Worker con `concurrency: 2`
  (`@Processor(TAGGING_QUEUE, { concurrency: 2 })`). En inbound: `void this.taggingQueue.afterSilence(…).catch(…)`.

- [ ] **Step 4: README API.** Endpoint nuevo en "Admin portal API" y `AUTO_TAG_NOT_READY` en "Errors";
  en la sección de arquitectura/colas, la cola `conversation-tagging`.

- [ ] **Step 5: Run** `.claude/scripts/check.sh api ci` → verde.

- [ ] **Step 6: Commit** (usuario)

```bash
git add apps/api
git commit -m "feat(api): auto-tag conversations after 10 minutes of silence and on demand"
```

---

### Task 4: Portal web — pantalla "Etiquetas" y sección CRM del menú

Cambio aprobado en chat (2026-11-28): las etiquetas tienen pantalla propia en una sección "CRM" del menú
(Embudo + Etiquetas; luego Campañas). El diálogo "Administrar etiquetas" del chat se elimina: el menú de
etiquetas de la conversación solo aplica etiquetas y su enlace "Administrar etiquetas" lleva a la pantalla.

**Files:**
- Modify: `apps/web/src/domain/tag.ts`, `application/ports/tags.port.ts`,
  `infrastructure/http/dto/tag.schema.ts`, `infrastructure/http/tags.api.ts`,
  `infrastructure/http/dto/conversations.schema.ts` (tags de la conversación)
- Create: `ui/pages/tags/tags-page.tsx` (+ `tags-page.test.tsx`), ruta `/t/$tenantId/tags` (mismo patrón
  que `/t/$tenantId/pipeline`), reutilizando `TagForm`/`TagRow` movidos desde `manage-tags-dialog.tsx`
- Delete: `ui/pages/conversations/manage-tags-dialog.tsx` (su contenido se mueve a `ui/pages/tags/`)
- Modify: `ui/layout/sidebar.tsx` (secciones MAIN = Dashboard, Conversaciones; CRM = Embudo, Etiquetas;
  CONFIGURACIÓN = Canales, Atención, Configuración del bot), `ui/components/tag-chip.tsx`,
  `ui/pages/conversations/tags-menu.tsx`
- Modify: `ui/i18n/locales/es.ts`, `ui/i18n/locales/en.ts`, `apps/web/README.md`
- Test: `ui/pages/tags/tags-page.test.tsx`, `ui/pages/conversations/conversations-page.test.tsx`, specs de schema

**Interfaces:**
- Consumes: contrato de Tasks 1 y 3 (incluye `conversationCount` en `GET /tags`).
- Produces: `ConversationTag.aiDescription: string | null`, `ConversationTag.conversationCount?: number`;
  `TagInput.aiDescription: string | null`; `AppliedTag extends ConversationTag { byBot: boolean }` en las
  conversaciones; `TagsPort.autoTagExisting(tenantId): Promise<{ queued: number }>`;
  `TagChip` acepta `byBot?: boolean`. Constante `TAG_AI_DESCRIPTION_MAX = 200` en `domain/tag.ts`.
  Nav label `tags` y secciones `crm`, `settings` en `layout.nav`.

- [ ] **Step 1: Tests que fallan.**
  - Schema: tag sin `aiDescription` → `null`; tag de conversación sin `byBot` → `false`.
  - Pantalla Etiquetas: lista nombre, color, descripción ("El bot no la usa" si es `null`) y
    "N conversaciones"; crear/editar envía `aiDescription`; borrar pide confirmación en la UI (no `window.confirm`).
  - Botón "Etiquetar conversaciones existentes" llama `autoTagExisting` y muestra
    "Se pusieron en cola 12 conversaciones para etiquetar."; con `AUTO_TAG_NOT_READY` muestra el
    mensaje de `apiErrors`. Un `member` ve la lista pero no los botones de edición ni el de etiquetar.
  - Menú lateral: "Etiquetas" aparece bajo el título "CRM" junto a "Embudo".
  - Menú de etiquetas del chat: "Administrar etiquetas" es un enlace a `/t/$tenantId/tags`.
  - Chip con `byBot` muestra el ícono `Bot` (lucide) con `aria-label` "Puesta por el bot".

- [ ] **Step 2: Run** `pnpm --filter web test` → FAIL.

- [ ] **Step 3: Implementar.** Copy es (en equivalente):
  - Título de la pantalla: "Etiquetas"; subtítulo: "Clasifica tus conversaciones. El bot usa las que tienen descripción."
  - Label: "Cuándo la usa el bot"; placeholder: "Ej.: pregunta por cuotas o financiación";
    ayuda: "Si la dejas vacía, el bot no usa esta etiqueta."
  - Botón: "Etiquetar conversaciones existentes"; ayuda: "El bot revisa las conversaciones de los
    últimos 90 días (hasta 500)."
  - Éxito: "Se pusieron en cola {{count}} conversaciones para etiquetar."
  - `apiErrors.AUTO_TAG_NOT_READY`: "Agrega una descripción a al menos una etiqueta para que el bot pueda usarla."
  - Ícono: "Puesta por el bot". Secciones del menú: "CRM", "Configuración".
  La pantalla cabe en el viewport sin scroll de página (la lista hace scroll propio si hace falta).

- [ ] **Step 4: README web.** Pantalla Etiquetas, sección CRM del menú, ícono del bot en el chat.

- [ ] **Step 5: Run** `.claude/scripts/check.sh all ci` → verde.

- [ ] **Step 6: Commit** (lo ejecuta el usuario; comando en el mensaje de cierre de la tarea).
