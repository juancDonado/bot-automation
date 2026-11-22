# "Probá tu bot" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chat de prueba en Configuración del bot que corre el bot de la empresa con el borrador del prompt, sin efectos reales.

**Architecture:** Se extrae el ciclo de decisión de `ProcessInboundMessageUseCase` a `BotTurnService` (lo usan el procesamiento real y la prueba). Un `SandboxToolExecutor` ejecuta solo las tools sin efectos y simula el resto sin registrar nada. `TestBotUseCase` + `POST /portal/tenants/:t/bot/test`; en la web, `BotPlayground` al lado del `PromptEditor`, alimentado con el borrador.

**Tech Stack:** NestJS 10, Jest · React 18, TanStack Query, Zod, Vitest + MSW.

**Spec:** `docs/superpowers/specs/2026-11-22-proba-tu-bot-design.md`

## Global Constraints

- Rama `feat/bot-playground`; commits los hace el desarrollador. Sin migraciones.
- `MAX_TOOL_ITERATIONS = 3` (el del procesamiento real, compartido).
- Body: `systemPrompt` ≤ 20000; `history` ≤ 40 turnos `{ from: 'customer' | 'bot', text }`; `message` 1–2000.
- Tool simulada → resultado para la IA `{ ok: true, simulated: true }`, `succeeded: true`; nunca se registra en `AiToolExecutionLog`.
- `AIToolHandlerPort.sideEffects?: boolean` — ausente = `true` (se simula). Solo `get_order_status` declara `false`.
- Permiso `bot.manage`. Errores del motor → 502 con los mensajes fijos en español del resumen.
- DoD: `.claude/scripts/check.sh all ci` verde; el procesamiento real sin cambios de comportamiento.

## Review Focus

1. Prompt vacío en el editor → la prueba usa el prompt vacío (no el guardado) y el bot responde igual (Task 3: test con `systemPrompt: ''`).
2. El bot pide una tool que no existe → resultado de error a la IA (como en real), sin excepción (Task 2).
3. La IA pide `escalate_to_human` y además responde texto en la vuelta siguiente → `outcome: 'WOULD_HAND_OFF'` y `reply` con el texto (Task 3).
4. Una tool sin efectos que lanza error → `succeeded: false` en `actions`, la charla sigue (Task 2).
5. Admin navega a otra empresa con charla abierta → la charla se reinicia (no mezcla empresas) (Task 5).

---

### Task 1: `BotTurnService` (extraer el ciclo de decisión)

**Files:** Create `apps/api/src/application/services/bot-turn.service.ts` (+ `.spec.ts`); Modify `process-inbound-message.use-case.ts`, `infrastructure/core/core.module.ts`, `application/index.ts`.

**Interfaces:**
- Produces:
  - `interface BotTurnInput { tenantId: string; conversationId: string; systemPrompt: string; history: readonly ConversationTurn[]; incomingMessage: NormalizedMessage; tools: readonly AIToolDefinition[]; executeTool: (call: AIToolCall) => Promise<AIToolExecutionResult> }`
  - `interface BotTurnResult { decision: AIDecisionResult; toolResults: AIToolExecutionResult[]; loopExceeded: boolean }`
  - `BotTurnService.run(input: BotTurnInput): Promise<BotTurnResult>`; exporta `MAX_TOOL_ITERATIONS = 3`.
- `ProcessInboundMessageUseCase` llama `run` con `executeTool: (call) => executeAIToolCall.execute(call, toolContext)` y `systemPrompt: tenantContext.aiSystemPrompt`; `loopExceeded` → la derivación actual.

- [ ] **Step 1:** Tests de `BotTurnService` (motor y ejecutor falsos): `MESSAGE` directo → `toolResults: []`, `loopExceeded: false`; `TOOL_CALL` luego `MESSAGE` → ejecuta la tool una vez, el segundo `decide` recibe el historial con el turno de resultado (`toolResultsToTurns`); 4 `TOOL_CALL` seguidos → 3 vueltas, `loopExceeded: true`; usa `systemPrompt` del input.
- [ ] **Step 2:** FAIL. **Step 3:** implementar y refactorizar el procesamiento real para usarlo. **Step 4:** PASS + suite completa de la API sin cambiar expectativas de `process-inbound-message.use-case.spec.ts`.

### Task 2: `SandboxToolExecutor`

**Files:** Create `apps/api/src/application/services/sandbox-tool-executor.ts` (+ spec); Modify `domain/ai/ai-tool-handler.port.ts`, `infrastructure/ai/tools/get-order-status.tool.ts`.

**Interfaces:**
- Produces: `class SandboxToolExecutor { constructor(toolset: TenantToolset, context: AIToolExecutionContext); execute(call: AIToolCall): Promise<AIToolExecutionResult>; actions(): readonly SandboxAction[] }` con `SandboxAction = { tool: string; arguments: Readonly<Record<string, unknown>>; simulated: boolean; succeeded: boolean }` (en orden de llamada).

- [ ] **Step 1:** Tests: handler con `sideEffects: false` → se ejecuta y `actions()` lo marca `simulated: false`; handler sin `sideEffects` (o `true`) → no se llama a `execute`, devuelve `{ toolCallId, toolName, succeeded: true, output: { ok: true, simulated: true } }`, `simulated: true`; tool inexistente → `succeeded: false` con `errorMessage` y no lanza; handler real que lanza → `succeeded: false`, la acción queda `succeeded: false`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar; `GetOrderStatusTool` suma `readonly sideEffects = false`. **Step 4:** PASS.

