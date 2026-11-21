# Motor de IA por empresa — diseño

Fecha: 2026-11-18 · Estado: borrador para aprobación

Abarca las dos apps del monorepo: `apps/api` (modelo, motores, endpoints) y `apps/web` (sección
en Configuración del bot). Opción **A** acordada con el usuario: la empresa trae su modelo
(proveedor + modelo + credenciales); el bot sigue manejando prompt, historial, tools y
derivación.

Las decisiones marcadas **(decisión de Claude)** las tomó el diseñador, no el usuario; se pueden
revisar al aprobar.

---

## 1. Intención

Hoy todas las empresas usan el mismo motor de IA, configurado en el `.env` del backend
(`AI_ENGINE_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL`). Algunas empresas
quieren usar su propio proveedor (Claude, Gemini, un Ollama propio, etc.) con su propia cuenta:
por costo, por preferencia de modelo o por privacidad.

**Éxito:** el administrador elige, para una empresa, "Claude" (o Gemini, Ollama, …), pega la API
key, prueba la conexión desde el portal y, desde el siguiente mensaje, el bot de esa empresa
responde con ese modelo — con sus tools (registrar lead, derivar a humano) funcionando igual que
hoy. Las empresas sin configuración siguen usando el motor de la plataforma.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos (v1)**

- Configuración de motor de IA **por empresa**: proveedor, modelo, URL base (cuando aplica) y API
  key.
- Proveedores: **Plataforma** (el del `.env`, por defecto), **OpenAI**, **Claude (Anthropic)**,
  **Gemini**, **Groq**, **OpenRouter**, **Ollama** y **Otro compatible con OpenAI**.
- API key cifrada en reposo, de solo escritura, mostrada enmascarada (mismo patrón que las
  credenciales de canal).
- "Probar conexión" desde el portal, que además verifica si el modelo maneja tools.
- Último error del motor visible en el portal (key inválida, modelo inexistente, sin saldo).

**No-objetivos (v1)**

- Opción **B** (el cliente trae un agente entero por webhook): queda como proveedor futuro.
- Parámetros finos por empresa (temperatura, top-p, max tokens, effort): v1 usa valores fijos
  razonables por proveedor.
- Bedrock, Vertex AI, Azure OpenAI / Foundry: requieren credenciales de nube, no una API key.
- Medir consumo o costo por empresa.

**Anti-objetivos**

- **No** caer automáticamente al motor de la plataforma cuando falla el de la empresa
  **(decisión de Claude)**: mandaría las conversaciones de la empresa a un proveedor que no eligió
  y el costo lo pagaría la plataforma sin que nadie lo decida. Se avisa en el portal (§4.6).
- **No** usar la capa "compatible con OpenAI" de Anthropic para Claude: adaptador nativo con
  `@anthropic-ai/sdk` (mejor manejo de tools).
- **No** aceptar URLs base que apunten a la red interna del servidor (§4.4).

## 3. Roles y permisos

- **Administrador:** ve y edita el motor de IA de cualquier empresa, y prueba la conexión.
- **Dueño y Agente:** no lo ven en v1 **(decisión de Claude)**. Es coherente con el resto de la
  configuración del bot (prompt, tools), que hoy es solo del administrador; abrirlo al Dueño es un
  cambio de una línea en permisos si después se quiere.
- Nueva acción en ambos espejos de permisos (`portal-permissions.ts` y
  `apps/web/src/domain/permissions.ts`): se reutiliza `bot.manage`, que ya es solo del admin.

## 4. Backend (`apps/api`)

### 4.1 Modelo de datos (Prisma)

Tabla nueva, 1 a 1 con `Tenant`. Sin fila = la empresa usa el motor de la plataforma.

```prisma
enum AiProvider {
  OPENAI
  ANTHROPIC
  GEMINI
  GROQ
  OPENROUTER
  OLLAMA
  OPENAI_COMPATIBLE
}

model TenantAiConfig {
  id            String     @id @default(cuid())
  tenantId      String     @unique
  tenant        Tenant     @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  provider      AiProvider
  model         String
  /// Solo OLLAMA y OPENAI_COMPATIBLE; los demás usan la URL fija del proveedor.
  baseUrl       String?
  /// Cifrada (`enc:v1:...`). Null solo para OLLAMA sin autenticación.
  apiKey        String?
  /// Último error no recuperable (key inválida, modelo inexistente, sin saldo).
  lastErrorAt   DateTime?
  lastError     String?
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt

  @@map("tenant_ai_configs")
}
```

`Tenant` suma `aiConfig TenantAiConfig?`. La migración la corre el desarrollador:
`pnpm prisma migrate dev --name tenant_ai_config`.

### 4.2 Proveedores y familias

Dos familias de adaptador; el resto son presets de URL:

