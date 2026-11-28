# Arquitectura y convenciones — `apps/web`

> Rutas relativas a `apps/web/` (`src/...`, `README.md` = `apps/web/README.md`).

Reglas que la IA respeta en esta app. Amplían a su `README.md`, sin contradecirlo. El contrato de
la API es la sección "Admin portal API" de `apps/api/README.md`.

## Capas y regla de dependencias

```
src/
  domain/          tipos, roles, permisos y reglas puras (TS puro: sin React ni librerías)
  application/     puertos (ports/*.port.ts), Services, ApiError
  infrastructure/  cliente HTTP, *.api.ts, esquemas Zod (http/dto), create-services.ts
  ui/              router, layout, páginas, componentes, queries de React Query
  test/            setup de Vitest, servidor MSW, render con providers
```

- Las dependencias apuntan hacia adentro: `ui → application → domain`; `infrastructure`
  implementa los puertos de `application`. Lo hace cumplir ESLint (`no-restricted-imports` por
  carpeta en `eslint.config.mjs`). Entre capas se importa con el alias `@/`.
- `ui` nunca importa `infrastructure`: llega a la API por `useServices()`. La única excepción es
  `ui/main.tsx`, el composition root, que llama a `createServices()`.

## Patrones recurrentes

- **Recurso nuevo de la API**: tipo en `domain/`, puerto en `application/ports/<recurso>.port.ts`
  y entrada en `Services`; en `infrastructure/http/` el esquema Zod (`dto/<recurso>.schema.ts`) y
  `<recurso>.api.ts`, registrado en `create-services.ts`.
- **Validación de respuestas**: toda respuesta se valida con Zod en `infrastructure`. Fuera de
  ahí solo hay tipos de dominio: fechas como `Date`, dinero como string decimal (`"49.90"`).
  Lo que la API puede ampliar sin aviso no rompe la pantalla: un valor de enum nuevo cae a un
  default con `.catch(...)` (color → `gray`) y una lista de tipos variables (timeline del chat)
  descarta los elementos que este build no conoce en vez de fallar entera.
- **Permisos**: una sola función, `can(user, action)` en `domain/permissions.ts`, espejo de
  `portal-permissions.ts` del backend. La UI oculta lo que el rol no puede hacer; la seguridad
  real está en el backend.
- **Multiempresa**: toda clave de query de datos de una empresa incluye el `tenantId`. Al cambiar
  de empresa o de usuario no se muestra un dato del anterior (al iniciar o perder la sesión se
  limpia la caché).
- **Secretos**: solo llegan enmascarados; un secreto vacío no se envía (el backend conserva el
  guardado). Nunca van a caché, URL, logs ni `localStorage`. La contraseña temporal se muestra una
  vez y se descarta.
- **Errores**: `ApiError` (`status`, `code`, `params`, `fieldErrors` con `{ code, params }`). 400 se
  pinta en el campo, 409 arriba del formulario sin cerrarlo, 401 limpia la caché y lleva a
  `/login?expired=1`. El texto sale siempre del `code` de la API vía `apiErrorMessage` /
  `applyApiError` (`ui/lib/form-errors.ts`) con `apiErrors.codes|field|status` de los locales;
  **nunca** se muestra `error.message` (inglés, solo depuración). Código desconocido → texto de la
  pantalla (`apiErrorMessage`) o genérico por status (`applyApiError`). Un código nuevo de la API
  se agrega a `apiErrors` en el mismo trabajo.
- **Reglas de negocio** (estado de suscripción, períodos, montos): funciones puras en `domain/`
  con su test; los componentes no las reimplementan.
- **Idiomas (i18n)**: ningún texto visible va fijo en un componente. Todo sale de
  `ui/i18n/locales/es.ts` (la fuente, agrupada por pantalla, `common` para lo compartido) con
  `const { t } = useTranslation()`; `en.ts` está tipado como `Messages`, así que una clave que
  falta o sobra rompe el build, y las claves de `t()` se verifican al compilar
  (`ui/i18n/i18next.d.ts`). Plurales con sufijos `_one`/`_other` y `{ count }`. El dominio no
  produce textos: devuelve datos o claves (`replyWindow`, `describeMessage`,
  `subscriptionBanner.kind`) y la UI los traduce; las etiquetas por enum van como claves
  (`conversations.status.OPEN`). Los esquemas Zod de formularios con mensajes se arman con
  `t` (`function xSchema(t: TFunction)` + `useMemo`); fuera de React (helpers de `ui/lib`) se usa
  `i18n.t`. Números, fechas y montos con `formatNumber`/`formatDateTime`/`formatUtcDay`/`formatMoney`
  (`ui/lib/format.ts`), que siguen el idioma en pantalla (`es-CO` / `en-US`); el dominio devuelve
  `Date` y montos como string, nunca texto formateado. El idioma del usuario se guarda en su cuenta (`PATCH /portal/auth/me`);
  sin elección, el del navegador. Los tests corren en español (`test/setup.ts`).
- **Copy**: español latinoamericano neutro, con tú (nunca voseo: "Prueba", "Elige", "puedes").
  Marca "Bot Portal".
