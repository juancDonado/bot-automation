# Bandeja humana Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Los agentes de cada empresa toman, responden y devuelven al bot conversaciones desde el portal, con asignación liviana, ventana de 24 h, contadores y aviso en vivo.

**Architecture:** Asignación en `Conversation` + autor en `Message` + tabla de eventos; un caso de uso `PortalInboxUseCase` (tomar/responder/devolver) sobre `ReplySenderService`; la query del portal suma vista, contadores y timeline extendido; la web refresca por polling (5/10/15 s) y avisa desde el layout.

**Tech Stack:** NestJS 10, Prisma 5, Jest · React 18, TanStack Query, Zod, Vitest + MSW.

**Spec:** `docs/superpowers/specs/2026-11-21-bandeja-humana-design.md`

## Global Constraints

- Rama `feat/human-inbox`. Commits y migraciones los ejecuta el desarrollador (CLAUDE.md); el agente deja el ledger.
- Permiso nuevo `conversations.reply`: PLATFORM_ADMIN, TENANT_OWNER, TENANT_AGENT (en `apps/api/src/domain/users/portal-permissions.ts` y `apps/web/src/domain/permissions.ts`).
- Ventana: `replyWindowEndsAt = último INBOUND + 24 h`; `null` si no hay INBOUND.
- Texto de respuesta: 1–4096 caracteres tras `trim`.
- Polling: detalle 5 000 ms, lista 10 000 ms, counts 15 000 ms (counts también en segundo plano).
- Mensajes de error al usuario en español con voseo; contrato en `apps/api/README.md` → "Admin portal API" actualizado en el mismo trabajo.
- DoD: `.claude/scripts/check.sh all ci` verde.

## Review Focus

1. Dos agentes envían a la vez a una conversación sin asignar → solo el primero queda asignado; el segundo recibe 409 "La atiende <nombre>" (Task 3: test con dos `take` concurrentes vía guardia de asignación en `save`).
2. El cliente escribe mientras la conversación está tomada → la lista sube su `lastMessageAt` y la fila se ve arriba; el bot no responde (comportamiento actual, Task 4 lo re-verifica).
3. Ventana justo en el borde (exactamente 24 h) → cerrada (`now >= replyWindowEndsAt`) (Task 3).
4. Notificación del navegador denegada o API `Notification` inexistente → el título y el badge siguen funcionando, sin errores (Task 8).
5. Usuario borrado que tenía conversaciones asignadas → `assignee: null` y aparecen en "Sin asignar" (Task 2: `SetNull` + test de mapeo).

---

### Task 1: Esquema y entidad

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (Conversation, Message, User relation, model `ConversationAssignmentEvent`, enum `AssignmentEventType`)
- Create: migración `apps/api/prisma/migrations/<ts>_conversation_assignment/` vía `prisma migrate dev --create-only` (la aplica el desarrollador)
- Modify: `apps/api/src/domain/conversation/conversation.entity.ts`, `conversation.entity.spec.ts`
- Create: `apps/api/src/domain/conversation/assignment-event-type.enum.ts`

**Interfaces:**
- Produces: `ConversationProps.assignedUserId: string | null`, `assignedAt: Date | null`; getters iguales; `assignTo(userId: string, at: Date): Conversation` (pasa a `WAITING_HUMAN` si no lo está; lanza `DomainError` desde `CLOSED`/`ARCHIVED`); `unassign(): Conversation` (solo limpia); `isAssignedTo(userId: string): boolean`; `enum AssignmentEventType { TAKEN, TRANSFERRED, RELEASED }`.

- [ ] **Step 1:** Tests en `conversation.entity.spec.ts`: `assignTo` desde `OPEN` → status `WAITING_HUMAN`, `assignedUserId === 'u1'`, `assignedAt === at`; desde `WAITING_HUMAN` con otro asignado → reemplaza; desde `CLOSED` → `toThrow(DomainError)`; `unassign()` → ambos `null`, status intacto.
- [ ] **Step 2:** `pnpm --filter @bot-automation/api exec jest conversation.entity` → FAIL (`assignTo is not a function`).
- [ ] **Step 3:** Esquema: `Conversation.assignedUserId String?` + relación `assignedUser User? @relation(fields:[assignedUserId], references:[id], onDelete: SetNull)`, `assignedAt DateTime?`, `@@index([tenantId, status, assignedUserId])`; `Message.sentByUserId String?`, `sentByName String?`; modelo `ConversationAssignmentEvent { id cuid, tenantId, conversationId, type AssignmentEventType, actorUserId String, actorName String, fromName String?, createdAt @default(now()), @@index([tenantId, conversationId]), @@map("conversation_assignment_events") }`. Entidad con los métodos de Interfaces (el resto de los `create(...)` existentes pasan `assignedUserId: null, assignedAt: null`).
- [ ] **Step 4:** Jest de la entidad → PASS; `check.sh api prisma` → verde. Pedir al desarrollador: `pnpm --filter @bot-automation/api exec prisma migrate dev --name conversation_assignment`.

