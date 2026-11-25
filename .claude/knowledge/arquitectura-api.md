# Arquitectura y convenciones — `apps/api`

> Rutas relativas a `apps/api/` (`src/...`, `prisma/...`, `README.md` = `apps/api/README.md`).

Reglas que la IA respeta al tocar `src/` y `prisma/`. La descripción general (stack, capas,
webhooks, variables de entorno, scripts) está en `README.md`; acá van solo las reglas que el
README no fija.

---

## Capas y regla de dependencias

```
interfaces/  →  infrastructure/  →  application/  →  domain/
```

- `domain/`: entidades (`*.entity.ts`), enums, tipos, interfaces y puertos (`*.port.ts`).
  TypeScript puro: **nunca** importa `@nestjs/*`, `@prisma/client`, `bullmq`, `openai` ni
  nada de otra capa. Errores de invariante: `DomainError`.
- `application/`: casos de uso (`use-cases/<nombre>/<nombre>.use-case.ts`, con
  `.input.ts` / `.result.ts` si hacen falta), servicios registry, mappers y errores
  (`ApplicationError` y subclases). Solo importa `domain/` y decoradores de `@nestjs/common`
  (`@Injectable`, `@Inject`). Nunca importa `infrastructure/`.
- `infrastructure/`: adapters que implementan los puertos (Prisma, BullMQ, OpenAI, Meta Graph
  API). Cada adapter vive en su carpeta con su `*.module.ts`.
- `interfaces/http/`: controllers NestJS. Solo validan/normalizan la entrada y delegan en casos
  de uso; no contienen lógica de negocio.
- Cada capa expone su API pública por `index.ts` (barrel): importá desde `../../domain` o
  `../../application`, no desde archivos internos de otra capa.

## Inyección de dependencias

- Los puertos son interfaces (se borran en runtime): se inyectan con los `Symbol` de
  `src/application/ports/injection-tokens.ts` vía `@Inject(TOKEN)`. Puerto nuevo → token nuevo
  ahí.
- `infrastructure/core/core.module.ts` es el composition root de los casos de uso: es el
  único lugar que registra clases de `application/` como providers. Excepción documentada:
  `EnqueueInboundMessagesUseCase` lo cablea `QueueModule` para evitar un ciclo.
- `infrastructure/core/portal-core.module.ts` es el composition root de los casos de uso del
  portal (mismo rol que `CoreModule`, separado para que el bot no crezca con cada pantalla).
  Ahí también se proveen los valores de configuración que consumen (`PUBLIC_API_BASE_URL`,
  `SUBSCRIPTION_GRACE_DAYS`) como tokens, nunca leyendo `ConfigService` desde `application/`.
- Multi-providers: `CHANNEL_ADAPTERS` (en `ChannelsModule`) y `AI_TOOL_HANDLERS` (en
  `ToolsModule`). Para sumar un canal o una tool, implementá el puerto y agregalo al
  `useFactory` del módulo correspondiente; los registries lo toman solos.

## Patrones recurrentes

- **Tool de IA nueva**: clase `@Injectable()` en `infrastructure/ai/tools/<nombre>.tool.ts`
  que implementa `AIToolHandlerPort` (`definition` con JSON Schema + `execute`). Errores de
  negocio se devuelven como `{ succeeded: false, errorMessage }`, no se lanzan. Si conviene
  probarla sin OpenAI, sumá su disparador al `MockAiEngineAdapter`.
- **Tool de un solo tenant** (integración externa, n8n/Make/Zapier): no se escribe código, es
  una fila en `tenant_workflow_tools` (contrato del webhook en el `README.md`). Las tools se
  obtienen siempre por tenant: `AiToolHandlerRegistryService.toolsFor(tenantId)` (built-in +
  `TenantToolSourcePort`; en un choque de nombres gana la built-in). Nunca listar tools sin tenant.
