# Rediseño del portal con el Fintech Dashboard UI Kit

Fecha: 2026-11-21 · App: `apps/web` · Estado: borrador para aprobación

## Intención

Reemplazar el aspecto completo del portal ("Bot Portal") por el del **Fintech Dashboard UI Kit**
(Figma Community), usando **negro y gris** como acento en lugar del violeta. El cambio abarca
tokens (color, tipografía, radios, sombras), estructura (layout y sidebar) y todos los
componentes. El comportamiento, las rutas, el copy y el contrato con la API no cambian.

## Referencia visual

Los zips originales están en `~/Documents/projects/designs/motel_hub/v2/` (fuera del repo):

| Zip | Contenido que se usa |
|---|---|
| `Fintech Dashboard UI Kit (Community).zip` | `Colors.png`, `Typography.png` (tokens) |
| `... (1).zip` | `Button.png`, `Badges.png`, `Navigation.png` (segmented control, sidebar), `Toast.png`, `Tooltips.png`, `Avatar.png` |
| `... (2).zip` | Hojas de íconos (solo como guía de estilo: se siguen usando `lucide-react`) |
| `... (3).zip` | Pantallas; **`13 . Home - V1.png`** es la referencia de layout y dashboard; `1. Sign Up`, `8. 2FA`, `9. Check Email` lo son de las pantallas de auth |

Cuando el kit y este documento difieran, manda este documento (por ejemplo, el acento).

## Objetivos

- Tema **claro único**: fondo gris muy claro, tarjetas blancas con borde fino, texto casi negro.
- **Sidebar oscuro** (como `Home - V1`): secciones con título en mayúsculas ("PRINCIPAL",
  "PLATAFORMA"), ítem activo como "pastilla" blanca con texto oscuro, usuario abajo.
- **Acento negro/gris**: botón primario `#1A1B25` con texto blanco; sin degradados.
- **Tipografía Inter Tight** (Regular 400, Medium 500, Semibold 600) con la escala del kit.
- **Nombres de tokens estándar de shadcn** (`background`, `foreground`, `card`, `primary`…),
  en reemplazo de los nombres del boceto anterior (`bg`, `panel`, `pri`…).
- Primitivos y componentes compartidos con las formas del kit.

## No objetivos

- Modo oscuro o selector de tema.
- Cambios de comportamiento, rutas, permisos, copy o contrato con la API.
- Pantallas o secciones nuevas que muestre el kit y el portal no tiene (tarjetas bancarias,
  "Need Support?", tipo de cambio, Send Money).
- Reemplazar `lucide-react` por los íconos del kit.
- Agregar toasts o tooltips: el portal hoy no los usa (los íconos sueltos llevan `title`), así
  que `Toast.png` y `Tooltips.png` solo sirven como referencia si en el futuro se agregan.
- Instalar shadcn CLI o regenerar los primitivos desde shadcn: se reescriben a mano los
  existentes.

## Anti-objetivos (sería un fracaso aunque funcione)

- Que quede violeta, cian o un degradado en algún lado (salvo las marcas de canal).
- Hex sueltos en componentes: los colores salen solo de los tokens.
- Bajar el contraste de texto por debajo de AA (4.5:1 texto normal, 3:1 texto grande e íconos).
- Que una pantalla quede a medio migrar mezclando nombres viejos y nuevos de tokens al terminar.

## Restricciones

- Reglas de `.claude/knowledge/arquitectura-web.md`: capas, tests con Testing Library + MSW,
  TypeScript strict, Definition of Done = `.claude/scripts/check.sh web ci` en verde +
  verificación contra el backend local.
- Los tests ejercitan roles y textos, no clases: no deberían cambiar, salvo los que afirmen
  clases o estilos concretos.
- Cambios en `tailwind.config.ts` requieren reiniciar `pnpm dev:web`.
- Instalar una dependencia la confirma el desarrollador (hook `guard_bash`).

## Enfoque

Consideradas:

1. Mantener los nombres actuales de tokens y cambiar solo los valores. Menos diff, pero nombres
   del boceto anterior que ya no describen nada (`panel2`, `pri`, `cy`).
2. **Elegida por el desarrollador: pasar a los nombres estándar de shadcn** y rediseñar a la
   vez. Más diff (renombrar clases en ~40 archivos), a cambio de un vocabulario conocido y
   consistente con los primitivos estilo shadcn que ya tiene el proyecto.
3. Set de componentes nuevo en paralelo y cambio de una. Descartada: dos sistemas conviviendo e
   integración tardía.

## Diseño

### Tokens (`src/ui/styles.css`, canales RGB como hoy)

