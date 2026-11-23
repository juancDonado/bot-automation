# "Probá tu bot" persistente Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guardar la charla de "Probá tu bot" por empresa y admin, retomarla al recargar y borrarla con "Reiniciar".

**Architecture:** Tabla propia `bot_test_exchanges` (un registro por intercambio) detrás de un puerto de dominio. `TestBotUseCase` arma el historial desde lo guardado y guarda el intercambio solo si el motor respondió. Controller con GET/POST/DELETE en `portal/tenants/:t/bot/test`; la web carga la charla con TanStack Query.

**Tech Stack:** NestJS 10, Prisma 5, Zod, Jest; React 18, TanStack Query, MSW, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-23-persistent-bot-playground-design.md`

## Global Constraints

- Permiso `bot.manage` en los tres endpoints; el usuario sale de `@CurrentUser()`.
- Nada de la prueba toca `Conversation`, `Message`, `AiToolExecutionLog`, métricas, inbox, avisos ni resúmenes.
- El motor ve los últimos 19 turnos guardados + el mensaje nuevo como último turno USER (como hoy).
- Si el motor falla (502) no se guarda nada.
- La migración la corre el desarrollador: `pnpm --filter api exec prisma migrate dev --name bot_test_exchanges`.
- Validar con `.claude/scripts/check.sh [api|web|all] ci`.

## Review Focus

1. Dos admins en la misma empresa: cada uno ve y borra solo su charla → test en Task 2 (`clear`/`list` reciben `userId`) y Task 3 (el controller pasa `user.id`).
2. Respuesta `null` del bot (NO_ACTION): el turno del cliente se guarda igual y el historial no lleva turno ASSISTANT vacío → test en Task 2.
3. Fallo del motor: no queda un intercambio a medias → test en Task 2.
4. Recarga con charla guardada y prompt distinto: aparece "El prompt cambió" → test en Task 4.
5. Reiniciar falla (red): la charla no desaparece de pantalla → test en Task 4.

---

### Task 1: Persistencia de intercambios de prueba

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (modelo nuevo + relaciones inversas en `Tenant` y `User`)
- Create: `apps/api/src/domain/ai/bot-test-exchange.ts`
- Create: `apps/api/src/domain/ports/bot-test-exchange-repository.port.ts`
- Modify: `apps/api/src/domain/index.ts`
- Create: `apps/api/src/infrastructure/persistence/prisma-bot-test-exchange.repository.ts`
- Modify: `apps/api/src/infrastructure/persistence/persistence.module.ts` (token + provider + export, como `CONVERSATION_SUMMARY_REPOSITORY_PORT`)

**Interfaces:**
- Produces:
  - `type BotTestOutcome = 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF'`
  - `interface BotTestAction { tool: string; arguments: Record<string, unknown>; simulated: boolean; succeeded: boolean }` (misma forma que `SandboxAction`; `SandboxAction` pasa a ser alias de este tipo)
  - `interface BotTestExchangeRecord { id: string; tenantId: string; userId: string; systemPrompt: string; message: string; reply: string | null; outcome: BotTestOutcome; actions: readonly BotTestAction[]; at: Date }`
  - `type NewBotTestExchange = Omit<BotTestExchangeRecord, 'id'>`
  - `interface BotTestExchangeRepositoryPort { append(record: NewBotTestExchange): Promise<BotTestExchangeRecord>; list(tenantId: string, userId: string, limit: number): Promise<BotTestExchangeRecord[]> /* los últimos `limit`, en orden cronológico */; clear(tenantId: string, userId: string): Promise<void> }`
  - Token `BOT_TEST_EXCHANGE_REPOSITORY_PORT`.

