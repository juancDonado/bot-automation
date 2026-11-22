# Bandeja humana en el portal

Fecha: 2026-11-21 · Apps: `apps/api` + `apps/web` · Estado: borrador para aprobación

## Intención

Que **los agentes de cada empresa atiendan desde el portal** las conversaciones que el bot deriva
(o que ellos toman): escriben en el chat y el cliente lo recibe por su canal (WhatsApp, Messenger,
Instagram). Inspirado en la bandeja de LiveConnect, con las mejoras chicas que la rodean:
contadores en los filtros, fila de conversación más rica y aviso en vivo de derivaciones.

Hoy el portal es de solo lectura y la derivación solo avisa por webhook (n8n). La API ya sabe
responder y devolver al bot (`HumanAgentUseCase`, expuesto en `/admin/...` con una clave de
operador); falta exponerlo con las sesiones y roles del portal, sumar asignación y la interfaz.

## Objetivos

1. Responder al cliente desde el chat del portal.
2. **Asignación liviana**: "Tomar" asigna la conversación a quien la toma; los demás ven
   "Atendida por Ana" y pueden tomarla igual (queda "Transferida Ana → Juan").
3. "Devolver al bot": la conversación vuelve a `OPEN`, sin asignado.
4. Ventana de 24 h de Meta visible y respetada.
5. Filtros con contador: **Todas · Sin asignar · Mías · Leads**.
6. Fila de conversación más rica (canal, asignado, estado, hora).
7. Aviso en vivo de derivaciones nuevas: sonido, notificación del navegador, contador en el
   título de la pestaña y en el menú.

## No objetivos

- Equipos (Ventas/Postventa) y transferencia entre equipos.
- Presencia ("en línea"), "escribiendo…", SSE/WebSockets.
- Plantillas de WhatsApp para escribir fuera de la ventana de 24 h.
- Adjuntos, notas internas, respuestas rápidas, sugerencias de IA en el compositor.
- Resumen con IA al derivar y "Probá tu bot" (diseños propios, después).
- Cambiar la Admin API `/admin/...` (sigue igual).

## Anti-objetivos

- Que el cliente reciba **dos respuestas** al mismo mensaje (bot + humano, o dos agentes).
- Que un agente vea o responda conversaciones de otra empresa.
- Que un envío fallido parezca enviado.
- Que el aviso suene o notifique sin que la persona lo haya habilitado en el navegador.

## Restricciones

- Arquitectura y DoD de `arquitectura-api.md` y `arquitectura-web.md`; contrato en la sección
  "Admin portal API" de `apps/api/README.md` (se actualiza en el mismo trabajo).
- Migración nueva la aplica el desarrollador.
- Ventana de mensajería de Meta: texto libre solo hasta 24 h después del **último mensaje del
  cliente** (WhatsApp, Messenger e Instagram usan 24 h para mensajes estándar).
- Refresco periódico (decisión del desarrollador: "la 1 por ahora"): chat abierto cada **5 s**,
  lista cada **10 s**, contadores cada **15 s**. Debe poder cambiarse por eventos en vivo sin
  rehacer la interfaz (todo pasa por TanStack Query).

## Enfoques considerados

1. **Refresco periódico más rápido (elegido).** Sin infraestructura nueva; demora de hasta 5 s.
2. Eventos del servidor (SSE) con Redis pub/sub. Instantáneo, pero publicar desde el worker,
   conexiones abiertas y reconexión; descartado por ahora (RAM justa, más piezas).
3. WebSockets. Solo se justifica con presencia/"escribiendo…".

Asignación: se eligió **B, liviana** sobre A (sin asignación: dos agentes pueden pisarse) y C
(equipos: modelar equipos no hace falta todavía).

## Diseño

### Modelo de datos (migración `conversation_assignment`)

- `Conversation`: `assignedUserId String?` (FK `User`, `onDelete: SetNull`) y `assignedAt DateTime?`;
  índice `[tenantId, status, assignedUserId]`.
- `Message`: `sentByUserId String?` (sin FK, como `recordedByUserId`) y `sentByName String?`
  (instantánea del nombre, para que el historial sobreviva al borrado del usuario). Saliente con
  `sentByUserId` nulo = bot.
- Tabla nueva `ConversationAssignmentEvent`: `id, tenantId, conversationId, type (TAKEN |
  TRANSFERRED | RELEASED), actorUserId, actorName, fromName?, createdAt`; índice
  `[tenantId, conversationId]`. Alimenta las marcas del chat.

