# "Probá tu bot" persistente — diseño corto

Seguimiento de `2026-11-22-proba-tu-bot-design.md` (sección "Seguimiento"). Aprobado en chat el 2026-11-23.

## Intención

Hoy la charla de prueba vive solo en el estado de React: se pierde al recargar o cambiar de empresa.
El admin quiere retomarla: una charla de prueba guardada **por empresa y por admin**, que sobrevive a
recargas y a volver otro día. "Reiniciar" la borra.

## Objetivos

- Cada intercambio (mensaje del cliente de prueba + respuesta del bot + marcas de acción + resultado)
  se guarda solo, al responder el bot.
- Al abrir Configuración del bot se carga la charla guardada de ese admin en esa empresa, con sus
  marcas de acción ("Consultó…", "Derivaría…").
- "Reiniciar" borra la charla guardada.
- El servidor arma el historial que ve el motor desde lo guardado (los últimos 19 turnos + el nuevo
  mensaje, igual que hoy). La web manda solo `systemPrompt` y `message`.
- El aviso "El prompt cambió" sobrevive a la recarga: se compara contra el prompt con el que empezó
  la charla guardada.

## No objetivos

- Varias charlas con nombre / casos de regresión que se vuelven a correr al cambiar el prompt.
- Compartir charlas con dueño o agentes (Configuración del bot sigue siendo solo del admin).
- Ver charlas de prueba de otros admins.

## Anti-objetivos (se mantienen del spec original)

- Que una prueba aparezca en Conversaciones, inbox, métricas, avisos, resúmenes o `AiToolExecutionLog`.
- Que una prueba cree pedidos, leads, derivaciones o avise a n8n.

## Enfoques

1. **Tabla propia de intercambios de prueba** (elegido). Aislada de todo lo real por construcción.
2. Conversaciones reales marcadas como prueba: reusa pantallas, pero obliga a filtrar la marca en
   métricas, inbox, contadores, avisos, resúmenes y workers; un filtro olvidado rompe un anti-objetivo.
3. `localStorage` en la web: no sobrevive a cambiar de navegador/equipo y no deja armar el historial
   en el servidor.

## Diseño

- **Modelo** `BotTestExchange` (`bot_test_exchanges`): `id`, `tenantId` (FK Tenant, cascade),
  `userId` (FK User, cascade), `systemPrompt` (el usado en ese intercambio), `message`, `reply?`,
  `outcome` (`REPLIED | NO_ACTION | WOULD_HAND_OFF`), `actions` (Json: lista de `SandboxAction`),
  `createdAt`. Índice `(tenantId, userId, createdAt)`. Migración nueva: la corre el desarrollador.
- **Puerto** `BotTestExchangeRepositoryPort` en `domain/ports`: `append(record)`,
  `list(tenantId, userId)` (orden cronológico), `clear(tenantId, userId)`.
- **API** (`bot.manage`, usuario de `@CurrentUser()`):
  - `GET  /portal/tenants/:t/bot/test` → `{ exchanges: BotTestExchangeView[] }`.
  - `POST /portal/tenants/:t/bot/test` `{ systemPrompt, message }` → el intercambio guardado. Si el
    motor falla (502) no se guarda nada.
  - `DELETE /portal/tenants/:t/bot/test` → 204.
  - `history` sale del body (el contrato cambia junto con la web; se actualiza el README).
- **Web**: la charla se carga con una query por `(tenantId)`; enviar agrega el intercambio a la cache;
  "Reiniciar" llama al DELETE. "escribiendo…", el bloqueo de Reiniciar y el texto devuelto al fallar
  se mantienen.

## A criterio del implementador

- Forma exacta de la vista (`BotTestExchangeView`) y del mapeo en la web a la lista de entradas.
- Cuántos intercambios lee el servidor para armar los 19 turnos (todos y recorta, o los últimos N).
- Si el GET devuelve la charla completa o una cola larga (p. ej. los últimos 100 intercambios).