- [ ] **Step 1:** Modelo Prisma `BotTestExchange` (`@@map("bot_test_exchanges")`): `id String @id @default(cuid())`, `tenantId` (FK Tenant `onDelete: Cascade`), `userId` (FK User `onDelete: Cascade`), `systemPrompt String`, `message String`, `reply String?`, `outcome String`, `actions Json`, `createdAt DateTime @default(now())`, `@@index([tenantId, userId, createdAt])`. El hook corre `prisma format` + `validate`. Expected: sin errores.
- [ ] **Step 2:** Tipos y puerto de dominio, exportados desde `domain/index.ts`; `SandboxAction` = alias de `BotTestAction`.
- [ ] **Step 3:** `PrismaBotTestExchangeRepository`: `list` ordena por `createdAt desc`, `take: limit` y revierte; mapea `createdAt` → `at`, `actions` desde Json.
- [ ] **Step 4:** Registrar en `PersistenceModule`. Run: `.claude/scripts/check.sh api types`. Expected: PASS.
- [ ] **Step 5:** Pedir al desarrollador que corra la migración (Global Constraints).

### Task 2: Casos de uso con charla guardada

**Files:**
- Modify: `apps/api/src/application/use-cases/bot-playground/test-bot.use-case.ts` (+ spec)
- Create: `apps/api/src/application/use-cases/bot-playground/bot-test-chat.use-cases.ts` (+ spec): `GetBotTestChatUseCase`, `ClearBotTestChatUseCase`
- Modify: `apps/api/src/application/index.ts`, `apps/api/src/infrastructure/core/portal-core.module.ts`

**Interfaces:**
- Consumes: Task 1 (`BotTestExchangeRepositoryPort`, `BotTestExchangeRecord`, token).
- Produces:
  - `TestBotInput = { tenantId: string; userId: string; systemPrompt: string; message: string }` (sin `history`); `execute(input): Promise<BotTestExchangeRecord>`.
  - `GetBotTestChatUseCase.execute(tenantId, userId): Promise<BotTestExchangeRecord[]>` (límite `BOT_TEST_CHAT_LIMIT = 100`).
  - `ClearBotTestChatUseCase.execute(tenantId, userId): Promise<void>`.
  - `TestBotResult` y `PlaygroundTurn` se eliminan de las exportaciones.

- [ ] **Step 1: Tests que fallan** (en `test-bot.use-case.spec.ts`, repo falso en memoria):
  - `'builds the history from the saved chat: each message, then its reply'`: con guardados `[{message:'Hola', reply:'¡Hola!'}]` y mensaje `'¿Hacen envíos?'` → `run` recibe `history` `[USER 'Hola', ASSISTANT '¡Hola!', USER '¿Hacen envíos?']`.
  - `'skips the reply of an exchange where the bot did not answer'`: guardado `{message:'x', reply:null}` → historial `[USER 'x', USER nuevo]`.
  - `'sees the last 19 saved turns plus the new message'`: 15 intercambios con respuesta → `history` de largo 20, `history.at(-1)` es el nuevo mensaje.
  - `'saves the exchange with its prompt, reply, outcome and actions, and returns it'`: `append` recibe `{ tenantId, userId, systemPrompt, message, reply, outcome, actions, at }` y `execute` devuelve el registro.
  - `'saves nothing when the engine fails'`: `run` rechaza con `AIEngineError` → `BotTestFailedError` y `append` no se llamó.
  - En `bot-test-chat.use-cases.spec.ts`: `'lists the chat of that admin in that company'` (`list` con `('tenant_1','user_1',100)`) y `'clears only that admin's chat'` (`clear('tenant_1','user_1')`).
- [ ] **Step 2:** Run: `pnpm --filter api test -- bot-playground`. Expected: FAIL.
- [ ] **Step 3:** Implementar. El historial se arma con `list(tenantId, userId, 10)` (10 intercambios ≥ 19 turnos), aplanado y recortado a los últimos 19. `at` viene del `ClockPort` si el use case de resumen ya lo usa; si no, `new Date()`.
- [ ] **Step 4:** Run: `pnpm --filter api test -- bot-playground`. Expected: PASS.

### Task 3: Endpoints GET/POST/DELETE

**Files:**
- Modify: `apps/api/src/interfaces/http/portal/bot-playground.controller.ts` (+ spec)
- Modify: `apps/api/README.md` (fila de `bot/test`: GET/POST/DELETE, body sin `history`)