- **Defensas contra el modelo** (no confiar en que el LLM respete schema o prompt):
  `HttpWorkflowTool` valida los `required` antes de llamar al webhook; el adapter OpenAI
  convierte una tool call escrita como texto en tool call real (o la descarta si la tool no
  existe) para que nunca llegue JSON crudo al cliente (`text-tool-call.util.ts`). Las
  descripciones de tools dicen cuándo NO usarlas: el modelo chico sobre-usa
  `escalate_to_human` si la descripción es amplia.
- **Conocimiento del negocio**: va en `Tenant.aiSystemPrompt` (uno por empresa, todos los canales) (demo:
  `prisma/seed-data/demo-store.prompt.md` + `pnpm seed`). Nunca poner códigos/ids de ejemplo
  concretos en prompts ni descripciones de tools: el modelo los reutiliza como si el cliente los
  hubiera dado. Validar cualquier cambio de prompt/modelo con la prueba de aceptación de 6
  preguntas del `README.md` (sección "Business knowledge").
- **Contexto de tools**: `AIToolExecutionContext` trae canal, contacto e
  `inboundExternalMessageId`; una tool con efectos laterales deriva su clave de idempotencia de
  ahí (ver `workflowIdempotencyKey`).
- **Payloads hacia workflows externos** (tools, avisos de hand-off): el contrato es HTTP + JSON,
  nunca algo propio de n8n. Los nombres de campo no pueden ser palabras que el sandbox de
  expresiones de n8n bloquea (`arguments`, `constructor`, `prototype`, `__proto__`…): n8n no
  puede leerlos ni con `['…']`. Por eso los argumentos de la tool viajan en `input`.
- **Canal nuevo**: `infrastructure/channels/<canal>/` con adapter (`ChannelAdapterPort`),
  mapper de contenido y tipos del payload; valor nuevo en el enum de canal del dominio y de
  Prisma.
- **Persistencia**: `Prisma<Entidad>Repository` en `infrastructure/persistence/` implementa el
  puerto y convierte con `mappers/<entidad>.mapper.ts` (Prisma ↔ dominio). El dominio nunca ve
  tipos de Prisma.
- **Multi-tenant**: toda consulta filtra por `tenantId` (o por una clave compuesta que lo
  incluye). Las credenciales de canal viven en `TenantChannelConfig.credentials`, nunca en
  variables de entorno. Un recurso de otra empresa se busca con `tenantId` en el `where`
  (`findFirst({ where: { id, tenantId } })`, `updateMany`/`deleteMany` y chequear `count`),
  nunca por id solo.
- **Secretos en reposo** (credenciales de canal, secretos de webhooks): cifrados con
  `SecretCipher` (`enc:v1:`, `CREDENTIALS_ENCRYPTION_KEY`). Se cifran y descifran **solo en
  `infrastructure/persistence`** (repos y mappers); `application/` y el dominio reciben valores
  ya descifrados para usarlos (adapters) o ya enmascarados para mostrarlos (`maskSecret`). Una
  respuesta del portal nunca lleva un secreto completo; en un update, secreto vacío = conservar.
- **Portal (`interfaces/http/portal`)**: deny-by-default. `PortalAccessGuard` es `APP_GUARD`
  pero solo actúa sobre `@PortalController`; toda ruta declara `@PortalAccess(acción)` o
  `@PortalPublic()`, si no responde 403. Una ruta con `:tenantId` de otra empresa responde
  **404** (no 403) para que no se puedan sondear ids. Los permisos viven solo en
  `domain/users/portal-permissions.ts` (`canPerform`). Entrada validada con zod vía
  `parseInput` (body `.strict()`); errores de aplicación → HTTP en `portal-error.filter.ts`.
  **Todo error que llega al portal lleva `code` estable** (y `params` si el texto necesita
  valores): `DomainError` y `ApplicationError` lo reciben en el constructor, los guards y utils
  HTTP usan `errorBody(code, message)`. El texto lo escribe la web en su idioma; `message` va
  en inglés, solo para logs. Un código nuevo se suma a la tabla "Errors" del README y a
  `apiErrors` de la web en el mismo trabajo. Nunca textos en español en el backend.
  Métodos de controller `async` (así un error de validación es un rechazo, no un throw).