### Task 2: Persistencia y query del portal

**Files:**
- Modify: `apps/api/src/infrastructure/persistence/prisma-conversation.repository.ts`, `prisma-message.repository.ts`, `prisma-portal-conversation.query.ts` (+ `.spec.ts`), `mappers/*`
- Create: `apps/api/src/domain/ports/conversation-assignment-event-repository.port.ts`, `apps/api/src/infrastructure/persistence/prisma-conversation-assignment-event.repository.ts`
- Modify: `apps/api/src/domain/portal/conversation.read-model.ts`, `apps/api/src/domain/ports/portal-conversation-query.port.ts`, `apps/api/src/domain/messaging/normalized-message.interface.ts`, `persistence.module.ts`, `injection-tokens.ts`

**Interfaces:**
- Produces:
  - `NormalizedMessage.sentBy?: { userId: string; name: string }` (persistido en `sentByUserId`/`sentByName`).
  - `ConversationAssignmentEventRepositoryPort.save(event: { tenantId; conversationId; type: AssignmentEventType; actorUserId; actorName; fromName: string | null; at: Date }): Promise<void>`; token `CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT`.
  - `ConversationRepositoryPort.save` persiste asignación; nuevo `assignIfUnchanged(conversation: Conversation, expectedAssigneeId: string | null): Promise<boolean>` (update condicionado `where: { id, assignedUserId: expected }`; `false` si otro ganó).
  - `ConversationListFilter.view?: 'all' | 'unassigned' | 'mine'` + `viewerUserId: string`.
  - `ConversationSummary.assignee: { id: string; name: string } | null`.
  - `ConversationDetail.replyWindowEndsAt: Date | null`.
  - `ConversationTimelineItem` suma `{ kind: 'assignment'; type: AssignmentEventType; actorName: string; fromName: string | null; at: Date }`; el ítem `message` suma `sentBy: { name: string } | null`.
  - `PortalConversationQueryPort.counts(tenantId: string, viewerUserId: string): Promise<{ all: number; unassigned: number; mine: number; leads: number }>`.

- [ ] **Step 1:** Tests en `prisma-portal-conversation.query.spec.ts` (estilo actual con `prismaMock`): `view: 'unassigned'` filtra `status: WAITING_HUMAN, assignedUserId: null`; `view: 'mine'` filtra `assignedUserId: viewer`; summary mapea `assignee` (y `null` si la relación es null); detail: `replyWindowEndsAt` = último INBOUND + 24 h y `null` sin INBOUND; timeline incluye `assignment` ordenado por tiempo; `sentBy` del mensaje. `counts` devuelve los cuatro números.
- [ ] **Step 2:** Correr el spec → FAIL.
- [ ] **Step 3:** Implementar en query, repos y mappers; `counts` con `prisma.$transaction([count×4])`.
- [ ] **Step 4:** Spec → PASS; `check.sh api types` → verde.

### Task 3: Caso de uso `PortalInboxUseCase`

**Files:**
- Create: `apps/api/src/application/use-cases/portal-inbox/portal-inbox.use-case.ts` (+ `.spec.ts`)
- Modify: `apps/api/src/application/services/reply-sender.service.ts`, `application/errors/application.error.ts`, `application/index.ts`, `infrastructure/core/portal-core.module.ts`

**Interfaces:**
- Consumes: Task 1 (`assignTo`, `unassign`, `isAssignedTo`), Task 2 (`assignIfUnchanged`, event repo, `sentBy`, `GetPortalConversationUseCase`).
- Produces:
  - `type InboxActor = { userId: string; name: string }`.
  - `take(tenantId: string, conversationId: string, actor: InboxActor): Promise<ConversationDetail>`
  - `reply(tenantId: string, conversationId: string, actor: InboxActor, text: string): Promise<NormalizedMessage>`
  - `release(tenantId: string, conversationId: string, actor: InboxActor): Promise<ConversationDetail>`
  - `ReplySenderService.send(..., inReplyToExternalMessageId?: string, sentBy?: { userId: string; name: string })`.
  - Errores (409 en el filtro del portal): `ConversationAssignedToOtherError(assigneeName)` → `La atiende ${assigneeName}: tomala para responder.`; `ReplyWindowClosedError` → `Pasaron más de 24 h desde el último mensaje del cliente: no se le puede escribir hasta que vuelva a escribir.`; `ConversationClosedError` → `La conversación está cerrada.`