### Task 3: `TestBotUseCase` + endpoint

**Files:** Create `apps/api/src/application/use-cases/bot-playground/test-bot.use-case.ts` (+ spec), `apps/api/src/interfaces/http/portal/bot-playground.controller.ts` (+ spec); Modify `portal.module.ts`, `portal-core.module.ts`, `application/index.ts`, `apps/api/README.md`.

**Interfaces:**
- Consumes: Task 1 `BotTurnService.run`, Task 2 `SandboxToolExecutor`, `AiToolHandlerRegistryService.toolsFor(tenantId)`.
- Produces:
  - `TestBotUseCase.execute(input: { tenantId: string; systemPrompt: string; history: readonly { from: 'customer' | 'bot'; text: string }[]; message: string }): Promise<{ reply: string | null; outcome: 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF'; actions: readonly SandboxAction[] }>`
  - HTTP `POST /portal/tenants/:tenantId/bot/test` (`bot.manage`) con el body del spec.
- Contexto de tools de prueba: `conversationId: 'playground'`, `channel: WHATSAPP`, `contact: { externalId: 'playground', displayName: 'Cliente de prueba' }`, `inboundExternalMessageId: 'playground'`.
- `outcome`: `WOULD_HAND_OFF` si alguna acción es `escalate_to_human` o `loopExceeded`; si no, `REPLIED` con `MESSAGE` y `NO_ACTION` en otro caso.
- Errores del motor: `AIEngineError` → `SummaryFailedError`-like propio `BotTestFailedError(retryable)` con los mismos textos fijos (reusar las constantes del resumen moviéndolas a `application/errors/engine-messages.ts`) → 502 en el filtro.

- [ ] **Step 1:** Tests del caso de uso: pasa `systemPrompt` del input (incluido `''`) a `run`; historia `customer`→`USER`, `bot`→`ASSISTANT`; `escalate_to_human` simulado + texto → `WOULD_HAND_OFF` con `reply`; `AIEngineError` → `BotTestFailedError` sin texto crudo. Tests del controller: body inválido (prompt 20001, 41 turnos, mensaje vacío) → 400.
- [ ] **Step 2:** FAIL. **Step 3:** implementar; README (fila del endpoint). **Step 4:** PASS; `check.sh api ci` verde.

### Task 4: Web — datos

**Files:** Create `apps/web/src/application/ports/bot-playground.port.ts`, `apps/web/src/infrastructure/http/bot-playground.api.ts`, `apps/web/src/infrastructure/http/dto/bot-playground.schema.ts`; Modify `application/services.ts`, `infrastructure/create-services.ts`, `src/test/api-mocks.ts` si hace falta.

**Interfaces:**
- Produces: `BotPlaygroundPort.send(tenantId: string, input: { systemPrompt: string; history: readonly PlaygroundTurn[]; message: string }): Promise<PlaygroundReply>`; `PlaygroundTurn = { from: 'customer' | 'bot'; text: string }`; `PlaygroundReply = { reply: string | null; outcome: 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF'; actions: { tool: string; arguments: Record<string, unknown>; simulated: boolean; succeeded: boolean }[] }`; servicio `botPlayground`.

- [ ] Sin test propio (lo cubre Task 5); `check.sh web types` verde.

### Task 5: Web — panel "Probá tu bot"

**Files:** Create `apps/web/src/ui/pages/bot/bot-playground.tsx`; Modify `bot-page.tsx` (estado `draft`), `prompt-editor.tsx` (`onDraftChange?: (text: string) => void`), `bot-page.test.tsx`.

- Panel con título "Probá tu bot", texto "Usa el texto del editor, aunque no esté guardado. Nada llega a tus clientes.", botón "Reiniciar", caja con `aria-label="Mensaje de prueba"` (Enter envía), burbujas cliente/bot, marcas de acción: real → `Consultó <tool>`; simulada `escalate_to_human` → `Derivaría a un humano (simulado)`; otra simulada → `Llamaría a <tool> (simulado)` con los argumentos en un `<details>`; `succeeded: false` → `(falló)`. "escribiendo…" mientras espera. Error → `role="alert"`, el texto vuelve a la caja.
- Aviso "El prompt cambió: reiniciá para probar desde cero" si el borrador cambió desde el primer mensaje de la charla. El componente lleva `key={tenantId}` (charla nueva al cambiar de empresa).

- [ ] **Step 1:** Tests (renderApp + MSW): escribir "¿hacen envíos?" + Enter → POST con `systemPrompt` = texto del editor sin guardar (editarlo antes en el test) y `history: []`; muestra la respuesta y "Llamaría a crear_pedido (simulado)"; segundo mensaje manda `history` con los dos turnos previos; "Reiniciar" vacía; 502 → mensaje visible y el texto vuelve a la caja.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS; `check.sh all ci` verde.

### Task 6: Cierre

- [ ] Knowledge (`arquitectura-api.md`): regla "tools declaran `sideEffects`; el modo prueba simula todo lo que no diga `false`" y "el ciclo de decisión vive en `BotTurnService`".
- [ ] Revisión independiente; verificación en el navegador contra el backend local.