- **Lecturas del portal**: puertos de consulta propios (`PortalConversationQueryPort`,
  `PortalMetricsQueryPort`, `*AdminRepositoryPort`) con read models de `domain/portal/`,
  separados de los puertos que usa el bot: el loop de mensajes no depende de pantallas.
- **Valores que dependen de "ahora"** (estado de suscripción, ventanas de métricas): se calculan
  en `application/` con un `Clock` inyectable (`CLOCK`, default `systemClock`), nunca en
  persistencia. Dinero: string decimal (`"49.90"`) de punta a punta, nunca `number`.
- **Jobs programados**: cola `maintenance` de BullMQ con `upsertJobScheduler` en `onModuleInit`
  (idempotente entre reinicios e instancias). El caso de uso es idempotente y loguea qué hizo.
- **Webhooks**: el controller verifica la firma, normaliza y encola; nunca espera al tenant, a
  la IA ni a envíos salientes. El trabajo pesado va en el worker (`InboundMessageProcessor`).
- **Idempotencia**: `NormalizedMessage.id` es un UUID nuevo en cada entrega del webhook; la
  identidad estable de un mensaje es `(tenantId, channel, externalMessageId)`. Todo lo que
  deduplique (jobId de BullMQ, upsert de `messages`) usa esa clave, nunca `id`.
- **Outbox de respuestas**: toda respuesta del bot se guarda `PENDING` con
  `inReplyToExternalMessageId` antes de `sendOutbound` y pasa a `SENT` con `markSent`. Antes de
  llamar a la IA, el caso de uso busca una respuesta previa (`findReplyTo`): si existe, no se
  vuelve a llamar a la IA ni a las tools. Una tool que muta estado igual puede repetirse si la
  falla ocurre entre la tool y el guardado de la respuesta: las tools deben ser idempotentes.
- **Errores de envío**: `sendOutbound` lanza `ChannelDeliveryError` (dominio) con `retryable`
  (helper `graphApiSendError`: 5xx/408/429 sí, resto de 4xx no). El processor de BullMQ convierte
  los no reintentables en `UnrecoverableError` (`toQueueError`); `application/` no conoce BullMQ.
  Un canal nuevo tiene que clasificar sus errores igual.
- **Errores del proveedor de IA**: `AIEnginePort.decide` lanza `AIEngineError` (dominio) con
  `retryable`; el adapter OpenAI traduce los errores del SDK con `toAIEngineError` (misma regla
  `isRetryableHttpStatus` de `infrastructure/shared`; sin status HTTP = red/timeout = reintentable).
  `toQueueError` lo trata igual que a `ChannelDeliveryError`. Un adapter de IA nuevo clasifica igual.
- **Motor de IA por empresa**: nunca se inyecta un motor fijo; `AiEngineResolver.resolve(tenantId)`
  (en `CoreModule`, compartido con el portal) devuelve el de la empresa (`TenantAiConfig`, key
  cifrada, leída en el worker) o `PLATFORM_AI_ENGINE` del `.env`. Proveedor nuevo: si habla
  `/chat/completions`, solo una entrada en `AI_PROVIDER_BASE_URL` (`domain/ai/ai-provider.ts`);
  si no, un motor propio en `infrastructure/ai/<proveedor>/` + rama en `AiEngineFactory`. Un
  error no reintentable queda como `lastError` (`ErrorRecordingEngine`, mensaje sanitizado); no
  hay fallback a la plataforma. Una key guardada solo sigue con el mismo servidor (proveedor y,
  si es autoalojado, la misma URL).
- **Llamadas a IA auxiliares** (resumen de conversación y similares): mismo motor de la empresa
  (`AiEngineResolver`), `decide` sin tools y con un prompt propio (nunca el `aiSystemPrompt` del
  negocio); si dependen de un flujo principal (derivación), van en una cola BullMQ propia y se
  encolan best effort, así nunca demoran ni hacen fallar ese flujo. Un botón que las dispara
  tiene freno (no más de una llamada por minuto y conversación).