| Token nuevo | Valor (kit) | Reemplaza a | Uso |
|---|---|---|---|
| `background` | `#F8F9FB` (Greyscale 0) | `bg` | fondo de la app |
| `foreground` | `#0D0D12` (Greyscale 900) | `text` | texto principal |
| `card` / `card-foreground` | `#FFFFFF` / `#0D0D12` | `panel` | tarjetas, diálogos, popovers |
| `muted` | `#F6F8FA` (Greyscale 25) | `panel2` | superficie hundida: segmented, filas hover, input deshabilitado |
| `muted-foreground` | `#666D80` (Greyscale 500) | `muted` (texto) | texto secundario |
| `border` | `#ECEFF3` (Greyscale 50) | `line` | bordes de tarjeta, tabla, divisores |
| `input` | `#DFE1E6` (Greyscale 100) | — | borde de inputs y botón outline |
| `ring` | `#1A1B25` | `cy` (foco) | anillo de foco |
| `primary` / `primary-foreground` | `#1A1B25` / `#FFFFFF` | `pri`, `pri2`, `bg-brand` | botón primario, segmento activo en oscuro, avatar |
| `secondary` / `secondary-foreground` | `#F6F8FA` / `#1A1B25` | — | botón secundario |
| `accent` / `accent-foreground` | `#ECEFF3` / `#0D0D12` | hover de `panel2` | hover de ítems y filas |
| `info` | `#0062FF` (Secondary 300) | `cy` (énfasis) | links, avisos informativos |
| `success` | `#287F6E` (Success 200) | `ok` | texto/ícono de éxito |
| `warning` | `#956321` (Warning 200) | `warn` | texto/ícono de advertencia |
| `destructive` / `destructive-foreground` | `#DF1C41` / `#FFFFFF` | `bad` | errores, botón peligro |
| `sidebar` | `#0D0D12` | — | fondo del sidebar |
| `sidebar-foreground` | `#A4ABB8` (Greyscale 300) | — | ítems inactivos |
| `sidebar-accent` / `sidebar-accent-foreground` | `#FFFFFF` / `#0D0D12` | — | ítem activo (pastilla) |
| `sidebar-border` | `#272835` (Greyscale 700) | — | divisores del sidebar |
| `bot` | `#ECEFF3` (con `foreground`) | `bot` | burbuja de mensaje del bot |
| `whatsapp`, `messenger`, `instagram` | sin cambios | — | marcas de canal (solo íconos) |

Los fondos suaves de los badges de estado usan los tonos 0 del kit con alfa sobre el color del
token (`bg-success/10`, `bg-warning/10`, `bg-destructive/10`, `bg-info/10`). Los valores de
`success`, `warning` e `info` se verifican con AA sobre blanco y sobre su fondo suave; si alguno
no llega, se baja al tono 300 del kit.

Se eliminan: `bg`, `panel`, `panel2`, `line`, `text`, `pri`, `pri2`, `cy`, `ok`, `warn`, `bad`
y los degradados `bg-brand` y `bg-logo` de `tailwind.config.ts`. Se mantiene `bg-instagram`.
Se agregan a Tailwind los nombres nuevos con `token()` y los radios `sm: 6px`, `md: 8px`,
`lg: 12px`, `xl: 16px` (tarjetas). Sombra de tarjeta: `0 1px 2px rgb(13 13 18 / 0.04)`.

**Trampa del renombrado:** hoy `muted` es el *texto* secundario; en shadcn `muted` es una
*superficie* y el texto es `muted-foreground`. Todo `text-muted` pasa a
`text-muted-foreground`; un `text-muted` que quede sería texto casi invisible.

### Tipografía

Inter Tight 400/500/600, autoalojada con `@fontsource/inter-tight` (decisión del agente: sin
pedidos a Google en runtime). Escala:

| Uso | Tamaño / peso |
|---|---|
| Título de página (`PageHeader`) | 24px / 600 (Heading 4) |
| Título de tarjeta | 16px / 600 (Body Medium) |
| Cifra de KPI | 32px / 600 (Heading 3) |
| Texto base | 14px / 400–500 (Body Small) |
| Etiquetas, tablas secundarias, ejes | 12px / 500 (Body XSmall) |
| Título de sección del sidebar | 12px / 500, mayúsculas, `sidebar-foreground` |

### Layout y sidebar (`ui/layout/`)

- Sidebar de 260px, fondo `sidebar`. Arriba el logo (marca sólida blanca sobre negro, sin
  degradado) y "Bot Portal" con subtítulo pequeño en `sidebar-foreground`.
- Debajo, para el admin, el `CompanySwitcher` adaptado a fondo oscuro.
- Secciones con título: **PRINCIPAL** (ítems de empresa) y **PLATAFORMA** (ítems de admin), en
  lugar del `<hr>` actual. Una sección sin ítems visibles no muestra el título.
- Ítem: ícono 16px + texto 14px/500, `sidebar-foreground`; hover con `sidebar-border` de
  fondo; activo = pastilla `sidebar-accent` (blanca) con texto oscuro, radio `md`.
- Abajo: avatar, nombre, rol y botón "Cerrar sesión" (ícono en un círculo con borde, como la
  flecha del kit).
- Contenido: fondo `background`, padding 32px en escritorio y 16px en móvil. La barra superior
  móvil pasa a fondo `card` con borde inferior.

### Componentes

