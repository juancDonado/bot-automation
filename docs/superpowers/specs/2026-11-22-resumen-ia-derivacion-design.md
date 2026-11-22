# Resumen con IA de la conversación

Fecha: 2026-11-22 · Apps: `apps/api` + `apps/web` · Estado: borrador para aprobación

## Intención

Que quien atiende una conversación desde la bandeja humana entienda en segundos qué quiere el
cliente y qué hizo el bot, sin leer todo el chat. Dos momentos:

1. **Al derivar el bot** (tool `escalate_to_human` o corte por exceso de tools): el resumen se
   genera solo, en segundo plano, y está listo cuando el agente abre la conversación.
2. **Botón "Resumir"**: cuando un agente toma por su cuenta una conversación que atendía el bot, o
   quiere actualizar el resumen, lo pide en el momento.

## Objetivos

- Un resumen corto (máx. ~3 líneas) en español: qué quiere el cliente, qué hizo el bot, datos ya
  capturados (pedido, nombre, etc.) si los hay.
- Arriba del chat en la bandeja, con cuándo se generó y si fue al derivar o pedido a mano.
- Generado con el motor de IA **de la empresa** (plataforma o su propia key).
- Si la derivación tuvo resumen, el webhook de avisos (n8n) recibe un evento con él.

## No objetivos

- Resumen en la notificación del navegador (sigue genérica).
- Resúmenes automáticos sin derivación (al abrir, periódicos).
- Editar el resumen a mano.
- Traducciones o tono configurable.

## Anti-objetivos

- Que una falla del motor de IA impida o demore la derivación (la derivación nunca espera al
  resumen).
- Que se resuma con datos de otra empresa o con el motor de otra empresa.
- Que el botón dispare llamadas en ráfaga a la key del cliente.
- Que el resumen invente datos: si algo no está en la conversación, no aparece.

## Restricciones

- Capas y DoD de `arquitectura-api.md` / `arquitectura-web.md`; contrato en `apps/api/README.md`.
- Migración nueva (la aplica el desarrollador).
- `HandOffToHumanUseCase` nunca lanza; `HandoffNotifierPort.notify` es best effort.
- El motor se obtiene con `AiEngineResolver.resolve(tenantId)` (nunca un motor fijo).
- Polling existente: el detalle se refresca cada 5 s, así que un resumen generado en segundo plano
  aparece solo.

## Enfoques considerados

1. **Elegido: un solo resumidor con dos disparadores.** Caso de uso que pide el resumen al motor
   (llamada aparte, sin tools) y lo guarda; al derivar se encola un job; el botón lo llama directo.
   Mismo formato en ambos casos; una llamada extra por derivación.
2. Híbrido (resumen al derivar dentro de los argumentos de la tool). Sin llamada extra pero dos
   calidades y el corte por tools sin resumen. Descartado.
3. Resumir solo al abrir. Sin resumen listo antes de abrir ni para el aviso. Descartado.

## Diseño

### Datos (migración `conversation_summaries`)

Tabla `ConversationSummary`: `id, tenantId, conversationId, text (≤ 600), trigger (HANDOFF |
MANUAL), requestedByUserId?, requestedByName?, createdAt`; índice `[tenantId, conversationId,
createdAt]`. Se guarda historial; el portal muestra el último.

### Generación (`SummarizeConversationUseCase`)

- Entrada: `tenantId`, `conversationId`, `trigger`, actor opcional.
- Lee los últimos **40 mensajes** de la conversación y las tool runs del mismo rango.
- Llama a `AiEngineResolver.resolve(tenantId).decide(...)` **sin tools**, con un system prompt
  propio de resumen (no el `aiSystemPrompt` del negocio) e historial con los mensajes como turnos;
  `incomingMessage` = el último mensaje del cliente. Decisión del agente: reusar `decide` en lugar
  de agregar un método al puerto, para no tocar los tres motores.
