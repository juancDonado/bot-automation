# Rediseño del portal (Fintech UI Kit) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Portal claro con acento negro/gris, Inter Tight, sidebar oscuro y primitivos con la forma del kit, usando nombres de tokens shadcn.

**Architecture:** Tokens RGB en `src/ui/styles.css` expuestos por `tailwind.config.ts`; un renombrado mecánico de clases en una sola pasada (sin alias intermedios); después primitivos, layout, pantallas y gráficos.

**Tech Stack:** React 18, Tailwind 3, Recharts, Vitest + Testing Library, `@fontsource/inter-tight`.

**Spec:** `docs/superpowers/specs/2026-11-21-rediseno-portal-fintech-design.md`

## Global Constraints

- Tema claro único; `html { color-scheme: light; }`.
- Colores solo por tokens; sin hex en `.tsx`/`.ts` salvo marcas de canal (`bg-instagram`).
- Sin degradados (se borran `bg-brand` y `bg-logo`).
- Texto AA: 4.5:1 normal, 3:1 grande e íconos.
- `check.sh web ci` en verde al final de cada tarea.
- Copy, rutas, roles y textos accesibles sin cambios (los tests existentes no se tocan salvo los que se agregan).

## Review Focus

1. Un `text-muted` sobreviviente = texto gris casi blanco ilegible → `grep -rn "text-muted\b[^-]"` vacío (Task 1 y 6).
2. Anillo de foco sobre el sidebar oscuro: `ring` (`#1A1B25`) es invisible sobre `#0D0D12` → el sidebar usa `focus-visible:ring-white` (Task 3).
3. `<select>` nativo con `color-scheme: dark` heredado muestra la lista oscura → `color-scheme: light` (Task 1).
4. Sección del sidebar sin ítems visibles (Agente sin acceso a plataforma) no debe mostrar el título → test en Task 3.
5. Checkboxes con `accent-[rgb(var(--pri))]` dejan de tener color al borrar `pri` → `accent-[rgb(var(--primary))]` (Task 1).

---

### Task 1: Tokens, fuente y renombrado de clases

**Files:**
- Modify: `apps/web/src/ui/styles.css`, `apps/web/tailwind.config.ts`, `apps/web/src/main.tsx` (import de fuentes), `apps/web/package.json`
- Modify: todo `apps/web/src/**/*.{ts,tsx}` con clases viejas

**Interfaces:**
- Produces: clases Tailwind `background, foreground, card, card-foreground, muted, muted-foreground, border, input, ring, primary, primary-foreground, secondary, secondary-foreground, accent, accent-foreground, info, success, warning, destructive, destructive-foreground, sidebar, sidebar-foreground, sidebar-accent, sidebar-accent-foreground, sidebar-border, bot, whatsapp, messenger`; `bg-instagram`; radios `sm 6px, md 8px, lg 12px, xl 16px`; `shadow-card`.

- [ ] **Step 1:** El desarrollador confirma `pnpm --filter web add @fontsource/inter-tight`.
- [ ] **Step 2:** `styles.css`: reemplazar `:root` con los valores de la tabla de tokens del spec (canales RGB); `body` con `font-family: 'Inter Tight', ui-sans-serif, system-ui, sans-serif`; `color-scheme: light`; `* { @apply border-border }`; foco `ring-2 ring-ring/70 ring-offset-2`. Importar `@fontsource/inter-tight/{400,500,600}.css` en `main.tsx`.
- [ ] **Step 3:** `tailwind.config.ts`: colores nuevos con `token()` (los `*-foreground` como claves anidadas `DEFAULT`/`foreground`), radios y `boxShadow.card: '0 1px 2px rgb(13 13 18 / 0.04)'`; borrar `bg-brand`/`bg-logo`.
- [ ] **Step 4:** Renombrado mecánico (prefijos `bg|text|border|ring|fill|stroke` y sufijos `/NN` se conservan): `muted`(texto)→`muted-foreground` **primero**, `text-text`→`text-foreground`, `bg-text`→`bg-foreground`, `text-bg`→`text-background`, `bg-bg`→`bg-background`, `panel2`→`muted`, `panel`→`card`, `line`→`border`, `cy`→`info` (salvo `ring-cy`→`ring-ring`), `ok`→`success`, `warn`→`warning`, `bad`→`destructive`, `pri`→`primary`, `bg-brand text-white`→`bg-primary text-primary-foreground`, `bg-logo`→`bg-primary`, `rgb(var(--pri))`→`rgb(var(--primary))`, `--line`→`--border`, `--muted`→`--muted-foreground`, `--panel`→`--card`, `--bg`→`--card`, `--text`→`--foreground`.
- [ ] **Step 5:** Verificar: `grep -rnE "\b(bg|text|border|ring)-(bg|panel2?|line|text|pri2?|cy|ok|warn|bad|brand|logo)\b" src` y `grep -rnE "text-muted(\b|/)" src | grep -v muted-foreground` vacíos.
- [ ] **Step 6:** `.claude/scripts/check.sh web ci` → verde.

### Task 2: Primitivos y componentes compartidos