- **Estilo**: la referencia visual es `docs/superpowers/specs/2026-11-21-rediseno-portal-fintech-design.md`
  (Fintech Dashboard UI Kit, acento negro/gris, Inter Tight). Tema claro único con sidebar oscuro;
  sin degradados (salvo la marca de Instagram). Colores solo por los tokens shadcn de
  `ui/styles.css` (`background`, `foreground`, `card`, `muted`/`muted-foreground`, `border`,
  `input`, `ring`, `primary`, `secondary`, `accent`, `info`, `success`, `warning`, `destructive`,
  `sidebar-*`, `bot`, marcas de canal), nunca hex sueltos. Ojo: `muted` es una superficie; el
  texto secundario es `text-muted-foreground`. Dentro del sidebar el foco usa
  `focus-visible:ring-white` (el `ring` oscuro no se ve sobre `sidebar`). Reutilizá `Segmented`
  (filtros tipo toggle), `Avatar` (iniciales), los primitivos de `components/ui/` y
  `SelectMenu` (`components/ui/select-menu.tsx`) en lugar de todo `<select>` nativo.
- **Grillas con contenido largo** (URLs, tokens): un ítem de grid tiene `min-width: auto` y se sale
  de su columna; usá `min-w-0` en el ítem y `grid-cols-[minmax(0,1fr)]` en las grillas internas.
- **Cambios en `tailwind.config.ts`** (colores o degradados nuevos): el servidor de Vite que ya
  está corriendo no los toma; hay que reiniciar `pnpm dev:web`.
- **Gráficos**: series con `--chart-1..3` (azul `#3381ff`, ámbar `#d97706`, verde azulado
  `#0e9f9f`), validadas con el validador de paleta de la skill `dataviz` sobre `--card` (blanco),
  todos los pares: banda de luminosidad, croma, separación para daltonismo y visión normal,
  contraste 3:1. Los grises del kit no sirven como series (el validador los rechaza). Orden fijo;
  los colores de estado (`success`, `warning`, `destructive`) no se usan para series. Barras
  sólidas; tooltip oscuro (`primary`) con texto blanco. Cada gráfico tiene leyenda o una lista con
  los valores al lado: nada se comunica solo con color.
- **Fechas**: suscripciones y pagos son días de calendario guardados a medianoche UTC; se
  muestran y calculan en UTC (`domain/dates.ts`). Momentos (mensajes, último ingreso) se
  muestran en la zona del navegador.
- **Pantallas sin scroll de página (escritorio)**: desde `lg`, cada pantalla entra en la ventana; lo
  largo (un prompt, una charla, una lista) scrollea dentro de su tarjeta (`min-h-0` + `flex-1` +
  `overflow-y-auto`). El alto lo da el layout (`app-layout.tsx`: columna `lg:h-dvh` con el aviso de
  suscripción y un `<main>` `flex-1` que scrollea si una pantalla no entra): la página usa
  `flex flex-col lg:h-full`, nunca `calc(100dvh - …)`. Un mínimo de alto (`lg:min-h-[…]`) evita
  aplastar un gráfico en pantallas bajas; verificarlo a 1366×768 (≈ 695 px útiles). Nada importante queda "abajo" sin que se vea que existe: si no entra, se
  separa en pestañas (`ui/components/ui/tabs.tsx`, Radix) con la pestaña activa en la URL
  (`?tab=`, validada en `validateSearch`), como Configuración del bot. Las pestañas desmontan su
  contenido: el estado que debe sobrevivir (un borrador) vive en la página. En celular se apila y
  scrollea normal.
- **Ancho**: el `<main>` centra las pantallas en `max-w-7xl`. Una pantalla de trabajo de varias
  columnas (la bandeja de Conversaciones) usa todo el ancho declarando `staticData: { fullWidth: true }`
  en su ruta (tipado en `router.tsx`); el layout lo lee con `useRouterState`.
- **Foco al alternar**: un botón que se reemplaza al hacer clic (abrir/plegar un panel) pasa el foco
  al botón que lo reemplaza, solo cuando lo hizo el usuario (nunca al montar).

## Estilo de código

- TypeScript strict, sin `any`, sin `// @ts-ignore`, `// @ts-expect-error`, `eslint-disable` ni
  `as unknown as` para hacer pasar una etapa.
- Componentes chicos y enfocados; un archivo, una responsabilidad.
- Prettier: comillas simples, coma final, 120 columnas.

## Tests

- Vitest + Testing Library. Los tests de UI ejercitan la pantalla como la usa una persona
  (roles y textos visibles) contra MSW; un request no declarado hace fallar el test.
- Los tests de pantalla renderizan la app entera con `renderApp(path)` (`src/test/render.tsx`):
  router, guards, cliente HTTP real y esquemas Zod. Las respuestas de la API se declaran con
  los helpers de `src/test/api-mocks.ts` (`signedInAs`, `tenantsAre`) y `subscription-mocks.ts`.
  `signedInAs` de un Dueño o Agente ya responde su empresa (el layout la pide para el banner), y
  cualquier `signedInAs` responde contadores de la bandeja en cero (el layout los consulta para el
  aviso de derivaciones); `conversationCountsAre(...)` los cambia.
- Datos "en vivo" (conversaciones): refresco periódico con las constantes de
  `ui/pages/conversations/live.ts` (chat 5 s, lista 10 s, contadores 15 s también en segundo
  plano); todo pasa por TanStack Query para poder cambiarlo por eventos del servidor sin tocar la UI.
- Fechas que dependen de "hoy": `vi.useFakeTimers({ now, toFake: ['Date'] })`.
- jsdom no tiene `ResizeObserver` (Recharts lo necesita): el setup lo reemplaza por uno vacío.
- El dominio se prueba con funciones puras, sin mocks.
- Test primero: se lo ve fallar antes de implementar.

## Definition of Done

`.claude/scripts/check.sh web ci` en verde (tsc, ESLint + Prettier, Vitest) y, para cambios de
pantalla, verificación contra el backend local.