- [ ] **Step 1:** Tests: tomar sin asignado → evento `TAKEN`, asignado al actor, `WAITING_HUMAN`; tomar con otro → `TRANSFERRED` con `fromName`; tomar la propia → sin evento; tomar `CLOSED` → `ConversationClosedError`; responder asignada a otro → `ConversationAssignedToOtherError('Ana')` y el canal no se llama; responder sin asignar → se autoasigna (evento `TAKEN`) y envía con `sentBy`; ventana: último INBOUND hace 24 h exactas → `ReplyWindowClosedError` sin llamar al canal; sin INBOUND → `ReplyWindowClosedError`; responder en `OPEN` (no tomada) → `ConversationNotWithHumanError`; devolver → `OPEN`, sin asignado, evento `RELEASED`; otra empresa → `ConversationNotFoundError`; dos `take` concurrentes con `assignIfUnchanged` devolviendo `false` al segundo → el segundo lanza `ConversationAssignedToOtherError`.
- [ ] **Step 2:** Jest del spec → FAIL.
- [ ] **Step 3:** Implementar con `ClockPort` para "ahora" y el `ResolveTenantContextUseCase` existente; el último INBOUND sale del detalle (`replyWindowEndsAt`).
- [ ] **Step 4:** Jest → PASS.

### Task 4: Sin doble respuesta del bot

**Files:** Modify `apps/api/src/application/use-cases/process-inbound-message/process-inbound-message.use-case.ts` (+ `.spec.ts`)

- [ ] **Step 1:** Test `does not send the bot reply when a human took the conversation while the AI was thinking`: el repo devuelve `OPEN` en `findByExternalId` y `WAITING_HUMAN` en `findById` posterior; `decision.type === 'MESSAGE'` → `channelAdapter.sendOutbound` no se llama, resultado `{ outcome: 'AWAITING_HUMAN', reason: 'Taken by a human while the bot was answering.' }`.
- [ ] **Step 2:** FAIL. **Step 3:** antes de `replySender.send` en la rama `MESSAGE`, releer con `conversationRepository.findById(conversation.id)` y cortar si `isAwaitingHuman`. **Step 4:** PASS + `check.sh api test` verde.

### Task 5: Endpoints del portal y contrato

**Files:** Modify `apps/api/src/interfaces/http/portal/conversations.controller.ts` (+ `.spec.ts`), `portal-error.filter.ts`, `apps/api/src/domain/users/portal-permissions.ts` (+ spec), `apps/api/README.md`

**Interfaces:**
- Produces HTTP: `GET .../conversations?view=all|unassigned|mine`; `GET .../conversations/counts` → `{ all, unassigned, mine, leads }` (ruta declarada **antes** de `:conversationId`); `POST .../:id/take` y `.../:id/release` → `{ conversation, timeline }`; `POST .../:id/messages` body `{ text }` → `{ message: TimelineView }`. Vistas con fechas ISO (`replyWindowEndsAt` incluida).

- [ ] **Step 1:** Tests de controller: `counts` usa el usuario de la sesión; `messages` con `text: '   '` → 400; agente → puede `take`; permiso `conversations.reply` en el spec de permisos (`['conversations.reply', true, true, true]`); filtro: los tres errores nuevos → 409 con su mensaje.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS; actualizar README (tabla del portal y nota de ventana de 24 h); `check.sh api ci` verde.

### Task 6: Web — dominio, puerto y API

**Files:** Modify `apps/web/src/domain/conversation.ts`, `domain/permissions.ts`, `application/ports/conversations.port.ts`, `infrastructure/http/conversations.api.ts`, `infrastructure/http/dto/conversations.schema.ts`, `src/test/api-mocks.ts` (+ tests existentes de schema si los hay)

