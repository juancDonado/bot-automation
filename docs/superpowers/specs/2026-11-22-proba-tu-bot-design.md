# "Probá tu bot"

Fecha: 2026-11-22 · Apps: `apps/api` + `apps/web` · Estado: borrador para aprobación

## Intención

En Configuración del bot, un chat de prueba donde el admin escribe como si fuera un cliente y ve
cómo responde el bot de esa empresa (prompt, motor de IA y tools), **con el borrador del prompt que
está editando, antes de guardarlo**. Así un cambio de prompt se valida sin que llegue a ningún
cliente.

## Objetivos

- Probar el **borrador** del prompt (texto del editor, guardado o no).
- Mismo comportamiento que el bot real: mismo motor de la empresa, mismas tools, mismo ciclo de
  decisión (IA → tools → IA, máximo 3 vueltas).
- Ver qué hizo el bot además de responder: qué tools usó, con qué datos y si fueron reales o
  simuladas.
- Cero efectos reales: no se guarda nada, no aparece en métricas, bandeja ni avisos, no se envía
  nada a ningún canal.

## No objetivos (primera versión)

- **Conversación de prueba persistente** (sobrevivir a recargar la página, retomarla después,
  compartirla). Pedido explícito del desarrollador para una etapa siguiente; ver "Seguimiento".
- Probar desde otros roles (dueño/agente): Configuración del bot es solo del admin.
- Simular canal (adjuntos, audios): solo texto.
- Comparar dos prompts lado a lado.

## Anti-objetivos

- Que una prueba cree un pedido, un lead, una derivación o mande un aviso a n8n.
- Que la prueba quede registrada en `AiToolExecutionLog` (contaría leads en las métricas).
- Que el bot real y el de prueba decidan distinto por tener lógica duplicada.

## Restricciones

- Capas y DoD de `arquitectura-api.md` / `arquitectura-web.md`; contrato en `apps/api/README.md`.
- Motor: `AiEngineResolver.resolve(tenantId)`. Cada mensaje de prueba gasta la key de la empresa
  (igual que un cliente) y sus errores no reintentables quedan como `lastError` del motor (es la
  misma key: correcto).
- Prompt ≤ 20000 caracteres (mismo límite que el editor).

## Enfoques considerados

1. **Elegido: prueba sin persistencia.** Endpoint que recibe borrador + charla (vive en el
   navegador) + mensaje nuevo, corre el ciclo de decisión extraído del procesamiento real con tools
   en "modo prueba" y devuelve respuesta + acciones. No toca la base.
2. Conversaciones de prueba guardadas por el circuito completo (canal falso, cola, outbox).
   Reusa todo y persiste, pero exige excluirlas de métricas/contadores/bandeja en todos lados y
   depende de que la simulación no se escape. Más trabajo y riesgo; queda como base del
   seguimiento "persistente".

## Diseño

### Ciclo de decisión compartido (`BotTurnService`)

- Se extrae de `ProcessInboundMessageUseCase` el ciclo "pedir decisión → ejecutar tools → volver a
  pedir" (hasta `MAX_TOOL_ITERATIONS = 3`) a un servicio de aplicación:
  `run(input: { tenantId; conversationId; systemPrompt; history; incomingMessage; tools: TenantToolset;
  executeTool: (call) => Promise<AIToolExecutionResult> }): Promise<BotTurnResult>` con
  `BotTurnResult = { decision: AIDecisionResult; toolResults: AIToolExecutionResult[]; loopExceeded: boolean }`.
- El procesamiento real lo usa con su ejecutor actual (`ExecuteAIToolCallUseCase`, que registra
  en el log) y conserva todo lo demás (derivación por exceso, outbox, re-chequeo de toma humana).
- La prueba lo usa con el ejecutor de modo prueba. Los tests existentes del procesamiento real
  siguen pasando sin cambios de comportamiento.

### Tools en modo prueba (`SandboxToolExecutor`)

- **Solo lectura, se ejecutan de verdad:** `get_order_status` (consulta pedidos de esa empresa).
- **Con efectos, se simulan:** `escalate_to_human` (no deriva, no avisa) y todas las tools de
  workflow (HTTP a n8n/Make/Zapier: no se llaman).