| Proveedor | Familia | URL base | API key | Modelo sugerido en el portal |
|---|---|---|---|---|
| OpenAI | compatible OpenAI | `https://api.openai.com/v1` | sí | `gpt-4o-mini` |
| Claude | Anthropic nativo | (la del SDK) | sí | `claude-opus-5-5` (también `claude-sonnet-5-5`, `claude-haiku-5-5`) |
| Gemini | compatible OpenAI | `https://generativelanguage.googleapis.com/v1beta/openai/` | sí | a elegir por el admin |
| Groq | compatible OpenAI | `https://api.groq.com/openai/v1` | sí | a elegir por el admin |
| OpenRouter | compatible OpenAI | `https://openrouter.ai/api/v1` | sí | a elegir por el admin |
| Ollama | compatible OpenAI | la de la empresa (`…/v1`) | opcional | a elegir por el admin |
| Otro | compatible OpenAI | la de la empresa | opcional | a elegir por el admin |

El modelo es **texto libre** con sugerencias: los catálogos cambian seguido y no queremos
redeployar por un modelo nuevo. Las URLs fijas viven en el backend (un mapa en
`infrastructure/ai`), no en la base: si un proveedor cambia su URL se corrige en un lugar.

### 4.3 Motores: del singleton al registro por empresa

Hoy `AiModule` expone **un** `AI_ENGINE_PORT` elegido al arrancar. Pasa a ser un registro, igual
que `ChannelAdapterRegistryService` para los canales:

- **Dominio:** `AiEngineConnection` (proveedor, modelo, URL base, key ya descifrada) como value
  object. `AIEnginePort.decide(input)` no cambia.
- **Aplicación:** `AiEngineResolver.resolve(tenantId): Promise<AIEnginePort>` — busca la
  configuración de la empresa (`TenantAiConfigRepositoryPort`); sin fila devuelve el motor de la
  plataforma (el comportamiento de hoy, incluido `mock`).
- **Infraestructura:**
  - `OpenAiCompatibleEngine` — el adaptador actual, refactorizado para recibir la conexión por
    constructor en lugar de leer `ConfigService`. El motor de la plataforma se construye con los
    valores del `.env`, así que no cambia nada para quien no configure su motor.
  - `AnthropicEngine` — nuevo, con `@anthropic-ai/sdk`: `system` = prompt de la empresa; tools
    del bot → `tools` con `input_schema`; bloques `tool_use` → `TOOL_CALL`; resultados →
    `tool_result`. Sin `temperature`/`top_p` (la API actual los rechaza) y `tool_choice: auto`.
    Una respuesta con `stop_reason: "refusal"` se trata como `NO_ACTION` con motivo, para que el
    flujo existente decida (hoy: no responder).
  - Fábrica `AiEngineFactory.create(connection)` y caché en memoria por
    `tenantId + updatedAt` para no crear un cliente por mensaje.
- **`ProcessInboundMessageUseCase`** pide el motor al resolver en lugar de inyectar el singleton.
  Las credenciales se cargan **en el worker**: la key nunca viaja en el job de BullMQ ni pasa por
  Redis.
- El fallback de tool calls escritas como texto (`text-tool-call.util`) se mantiene en la familia
  compatible con OpenAI: es lo que salva a los modelos chicos (Ollama).

### 4.4 Seguridad

- **Key:** cifrada con el `SecretCipher` existente (`CREDENTIALS_ENCRYPTION_KEY`); las respuestas
  solo traen `••••` + últimos 4; una key vacía o ausente al guardar conserva la guardada. Nunca va
  a logs (los mensajes de error del proveedor se sanitizan antes de guardarse en `lastError`).