- **Ciclo de decisión del bot**: vive en `BotTurnService` (IA → tools → IA, máx. 3 vueltas); lo
  usan el procesamiento real y "Probá tu bot", así nunca deciden distinto. Quien lo llama decide
  cómo se ejecutan las tools (`executeTool`) y qué hacer con la decisión.
- **Tools con efectos**: cada `AIToolHandlerPort` declara `sideEffects`; ausente = `true`. El modo
  prueba (`SandboxToolExecutor`) solo ejecuta las que dicen `false` (hoy `get_order_status`),
  simula el resto y no escribe en `AiToolExecutionLog`. Una tool nueva de solo lectura tiene que
  declarar `sideEffects = false` para correr de verdad en la prueba.
- **URLs que carga el tenant y el servidor llama** (motor de IA autoalojado): `assertPublicBaseUrl`
  (https, host que resuelve solo a IPs públicas, incluidas formas IPv6 que llegan a IPv4) al
  guardar y antes de cada request, y el cliente HTTP sin seguir redirects. Distinto de las URLs de
  webhooks de tools/hand-off, que permiten hosts internos a propósito.
- **Claude (Messages API)**: el historial no guarda el `tool_use` original, así que los resultados
  de tools viajan como texto de usuario; la conversación empieza y termina con un turno de
  usuario y ningún turno va vacío. `max_tokens` alto (el thinking cuenta) y un `stop_reason`
  `max_tokens` o `refusal` no responde ni ejecuta tools.
- **Desarrollo local sin Meta**: `CHANNEL_OUTBOUND_MODE=mock` (envuelve los adapters con
  `MockOutboundChannelAdapter`; firma y normalización siguen siendo reales).
- **Hand-off a humano**: en `WAITING_HUMAN` el bot solo persiste el mensaje entrante, avisa
  (`conversation.message_received`) y no responde. Toda derivación pasa por
  `HandOffToHumanUseCase` (estado + aviso una sola vez); un estado que no lo permite devuelve un
  resultado, no lanza: un error en el worker hace que BullMQ reintente todo el loop de IA y las
  tools. Por lo mismo `HandoffNotifierPort.notify` nunca lanza (best effort, solo log).
  `HandoffModule` cablea ese use case (lo usan `CoreModule` y `ToolsModule`, como
  `QueueModule` con `EnqueueInboundMessagesUseCase`).
- **Envíos de parte del negocio** (bot o humano): siempre por `ReplySenderService` (outbox
  `PENDING` → `SENT`). Solo las respuestas del bot llevan `inReplyToExternalMessageId`; las de una
  persona del portal llevan `sentBy` (id + nombre instantánea).
- **Bandeja humana (asignación)**: `ConversationRepository.save` crea la conversación o, si
  existe, solo mueve `lastMessageAt` y el nombre del contacto. Estado y asignado cambian solo por
  escrituras condicionadas: `transitionIf(conversation, expectedStatus)` (derivación del bot, que
  queda sin asignado; devolución de la Admin API) y `assignIfUnchanged(conversation,
  expectedAssigneeId)` (tomar/devolver del portal). Así una copia vieja que guarda el pipeline de
  entrada no deshace un "tomar" y dos personas que toman a la vez no ganan las dos. Un mensaje de
  una persona que el canal rechaza se descarta (`MessageRepository.discard`): nada lo reenvía. El bot vuelve a leer la conversación antes de
  enviar su respuesta y no la envía si alguien la tomó mientras la IA pensaba. La ventana de 24 h
  de Meta (último INBOUND + 24 h) se valida antes de llamar al canal (`PortalInboxUseCase`).
- **Admin API** (`interfaces/http/admin`): `AdminApiKeyGuard` (`ADMIN_API_KEY`, vacío = 503) y
  los errores de aplicación se traducen a HTTP en el controller (`toHttpError`), no en `application/`.