### Reglas (dominio / casos de uso)

| Acción | Desde | Resultado |
|---|---|---|
| Bot deriva | cualquier estado activo | `WAITING_HUMAN`, sin asignado ("Sin asignar") |
| **Tomar** | `OPEN`, `WAITING_AI`, `WAITING_HUMAN` | `WAITING_HUMAN`, asignado a quien toma; evento `TAKEN` (o `TRANSFERRED` con `fromName` si tenía otro asignado). Tomar la propia = sin cambios |
| **Responder** | `WAITING_HUMAN`, asignado a mí **o sin asignar** (lo toma automáticamente) | mensaje saliente con `sentByUserId`/`sentByName`. Asignado a otro → `409` "La atiende Ana: tomala para responder" |
| **Devolver al bot** | `WAITING_HUMAN` | `OPEN`, sin asignado; evento `RELEASED` |
| Conversación `CLOSED`/`ARCHIVED` | — | no se puede tomar ni responder (`409`) |

- **Ventana:** `replyWindowEndsAt = último mensaje INBOUND + 24 h` (null si nunca escribió).
  Responder con la ventana cerrada → `409` con código propio, sin llamar al canal.
- **Sin doble respuesta:** antes de enviar una respuesta del bot, el procesamiento de entrada
  vuelve a leer el estado de la conversación; si ya está en `WAITING_HUMAN` (alguien la tomó
  mientras la IA generaba), la respuesta del bot se guarda como no enviada (o se descarta) y no
  sale. El cómo lo decide el implementador; el test lo fija: "tomada durante la generación → el
  canal no recibe la respuesta del bot".
- Los mensajes del cliente en `WAITING_HUMAN` ya se guardan sin pasar por la IA (comportamiento
  actual, se mantiene).

### API del portal (nuevas o cambiadas)

Permiso nuevo `conversations.reply`: admin, dueño, agente (mismo alcance que
`conversations.read`: admin cualquier empresa, dueño/agente la suya).

| Endpoint | Cambio |
|---|---|
| `GET /portal/tenants/:t/conversations` | query nueva `view: all \| unassigned \| mine` (combinable con los filtros actuales). Cada conversación suma `assignee: { id, name } \| null` |
| `GET /portal/tenants/:t/conversations/counts` | **nuevo** → `{ all, unassigned, mine, leads }` (`unassigned` = `WAITING_HUMAN` sin asignado; `mine` = `WAITING_HUMAN` asignadas a mí). Barato: es lo que se consulta cada 15 s |
| `GET /portal/tenants/:t/conversations/:id` | `conversation` suma `assignee` y `replyWindowEndsAt`; `timeline` suma eventos de asignación (`kind: 'assignment'`) y los mensajes salientes llevan `sentBy: { name } \| null` |
| `POST /portal/tenants/:t/conversations/:id/take` | **nuevo** → detalle actualizado |
| `POST /portal/tenants/:t/conversations/:id/messages` | **nuevo**, `{ text }` (1–4096) → mensaje. `502` si el canal lo rechaza (queda `PENDING`, como hoy) |
| `POST /portal/tenants/:t/conversations/:id/release` | **nuevo** → detalle actualizado |

Errores con mensajes en español para el portal (filtro de errores existente).

### Interfaz (Conversaciones)

```
Conversaciones                                   [Buscar…] [Estado ▾] [Canal ▾]
[ Todas 128 ] [ Sin asignar 3 ] [ Mías 2 ] [ Leads 14 ]
┌──────────────────────────────┐ ┌──────────────────────────────────────────────┐
│ (SP) Sara Pinto        10:12 │ │ Sara Pinto · WhatsApp     Atendida por vos   │
│ [WhatsApp] Lead · Ana        │ │                    [Devolver al bot]         │
│ ¡Listo, Sara! He reg…        │ │ … mensajes …                                 │
│ (MR) Mateo Ríos  Sin asignar │ │ · Tomada por Ana · 10:05 ·                   │
│ …                            │ │ Ana (Agente) · 10:06                         │
└──────────────────────────────┘ │ ┌──────────────────────────────┐ [Enviar]    │
                                 │ │ Escribí tu respuesta…        │             │
                                 │ └──────────────────────────────┘             │
                                 │ Ventana abierta · quedan 21 h                │
                                 └──────────────────────────────────────────────┘
```