**Files:** `src/ui/components/ui/{button,input,textarea,label,badge,card,dialog,switch,table}.tsx`, `src/ui/components/{segmented,avatar,page-header,form-alert,subscription-badge}.tsx`; los 6 archivos con `<select>` nativo.

**Interfaces:**
- Produces: `Button` variantes `primary | outline | secondary | ghost | danger`, tamaños `md (h-10) | sm (h-8) | icon (h-10 w-10)`; `FIELD_CLASS: string` exportado desde `components/ui/input.tsx` y usado por `Input`, `Textarea` y todo `<select>`.

- [ ] **Step 1: Test que falla** en `form-components.test.tsx`: `it('Button secondary renders', …)` → `render(<Button variant="secondary">Guardar</Button>)`; `expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled()` (falla por tipo hasta agregar la variante: `tsc`).
- [ ] **Step 2:** Implementar formas según la tabla de componentes del spec (radio `md` en controles, `xl` + `shadow-card` en `Card`, `Segmented` con contenedor `bg-muted p-1 rounded-md` y activo `bg-card shadow-card text-foreground font-medium`, badges `rounded-full bg-<estado>/10 text-<estado>`, overlay `bg-foreground/40`).
- [ ] **Step 3:** Reemplazar las clases repetidas de `<select>` por `FIELD_CLASS`.
- [ ] **Step 4:** `check.sh web ci` → verde.

### Task 3: Layout y sidebar

**Files:** `src/ui/layout/{sidebar,app-layout,company-switcher}.tsx`, `src/ui/layout/sidebar.test.tsx`, `src/ui/pages/auth/auth-shell.tsx`

**Interfaces:**
- Consumes: tokens `sidebar*` (Task 1), `Button` (Task 2).

- [ ] **Step 1: Tests que fallan** en `sidebar.test.tsx`:
  - admin en empresa: `expect(screen.getByText('Principal')).toBeVisible(); expect(screen.getByText('Plataforma')).toBeVisible();`
  - agente: `expect(screen.getByText('Principal')).toBeVisible(); expect(screen.queryByText('Plataforma')).toBeNull();`
  - admin sin empresa: `expect(screen.queryByText('Principal')).toBeNull();`
- [ ] **Step 2:** Sidebar 260px `bg-sidebar text-sidebar-foreground`, títulos de sección (`text-xs font-medium uppercase`, texto "Principal"/"Plataforma" con CSS `uppercase`), sin `<hr>`; activo `bg-sidebar-accent text-sidebar-accent-foreground rounded-md`; hover `bg-sidebar-border`; `focus-visible:ring-white` en ítems y botones del sidebar; logo `bg-white` con ícono `Bot` negro. `CompanySwitcher` en variante oscura. `AppLayout` con `md:pl-[260px]`, contenido `p-4 md:p-8`, barra móvil `bg-card`. `auth-shell` tarjeta blanca centrada.
- [ ] **Step 3:** `check.sh web ci` → verde.
- [ ] **Step 4:** Levantar `pnpm dev:web` (y API) y mostrar al desarrollador el estado intermedio.

### Task 4: Pantallas

**Files:** `src/ui/pages/**` (dashboard, conversations, channels, bot, companies, users, plans, status-pages).

- [ ] **Step 1:** Dashboard según `Home - V1` (`KpiCard` cifra `text-[32px] font-semibold`, variación con flecha `success`/`destructive`); conversaciones: burbuja bot `bg-bot text-foreground`, humana `bg-primary text-primary-foreground`, cliente `bg-card border`; resto: revisar contraste y espaciado con los primitivos nuevos.
- [ ] **Step 2:** `check.sh web ci` → verde.

### Task 5: Gráficos

**Files:** `src/ui/styles.css` (`--chart-1..3`), `src/ui/lib/chart-colors.ts`, `src/ui/pages/dashboard/{messages-chart,outcomes-chart}.tsx`

- [ ] **Step 1:** Validar con el validador de la skill `dataviz` sobre `#FFFFFF`: candidatos `#1A1B25`, `#66A1FF` y un tercero; guardar los que pasen en `--chart-1..3`.
- [ ] **Step 2:** Borrar `SERIES_END`, `--chart-*-end` y los `<linearGradient>`; barras sólidas `radius [6,6,0,0]`; tooltip `bg-primary` texto blanco.
- [ ] **Step 3:** `check.sh web ci` → verde.

### Task 6: Limpieza y conocimiento

**Files:** `.claude/knowledge/arquitectura-web.md` (Estilo, Gráficos), `apps/web/README.md` si menciona colores.

- [ ] **Step 1:** Greps de Task 1 Step 5 + `grep -rnE "#[0-9a-fA-F]{6}" src --include=*.tsx` vacíos (salvo `instagram` en config).
- [ ] **Step 2:** Reescribir las reglas Estilo y Gráficos (referencia = spec + kit; tokens shadcn; paleta nueva; foco blanco en sidebar).
- [ ] **Step 3:** `check.sh web ci` → verde; verificación visual contra el backend local con admin, dueño y agente.