**Interfaces:**
- Produces: `ConversationSummary.assignee: { id: string; name: string } | null`; `ConversationFilter.view?: 'all' | 'unassigned' | 'mine'` (reemplaza `onlyLeads` en la UI, que sigue existiendo en el filtro); `ConversationDetail.replyWindowEndsAt: Date | null`; `TimelineItem` suma `{ kind: 'assignment'; type: 'TAKEN' | 'TRANSFERRED' | 'RELEASED'; actorName: string; fromName: string | null; at: Date }` y el mensaje `author: string | null` (el schema mapea `sentBy?.name ?? null`; `null` = bot o cliente); `ConversationCounts = { all; unassigned; mine; leads }`; puerto: `counts(tenantId): Promise<ConversationCounts>`, `take(tenantId, id): Promise<ConversationDetail>`, `reply(tenantId, id, text): Promise<TimelineItem>`, `release(tenantId, id): Promise<ConversationDetail>`; mocks MSW `conversationCountsAre(counts, tenantId?)`.
- Función pura en dominio: `replyWindowLabel(endsAt: Date | null, now: Date): { open: boolean; text: string; urgent: boolean }` (`'quedan 21 h'`, `'quedan 40 min'`, urgente si < 1 h, cerrada si `now >= endsAt` o `null`).

- [ ] **Step 1:** Tests de dominio para `replyWindowLabel` (21 h, 40 min urgente, exactamente en el borde → cerrada, `null` → cerrada) y del schema (respuesta con `assignee` y `assignment` se parsea).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS; `check.sh web types` verde.

### Task 7: Web — bandeja

**Files:** Modify `apps/web/src/ui/pages/conversations/{conversations-page,conversation-filters,conversation-list,conversation-detail,timeline-item,live}.tsx|ts`, `conversations-page.test.tsx`; Create `apps/web/src/ui/pages/conversations/{inbox-tabs,reply-box,assignment-actions}.tsx`

**Interfaces:**
- Consumes: Task 6.
- Produces: `LIVE_DETAIL = { refetchInterval: 5_000 }`, `LIVE_LIST = { refetchInterval: 10_000 }` en `live.ts`; query key de counts `['conversation-counts', tenantId]` (usada también en Task 8).

- [ ] **Step 1:** Tests (renderApp + MSW): chips "Todas 128", "Sin asignar 3", "Mías 2", "Leads 14" y clic en "Sin asignar" pide `view=unassigned`; fila muestra canal, "Sin asignar" o el nombre del asignado; detalle asignado a otro muestra "La atiende Ana" y botón "Tomar conversación" (POST take); enviar "Hola" con Enter → POST messages y aparece "enviando"; respuesta 502 → mensaje de error y el textarea conserva "Hola"; ventana cerrada → textarea deshabilitado con el texto de Meta; mensaje humano con `author: 'Ana'` se rotula "Ana" (el bot, "Bot"); marca "Transferida de Ana a Juan"; "Devolver al bot" → POST release.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (Shift+Enter = nueva línea; mutaciones invalidan `conversation`, `conversations` y `conversation-counts`). **Step 4:** PASS; `check.sh web ci` verde.

### Task 8: Aviso en vivo

**Files:** Create `apps/web/src/ui/layout/use-inbox-alerts.ts` (+ `inbox-alerts.test.tsx`), `apps/web/src/ui/layout/alerts-toggle.tsx`; Modify `app-layout.tsx`, `sidebar.tsx`

**Interfaces:**
- Consumes: puerto `counts` (Task 6), key `['conversation-counts', tenantId]`.
- Produces: `useInboxAlerts(tenantId: string | undefined): { unassigned: number }`; badge en el link "Conversaciones"; `document.title = unassigned > 0 ? '(N) Bot Portal' : 'Bot Portal'`; preferencia `localStorage['inbox-alerts'] = 'on' | 'off'` (try/catch).

- [ ] **Step 1:** Tests con fake timers: primera consulta `unassigned: 1` → no notifica pero título "(1) Bot Portal"; siguiente `unassigned: 2` con avisos activados → `new Notification('Nueva conversación derivada', …)` (mock) y sonido (mock de `AudioContext` o `play`); `Notification` indefinido → sin errores y título igual; avisos silenciados → no notifica; usuario sin `conversations.reply` o sin empresa → no consulta.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (`refetchIntervalInBackground: true`, sonido con WebAudio: dos tonos cortos; botón "Activar avisos" pide `Notification.requestPermission()`). **Step 4:** PASS; `check.sh web ci` verde.

### Task 9: Cierre

- [ ] `check.sh all ci` verde; actualizar `.claude/knowledge/arquitectura-api.md`/`arquitectura-web.md` solo con reglas reutilizables (guardia anti doble respuesta, polling por pantalla); verificación contra el backend local con un agente y un dueño (tomar, responder por WhatsApp, devolver, aviso).