- Una tool simulada devuelve a la IA un resultado exitoso genérico
  (`{ ok: true, simulated: true }`) para que la charla siga como seguiría en real.
- Nada se registra en `AiToolExecutionLog`.
- Clasificación: propiedad `sideEffects: boolean` en `AIToolHandlerPort` (default `true` = se
  simula; `get_order_status` la declara `false`). Una tool nueva es segura por defecto.

### Endpoint

`POST /portal/tenants/:t/bot/test` (permiso `bot.manage`):

- Body: `{ systemPrompt: string (≤ 20000), history: [{ from: 'customer' | 'bot', text }] (≤ 40),
  message: string (1–2000) }`.
- Respuesta: `{ reply: string | null, outcome: 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF',
  actions: [{ tool, arguments, simulated: boolean, succeeded: boolean }] }`.
  - `WOULD_HAND_OFF` cuando el bot llamó a `escalate_to_human` o se pasó de vueltas de tools.
- Errores: motor → `502` con mensaje fijo en español (como el resumen); validación → `400`.
- No requiere canal configurado ni suscripción activa (es configuración).

### Interfaz (Configuración del bot)

```
┌ Prompt del negocio ─────────────────┐ ┌ Probá tu bot ─────────────── [Reiniciar] ┐
│ [editor del prompt]                 │ │ Usa el texto del editor, aunque no esté  │
│                                     │ │ guardado. Nada llega a tus clientes.     │
│                     [Guardar]       │ │                                          │
└─────────────────────────────────────┘ │  Cliente: ¿tienen envío a domicilio?     │
                                        │        Bot: Sí, a todo el país…          │
                                        │  · Consultó get_order_status (real)      │
                                        │  · Llamaría a crear_pedido {…} (simulado)│
                                        │  · Derivaría a un humano (simulado)      │
                                        │ [Escribí como si fueras un cliente…][→]  │
                                        └──────────────────────────────────────────┘
```

- Panel al lado del editor (debajo en pantallas chicas), con las mismas burbujas del chat de la
  bandeja y marcas para las acciones.
- La charla vive en el estado de la página; "Reiniciar" la vacía. Se usa el texto actual del
  editor en cada mensaje (si cambia el prompt a mitad de charla, el siguiente mensaje usa el nuevo;
  aviso discreto "El prompt cambió: reiniciá para probar desde cero").
- Mientras responde: burbuja "escribiendo…"; error: mensaje en `destructive` y el texto vuelve a
  la caja.

## Tests que fijan el comportamiento (mínimos)

- `BotTurnService`: mismos casos que hoy cubre el procesamiento (respuesta directa, tool y
  respuesta, exceso de vueltas) con un ejecutor falso.
- Procesamiento real: suite actual en verde sin cambios de expectativas.
- `SandboxToolExecutor`: `get_order_status` se ejecuta; `escalate_to_human` y una tool de workflow
  no se ejecutan, devuelven `{ ok: true, simulated: true }`; nunca se llama al log.
- Endpoint: usa el `systemPrompt` del body (no el guardado); `WOULD_HAND_OFF` al simular
  derivación; 400 con prompt > 20000; solo `bot.manage`.
- Web: enviar muestra la respuesta y las acciones con "(simulado)"; "Reiniciar" vacía; error del
  motor visible.

## Seguimiento (pedido)

- **Conversación de prueba persistente**: guardar las charlas de prueba (por empresa y usuario)
  para retomarlas, con historial. Base natural: el enfoque 2 (conversaciones marcadas como prueba)
  o una tabla propia de sesiones de prueba. A diseñar en su propia etapa.

## A criterio del implementador

- Forma exacta de extraer el ciclo sin cambiar el comportamiento real (refactor cubierto por la
  suite existente).
- Detalle visual del panel dentro del estilo vigente.

## Decisiones tomadas por el agente (revisables)

- `get_order_status` real; todo lo demás simulado. Tools nuevas simuladas por defecto.
- Historial de prueba en el navegador, máx. 40 turnos; mensaje ≤ 2000 caracteres.
- Panel al lado del editor, usando siempre el texto actual del editor.
- Solo admin (`bot.manage`), como el resto de la pantalla.