- **URL base (SSRF):** solo para Ollama y Otro. Reglas **(decisión de Claude)**:
  - `https://` obligatorio;
  - se rechaza si el host resuelve a una IP privada, loopback, link-local o de metadata de nube
    (`10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `::1`, `fc00::/7`, etc.);
  - la verificación se repite **en cada request** (lookup de DNS propio en el agente HTTP), no
    solo al guardar, para cubrir DNS rebinding;
  - para desarrollo local, `AI_ALLOW_PRIVATE_BASE_URLS=true` en el `.env` permite
    `http://localhost`/hosts internos. En producción queda apagado.
  - No se reutiliza la regla de URLs de webhooks: esa **permite** hosts internos a propósito.
- Un Ollama del cliente tiene que estar expuesto con HTTPS público (túnel o reverse proxy). Se
  documenta en el README.

### 4.5 Endpoints del portal (solo admin)

| Método y ruta | Cuerpo / respuesta |
|---|---|
| `GET /portal/tenants/:tenantId/ai-engine` | → `{ provider: "PLATFORM" \| AiProvider, model, baseUrl, apiKeyMasked, lastError: { at, message } \| null }`. Con `PLATFORM`, `model` es el de la plataforma (solo lectura). |
| `PUT /portal/tenants/:tenantId/ai-engine` | `{ provider, model, baseUrl?, apiKey? }` → la misma vista. `provider: "PLATFORM"` borra la fila. Al guardar se limpia `lastError`. |
| `POST /portal/tenants/:tenantId/ai-engine/test` | Prueba la configuración **guardada** → `{ ok: true, supportsTools: boolean, latencyMs }` o `{ ok: false, reason }`. |

Validación (400 con errores por campo): `model` obligatorio salvo `PLATFORM`; `baseUrl`
obligatoria para Ollama/Otro y prohibida para el resto; `apiKey` obligatoria la primera vez para
todos menos Ollama/Otro.

**Prueba de conexión:** un request mínimo con una tool ficticia (`ping`) y la instrucción de
llamarla. `ok` = respondió; `supportsTools` = la llamó (nativa o por el fallback de texto). Si
`supportsTools` es `false`, el portal advierte que registrar leads y derivar a humano no van a
funcionar con ese modelo.

Se agregan a la sección "Admin portal API" del README del backend.

### 4.6 Errores en producción

- Se reutiliza la clasificación de `AIEngineError` (retryable vs no). En el adaptador de Claude, el
  mismo criterio: 401/403/404/400 → no recuperable; 408/429/5xx y errores de red → reintento.
- Un error **no recuperable** del motor de una empresa guarda `lastErrorAt` + `lastError`
  (sanitizado) en su `TenantAiConfig`. El portal lo muestra en la sección del motor y como aviso en
  el Dashboard del admin para esa empresa.
- El mensaje del cliente queda sin respuesta (igual que hoy cuando falla la IA de la plataforma);
  no hay fallback (§2).

## 5. Frontend (`apps/web`)

Sigue las capas y patrones de `arquitectura-web.md`:

- **domain/** `ai-engine.ts`: `AiProvider`, etiquetas, qué proveedor pide URL base y cuál key,
  modelos sugeridos, y `buildAiEngineSave(form)` (regla pura con test, como `buildChannelSave`).
- **application/** puerto `ai-engine.port.ts` + entrada en `Services`.
- **infrastructure/** `ai-engine.api.ts` + esquema Zod; registro en `create-services.ts`.
- **ui/** tarjeta **"Motor de IA"** en Configuración del bot, al lado de Derivación a humano
  (boceto: misma tarjeta y estilos que Canales):
  - selector de proveedor (Plataforma primero, con el modelo actual de la plataforma como texto
    de ayuda);
  - modelo (input con `datalist` de sugerencias del proveedor elegido);
  - URL base, solo para Ollama y Otro;
  - API key con `SecretField` (enmascarada, "Dejalo vacío para conservar la actual");
  - Guardar + Probar conexión; resultado como `FormAlert` (incluye la advertencia de tools);
  - último error del motor, si hay, como alerta roja arriba de la tarjeta.
- Tests de pantalla con MSW: guardar cada familia, URL obligatoria para Ollama, key enmascarada,
  volver a Plataforma, prueba con y sin soporte de tools, último error visible.

## 6. Restricciones

- TypeScript strict, capas y reglas de cada `arquitectura-*.md`; `check.sh all ci` en verde.
- La key nunca en logs, URLs, caché del front ni `localStorage`.
- Empresas sin configuración: comportamiento idéntico al actual (incluido `AI_ENGINE_PROVIDER=mock`
  para desarrollo).
- Dependencia nueva solo en `apps/api`: `@anthropic-ai/sdk` (la instala el desarrollador; el
  harness pide confirmación).

## 7. Orden sugerido

1. Prisma: enum + `TenantAiConfig` (migración la corre el desarrollador).
2. Dominio + puerto de repositorio + repositorio Prisma (cifrado de la key).
3. Refactor de `OpenAiAiEngineAdapter` a `OpenAiCompatibleEngine` con conexión por constructor;
   motor de plataforma desde el `.env`; `AiEngineResolver` + caché; `ProcessInboundMessage` usa
   el resolver. Tests existentes en verde antes de seguir.
4. Guard de SSRF (con tests de IPs y del flag de desarrollo).
5. `AnthropicEngine` con tests de mapeo (tools, `tool_use`/`tool_result`, refusal, errores).
6. Endpoints del portal + prueba de conexión + registro de `lastError`; README.
7. Frontend: dominio → puerto → API → tarjeta y tests.
8. Verificación contra el stack local: una empresa con Ollama local (con
   `AI_ALLOW_PRIVATE_BASE_URLS=true`) y otra con Claude, conversando por el script
   `send-whatsapp.cjs`.

## 8. Lo que queda al implementador

- Nombres exactos de clases y archivos dentro de las convenciones del proyecto.
- El `max_tokens` fijo por familia (suficiente para respuestas de WhatsApp y tool calls).
- Cómo sanitizar `lastError` (sin keys, sin URLs con credenciales, longitud acotada).