- **Chips con contador** (Segmented-like, con número): Todas · Sin asignar · Mías · Leads. "Leads"
  reemplaza al checkbox "Solo leads". Estado y canal siguen como selects.
- **Fila:** avatar, nombre, hora a la derecha; pastilla del canal; badges Lead / "Sin asignar"
  (warning) / nombre del asignado; vista previa del último mensaje.
- **Cabecera del chat:** asignado ("Atendida por vos" / "por Ana" / "Sin asignar") y acciones:
  **Tomar** (si no es mía) y **Devolver al bot** (si está en `WAITING_HUMAN`).
- **Compositor** (reemplaza "Solo lectura"): textarea, Enter envía, Shift+Enter nueva línea,
  botón Enviar; estados: enviando (deshabilitado), error de canal (mensaje y el texto se
  conserva), asignada a otro ("La atiende Ana" + botón Tomar), ventana cerrada ("Pasaron más de
  24 h desde el último mensaje del cliente: Meta no permite escribirle hasta que vuelva a
  escribir"), bot atendiendo ("El bot está atendiendo · Tomar conversación").
- Ventana: "quedan 21 h" / "quedan 40 min"; < 1 h en `warning`.
- **Chat:** saliente humano con el nombre ("Ana (Agente)") y estilo `primary` (oscuro, texto
  blanco) para distinguirlo del bot (`bot`, gris); marcas centradas para Tomada / Transferida /
  Devuelta al bot.
- Al enviar, el mensaje aparece al instante como "enviando" (optimista) y se confirma al refrescar.

### Aviso en vivo (en todo el portal)

- Un hook en el layout consulta `counts` cada 15 s para quien tenga `conversations.reply` y una
  empresa activa.
- Cuando `unassigned` **sube** respecto de la consulta anterior: sonido corto, notificación del
  navegador ("Nueva conversación derivada") que al hacer clic abre Conversaciones → Sin asignar,
  y el título pasa a "(3) Bot Portal" mientras `unassigned > 0`.
- Badge con `unassigned` junto a "Conversaciones" en el sidebar.
- La notificación del navegador y el sonido se habilitan con un botón explícito ("Activar avisos")
  que pide permiso; preferencia "silenciar" guardada en `localStorage` (try/catch).
- La primera consulta tras cargar no avisa (solo establece la base).

### Polling

TanStack Query: detalle `refetchInterval: 5_000`, lista `10_000`, counts `15_000`; las mutaciones
(tomar, enviar, devolver) invalidan detalle, lista y counts. `refetchIntervalInBackground: false`
salvo counts (para que el aviso funcione con la pestaña en segundo plano).

## Tests que fijan el comportamiento (mínimos)

- API: tomar sin asignado / con otro asignado (evento `TRANSFERRED`) / la propia; responder
  asignada a otro → 409; sin asignar → se autoasigna; ventana cerrada → 409 sin llamar al canal;
  otra empresa → 404; agente sin permiso de otra empresa → 403/404; devolver → `OPEN` sin
  asignado; counts por vista; **tomada durante la generación → el bot no envía**.
- Web: chips con números; enviar y ver "enviando"; error 502 conserva el texto; asignada a otro
  muestra "Tomar"; ventana cerrada deshabilita; aviso: `unassigned` sube → título y notificación
  (Notification mockeada); primera carga no avisa.

## A criterio del implementador

- Forma exacta de descartar la respuesta del bot cuando la conversación fue tomada.
- Sonido (WebAudio o un archivo corto propio) y detalles visuales dentro del estilo vigente.
- Si `counts` se calcula con una o varias consultas.

## Decisiones tomadas por el agente (revisables)

- Responder una conversación sin asignar la toma automáticamente.
- Para escribir en una asignada a otro hay que tomarla primero (transferencia explícita).
- "Leads" pasa de checkbox a chip.
- Nombre del autor guardado como instantánea en el mensaje y en los eventos.
- `mine` y `unassigned` cuentan solo `WAITING_HUMAN`.
- "Devolver al bot" lo puede hacer cualquiera con `conversations.reply`, no solo el asignado.
- Un usuario desactivado o borrado deja sus conversaciones asignadas a su nombre (o sin asignar si
  se borró, por `SetNull`); cualquiera puede tomarlas.
- Sin auto-devolución por inactividad: una conversación tomada queda con el humano hasta que
  alguien la devuelva (se puede sumar luego, como el "Próximos a finalizar" de LiveConnect).