**Interfaces:**
- Consumes: Task 2.
- Produces (contrato HTTP):
  - `GET /portal/tenants/:t/bot/test` → `{ exchanges: BotTestExchangeView[] }`
  - `POST /portal/tenants/:t/bot/test` body `{ systemPrompt: string ≤20000, message: string trim 1–2000 }` (`.strict()`) → `BotTestExchangeView`, 200
  - `DELETE /portal/tenants/:t/bot/test` → 204
  - `BotTestExchangeView = { id, systemPrompt, message, reply: string|null, outcome, actions: BotTestAction[], at: ISO string }`

- [ ] **Step 1: Tests que fallan:** `'runs the playground as the signed-in admin'` (execute recibe `userId: 'user_1'`, respuesta con `at` ISO); `'lists the admin chat'`; `'clears the admin chat'`; `'rejects a body with history'` (BadRequest por `.strict()`); se mantienen los rechazos de prompt > 20000, mensaje vacío y > 2000. Se eliminan los tests de `history`.
- [ ] **Step 2:** Run: `pnpm --filter api test -- bot-playground.controller`. Expected: FAIL.
- [ ] **Step 3:** Implementar con `@CurrentUser() user: User` y `user.id`; `@Delete('test') @HttpCode(204)`.
- [ ] **Step 4:** Run: `.claude/scripts/check.sh api ci`. Expected: PASS.

### Task 4: Web — cargar, enviar y reiniciar la charla guardada

**Files:**
- Modify: `apps/web/src/application/ports/bot-playground.port.ts`
- Modify: `apps/web/src/infrastructure/http/bot-playground.api.ts`
- Modify: `apps/web/src/ui/pages/bot/bot-playground.tsx`
- Modify: `apps/web/src/ui/pages/bot/bot-page.test.tsx` (+ handlers MSW por defecto: GET → `{ exchanges: [] }`, DELETE → 204)

**Interfaces:**
- Consumes: contrato de Task 3.
- Produces: `BotPlaygroundPort { chat(tenantId): Promise<PlaygroundExchange[]>; send(tenantId, { systemPrompt, message }): Promise<PlaygroundExchange>; clear(tenantId): Promise<void> }`, `PlaygroundExchange = { id, systemPrompt, message, reply, outcome, actions, at: Date }`. Query key `['bot-playground', tenantId]`.

- [ ] **Step 1: Tests que fallan:**
  - `'shows the saved chat when the page opens'`: GET devuelve un intercambio con acción simulada → se ven mensaje, respuesta y `'Llamaría a crear_pedido (simulado)'`.
  - `'warns when the saved chat started with another prompt'`: intercambio guardado con `systemPrompt: 'Prompt viejo'` → `'El prompt cambió: reiniciá para probar desde cero.'`.
  - `'sends only the prompt and the message'`: el body del POST es exactamente `{ systemPrompt: 'Sos el asistente de Casa Nébula.', message: 'Hola' }`.
  - `'Reiniciar deletes the saved chat'`: tras click, DELETE recibido y la charla vacía.
  - `'keeps the chat when starting over fails'`: DELETE → 500 → la charla sigue y se muestra `'No pudimos reiniciar la charla.'`.
  - Se ajustan los tests existentes (I2 de 19 turnos pasa al servidor: se elimina `'never sends more than the last 19 turns'`).
- [ ] **Step 2:** Run: `pnpm --filter web test -- bot-page`. Expected: FAIL.
- [ ] **Step 3:** Implementar: `useQuery` para la charla; `send` agrega el intercambio a la cache con `setQueryData`; Reiniciar con `useMutation` que en éxito deja la cache en `[]`; `promptAtStart = exchanges[0]?.systemPrompt ?? null`. "escribiendo…", Reiniciar deshabilitado mientras hay envío o borrado pendiente, y texto devuelto al fallar se mantienen. Mientras carga la charla, el cuadro de mensaje queda deshabilitado.
- [ ] **Step 4:** Run: `.claude/scripts/check.sh all ci`. Expected: PASS.
- [ ] **Step 5:** Prueba en navegador (con la migración corrida): charla, recarga, sigue; Reiniciar, se borra.