| Componente | Forma del kit |
|---|---|
| `Button` | Variantes `primary` (negro), `outline` (blanco, borde `input`), `secondary` (gris `muted`), `ghost` (sin fondo, hover `accent`), `danger` (`destructive`). Radio `md`, alto 40px (`md`), 32px (`sm`), ícono cuadrado. Deshabilitado = opacidad 50%. |
| `Segmented` | Contenedor `muted` con radio `md` y 4px de padding; segmento activo blanco con sombra suave y texto `foreground` 500; inactivos `muted-foreground` (como "12 M / 1 M / 7 D / 24 H" de `Home - V1`). Misma API y mismos roles (`aria-pressed`). |
| `Card` | Fondo `card`, borde `border`, radio `xl`, sombra de tarjeta, padding 20–24px. Título con ícono a la izquierda (como "My Balance"). |
| `Badge` | Pastilla de radio completo, 12px/500, fondo suave + texto del color del estado (`success`, `warning`, `destructive`, `info`, neutro). |
| `Input`, `Textarea` y los `<select>` nativos | Fondo blanco, borde `input`, radio `md`, alto 40px, foco con `ring`; placeholder `muted-foreground`. Los `<select>` nativos (`company-switcher`, `ai-engine-form`, `subscription-section`, `conversation-filters`, `user-form-dialog`, `users-page`) comparten una clase base exportada junto a `Input` para no repetirla. |
| `Table` | Encabezado 12px/500 `muted-foreground` sobre `muted`; filas separadas por `border`; hover `accent`. |
| `Dialog` | `card` con radio `xl`, overlay `foreground/40`. |
| `Switch` | Activo `primary`, inactivo `input`. |
| `Avatar` | Círculo `primary` con iniciales blancas. |
| `PageHeader` | Título 24px/600 y subtítulo `muted-foreground` debajo, acciones a la derecha (como "Your Financial Dashboard"). |
| `FormAlert`, `SubscriptionBanner`, `AiEngineWarning` | Caja con fondo suave del estado, borde del estado al 20%, ícono a la izquierda. |
| `KpiCard` | `Card` con etiqueta, cifra 32px/600 y variación con flecha en `success`/`destructive`. |

### Pantallas

Todas pasan por el renombrado de tokens y heredan los primitivos. Ajustes propios:

- **Auth** (`auth-shell.tsx`): tarjeta blanca centrada sobre `background`, logo arriba, como
  `1. Sign Up` / `9. Check Email`.
- **Dashboard**: grilla de tarjetas como `Home - V1` (KPIs arriba, gráfico de mensajes ancho,
  resultados al lado, tabla de canales abajo). Filtro de período con `Segmented`.
- **Conversaciones**: lista en `card`, conversación seleccionada con `accent`; burbuja del bot
  `bot`, burbuja humana `primary` con texto blanco, burbuja del cliente `card` con borde.
- **Canales, Bot, Empresas, Usuarios, Planes**: tarjetas, tablas y formularios con los
  primitivos nuevos; sin cambios de estructura.

### Gráficos

Paleta nueva validada sobre `card` (blanco) con el validador de la skill `dataviz` (banda de
luminosidad, separación para daltonismo y visión normal, contraste): punto de partida
**`#1A1B25` (gris oscuro)**, **`#66A1FF` (azul)** y un tercero a elegir en la validación,
como las barras de `Home - V1`. Sin degradados en barras (colores sólidos, como el kit). Se
mantienen el orden fijo, la prohibición de usar colores de estado en series y la leyenda o
lista de valores en cada gráfico. Grilla `border`, ejes `muted-foreground`, tooltip con el
estilo del tooltip del kit.

## Orden de trabajo sugerido

Cada etapa termina con `check.sh web ci` en verde.

1. Tokens nuevos, fuente y Tailwind. Durante la migración los nombres viejos se mantienen como
   alias de los nuevos para que nada se rompa.
2. Primitivos de `components/ui/` y componentes compartidos.
3. Layout y sidebar.
4. Pantallas, de a una, renombrando clases.
5. Gráficos (paleta validada).
6. Borrar los alias viejos (al terminar no queda ningún nombre viejo: verificar con `grep`).
7. Actualizar la regla **Estilo** y **Gráficos** de `arquitectura-web.md` (referencia visual =
   este documento + el kit; tokens nuevos) y la descripción de pantallas de
   `apps/web/README.md` si menciona colores.
8. Verificación visual contra el backend local, pantalla por pantalla, con los tres roles.

## Queda a criterio del implementador

- Medidas finas (paddings, gaps) dentro de lo que muestran las imágenes del kit.
- Si un componente necesita una variante nueva no listada, siguiendo el estilo del kit.
- El tercer color de serie, según el validador.
- Detalles del logo, siempre monocromo.

## Decisiones tomadas por el agente (revisables)

- Fuente autoalojada con `@fontsource/inter-tight` en lugar de Google Fonts.
- Títulos de sección del sidebar: "PRINCIPAL" y "PLATAFORMA".
- No se suman al portal las piezas del kit sin equivalente (tarjeta "Need Support?", búsqueda y
  notificaciones del encabezado).
- `info` (azul `#0062FF`) como único color no gris para énfasis informativo.
