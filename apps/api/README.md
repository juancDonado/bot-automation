# Bot Automation Boilerplate

> Backend del monorepo `bot-automation` (`apps/api`). Los comandos `pnpm …` de este README se
> corren dentro de `apps/api`; las dependencias se instalan una vez desde la raíz (`pnpm install`).
> El frontend del portal está en `apps/web`.

Multi-tenant, multi-channel (WhatsApp / Instagram) AI-driven backend boilerplate built with **NestJS**, **Prisma**, **BullMQ** and **OpenAI**, under a Clean / Hexagonal Architecture.

A single deployment serves many tenants. Each tenant configures its own channel credentials and AI system prompt; the domain and application layers never depend on a concrete channel, database or LLM provider — only on the ports declared in `src/domain`.

## Table of contents

- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database](#database)
- [Multi-tenancy: configuring a tenant and a channel](#multi-tenancy-configuring-a-tenant-and-a-channel)
- [AI engine: platform and per tenant](#ai-engine-platform-and-per-tenant)
- [Business knowledge (tenant prompt)](#business-knowledge-tenant-prompt)
- [Per-tenant workflow tools (n8n)](#per-tenant-workflow-tools-n8n)
- [Webhooks](#webhooks)
- [Human hand-off](#human-hand-off)
- [Admin portal API](#admin-portal-api)
- [Testing a webhook manually](#testing-a-webhook-manually)
- [Scripts](#scripts)
- [Code quality](#code-quality)
- [Troubleshooting](#troubleshooting)
- [Current limitations / roadmap](#current-limitations--roadmap)

## Architecture

Four layers, dependencies pointing inward only:

```
interfaces/      (NestJS controllers — HTTP boundary)
      ↓ depends on
infrastructure/  (Prisma, BullMQ, OpenAI, WhatsApp/Instagram adapters — implements domain ports)
      ↓ depends on
application/     (use cases, orchestration, DI tokens — depends only on domain)
      ↓ depends on
domain/          (entities, value objects, ports — no framework/vendor dependencies)
```

- **`src/domain`** — `Tenant`, `Conversation` entities; `NormalizedMessage`/`OutboundMessage` (channel-agnostic message shape); ports (`TenantRepositoryPort`, `ConversationRepositoryPort`, `MessageRepositoryPort`, `ChannelAdapterPort`, `AIEnginePort`, `AIToolHandlerPort`, `InboundMessageQueuePort`, `AIToolExecutionLogRepositoryPort`). Pure TypeScript — no Prisma, no NestJS HTTP, no vendor SDKs.
- **`src/application`** — use cases (`ProcessInboundMessageUseCase`, `ResolveTenantContextUseCase`, `EnqueueInboundMessagesUseCase`, `ExecuteAIToolCallUseCase`) and registries (`ChannelAdapterRegistryService`, `AiToolHandlerRegistryService`). Depends only on `domain`; ports are consumed through injection tokens (`src/application/ports/injection-tokens.ts`) so infrastructure can bind concrete adapters without application knowing about them.
- **`src/infrastructure`** — concrete adapters implementing the domain ports:
  - `persistence/` — Prisma repositories, tenant-scoped.
  - `queue/` — BullMQ producer/consumer for `InboundMessageQueuePort`.
  - `ai/openai/` and `ai/mock/` — two `AIEnginePort` implementations, selected at runtime.
  - `channels/whatsapp/` and `channels/instagram/` — `ChannelAdapterPort` implementations (Meta Graph API).
  - `core/core.module.ts` — the composition root: binds application use cases to their infrastructure implementations. This is the only place that wires application classes into infrastructure modules, keeping the dependency direction correct (application never imports infrastructure).
- **`src/interfaces/http`** — `WebhooksController`, the only HTTP entry point.

## Tech stack

| Concern                  | Choice                                                           |
| ------------------------ | ---------------------------------------------------------------- |
| Framework                | NestJS 10                                                        |
| Language                 | TypeScript 5 (strict mode)                                       |
| Database                 | PostgreSQL via Prisma 5                                          |
| Queue / async processing | BullMQ 5 (Redis)                                                 |
| AI / LLM                 | OpenAI SDK (function calling), with a mock adapter for local dev |
| Channels                 | WhatsApp Cloud API, Instagram Messaging (Meta Graph API)         |

## Project structure

```
prisma/
  schema.prisma            Tenant, TenantChannelConfig, Conversation, Message, AiToolExecutionLog
src/
  domain/                  entities, value objects, ports (framework-agnostic)
  application/              use cases, mappers, registries, DI tokens
  infrastructure/
    prisma/                 PrismaService/PrismaModule
    persistence/             Prisma repositories + mappers (domain <-> Prisma)
    queue/                   BullMQ producer + worker
    ai/openai/                real AIEnginePort implementation
    ai/mock/                  canned AIEnginePort implementation for local dev
    channels/whatsapp/        ChannelAdapterPort implementation
    channels/instagram/       ChannelAdapterPort implementation
    core/                     composition root (CoreModule)
  interfaces/http/webhooks/  WebhooksController
  app.module.ts
  main.ts
```

## Prerequisites

- Node.js 18+ (uses the global `fetch` API; developed against Node 24).
- pnpm 11 (`corepack enable` picks up the version pinned in `package.json` → `packageManager`). The repo uses pnpm only: do not commit a `package-lock.json`.
- A reachable PostgreSQL instance (local, Docker, or managed).
- A reachable Redis instance.
- An OpenAI API key — optional while using the mock AI engine (see [AI engine](#ai-engine-platform-and-per-tenant)).

## Getting started

```bash
pnpm install
cp .env.example .env   # then fill in the values, see below
pnpm prisma migrate dev # creates tables in the target database
pnpm seed            # creates a local dev tenant + sample order, see below
pnpm build
pnpm start               # or: node dist/main.js
```

## Environment variables

| Variable                     | Required                         | Description                                                                                                                                                                                                                                           |
| ---------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`               | yes                              | PostgreSQL connection string, e.g. `postgresql://user:pass@localhost:5432/bot_automation?schema=public`.                                                                                                                                              |
| `REDIS_URL`                  | yes                              | Redis connection string used by BullMQ. Append a database index (`/1`, `/2`, ...) to isolate this project's queues when sharing a Redis instance with other local projects, e.g. `redis://localhost:6379/1`.                                          |
| `PORT`                       | yes                              | HTTP port for the NestJS app. Pick a free one — Docker containers from other local projects often already bind `3000`.                                                                                                                                |
| `CHANNEL_OUTBOUND_MODE`      | no                               | `"live"` (default, real Meta Graph API) or `"mock"`: replies are only logged (`[MOCK SEND] ...`) and get a `mock.<uuid>` id. Webhook signature checks and payload normalization stay real. Use `mock` for local development without Meta credentials. |
| `AI_ENGINE_PROVIDER`         | yes                              | `"mock"` or `"openai"`. See [AI engine](#ai-engine-platform-and-per-tenant).                                                                                                                                                                          |
| `OPENAI_API_KEY`             | when `AI_ENGINE_PROVIDER=openai` | Your OpenAI API key. Safe to leave empty while using the mock engine.                                                                                                                                                                                 |
| `OPENAI_MODEL`               | no                               | Defaults to `gpt-4o-mini`.                                                                                                                                                                                                                            |
| `AI_ALLOW_PRIVATE_BASE_URLS` | no                               | `true` lets a tenant's own AI engine use `http://localhost` or internal hosts. **Development only**; leave unset in production.                                                                                                                       |
| `ADMIN_API_KEY`              | no                               | Shared key for the [human hand-off admin API](#human-hand-off), sent in the `X-Admin-Api-Key` header. Empty = admin API disabled (`503`).                                                                                                             |
| `PORTAL_JWT_SECRET`          | yes                              | Signs the [admin portal](#admin-portal-api) session cookie. Long random string; changing it signs everyone out.                                                                                                                                       |
| `CREDENTIALS_ENCRYPTION_KEY` | yes                              | 32 random bytes, base64. Encrypts secrets at rest (channel credentials, webhook secrets) with AES-256-GCM. Losing it makes the stored secrets unreadable. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.    |
| `PUBLIC_API_BASE_URL`        | yes                              | Public base URL Meta reaches this API at (no trailing slash). The portal shows `${PUBLIC_API_BASE_URL}/webhooks/<channel>/<tenantId>` as the callback URL to paste in Meta.                                                                           |
| `SUBSCRIPTION_GRACE_DAYS`    | no                               | Days a company keeps working after its subscription expires (default `10`); then the daily job deactivates it.                                                                                                                                        |

Per-tenant channel credentials (WhatsApp/Instagram access tokens, app secrets, webhook verify tokens) are **not** environment variables — they live in `TenantChannelConfig.credentials` (JSON) in the database, scoped per tenant per channel, **encrypted** (`enc:v1:...`, see `CREDENTIALS_ENCRYPTION_KEY`). Owners enter them from the [admin portal](#admin-portal-api). Rows written before encryption existed are encrypted in place with `pnpm secrets:encrypt` (idempotent).

## Database

Schema lives in `prisma/schema.prisma`:

- `Tenant` — root of tenant isolation; every other table hangs off `tenantId`. Holds the bot prompt (`aiSystemPrompt`, shared by all channels) and the hand-off webhook.
- `TenantChannelConfig` — per-tenant, per-channel credentials (encrypted).
- `User` — admin portal users (platform admin, company owners and agents).
- `TenantWorkflowTool` — per-tenant tools backed by an external workflow (n8n...).
- `QuickReply` — a company's canned answers for the inbox reply box (title unique per company).
- `ConversationHandoff` — one row per hand-off to a human, with its `reason` (feeds the portal metrics and the conversation timeline).
- `Plan`, `TenantSubscription`, `SubscriptionPayment` — manual subscriptions and their payment history.
- `Conversation` — one per external contact per channel per tenant.
- `Message` — inbound/outbound messages, linked to a conversation.
- `AiToolExecutionLog` — audit trail of every AI tool call, for traceability.

Common commands:

```bash
pnpm prisma validate         # validate schema.prisma
pnpm prisma migrate dev      # create & apply a migration against DATABASE_URL
pnpm prisma generate         # regenerate the Prisma Client (also runs after migrate dev)
pnpm prisma studio           # inspect data in a browser GUI
```

## Multi-tenancy: configuring a tenant and a channel

Every webhook request is scoped by `tenantId` in the URL (`/webhooks/:channel/:tenantId`). A tenant needs a `Tenant` row (`isActive = true`) and one `TenantChannelConfig` row per channel it uses.

Run `pnpm seed` (or `pnpm prisma db seed`) to create a ready-to-use local dev tenant (`tenant_test_1`, WhatsApp channel config with placeholder credentials, one sample order) — see `prisma/seed.ts`. Safe to re-run; it upserts.

For a different tenant, or to see the shape by hand, example seed via `psql`:

```sql
INSERT INTO tenants (id, name, "isActive", "aiSystemPrompt", "createdAt", "updatedAt")
VALUES ('tenant_acme', 'Acme Inc.', true, 'You are Acme''s support assistant. Be concise and friendly.', now(), now());

INSERT INTO tenant_channel_configs (id, "tenantId", channel, credentials, "isActive", "createdAt", "updatedAt")
VALUES (
  'tcc_acme_whatsapp',
  'tenant_acme',
  'WHATSAPP',
  '{"appSecret":"<meta_app_secret>","verifyToken":"<webhook_verify_token>","accessToken":"<cloud_api_access_token>","phoneNumberId":"<phone_number_id>","businessAccountId":"<waba_id>"}'::jsonb,
  true,
  now(),
  now()
);
-- Plain values are read (with a warning) until you run `pnpm secrets:encrypt`.
```

Required keys inside `credentials` per channel:

- **WhatsApp**: `appSecret`, `verifyToken`, `accessToken`, `phoneNumberId`, `businessAccountId` (the WhatsApp Business Account id, needed to read the company's message templates).
- **Instagram**: `appSecret`, `verifyToken`, `accessToken`.

The usual way is the [admin portal](#admin-portal-api): the platform admin creates the company, the owner enters the channel credentials (`verifyToken` is generated). The `psql` example above is for a fully manual setup.

## AI engine: platform and per tenant

The **platform engine** answers every tenant without its own configuration; `AiModule` builds it at startup from `AI_ENGINE_PROVIDER`:

- **`mock`** (`src/infrastructure/ai/mock/mock-ai-engine.adapter.ts`) — returns a canned `MESSAGE` decision echoing the incoming text, without calling any external API. Useful for exercising the full pipeline (webhook → queue → persistence → AI decision → outbound dispatch) before an OpenAI key is available.
- **`openai`** (`src/infrastructure/ai/openai/openai-compatible.engine.ts`) — real function-calling integration against OpenAI or any OpenAI-compatible server (`OPENAI_BASE_URL`): injects the tenant's `aiSystemPrompt`, maps conversation history and available tools, and parses the model's response back into a `TOOL_CALL`, `MESSAGE`, or `NO_ACTION` decision.

Switching providers is a `.env` change plus a restart — no code changes:

```
AI_ENGINE_PROVIDER="openai"
OPENAI_API_KEY="sk-..."
```

**Per-tenant engine.** A tenant can use its own provider and key instead (table `tenant_ai_configs`, set by the platform admin from the portal — see [Admin portal API](#admin-portal-api)). `AiEngineResolver` picks the engine for every message in the worker, so the key never travels in a queued job; with no row the tenant uses the platform engine. Providers:

| Provider                         | How the bot talks to it             | Base URL                                  |
| -------------------------------- | ----------------------------------- | ----------------------------------------- |
| OpenAI, Gemini, Groq, OpenRouter | OpenAI-compatible engine            | fixed (`src/domain/ai/ai-provider.ts`)    |
| Claude (Anthropic)               | native engine (`@anthropic-ai/sdk`) | the SDK's                                 |
| Ollama, other OpenAI-compatible  | OpenAI-compatible engine            | the tenant's, `https://` on a public host |

- The key is encrypted at rest (`CREDENTIALS_ENCRYPTION_KEY`) and only shown masked.
- A tenant-supplied base URL is checked on save and before every request: `https://` only, and its host must not resolve to a private, loopback, link-local or cloud-metadata address. A tenant's own Ollama therefore has to be published over HTTPS (reverse proxy or tunnel). `AI_ALLOW_PRIVATE_BASE_URLS=true` lifts the check for local development.
- A non-retryable failure of a tenant's engine (rejected key, unknown model, no credit, unsafe URL) is stored as its `lastError` and shown in the portal. There is **no fallback** to the platform engine: the customer gets no reply until the configuration is fixed.

## Business knowledge (tenant prompt)

What the bot knows about a tenant's business (catalog, prices, shipping, payments, returns, hours) and how it must behave lives in that tenant's `Tenant.aiSystemPrompt` (one prompt for every channel; the platform admin edits it from the portal, `PATCH /portal/tenants/:tenantId`). For small knowledge bases (a few pages) this is enough — no RAG needed.

The demo tenant (`tenant_test_1`, a fictitious online store called "Casa Nébula") keeps its prompt in `prisma/seed-data/demo-store.prompt.md`; edit it and run `pnpm seed` (no restart needed: the prompt is read on every message). A good prompt has: tone and length rules, WhatsApp formatting (no Markdown), an explicit "only use this information, never invent" rule, when to use / not use each tool, and the business facts.

**Model choice matters more than anything else.** Acceptance test used for the pilot (6 questions: shipping cost, returns, product not in catalog, payment discount, corporate quote that needs the customer's name first, order status):

| Model                                             | Result                                                                                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai/gpt-oss-120b` (Groq, hosted)              | 6/6 — correct facts, tools only when needed, asks before registering a lead                                                                       |
| `llama3.1:8b`, `qwen2.5-coder:7b` (Ollama, local) | Correct facts when they answer, but call tools on every message, invent order codes, escalate when they shouldn't, or reply with a fake tool call |

Local Ollama models also need a big enough context window (`num_ctx`, e.g. 16–32k): with Ollama's small default the system prompt gets silently truncated.

## Per-tenant workflow tools (n8n)

Besides the built-in tools (`get_order_status`, `escalate_to_human`), each tenant can have its own AI tools backed by an external workflow (n8n, Make, Zapier — anything with an HTTP webhook). They are rows in `tenant_workflow_tools`; no code change or redeploy is needed to add one.

| Column                         | Meaning                                                                                                                          |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `name`                         | Tool name the LLM calls. `[a-zA-Z0-9_-]{1,64}`, unique per tenant. A name that clashes with a built-in tool is ignored (logged). |
| `description`                  | When the LLM should use it. This is the main lever on how well the AI picks the tool.                                            |
| `parametersSchema`             | JSON Schema (`"type": "object"`) of the arguments the LLM must provide.                                                          |
| `webhookUrl` / `webhookSecret` | Where the bot POSTs the call; the secret goes in the `X-Webhook-Secret` header.                                                  |
| `timeoutMs`                    | Max wait for the workflow (default 10000).                                                                                       |
| `readOnly`                     | The workflow only reads data (a catalog search): "Prueba tu bot" runs it for real instead of simulating it (default false).      |

**Request the workflow receives** (`POST webhookUrl`, headers `X-Webhook-Secret` and `Idempotency-Key`):

```json
{
  "tool": "registrar_lead",
  "input": { "name": "Jane", "interest": "plan pro" },
  "tenantId": "tenant_test_1",
  "conversationId": "…",
  "channel": "WHATSAPP",
  "contact": { "externalId": "5215500000000", "displayName": "Jane Doe" },
  "inboundMessageId": "wamid.…",
  "idempotencyKey": "<sha256>"
}
```

`input` holds the arguments the LLM produced (validated against `parametersSchema`). The field is not called `arguments` because n8n's expression sandbox refuses to read a property with that name. This request/response contract is the only coupling to the workflow engine: any tool that receives an HTTP POST and answers JSON can replace n8n.

**Response:** any JSON (an object is passed to the AI as is; other values are wrapped in `{ "result": … }`), at most 16 KB. Timeouts, non-2xx answers and non-JSON bodies become a failed tool result the AI can explain to the customer — they never fail the job.

**Required arguments:** before calling the webhook the bot checks the schema's `required` fields; a missing, `null` or blank one makes the tool fail with "ask the customer for it" instead of calling the workflow (small models tend to call tools before they have the data).

**Idempotency:** the same inbound message + tool + arguments always produce the same `idempotencyKey`. A tool can run again if the job is retried after the tool ran but before the reply was stored, so workflows with side effects should dedupe on it (e.g. Google Sheets "Append or Update Row" matching an `idempotencyKey` column).

**Local setup (lead capture example, seeded as `registrar_lead` for `tenant_test_1`):**

1. Run n8n: `docker run -it --rm -p 5678:5678 -v n8n_data:/home/node/.n8n n8nio/n8n` → http://localhost:5678.
2. Create a Data Table `bot_leads` (_Overview → Data tables_) with string columns `leadKey`, `tenantId`, `phone`, `name`, `interest`, `email`, `notes`, `conversationId`, `lastIdempotencyKey`. Import `n8n/registrar-lead.workflow.json` and set the Webhook node's _Header Auth_ credential (name `X-Webhook-Secret`, value `local_dev_n8n_secret`). The workflow upserts one row per customer (`leadKey` = `tenantId:phone`): a retried call or a second registration of the same customer updates that row instead of adding a new one. It answers `{ "saved": true, "leadId": "<row id>" }`. Swap the Data Table node for Google Sheets / a CRM later if needed.
3. Activate the workflow (the seeded URL is the production one, `/webhook/registrar-lead`; to use the editor's `/webhook-test/...` URL, re-seed with `N8N_LEAD_WEBHOOK_URL`).
4. `pnpm seed`, set `AI_ENGINE_PROVIDER="openai"` + `OPENAI_API_KEY`, restart the app, and send a message like "Hola, me interesa el plan pro, soy Jane" — the AI should call `registrar_lead` and the execution shows up in n8n.

**Catalog search (read-only example, seeded as `buscar_productos` for `tenant_test_1`):** the company's catalog stays in its own system (store, spreadsheet, ERP) and the bot looks it up on demand; the platform never stores products. Import `n8n/buscar-productos.workflow.json`, set the same _Header Auth_ credential and activate it (`/webhook/buscar-productos`, override with `N8N_CATALOG_WEBHOOK_URL`). Its "Catálogo (reemplazar)" node holds a sample catalog; swap it for the company's source (Shopify, WooCommerce, Google Sheets...) returning one item per product with `name`, `category`, `price`, `stock`, `url`. It answers `{ found, query, products: [{ name, price, inStock, stock, url }] }` with at most 5 products, matched by word without accents or case. It is `readOnly`, so "Prueba tu bot" runs it for real.

The mock AI engine only triggers the built-in tools; use OpenAI (or an OpenAI-compatible server) to exercise workflow tools.

**Small local models (Ollama):** tested with `llama3.1:8b`. It works but is noticeably less reliable than hosted models: it may call tools too early, lose context between messages, or write a tool call as plain text. The adapter never sends such text to the customer — a text call to an existing tool is executed as a real tool call, one to an unknown tool is dropped (logged, `NO_ACTION`). Behavior depends heavily on the tenant's `aiSystemPrompt` (see `prisma/seed.ts` for a pilot-style prompt: no invented data, ask before registering, escalate only on real hand-off cases).

## Webhooks

Single controller, one route pattern per channel per tenant: `/webhooks/:channel/:tenantId`, where `:channel` is `whatsapp` or `instagram`.

- **`GET /webhooks/:channel/:tenantId`** — Meta's subscription handshake. Responds with `hub.challenge` when `hub.verify_token` matches the tenant's configured `verifyToken`; `403` for a wrong token or a deactivated company/channel.
- **`POST /webhooks/:channel/:tenantId`** — receives the actual event. Verifies the `x-hub-signature-256` header (HMAC-SHA256 of the raw body, keyed by the tenant's `appSecret`), normalizes the payload into `NormalizedMessage[]`, and enqueues it via `InboundMessageQueuePort` — it never waits on tenant lookup, AI decisions, or outbound sends, so Meta's webhook timeout is never at risk.
- **Deactivated company or channel** (by hand or by the [subscription expiry job](#admin-portal-api)) — `POST` answers `2xx EVENT_RECEIVED` (Nest's default `201`, like any accepted event) and drops the event (a `Dropped a … webhook event` warning is logged; the signature is not checked because nothing is processed). Meta stops retrying, and the messages are not processed later if the company is reactivated.
- **Unknown company or channel never configured** — `404` on both routes.

Processing (AI decision, tool calls, outbound reply) happens asynchronously in the BullMQ worker (`InboundMessageProcessor`).

- **Duplicate deliveries** — Meta delivers webhooks at least once. The BullMQ job id is a hash of `(tenantId, channel, externalMessageId)`, and finished jobs are kept for 24h, so a redelivered message is not processed (or replied to) twice within that window.
- **Retries (outbox)** — a failed job is retried by BullMQ: 5 attempts, exponential backoff from 10s (10s, 20s, 40s, 80s — about 2.5 minutes in total), enough to ride out a short provider outage. Channel rejections that cannot succeed on retry (any 4xx from the Graph API except 408/429: invalid or expired token, bad request, recipient outside the 24h window) fail the job immediately (`UnrecoverableError`) and are logged as `failed permanently`; such a reply stays `PENDING` and needs the configuration fixed. The same applies to AI provider errors (`AIEngineError`): any 4xx except 408/429 (invalid API key, unknown model, bad request) fails immediately; 5xx, 408, 429 and connection errors/timeouts are retried. Bot replies are stored as `PENDING` (linked to the inbound message via `inReplyToExternalMessageId`) **before** being sent and flipped to `SENT` afterwards. A retry that finds a `PENDING` reply only resends it; one that finds it `SENT` does nothing — the AI and its tools never run twice for a reply that was already produced. Residual windows: a crash between a successful send and `markSent` resends once; a failure after tools ran but before the reply is stored (e.g. the second AI call fails) re-runs the tools.
- **Human hand-off** — a conversation moves to `WAITING_HUMAN` when the AI calls `escalate_to_human`, or when it keeps requesting tools after 3 rounds. While in `WAITING_HUMAN`, inbound messages are stored but the bot does not reply (outcome `AWAITING_HUMAN`). See [Human hand-off](#human-hand-off) for notices and the admin API.

## Human hand-off

Every hand-off goes through `HandOffToHumanUseCase` (from the `escalate_to_human` tool or the tool-loop limit): the conversation moves to `WAITING_HUMAN` and the business is notified once. The bot's goodbye of that same turn still reaches the customer; only a reply the AI finishes after a person **took** the conversation from the portal (it is then assigned) is dropped.

**Business hours.** Each tenant may set when its team attends (`tenants.timeZone`, default `America/Bogota`; `tenants.businessHours`, one `{ from, to }` range per weekday or `null` = closed; edited from the portal, see `/business-hours` below). On a hand-off out of those hours the customer also gets `tenants.outOfHoursMessage` (or a default text), where `{{apertura}}` becomes the next opening (`mañana a las 08:00`). It goes once, right after the bot's goodbye; best effort (a failure is only logged). Without a schedule the tenant is always open and nothing extra is sent.

**Automatic assignment.** With `tenants.autoAssign` on (portal: `/auto-assignment` below), every hand-off also gives the conversation to an active owner or agent of the company who marked themselves available (`users.isAvailable`, the "Disponible" switch of the portal): the one with the fewest `WAITING_HUMAN` conversations, then whoever got one longest ago (`TAKEN`, `TRANSFERRED` or `AUTO_ASSIGNED` events). The chat shows an `AUTO_ASSIGNED` mark. Nobody available, or any failure: the conversation waits unassigned, as without it. The bot's goodbye of that turn still goes out even though the conversation is now assigned.

**Notices.** If the tenant has `handoffWebhookUrl` set (`tenants` table; `pnpm seed` points the demo tenant at `http://localhost:5678/webhook/handoff`, override with `N8N_HANDOFF_WEBHOOK_URL`), the bot POSTs JSON there with `handoffWebhookSecret` in `X-Webhook-Secret` — typically an n8n workflow that pings the team on Telegram/Slack/email:

| `type`                          | When                                          | Extra fields                   |
| ------------------------------- | --------------------------------------------- | ------------------------------ |
| `conversation.escalated`        | The conversation was just handed to a human.  | `reason`                       |
| `conversation.message_received` | The customer wrote while waiting for a human. | `externalMessageId`, `content` |

Local n8n: import `n8n/handoff-notify.workflow.json` (_Workflows → Import from File_) and activate it. It listens on `/webhook/handoff`, rejects requests whose `X-Webhook-Secret` is not the seed's local secret, and logs a one-line notice (`aviso`) in the execution — swap that node for Telegram/Slack/email when the team channel is chosen.

`conversation.summarized` (with `summary`) follows a hand-off once its AI summary is ready (background job, queue `summaries`).

All events carry `tenantId`, `conversationId`, `channel`, `contact` and `occurredAt`. Notices are best effort (5 s timeout, failures only logged, never retried): a notice failure must not make the inbound job re-run the AI. The admin API below always lists what is waiting.

**Admin API** (header `X-Admin-Api-Key: <ADMIN_API_KEY>`; disabled while `ADMIN_API_KEY` is empty):

| Method and path                                                        | Does                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /admin/tenants/:tenantId/conversations/waiting-human`             | Conversations in `WAITING_HUMAN`, most recently active first (max 50).                                                                                                                                                               |
| `GET /admin/tenants/:tenantId/conversations/:conversationId/messages`  | Last 50 messages, oldest first.                                                                                                                                                                                                      |
| `POST /admin/tenants/:tenantId/conversations/:conversationId/messages` | Body `{"text": "..."}` (max 4096 chars): sends it to the customer as the business, through the same outbox as bot replies. Only in `WAITING_HUMAN` (`409` otherwise); `502` if the channel rejects it (the message stays `PENDING`). |
| `POST /admin/tenants/:tenantId/conversations/:conversationId/release`  | `WAITING_HUMAN` → `OPEN`: the bot answers the customer's next message again.                                                                                                                                                         |

A conversation of another tenant answers `404`. The key is operator-wide (not per tenant): keep it to the team that runs the bot.

## Admin portal API

JSON API behind the admin portal (frontend in a separate repo, `bot-automation-boilerplate-frontend`). Served by this app under `/portal/*`, same origin as the frontend (Caddy in production, the Vite proxy in development), so there is no CORS.

**Roles** (`src/domain/users/portal-permissions.ts` is the single source of truth):

| Action                                                     | Platform admin  | Owner (`TENANT_OWNER`) | Agent (`TENANT_AGENT`) |
| ---------------------------------------------------------- | --------------- | ---------------------- | ---------------------- |
| See conversations and metrics of their company             | ✓ (any company) | ✓                      | ✓                      |
| Take, answer and give back conversations (human inbox)     | ✓ (any company) | ✓                      | ✓                      |
| Tag conversations and move them through the sales pipeline | ✓ (any company) | ✓                      | ✓                      |
| Connect channels (credentials)                             | ✓               | ✓                      | —                      |
| Define the company's tags and pipeline stages              | ✓               | ✓                      | —                      |
| See the subscription status                                | ✓               | ✓                      | —                      |
| Companies, bot prompt, tools, users, plans, subscriptions  | ✓               | —                      | —                      |

**Session.** `POST /portal/auth/login` sets an httpOnly cookie `portal_session` (JWT, `SameSite=Strict`, `Path=/portal`, 8 h, `Secure` in production). Users are created by the platform admin with a temporary password and must change it before anything else (`PASSWORD_CHANGE_REQUIRED`). Deactivating a user or their company, a password reset or a role change ends their sessions on the next request. Login is throttled: 10 attempts / 15 min per IP and 5 / 15 min per email. The first admin is created with `pnpm admin:create`.

**Errors.** `400` invalid input, `401` no valid session, `403` role not allowed, `404` unknown resource **or another company's** (companies cannot probe each other's ids), `409` duplicate or state conflict, `429` too many logins, `502` the AI engine or the channel failed. Every route is deny-by-default: a portal route without an explicit permission is refused.

Error bodies carry a stable `code` (plus `params` when the text needs values); the portal writes the text in the user's language from them. `message` is English, for logs and debugging only: never show it. A `400` of invalid input also lists each field: `{ code: 'INVALID_INPUT', message, errors: [{ field, code, params?, message }] }`. A body without `code` (e.g. the `429` of the throttler) is explained by its status.

| `code`                                                                                                                                                                                              | Status | `params`                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------- |
| `INVALID_INPUT`                                                                                                                                                                                     | 400    | — (field issues in `errors`)     |
| `PASSWORD_TOO_SHORT` / `PASSWORD_UNCHANGED`                                                                                                                                                         | 400    | `minimum` / —                    |
| `CHANNEL_CREDENTIALS_MISSING`                                                                                                                                                                       | 400    | `fields` (comma-separated)       |
| `TAG_LIMIT`                                                                                                                                                                                         | 400    | `max`                            |
| `PIPELINE_STAGE_LIMIT`                                                                                                                                                                              | 400    | `max`                            |
| `LOSS_REASON_REQUIRED`                                                                                                                                                                              | 400    | —                                |
| `QUICK_REPLY_LIMIT`                                                                                                                                                                                 | 400    | `max`                            |
| `TOOL_NAME_RESERVED`                                                                                                                                                                                | 400    | `name`                           |
| `TEMPLATE_PARAMS_MISSING`                                                                                                                                                                           | 400    | `variables` (comma-separated)    |
| `TEMPLATES_NOT_CONFIGURED`, `TEMPLATES_WHATSAPP_ONLY`                                                                                                                                               | 400    | —                                |
| `INVALID_BUSINESS_HOURS` / `INVALID_TIME_ZONE`                                                                                                                                                      | 400    | `day` / —                        |
| `CANNOT_CHANGE_OWN_ACCESS`, `END_BEFORE_START`, `INVALID_PERIOD`                                                                                                                                    | 400    | —                                |
| `INVALID_CREDENTIALS`, `SESSION_INVALID`                                                                                                                                                            | 401    | —                                |
| `FORBIDDEN`, `PASSWORD_CHANGE_REQUIRED`                                                                                                                                                             | 403    | —                                |
| `COMPANY_NOT_FOUND`, `CONVERSATION_NOT_FOUND`, `USER_NOT_FOUND`, `TOOL_NOT_FOUND`, `PLAN_NOT_FOUND`, `SUBSCRIPTION_NOT_FOUND`, `QUICK_REPLY_NOT_FOUND`, `TAG_NOT_FOUND`, `PIPELINE_STAGE_NOT_FOUND` | 404    | —                                |
| `CHANNEL_NOT_CONFIGURED`                                                                                                                                                                            | 404    | `channel`                        |
| `EMAIL_TAKEN`                                                                                                                                                                                       | 409    | `email`                          |
| `TAG_NAME_TAKEN`                                                                                                                                                                                    | 409    | `name`                           |
| `PIPELINE_STAGE_NAME_TAKEN`                                                                                                                                                                         | 409    | `name`                           |
| `PIPELINE_STAGE_NOT_EMPTY`                                                                                                                                                                          | 409    | `count`                          |
| `PIPELINE_STAGE_LOCKED`                                                                                                                                                                             | 409    | —                                |
| `TOOL_NAME_TAKEN`, `PLAN_NAME_TAKEN` / `QUICK_REPLY_TITLE_TAKEN`                                                                                                                                    | 409    | `name` / `title`                 |
| `CONVERSATION_ASSIGNED_TO_OTHER`                                                                                                                                                                    | 409    | `assignee` (absent when unknown) |
| `TEMPLATE_NOT_AVAILABLE`                                                                                                                                                                            | 409    | `name`                           |
| `REPLY_WINDOW_OPEN`                                                                                                                                                                                 | 409    | —                                |
| `ADMIN_ALREADY_EXISTS`, `USER_CHANGED_CONCURRENTLY`, `CONVERSATION_NOT_WITH_HUMAN`, `REPLY_WINDOW_CLOSED`, `CONVERSATION_CLOSED`, `NOTHING_TO_SUMMARIZE`                                            | 409    | —                                |
| `AI_ENGINE_UNAVAILABLE`, `AI_ENGINE_MISCONFIGURED`, `AI_EMPTY_ANSWER`, `CHANNEL_REJECTED`, `TEMPLATES_UNAVAILABLE`                                                                                  | 502    | —                                |

Field issue codes: `REQUIRED`, `TOO_SHORT` / `TOO_LONG` (`minimum` / `maximum` characters), `TOO_SMALL` / `TOO_BIG` (`minimum` / `maximum`), `INVALID_EMAIL`, `INVALID_URL`, `INVALID`, and for the AI engine form `BASE_URL_NOT_USED`, `BASE_URL_NOT_PUBLIC_HTTPS`.

**Secrets** (channel tokens, webhook secrets) are write-only: responses carry them masked (`••••` + last 4 characters). On update, an empty or absent secret keeps the stored one.

| Endpoint                                                         | Who          | Request → Response                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /portal/auth/login`                                        | public       | `{ email, password }` → `{ user }` + cookie                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `POST /portal/auth/logout`                                       | public       | → `204`, cookie cleared                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GET /portal/auth/me`                                            | signed in    | → `{ user: { id, email, name, role, tenantId, mustChangePassword, locale } }` (`locale`: `es` \| `en` \| `null` = follow the browser)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `PATCH /portal/auth/me`                                          | signed in    | The user's own preferences: `{ locale?: "es" \| "en" \| null, isAvailable?: boolean }` (at least one)(strict) →`{ user }`; saved on the user, so it follows them across devices; `isAvailable` = on shift for automatic assignment. Sessions stay open                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `POST /portal/auth/change-password`                              | signed in    | `{ currentPassword, newPassword }` (≥ 12 chars) → `{ user }` + new cookie                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /portal/tenants`                                            | admin        | → `{ tenants: [{ id, name, isActive, channels, userCount, conversationsLast30Days, subscription }] }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `POST /portal/tenants`                                           | admin        | `{ name }` → company (admin view)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `GET /portal/tenants/:tenantId`                                  | member       | admin: `{ id, name, isActive, aiSystemPrompt, handoffWebhookUrl, handoffWebhookSecretMasked, channels, subscription }`; owner/agent: `{ id, name, isActive, channels, subscription }` (`null` for agents)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `PATCH /portal/tenants/:tenantId`                                | admin        | any of `{ name, isActive, aiSystemPrompt (≤ 20000), handoffWebhookUrl, handoffWebhookSecret }` → admin view. `isActive: false` turns off both the bot and the company's portal access                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `GET /portal/tenants/:tenantId/conversations`                    | member       | query `search, status, channel, onlyLeads, tagId, view (all \| unassigned \| mine), sort (newest \| oldest, by last activity; default newest), cursor, limit (≤ 50)` → `{ conversations, nextCursor }` (a cursor only continues the sort it came from); each conversation carries `assignee: { id, name } \| null`, its `tags: [{ id, name, color }]` (by name) and `pipeline: { stageId, dealValue, stageChangedAt, lossReason, lossNote } \| null` (null = not in the sales pipeline; `dealValue` is a decimal string or `null`; `lossReason` ∈ `PRICE, COMPETITOR, NO_RESPONSE, NOT_NOW, OTHER`, only in the lost stage). `unassigned` = `WAITING_HUMAN` with nobody on it; `mine` = assigned to the signed-in user       |
| `GET /portal/tenants/:tenantId/conversations/counts`             | member       | → `{ all, unassigned, mine, leads }` for the signed-in user (the portal polls it every 15 s for the hand-off alert)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /portal/tenants/:tenantId/conversations/:id`                | member       | → `{ conversation, timeline }`: `conversation.replyWindowEndsAt` (last customer message + 24 h, or `null`); timeline of messages (outbound written from the portal carry `sentBy: { name }`, the bot `null`), tool runs, hand-offs (`kind: "handoff"`, `reason` or `null` on old rows) and assignment marks (`kind: "assignment"`, `type: TAKEN \| TRANSFERRED \| RELEASED`, `actorName`, `fromName`) and pipeline marks (`kind: "stage"`, `toStage: { name, preset, kind } \| null` = taken out, `lossReason` when it was lost, `actorName` or `null` = the bot)                                                                                                                                                            |
| `POST /portal/tenants/:tenantId/conversations/:id/take`          | member       | Assigns it to the signed-in user and moves it to `WAITING_HUMAN` (the bot goes quiet); taking one someone else holds is a transfer. → detail. `409` if closed or someone else took it first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `POST /portal/tenants/:tenantId/conversations/:id/messages`      | member       | `{ text }` (1–4096) → `{ message }`: sent to the customer in the user's name through the bot's outbox. Only in `WAITING_HUMAN`; one nobody holds is taken first. `409` if someone else holds it, the bot has it, or Meta's 24 h window after the customer's last message is over; `502` if the channel rejects it (stays `PENDING`)                                                                                                                                                                                                                                                                                                                                                                                          |
| `POST /portal/tenants/:tenantId/conversations/:id/template`      | member       | `{ name, language, parameters }` (`parameters`: variable → value, e.g. `{ "1": "Ana" }`) → `{ message }`: retakes a WhatsApp conversation whose 24 h window is over with a template Meta approved. The user takes it (a closed one is reopened) and the template goes in their name with the values in place (stored as content `TEMPLATE`). `409` while the window is open (`REPLY_WINDOW_OPEN`), if someone else holds it or the template is not available; `400` without a value for every variable                                                                                                                                                                                                                       |
| `GET /portal/tenants/:tenantId/whatsapp/templates`               | member       | → `{ templates: [{ name, language, category, header, body, footer, buttons, variables, supported }] }`: approved templates read from Meta at the moment (no copy is kept). `supported: false` for what the portal cannot send yet (media or variable header, variable URL button, authentication, carousel). `400 TEMPLATES_NOT_CONFIGURED` without `businessAccountId`; `502 TEMPLATES_UNAVAILABLE` when Meta does not answer                                                                                                                                                                                                                                                                                               |
| `GET /portal/tenants/:tenantId/business-hours`                   | owner, admin | → `{ businessHours: { timeZone, weekly, outOfHoursMessage, defaultOutOfHoursMessage } }`; `weekly` is `{ mon…sun: { from: 'HH:MM', to: 'HH:MM' } \| null }` or `null` (no schedule: always open)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `PUT /portal/tenants/:tenantId/business-hours`                   | owner, admin | `{ timeZone, weekly, outOfHoursMessage }` (message ≤ 1000, `null`/blank = default; `{{apertura}}` = next opening) → same as `GET`. `400 INVALID_TIME_ZONE` for an unknown IANA zone, `400 INVALID_BUSINESS_HOURS { day }` for a bad time or a day that closes before it opens                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `GET /portal/tenants/:tenantId/auto-assignment`                  | owner, admin | → `{ autoAssignment: { enabled, availableNow } }`: whether hand-offs are assigned automatically, and the names (A→Z) of the members available right now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `PUT /portal/tenants/:tenantId/auto-assignment`                  | owner, admin | `{ enabled }` → same as `GET`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `GET /portal/tenants/:tenantId/tags`                             | member       | → `{ tags: [{ id, name, color }] }` by name; `color` ∈ `gray, blue, green, yellow, orange, red, purple, pink`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `POST /portal/tenants/:tenantId/tags`                            | owner, admin | `{ name, color }` (name 1–30, trimmed; unique per company, up to 30 tags) → `{ tag }`; `409 TAG_NAME_TAKEN`, `400 TAG_LIMIT { max }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `PATCH /portal/tenants/:tenantId/tags/:tagId`                    | owner, admin | `{ name, color }` → `{ tag }`; `404 TAG_NOT_FOUND`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `DELETE /portal/tenants/:tenantId/tags/:tagId`                   | owner, admin | → `204`; the tag leaves every conversation that carried it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `PUT /portal/tenants/:tenantId/conversations/:id/tags`           | member       | `{ tagIds }` (the company's, up to 30) → `{ tags }` by name: replaces the tags of the conversation; `404 TAG_NOT_FOUND` for one of another company                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `GET /portal/tenants/:tenantId/pipeline/stages`                  | member       | → `{ stages: [{ id, name, preset, color, kind, position }] }` in board order: the `OPEN` stages by `position`, then `WON`, then `LOST`. `name` is `null` while a default stage keeps its `preset` name (`new, contacted, proposal, won, lost`; the portal translates it). The defaults are created on the first read                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST /portal/tenants/:tenantId/pipeline/stages`                 | owner, admin | `{ name, color }` (name 1–30, unique per company; up to 10 open stages) → `{ stage }`: a new `OPEN` stage after the others; `409 PIPELINE_STAGE_NAME_TAKEN`, `400 PIPELINE_STAGE_LIMIT { max }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `PATCH /portal/tenants/:tenantId/pipeline/stages/:stageId`       | owner, admin | `{ name, color }` → `{ stage }`: renames or recolors any stage, won and lost included                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `PUT /portal/tenants/:tenantId/pipeline/stages/order`            | owner, admin | `{ stageIds }` (every open stage, once) → `{ stages }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `DELETE /portal/tenants/:tenantId/pipeline/stages/:stageId`      | owner, admin | query `moveTo` (a stage id) → `204`. Only open stages, never the last one (`409 PIPELINE_STAGE_LOCKED`); one holding conversations needs `moveTo` (`409 PIPELINE_STAGE_NOT_EMPTY { count }`), and each moved conversation gets a mark                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `GET /portal/tenants/:tenantId/pipeline/board`                   | member       | query `assigneeId, tagId` → `{ closedSince, columns: [{ stage, count, totalValue, conversations }] }`: one column per stage in board order; won and lost only hold what entered them since `closedSince` (30 days ago). `count` and `totalValue` (decimal string) cover the whole column, `conversations` (same shape as the list) the newest 100 in the stage                                                                                                                                                                                                                                                                                                                                                               |
| `PATCH /portal/tenants/:tenantId/conversations/:id/pipeline`     | member       | `{ stageId?, dealValue?, lossReason?, lossNote? }` (at least one; `stageId: null` takes it out of the pipeline; `dealValue`: up to 12 digits and 2 decimals, `null` clears it). Moving to the lost stage needs `lossReason` (`400 LOSS_REASON_REQUIRED`) and takes an optional `lossNote` (≤ 500); any other stage refuses them, and leaving the lost stage clears them. `lossReason`/`lossNote` alone correct the reason of a conversation already lost → `{ pipeline: { stageId, dealValue, stageChangedAt, lossReason, lossNote } }`. A stage change leaves a mark in the chat. When the bot registers a lead (a tool flagged `countsAsLead`), a conversation outside the pipeline enters its first open stage on its own |
| `POST /portal/tenants/:tenantId/conversations/:id/release`       | member       | `WAITING_HUMAN` → `OPEN`, nobody assigned: the bot answers the next customer message. → detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `POST /portal/tenants/:tenantId/conversations/:id/suggest-reply` | member       | AI draft of the agent's next reply → `{ text }`. Company engine + business prompt, no tools, nothing sent; engine failures are not recorded on the engine (`502` with what to do). `409` if the customer never wrote                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET /portal/tenants/:tenantId/quick-replies`                    | member       | → `{ quickReplies: [{ id, title, body, updatedAt }] }` sorted by title (needs `conversations.reply`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST /portal/tenants/:tenantId/quick-replies`                   | member       | `{ title (≤ 60), body (≤ 4096) }` → `{ quickReply }`. Title unique per company (`409`); up to 200 per company                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `PATCH /portal/tenants/:tenantId/quick-replies/:id`              | member       | `{ title, body }` → `{ quickReply }`; `404` for an id of another company                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `DELETE /portal/tenants/:tenantId/quick-replies/:id`             | member       | → `204`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GET /portal/tenants/:tenantId/conversations/:id/contact`        | member       | → `{ contact: { contact, channel, firstContactAt, inboundMessages, leads, latestLead } }`: the inbox side panel. `latestLead` = `{ toolName, fields, at }` of the newest lead-counting tool run (its arguments as label → text), or `null`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `POST /portal/tenants/:tenantId/conversations/:id/summary`       | member       | AI summary (max 3 lines) made with the company's own engine, in the signed-in user's name → `{ summary: { text, trigger, requestedByName, at } }`. Synchronous: it waits for the engine (a few seconds). One from the last 60 s is returned as is. `409` if the customer never wrote; `502` if the engine fails. The detail also carries the newest one as `summary` (or `null`); a hand-off makes one in the background (`trigger: HANDOFF`)                                                                                                                                                                                                                                                                                |
| `GET /portal/tenants/:tenantId/bot/test`                         | admin        | The signed-in admin's saved "Prueba tu bot" chat with that company (last 100 exchanges, oldest first) → `{ exchanges: [exchange] }` with exchange = `{ id, systemPrompt, message, reply (null when none), outcome (REPLIED, NO_ACTION or WOULD_HAND_OFF), actions: [{ tool, arguments, simulated, succeeded }], at }`                                                                                                                                                                                                                                                                                                                                                                                                        |
| `POST /portal/tenants/:tenantId/bot/test`                        | admin        | "Prueba tu bot": `{ systemPrompt (≤ 20000, the draft being edited), message (1–2000) }` (strict) → the saved exchange. The engine sees the last 19 turns of the saved chat plus the message. Same decision loop and engine as the real bot; only tools with `sideEffects: false` (`get_order_status` and workflow tools marked `readOnly`) really run, the rest are simulated; nothing reaches conversations, logs, metrics or customers. `502` if the engine fails (nothing saved)                                                                                                                                                                                                                                          |
| `DELETE /portal/tenants/:tenantId/bot/test`                      | admin        | "Reiniciar": forgets the signed-in admin's test chat with that company → `204`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `GET /portal/tenants/:tenantId/metrics`                          | member       | query `from, to (YYYY-MM-DD, ≤ 366 days), tz (IANA)` → `{ period, totals, previousTotals, messagesPerDay, outcomes, perChannel }`; `outcomes` = `{ handedOff, lead, resolvedByBot, other }`, each conversation counted once (hand-off > lead > bot answered with no agent message > other)                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `GET /portal/tenants/:tenantId/channels`                         | owner, admin | → `{ channels: [{ channel, isConfigured, isActive, publicFields, maskedSecrets, webhook: { callbackUrl, verifyToken } \| null }] }` (always WhatsApp and Instagram)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `PUT /portal/tenants/:tenantId/channels/:channel`                | owner, admin | `{ publicFields, secrets }` — WhatsApp: `phoneNumberId`, `businessAccountId` + `accessToken`, `appSecret`; Instagram: `accessToken`, `appSecret` → channel. `verifyToken` is generated                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `PATCH /portal/tenants/:tenantId/channels/:channel`              | owner, admin | `{ isActive }` → channel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `POST /portal/tenants/:tenantId/channels/:channel/test`          | owner, admin | → `{ ok: true }` or `{ ok: false, reason }` (asks Meta's Graph API)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /portal/tenants/:tenantId/ai-engine`                        | admin        | → `{ provider: "PLATFORM" \| "OPENAI" \| "ANTHROPIC" \| "GEMINI" \| "GROQ" \| "OPENROUTER" \| "OLLAMA" \| "OPENAI_COMPATIBLE", model, baseUrl, apiKeyMasked, lastError: { at, message } \| null }`. With `PLATFORM`, `model` is the platform engine's (read-only).                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `PUT /portal/tenants/:tenantId/ai-engine`                        | admin        | `{ provider: "PLATFORM" }` (removes the tenant's engine) or `{ provider, model, baseUrl?, apiKey? }` → same view. `baseUrl` only for `OLLAMA`/`OPENAI_COMPATIBLE`; `apiKey` required for hosted providers the first time and whenever the provider changes; empty keeps the stored one. Field errors → 400 `{ errors: [{ field, message }] }`. Clears `lastError`.                                                                                                                                                                                                                                                                                                                                                           |
| `POST /portal/tenants/:tenantId/ai-engine/test`                  | admin        | Tries the saved engine with a `ping` tool → `{ ok: true, supportsTools, latencyMs }` or `{ ok: false, reason }`. `supportsTools: false` means the model cannot register leads or hand off.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `GET /portal/tenants/:tenantId/tools`                            | admin        | → `{ tools: [{ id, name, description, parametersSchema, webhookUrl, webhookSecretMasked, timeoutMs, isActive, countsAsLead, readOnly }] }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `POST /portal/tenants/:tenantId/tools`                           | admin        | `{ name, description, parametersSchema, webhookUrl, webhookSecret, timeoutMs?, isActive?, countsAsLead?, readOnly? }` → tool                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `PATCH` / `DELETE /portal/tenants/:tenantId/tools/:toolId`       | admin        | partial tool → tool / `204`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GET /portal/users?tenantId=`                                    | admin        | → `{ users: [{ id, email, name, role, tenantId, tenantName, isActive, mustChangePassword, lastLoginAt }] }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `POST /portal/users`                                             | admin        | `{ email, name, role, tenantId }` → `{ user, temporaryPassword }` (shown once)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `PATCH /portal/users/:userId`                                    | admin        | any of `{ name, role, tenantId, isActive }` → `{ user }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `POST /portal/users/:userId/reset-password`                      | admin        | → `{ temporaryPassword }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET` / `POST /portal/plans`, `PATCH /portal/plans/:planId`      | admin        | `{ name, monthlyPrice, currency?, description?, isActive? }` → plan (`monthlyPrice` as a decimal string, e.g. `"49.90"`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `PUT /portal/tenants/:tenantId/subscription`                     | admin        | `{ planId, startsAt, expiresAt, notes? }` (ISO 8601) → `{ planId, planName, startsAt, expiresAt, notes, subscription }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GET /portal/tenants/:tenantId/subscription/payments`            | admin        | → `{ subscription, payments }` (newest first)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `POST /portal/tenants/:tenantId/subscription/payments`           | admin        | `{ amount, currency, paidAt, periodFrom, periodTo, note? }` → subscription + `payment`. Moves `expiresAt` to `periodTo`; never reactivates a deactivated company                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

Webhook URLs (tools, hand-off) must be `https://`, or `http://` to `localhost`, `127.0.0.1` or an internal single-label host such as a Docker service (`http://n8n:5678/...`).

**Subscriptions** are manual: billing happens outside the platform and the admin records each payment. `subscription` is `{ planName, expiresAt, status, suspendsAt }` or `null` (a company without a subscription never expires). `status` is computed: `ACTIVE`, `EXPIRING` (7 days or less before `expiresAt`), `GRACE` (expired, inside the `SUBSCRIPTION_GRACE_DAYS` grace period), `EXPIRED`. A BullMQ job scheduler on the `maintenance` queue runs every day at 06:00 UTC and deactivates the active companies whose grace period is over (logged: `Tenant <id> deactivated: subscription expired on ...`).

## Testing a webhook manually

**Inbound simulator:** with the API running, `pnpm simulate:inbound --tenant <tenantId> --text "<message>" [--name "<name>"]`
(from `apps/api`) sends the same signed webhook Meta would for a WhatsApp text message, dated now (so the 24 h
reply window opens). It reads the tenant's app secret and phone number ID from the DB inside the script and never
prints them. The simulated customer is the authorized test number (`SIMULATOR_FROM`, default `573233936466`), so the
bot's real WhatsApp reply reaches the team's phone; any other `--from` needs `--allow-real-send`. `SIMULATOR_API_URL`
overrides `http://localhost:$PORT`. `node scripts/dev/trigger-expiry.cjs` runs the daily subscription
expiry job right away. The manual steps below show what those scripts do.

The signature must be the HMAC-SHA256 hex digest of the **exact raw bytes** of the body, keyed by the tenant's `appSecret` — not the secret itself pasted into the header.

**PowerShell:**

```powershell
$id = Get-Random
$ts = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$payload = '{"object":"whatsapp_business_account","entry":[{"id":"test_waba_id","changes":[{"value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"15551234567","phone_number_id":"test_phone_number_id"},"contacts":[{"profile":{"name":"Jane Doe"},"wa_id":"5215500000000"}],"messages":[{"from":"5215500000000","id":"wamid.' + $id + '","timestamp":"' + $ts + '","type":"text","text":{"body":"Hola, quiero info de mi pedido"}}]},"field":"messages"}]}]}'

[System.IO.File]::WriteAllText("$PWD\payload.json", $payload, [System.Text.UTF8Encoding]::new($false))

$secret = [System.Text.Encoding]::UTF8.GetBytes("<tenant appSecret>")
$bytes = [System.IO.File]::ReadAllBytes("$PWD\payload.json")
$hmac = [System.Security.Cryptography.HMACSHA256]::new($secret)
$hash = $hmac.ComputeHash($bytes)
$sig = ($hash | ForEach-Object { $_.ToString("x2") }) -join ''

curl.exe -i -X POST "http://localhost:<PORT>/webhooks/whatsapp/<tenantId>" `
  -H "Content-Type: application/json" `
  -H "x-hub-signature-256: sha256=$sig" `
  --data-binary "@$PWD\payload.json"
```

**Bash / Git Bash (requires `openssl`):**

```bash
cat > payload.json << 'EOF'
{"object":"whatsapp_business_account","entry":[{"id":"test_waba_id","changes":[{"value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"15551234567","phone_number_id":"test_phone_number_id"},"contacts":[{"profile":{"name":"Jane Doe"},"wa_id":"5215500000000"}],"messages":[{"from":"5215500000000","id":"wamid.TEST123","timestamp":"1700000000","type":"text","text":{"body":"Hola, quiero info de mi pedido"}}]},"field":"messages"}]}]}
EOF

SIG=$(openssl dgst -sha256 -hmac "<tenant appSecret>" -r payload.json | awk '{print $1}')

curl -i -X POST "http://localhost:<PORT>/webhooks/whatsapp/<tenantId>" \
  -H "Content-Type: application/json" \
  -H "x-hub-signature-256: sha256=$SIG" \
  --data-binary "@payload.json"
```

Expected response: `201 {"status":"EVENT_RECEIVED"}`. With `AI_ENGINE_PROVIDER=mock`, the server log will show a `[MockAiEngineAdapter] [MOCK AI] ...` line confirming the message reached the AI decision step without calling OpenAI.

## Scripts

| Script                         | What it does                                                                                                                                                                             |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`                   | Compiles to `dist/` (`tsconfig.build.json`).                                                                                                                                             |
| `pnpm start`                   | Runs the compiled app (`node dist/main.js`).                                                                                                                                             |
| `pnpm dev`                     | Development: `tsc --watch` plus the API, restarted after every compile without errors (a change that does not compile keeps the previous version running). `pnpm dev:api` from the root. |
| `pnpm typecheck`               | `tsc --noEmit` — type-checks without emitting.                                                                                                                                           |
| `pnpm prisma:validate`         | Validates `prisma/schema.prisma`.                                                                                                                                                        |
| `pnpm prisma:generate`         | Regenerates the Prisma Client.                                                                                                                                                           |
| `pnpm seed`                    | Runs `prisma/seed.ts` — creates a local dev tenant, WhatsApp channel config, and sample order. Safe to re-run.                                                                           |
| `pnpm admin:create`            | Creates the first platform admin for the portal from `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` (refuses if one exists; more admins are created from the portal).                     |
| `pnpm simulate:inbound`        | Signed fake WhatsApp message to the local API, from the test number (see [Testing a webhook manually](#testing-a-webhook-manually)).                                                     |
| `pnpm secrets:encrypt`         | Encrypts secrets stored before encryption existed. Idempotent; prints counts only.                                                                                                       |
| `pnpm lint` / `lint:fix`       | ESLint (`eslint.config.mjs`, type-checked rules + layer dependency rules). `lint:fix` applies autofixes.                                                                                 |
| `pnpm format` / `format:check` | Prettier over `src/` and `prisma/*.ts` (`.prettierrc.json`).                                                                                                                             |
| `pnpm test`                    | Jest unit tests (`src/**/*.spec.ts`, colocated with the code they test).                                                                                                                 |
| `pnpm test:watch` / `test:cov` | Jest in watch mode / with coverage report (`coverage/`).                                                                                                                                 |

## Code quality

- **Formatting**: Prettier — single quotes, trailing commas, 120 columns.
- **Linting**: ESLint 9 flat config with `typescript-eslint` type-checked rules. It also enforces the architecture's dependency rule: `src/domain` cannot import NestJS, Prisma, BullMQ, OpenAI or outer layers, and `src/application` cannot import `infrastructure`/`interfaces` or vendor SDKs.
- **Tests**: Jest + ts-jest. Unit tests instantiate classes directly with mocked ports (`jest.Mocked<XxxPort>`), no Nest testing module — see `src/infrastructure/ai/tools/escalate-to-human.tool.spec.ts`. Prisma repositories, the BullMQ queue and HTTP channel adapters are verified against the local stack instead.

## Troubleshooting

- **`EADDRINUSE` on startup** — another process already owns `PORT`. Locally-run Docker containers from other projects commonly bind `3000`; pick a free port.
- **Stale server processes on Windows/Git Bash** — a background `node dist/main.js &` started from Git Bash exposes its shell job PID (`$!`), which does **not** match the real Windows process. `kill <that pid>` silently does nothing, and the real `node.exe` keeps its BullMQ worker alive in the background — leading to multiple workers processing the same queue with different (stale) configs. Find and stop the real process from PowerShell instead:
  ```powershell
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*dist/main.js*' } | Select-Object ProcessId, CommandLine
  Stop-Process -Id <ProcessId> -Force
  ```
- **Sharing one local Redis/Postgres across projects** — use a distinct Redis database index (`REDIS_URL=".../1"`, `.../2`, ...) and a distinct Postgres database name per project on the same instance; don't share database 0 or a database name across unrelated projects.
- **Webhook returns `401 Invalid webhook signature`** — the `x-hub-signature-256` header must be the computed HMAC-SHA256 hex digest of the raw body (see [Testing a webhook manually](#testing-a-webhook-manually)), not the secret itself, and it must be computed over the exact same bytes being sent (write the payload to a file and sign that file, don't retype it).

## Current limitations / roadmap

- `AI_TOOL_HANDLERS` currently registers two tools: `get_order_status` (order lookup) and `escalate_to_human` (hands the conversation off to a human agent). Add more business-specific tools (appointment booking, etc.) by implementing `AIToolHandlerPort` and registering it in `ToolsModule`; the AI orchestration loop and function-calling wiring are already in place.
- Unit tests cover the application use cases, the domain, the built-in tools, both channels (webhook payload → `NormalizedMessage`, media, outbound format, Meta signature) and the AI history mappers. Still missing: e2e tests against a real database and queue.
- The hand-off admin API still uses one operator-wide `ADMIN_API_KEY`; the [admin portal](#admin-portal-api) has per-user sessions and roles.
- Subscriptions are manual (payments recorded by hand); automated billing is planned after the portal frontend.