- **Sender de mensajes salientes**: `businessParticipant(tenantId)`, nunca el contacto.
- Exhaustividad de uniones/enums en `switch`: `assertNever` (`application/util/assert-never.ts`).

## Base de datos

- Schema: `prisma/schema.prisma`. Cambio de schema → migración nueva con
  `pnpm prisma migrate dev --name <nombre>` (la ejecuta el desarrollador: escribe en la BD).
- Nunca edites una migración ya aplicada en `prisma/migrations/`.
- `prisma/seed.ts` es idempotente (upserts); mantenelo así.

## Estilo

- Formato: Prettier (`.prettierrc.json`: comillas simples, trailing commas, 120 columnas).
  No se discute a mano: `pnpm format`.
- Lint: ESLint flat config (`eslint.config.mjs`) con `typescript-eslint` type-checked. Además
  hace cumplir la regla de dependencias con `no-restricted-imports` en `src/domain/**` y
  `src/application/**`. No desactives reglas con `eslint-disable` para que pase; si una regla
  es ruido para todo el proyecto, se cambia en la config con un comentario del porqué.
- TypeScript `strict` + `isolatedModules`: sin `any` implícito, sin `// @ts-ignore` ni
  `as unknown as` para tapar errores de tipos (excepción: el borde Prisma JSON, con
  `Prisma.InputJsonObject`).
- Archivos en kebab-case con sufijo de rol: `.entity`, `.port`, `.interface`, `.type`,
  `.enum`, `.use-case`, `.service`, `.adapter`, `.mapper`, `.repository`, `.tool`,
  `.module`, `.controller`, `.processor`, `.constant`, `.util`.
- `import type` para importar solo tipos.
- Comentarios y código en inglés (como el código existente); documentación de `.claude/` en
  español.
- Tablas del `README.md` (contrato "Admin portal API"): un `|` dentro de una celda, aunque esté
  en código (`reply | null`), parte la fila en columnas de más, y Prettier la reformatea rota.
  Escribirlo `\|` (GitHub lo muestra como `|`).

## Tests

- Jest + ts-jest (`jest.config.js`). Specs **junto al archivo** que prueban:
  `<archivo>.spec.ts` (el build los excluye vía `tsconfig.build.json`).
- Unitarios sin Nest testing module: instanciá la clase con `new` y pasale los puertos como
  `jest.Mocked<XxxPort>`. Referencia: `escalate-to-human.tool.spec.ts`.
- Qué testear al agregar código:
  - entidades de dominio → invariantes y transiciones permitidas/prohibidas
  - casos de uso → orquestación con puertos mockeados (camino feliz + cada error). Los
    colaboradores de `application/` (otros casos de uso, registries) se instancian reales
    con sus puertos mockeados, no se mockean: así no hace falta castear clases con campos
    privados. Referencia: `process-inbound-message.use-case.spec.ts`.
  - tools de IA → argumentos inválidos, entidad inexistente y resultado `succeeded: false`
  - mappers y utils de canal (payload Meta → `NormalizedMessage`, firma) → casos puros
- Repositorios Prisma, cola BullMQ y adapters HTTP no tienen tests unitarios: se verifican
  contra el stack local (ver Definition of Done).
- `jest.config.js` limita los workers a la cantidad de suites: con más workers que suites,
  en Windows los ociosos no cierran ("A worker process has failed to exit gracefully"). No es
  un leak de los tests.

## Definition of Done

1. `.claude/scripts/check.sh api ci` pasa (`tsc --noEmit`, `prisma validate`, ESLint,
   `prettier --check` y Jest).
2. Código nuevo con lógica tiene su `.spec.ts` (ver "Tests").
3. Si cambió comportamiento visible (endpoints, variables de entorno, scripts, tools, canales,
   schema), el `README.md` quedó actualizado.
4. Cuando el cambio toca el flujo webhook → cola → IA → respuesta, se verificó contra el stack
   local real (Postgres + Redis + app compilada), no solo con los tests.