- Prompt (fijo en código): "Resumí en español, en máximo 3 líneas y sin inventar: 1) qué quiere el
  cliente, 2) qué hizo el bot (incluidas acciones como registrar un lead o consultar un pedido),
  3) datos que el cliente ya dio. Sin saludos ni formato extra."
- Si la respuesta no es `MESSAGE` o viene vacía → error de resumen; texto recortado a 600.
- Errores del motor (`AIEngineError`) se reportan como "No pudimos resumir" con el motivo.

### Disparador 1: al derivar

- `HandOffToHumanUseCase`, tras registrar la derivación, encola `summarize-conversation`
  (`{ tenantId, conversationId }`) en una cola nueva `summaries` (BullMQ). El encolado es best
  effort: si falla, se loguea y la derivación sigue.
- El processor llama al caso de uso con `trigger: HANDOFF`. Reintentos: 2, solo para errores
  reintentables del motor (mismo criterio que el inbound: 4xx no reintenta). Fallar no hace nada
  más (el agente puede usar "Resumir").
- Al guardar con éxito: `HandoffNotifierPort.notify({ type: 'conversation.summarized', tenantId,
  conversationId, channel, contact, summary })` (best effort).

### Disparador 2: botón "Resumir"

- `POST /portal/tenants/:t/conversations/:id/summary` (permiso `conversations.reply`) → resumen
  guardado con `trigger: MANUAL` y el nombre de quien lo pidió. Síncrono (segundos).
- **Freno anti-ráfaga**: si hay un resumen de menos de **60 s**, devuelve ese sin llamar al motor.
- `409` si la conversación no tiene mensajes; `502` con mensaje en español si el motor falla.

### Lectura

- `GET .../conversations/:id` suma `summary: { text, trigger, requestedByName, at } | null` (el
  último).

### Interfaz (chat de la bandeja)

```
┌──────────────────────────────────────────────────────────────┐
│ ✨ Resumen · al derivar · hace 3 min              [Resumir]  │
│ Quiere cambiar la talla de su pedido ORD-1234.               │
│ El bot consultó el pedido (enviado) y derivó por el cambio.  │
│ Datos: Laura Gómez, pedido ORD-1234.                         │
└──────────────────────────────────────────────────────────────┘
```

- Tarjeta compacta (fondo `muted`, borde) entre la cabecera y el chat; texto en `foreground`.
- Subtítulo: "al derivar" o "pedido por Ana", y hace cuánto.
- Sin resumen: solo el botón "Resumir con IA". Mientras pide: "Resumiendo…" (botón deshabilitado).
  Error: mensaje en `destructive` debajo, se puede reintentar.
- Visible para quien tenga `conversations.reply`.

## Tests que fijan el comportamiento (mínimos)

- Caso de uso: usa el motor del tenant; prompt sin `aiSystemPrompt`; sin tools; recorta a 600;
  respuesta no-MESSAGE → error; otra empresa → no encontrada.
- Derivación: encola el job tras derivar; si el encolado falla, la derivación igual devuelve
  `HANDED_OFF`; no encola si no derivó (ya con humano, no permitido).
- Processor: éxito guarda `HANDOFF` y notifica `conversation.summarized`; error 4xx no reintenta.
- Endpoint: freno de 60 s devuelve el existente sin llamar al motor; 502 en falla del motor.
- Web: muestra el último resumen con su origen; "Resumir" muestra "Resumiendo…" y luego el texto;
  error visible y reintentable.

## A criterio del implementador

- Forma exacta de armar los turnos (incluir o no las tool runs como texto).
- Detalle visual de la tarjeta dentro del estilo vigente.

## Decisiones tomadas por el agente (revisables)

- Reusar `decide` sin tools en lugar de un método nuevo en el puerto de IA.
- 40 mensajes de contexto; texto máx. 600 caracteres; freno de 60 s para el botón.
- Cola BullMQ propia `summaries` (separada de `inbound-messages` para no demorar respuestas).
- Evento nuevo `conversation.summarized` al webhook de avisos.
- Se guarda historial de resúmenes; se muestra el último.
