# Bot Portal (frontend)

SPA del portal de administración de `bot-automation-boilerplate`: las empresas conectan sus
canales y ven sus conversaciones y métricas; el administrador de la plataforma gestiona
empresas, usuarios, planes y la configuración de cada bot.

Consume la API `/portal/*` del backend (`apps/api`). El contrato (endpoints, roles, errores) está
en la sección **"Admin portal API"** de `apps/api/README.md`. Cómo levantar todo junto: el
`README.md` de la raíz del monorepo.

## Pantallas

| Pantalla                                                                                                                                                                                                                                                                                                                                                                                     | Quién la ve                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Login y cambio de contraseña (obligatorio con la contraseña temporal)                                                                                                                                                                                                                                                                                                                        | todos                        |
| Dashboard en dos pestañas (`?tab=sales`): Atención (KPIs con variación, mensajes por día, cómo terminan, por canal) y Ventas (conversión, valor ganado, embudo abierto por etapa, motivos de pérdida)                                                                                                                                                                                        | Administrador, Dueño, Agente |
| Conversaciones: lista con filtros, chat y panel "Detalles" a la derecha (contacto, etapa y valor en el embudo, etiquetas, resumen IA, último lead; abierto por defecto, plegable, en diálogo bajo 1280 px), y bandeja humana (tomar, responder, etiquetas de la empresa (cualquiera las marca; las que puso el bot llevan un ícono de bot; filtro por etiqueta), respuestas rápidas con ⚡ o `/`, "Sugerir con IA") | Administrador, Dueño, Agente |
| Embudo: tablero con una columna por etapa (cantidad y valor total; Ganado y Perdido, últimos 30 días), mover tarjetas arrastrando o con "Mover a…" (a Perdido, con su motivo y una nota), filtros por responsable y etiqueta; el dueño configura las etapas (crear, renombrar, ordenar, eliminar moviendo sus conversaciones)                                                                | Administrador, Dueño, Agente |
| Etiquetas (sección CRM del menú, junto a Embudo): lista con color, "Cuándo la usa el bot" y cuántas conversaciones la tienen; el dueño crea, edita y elimina, y con "Etiquetar conversaciones existentes" pide al bot etiquetar los últimos 90 días (hasta 500). El bot solo usa las etiquetas con descripción                                                                               | Administrador, Dueño, Agente |
| Canales: credenciales enmascaradas, probar conexión, webhook de Meta                                                                                                                                                                                                                                                                                                                         | Administrador, Dueño         |
| Atención: zona horaria, horario por día, mensaje fuera de horario (con vista previa) y asignación automática                                                                                                                                                                                                                                                                                 | Administrador, Dueño         |
| Interruptor "Disponible" en el menú (recibir conversaciones por asignación automática)                                                                                                                                                                                                                                                                                                       | Dueño, Agente                |
| Configuración del bot: prompt, tools, webhook de derivación                                                                                                                                                                                                                                                                                                                                  | Administrador                |
| Empresas, suscripción y pagos; Usuarios; Planes                                                                                                                                                                                                                                                                                                                                              | Administrador                |
| Banner de vencimiento de la suscripción                                                                                                                                                                                                                                                                                                                                                      | Dueño                        |

El menú lateral se agrupa en secciones (Principal, CRM, Configuración y, para el Administrador,
Plataforma); salvo Principal, cada una se pliega desde su título, el navegador recuerda cuáles
quedaron plegadas y la sección de la página abierta siempre se muestra. El Administrador elige la empresa en el selector del menú. El menú y las rutas se filtran por
rol con `can(user, action)` (`src/domain/permissions.ts`); la seguridad real la aplica el backend.

## Stack

React 18 + Vite 6 + TypeScript strict, pnpm, TanStack Router y Query, Tailwind + componentes
estilo shadcn/ui, Recharts, react-hook-form + Zod, react-i18next (español e inglés, textos en
`src/ui/i18n/locales/`), Vitest + Testing Library + MSW, ESLint + Prettier.

El idioma se elige en el menú lateral y se guarda en la cuenta del usuario; si no eligió, se usa
el del navegador (español cuando no es español ni inglés).

## Requisitos

- Node 24 y pnpm 11.
- El backend corriendo (por defecto en `http://localhost:3010`) con al menos un administrador
  (`pnpm admin:create` en `apps/api`).

## Cómo correrlo

```bash
pnpm install          # desde la raíz del monorepo
pnpm dev:web          # desde la raíz; o `pnpm dev` dentro de apps/web → http://localhost:5173
```

Entrá con un usuario del backend (el primer administrador se crea con `pnpm admin:create` en el
`apps/api`; el resto, desde la pantalla Usuarios).

El navegador solo llama a `/portal/*` en el mismo origen: en desarrollo Vite hace de proxy hacia
el backend (`VITE_API_PROXY_TARGET`, ver `.env.example`), así la cookie de sesión funciona y no
hay CORS.

## Scripts

| Script                         | Qué hace                                     |
| ------------------------------ | -------------------------------------------- |
| `pnpm dev`                     | Servidor de desarrollo con proxy a la API.   |
| `pnpm build`                   | Type-check y build de producción en `dist/`. |
| `pnpm preview`                 | Sirve `dist/` localmente.                    |
| `pnpm typecheck`               | `tsc --noEmit`.                              |
| `pnpm lint` / `lint:fix`       | ESLint (reglas con tipos + reglas de capas). |
| `pnpm format` / `format:check` | Prettier sobre `src/`.                       |
| `pnpm test` / `test:watch`     | Vitest.                                      |

Validación completa: `.claude/scripts/check.sh web ci` (desde la raíz).

## Estructura

```
src/
  domain/          tipos, roles, permisos y reglas puras
  application/     puertos y contenedor de servicios
  infrastructure/  cliente HTTP y esquemas Zod de la API
  ui/              rutas, layout, páginas y componentes
  test/            utilidades de test
```

Las reglas de capas y convenciones están en `.claude/knowledge/arquitectura.md`.

## Despliegue

`pnpm build` genera estáticos en `dist/`. En producción Caddy sirve `dist/` y hace proxy de
`/portal/*` a la API en el mismo host.
