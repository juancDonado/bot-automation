# Bot Automation

Plataforma de bots de atención por WhatsApp e Instagram para varias empresas, con un portal de
administración.

| App | Qué es | Stack |
|---|---|---|
| [`apps/api`](apps/api/README.md) | Backend: webhooks de Meta, cola de mensajes, motor de IA con tools, API del portal (`/portal/*`) | NestJS 10, Prisma 5 (PostgreSQL), BullMQ 5 (Redis) |
| [`apps/web`](apps/web/README.md) | Portal "Bot Portal": empresas, canales, conversaciones, métricas, usuarios, suscripciones | React 18, Vite, TanStack Router/Query, Tailwind |

El contrato entre las dos es la sección **"Admin portal API"** de `apps/api/README.md`.

## Estructura

```
apps/
  api/        backend (src, prisma, n8n, tests con Jest)
  web/        frontend (src, tests con Vitest + MSW)
docs/
  superpowers/specs/   diseños aprobados
  superpowers/plans/   planes de implementación
.claude/      harness de la IA: reglas, hooks, validación, skills, knowledge por app
```

## Requisitos

- Node 24 y pnpm 11.
- PostgreSQL y Redis (ver `apps/api/README.md`).

## Cómo levantar todo

```bash
pnpm install                       # una vez, desde la raíz (instala las dos apps)
cp apps/api/.env.example apps/api/.env   # y completalo (ver apps/api/README.md)
pnpm dev:api                       # backend en modo desarrollo: se reinicia solo con cada cambio que compila
pnpm dev:web                       # en otra terminal: el portal en http://localhost:5173
```

El portal llama a `/portal/*` en su mismo origen: en desarrollo Vite hace de proxy hacia el
backend (`VITE_API_PROXY_TARGET` en `apps/web/.env`, por defecto `http://localhost:3010`). En
producción Caddy sirve `apps/web/dist` y hace proxy de `/portal/*` y `/webhooks/*` a la API.

El primer administrador del portal se crea con `pnpm admin:create` dentro de `apps/api`.

## Scripts de la raíz

| Script | Qué hace |
|---|---|
| `pnpm dev:api` / `pnpm dev:web` | Levanta el backend / el portal en modo desarrollo. El backend recompila y se reinicia con cada cambio que compila; si no compila, sigue la versión anterior y se ven los errores. |
| `pnpm build` | Build de las dos apps. |
| `pnpm typecheck` / `lint` / `format:check` / `test` | Corre ese script en las dos apps. |

Validación completa (lo que usa la IA): `.claude/scripts/check.sh [api|web] ci`.
