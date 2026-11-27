# Lab 04 — Clean Architecture aplicada al cliente LLM

Resumen de cómo se conectan las piezas del lab y qué significa cada concepto de Clean Architecture, aplicado a este código.

---

## 1. Qué estamos construyendo

Un cliente LLM al que la app le pide un **modelo lógico** (`"rapido"`, `"potente"`). Conteste el proveedor que conteste, la respuesta siempre tiene la misma forma (`LLMResponse`).

```
[app.ts] ──▶ [llmClient] ──config──▶ [openai | anthropic adapter] ──▶ gateway
```

---

## 2. Qué problema resuelve Clean Architecture

En un proyecto sin estructura, la lógica importante (tus reglas) acaba mezclada con detalles: el SDK, la base de datos, el framework. Eso trae dos problemas:

- Cuando cambia un detalle (otro proveedor, otra BD), tienes que reescribir las reglas.
- Para probar una regla, necesitas el servicio real funcionando.

Clean Architecture (Robert C. Martin, "Uncle Bob", 2012) propone **separar lo importante de los detalles** y que **los detalles dependan de lo importante, nunca al revés**.

> Lo de dentro cambia poco (tus reglas duran años). Lo de fuera cambia mucho (el SDK saca versión cada mes). Si lo estable dependiera de lo inestable, cada cambio de fuera rompería tus reglas.

---

## 3. Los 4 círculos (vocabulario original de Uncle Bob)

```
        ┌─────────────────────────────────────────────┐
        │ 4. Frameworks & Drivers                     │
        │    SDK openai, config.json, .env, gateway   │
        │   ┌─────────────────────────────────────┐   │
        │   │ 3. Interface Adapters               │   │
        │   │    openAIAdapter, targetFor,        │   │
        │   │    error-translate, app.ts          │   │
        │   │   ┌─────────────────────────────┐   │   │
        │   │   │ 2. Use Cases                │   │   │
        │   │   │    llmClient                │   │   │
        │   │   │   ┌─────────────────────┐   │   │   │
        │   │   │   │ 1. Entities         │   │   │   │
        │   │   │   │  LLMRequest,        │   │   │   │
        │   │   │   │  LLMResponse,Target │   │   │   │
        │   │   │   └─────────────────────┘   │   │   │
        │   │   └─────────────────────────────┘   │   │
        │   └─────────────────────────────────────┘   │
        └─────────────────────────────────────────────┘
              los imports apuntan ──▶ hacia el centro
```

| Círculo                     | Pregunta que contesta                                  | En este lab                                                     |
| --------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- |
| **1. Entities**             | ¿Qué cosas existen en mi problema y qué forma tienen?  | `LLMRequest`, `LLMResponse`, `Target`, `LLMErrorTypes`          |
| **2. Use Cases**            | ¿Qué pasos sigo para cumplir la tarea?                 | `llmClient`: parse → targets → adapter → llamar → fallback      |
| **3. Interface Adapters**   | ¿Cómo traduzco lo de fuera a lo de dentro, y al revés? | `openAIAdapter`, `targetFor`, `error-translate`, `app.ts`       |
| **4. Frameworks & Drivers** | ¿Qué herramienta concreta uso?                         | SDK `openai`, `@anthropic-ai/sdk`, `config.json`, `process.env` |

---

## 4. Por qué mis carpetas tienen otros nombres

Son **dos vocabularios para la misma idea**:

- **Entities / Use Cases / Interface Adapters / Frameworks & Drivers**: nombres de Uncle Bob. Son **conceptos**.
- **domain / application / infrastructure / presentation**: convención de carpetas de la arquitectura en capas de DDD (Eric Evans, 2003). Es la más habitual en la práctica.

```
Uncle Bob (concepto)          Mis carpetas
──────────────────────        ─────────────────────────────────
1. Entities           ──────▶ domain/
2. Use Cases          ──────▶ application/
3. Interface Adapters ─┬────▶ infrastructure/  (SALIDA: hacia OpenAI, config, env)
                       └────▶ presentation/    (ENTRADA: desde el usuario)
4. Frameworks & Drivers ────▶ (no es carpeta: node_modules, config.json, .env)
```

Diferencias:

1. Uncle Bob separa **adaptador** (3) de **herramienta** (4). Las carpetas suelen juntarlos en `infrastructure/`, porque cambian a la vez.
2. Las carpetas separan **entrada** (`presentation/`) de **salida** (`infrastructure/`). Uncle Bob las pone en el mismo círculo: ambas traducen, pero en direcciones opuestas.

> Los nombres dan igual (`core/`, `ports/`, `adapters/`… también valen). **Lo único que define Clean Architecture es la regla de dependencias.**

---

## 5. Qué sabe cada capa (y qué NO)

| Capa               | Fichero                                                                 | Sabe                                                             | NO sabe                                             |
| ------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| **domain**         | `domain/llm-contract.types.ts`                                          | Forma de los datos + qué necesita el producto de fuera (puertos) | Que existe OpenAI, `config.json` o `.env`           |
| **application**    | `application/llm-client.ts`                                             | Los **pasos**: parse → target → adapter → llamar → fallback      | De dónde salen los targets ni qué SDK hay detrás    |
| **infrastructure** | `infrastructure/llm-client.deps.ts`, `adapters/`, `helpers/`, `config/` | Cómo leer el JSON, qué env usar, cómo habla cada SDK             | Cuándo hacer fallback (es una regla de application) |
| **presentation**   | `presentation/app.ts`                                                   | Qué escribe el usuario, el `SYSTEM_PROMPT`, cómo se enchufa todo | Cómo se habla con el proveedor                      |

---

## 6. Conceptos clave

### Regla de dependencias (Dependency Rule)

Un círculo solo puede **mencionar** (`import`, usar un tipo, llamar por nombre) cosas de círculos **más internos**. El centro no sabe que el exterior existe.

```
presentation ──▶ infrastructure     ✅ mismo círculo exterior
presentation ──▶ application        ✅ hacia dentro
infrastructure ──▶ domain           ✅ hacia dentro
application  ──▶ domain             ✅ hacia dentro
application  ──▶ infrastructure     ❌ hacia fuera  (por eso existen las deps)
domain       ──▶ cualquier cosa mía ❌ (solo importa librerías puras: zod)
```

### Puerto (port)

Interfaz **declarada dentro** que dice _"necesito algo que haga X"_, sin decir quién lo hace.
→ `LLMAdapter` y `LLMClientDeps` en `domain/`.

### Adaptador (adapter)

Implementación **concreta de fuera** que cumple un puerto. Traduce **en las dos direcciones**.
→ `openAIAdapter` cumple `LLMAdapter`: convierte `LLMRequest` → SDK (salida) y `raw` → `LLMResponse` (entrada).
→ `targetFor` cumple `LLMClientDeps["targetFor"]`: convierte `config.json` → `Target[]`.

### Inversión de dependencias

El caso de uso **necesita** algo de fuera (llamar a OpenAI), pero la regla le prohíbe importarlo. La solución: el de dentro declara el puerto y el de fuera lo implementa.

```
EJECUCIÓN (quién llama a quién):   llmClient ──llama──▶ openAIAdapter ──▶ SDK
IMPORTS   (quién conoce a quién):  llmClient ──▶ LLMAdapter ◀── openAIAdapter
                                               (domain)
```

> **La llamada y el import van en direcciones distintas.** Es lo que más confunde.

### Inyección de dependencias

Cómo le llega el adaptador al caso de uso: **por parámetro**, no por `import`.
→ `createLLMClient({ targetFor, adapterFor })`

### Composition root

El **único sitio** que conoce todas las piezas concretas y las enchufa. Suele ser el punto de entrada.
→ Hoy: `app.ts`.

---

## 7. El papel de `llm-client.deps.ts`

Para hacer su trabajo, el cliente tiene que contestar dos preguntas:

1. _"Me piden `rapido`. ¿A qué destino y modelo real lo mando?"_
2. _"El destino es `curso`. ¿Qué función llamo para hablar con él?"_

Las respuestas están en `config.json` y `process.env`, es decir, en infraestructura. Por eso:

- **domain** declara las preguntas como tipos (el enchufe):
  ```ts
  type LLMClientDeps = {
  	targetFor: (ownModel: string) => Target[] | undefined; // pregunta 1
  	adapterFor: (destination: string) => LLMAdapter; // pregunta 2
  };
  ```
- **`llm-client.deps.ts`** las contesta con datos reales (la clavija).
- **`app.ts`** las enchufa al cliente.
- **`llmClient`** las usa como `deps.targetFor(...)` sin saber que existe un `config.json`.

### ¿Con quién se conecta infra?

```
            ┌─────────── app.ts (composition root) ───────────┐
            │  importa infra:  targetFor, adapterFor           │
            │  importa app.:   createLLMClient                 │
            │  los junta:      createLLMClient({ targetFor,    │
            │                                   adapterFor })  │
            └───────┬──────────────────────────┬───────────────┘
                    ▼                          ▼
           application/llm-client.ts    infrastructure/llm-client.deps.ts
                    │                          │
                    └──────────▶ domain ◀──────┘
```

Mismo diagrama en Mermaid (flechas = `import`):

```mermaid
flowchart TB
	subgraph EXT["Anillo exterior"]
		direction LR
		APP["presentation/app.ts<br/>(composition root)"]
		DEPS["infrastructure/llm-client.deps.ts<br/>targetFor · adapterFor"]
		OAI["infrastructure/adapters/openai.adapter.ts"]
		CFG["config/config.ts<br/>config.json"]
		SDK[("SDK openai<br/>process.env")]
	end
	subgraph APPL["application"]
		CLIENT["application/llm-client.ts<br/>createLLMClient"]
	end
	subgraph DOM["domain"]
		CONTRACT["domain/llm-contract.types.ts<br/>LLMRequest · LLMResponse · Target<br/>LLMAdapter · LLMClientDeps"]
	end

	APP --> CLIENT
	APP --> DEPS
	APP --> CONTRACT
	DEPS --> CFG
	DEPS --> OAI
	DEPS --> CONTRACT
	OAI --> SDK
	OAI --> CONTRACT
	CLIENT --> CONTRACT
	CLIENT -. "❌ prohibido" .-> DEPS
```

- **application** e **infra** no se conocen entre sí. Las dos solo conocen **domain**.
- **app.ts** es el único que conoce a ambas.
- Infra importa hacia **dentro** (domain: qué forma cumplir) y hacia **fuera** (config, SDK, env: con qué cumplirla).

---

## 8. Traza completa con valores reales

Entrada: `userMessage = { prompt: "¿Cómo te encuentras hoy?", model: "rapido" }`

```
1. app(userMessage)                                          [presentation]
   → { ownModel: "rapido",
       messages: [{ role: "user", content: "¿Cómo te encuentras hoy?" }],
       systemPrompt: "RESPONDE EN UNA FRASE" }

2. llmRequest.parse(...)                                     [application]
   → lo mismo + maxTokens: 256, maxAttempts: 4, timeoutMs: 30000

3. deps.targetFor("rapido")                                  [infra]
   → config.json → logical_models.rapido
   → [{ destination: "curso", model: "fast" }]
   (con "rapdio" → undefined → el cliente lanza bad_request)

4. deps.adapterFor("curso")                                  [infra]
   → config.json → destinations.curso
     { format: "openai",
       base_url_env: "PRACTICE_API_URL_OPENAI",
       api_key_env: "PRACTICE_API_KEY" }
   → process.env[...] → ProviderConfig { baseUrl, apiKey }   (buildProviderConfig)
   → format "openai" → openAIAdapter("curso", providerConfig)
   → devuelve una función LLMAdapter

5. adapter("fast", request)                                  [infra → SDK → gateway]
   → LLMResponse { model: "fast", destination: "curso", text: "...", ... }
```

> `openAIAdapter` **no** es el adapter: es una **fábrica**. Recibe `(name, config)` y **devuelve** la función `(model, request) => Promise<LLMResponse>`.

---

## 8b. Línea del tiempo de la petición (fichero a fichero)

Leyenda: ✅ ya existe · ⏳ por hacer (paso 3b) · 🔜 pasos posteriores (4–5)

La petición pasa por **3 fases**: el **arranque** (una vez, al importar), la **ida** (de fuera hacia dentro y otra vez hacia fuera) y la **vuelta** (la respuesta sube).

### Diagrama de secuencia (flechas = llamadas en ejecución, no imports)

```mermaid
sequenceDiagram
	autonumber
	actor U as Usuario
	participant APP as presentation/app.ts
	participant CL as application/llm-client.ts
	participant DEPS as infrastructure/llm-client.deps.ts
	participant CFG as config/config.ts
	participant OAI as adapters/openai.adapter.ts
	participant GW as SDK openai + gateway

	Note over APP,CFG: Fase 0 — Arranque (una vez)
	CFG->>CFG: configSchema.parse(config.json) → validatedConfig
	APP->>CL: createLLMClient({ targetFor, adapterFor }) ⏳
	CL-->>APP: client (closure con las deps)

	Note over U,GW: Fase 1 — Ida
	U->>APP: { prompt: "¿Cómo te encuentras hoy?", model: "rapido" }
	APP->>APP: app(userMessage) → RawLLMRequest
	APP->>CL: await client(inputRequest) ⏳
	CL->>CL: llmRequest.parse() → LLMRequest (defaults)
	CL->>DEPS: deps.targetFor("rapido") ✅
	DEPS->>CFG: validatedConfig.logical_models
	DEPS-->>CL: [{ destination: "curso", model: "fast" }]
	alt ownModel no existe ("rapdio")
		DEPS-->>CL: undefined
		CL-->>APP: throw bad_request ⏳
	end
	CL->>DEPS: deps.adapterFor("curso") ⏳
	DEPS->>CFG: validatedConfig.destinations.curso
	DEPS->>DEPS: buildProviderConfig → process.env → { baseUrl, apiKey } ⏳
	DEPS->>OAI: switch(format "openai") → openAIAdapter("curso", providerConfig)
	OAI-->>DEPS: LLMAdapter (model, request) => Promise
	DEPS-->>CL: LLMAdapter
	CL->>OAI: await adapter("fast", request)
	OAI->>OAI: start = performance.now()<br/>LLMRequest → formato OpenAI
	OAI->>GW: chat.completions.create({ model: "fast", ... })

	Note over U,GW: Fase 2 — Vuelta
	alt éxito (200)
		GW-->>OAI: raw (ChatCompletion)
		OAI->>OAI: raw → LLMResponse (text, tokens, latencyMs…)
		OAI-->>CL: LLMResponse { destination: "curso", model: "fast" }
		CL-->>APP: LLMResponse
		APP-->>U: console.log(response)
	else 429 / 5xx / timeout
		GW-->>OAI: RateLimitError…
		OAI-->>CL: LLMError "rate_limit" 🔜
		CL->>DEPS: siguiente target → adapterFor("curso_anthropic") 🔜
	else 400
		GW-->>OAI: BadRequestError
		OAI-->>CL: LLMError "bad_request" 🔜
		CL-->>APP: throw (sin fallback) 🔜
	end
```

> Para verlo dibujado: en GitHub se renderiza solo. En VS Code necesitas una extensión como _Markdown Preview Mermaid Support_. Abajo tienes la misma línea del tiempo en texto, con más detalle por paso.

### Fase 0 — Arranque (`pnpm lab:04`, antes de que el usuario escriba nada)

```
t0  Node carga presentation/app.ts
    │
    ├─ import config/config.types.ts                                       ✅
    │     · lee config.json
    │     · deriva OwnModels = "rapido" | "potente"
    │     · construye configSchema (zod)
    │
    ├─ import infrastructure/llm-client.deps.ts                            ⏳ (aún no se importa)
    │     └─ import config/config.ts                                       ✅
    │           · validatedConfig = configSchema.parse(config.json)
    │           · si el JSON está mal → el programa revienta AQUÍ, al arrancar
    │     └─ import adapters/openai.adapter.ts                             ✅ (solo se carga, no se llama)
    │
    ├─ import application/llm-client.ts                                    ✅
    │     └─ import domain/llm-contract.types.ts (llmRequest, tipos)       ✅
    │
    └─ client = createLLMClient({ targetFor, adapterFor })                 ⏳
          · se ejecuta UNA vez
          · devuelve una función que "recuerda" las deps (closure)
```

> Validar `config.json` al importar hace que un error de configuración falle **al arrancar**, no en mitad de una petición.

### Fase 1 — Ida (la petición baja)

```
t1  presentation/app.ts → app(userMessage)                                 ✅
    entra:  { prompt: "¿Cómo te encuentras hoy?", model: "rapido" }
    hace:   UserMessage → RawLLMRequest, añade SYSTEM_PROMPT
    sale:   { ownModel: "rapido", messages: [{role:"user", content:"¿Cómo…?"}],
              systemPrompt: "RESPONDE EN UNA FRASE" }
    │
    ▼
t2  presentation/app.ts → await client(inputRequest)                       ⏳
    │
    ▼
t3  application/llm-client.ts → llmRequest.parse(input)                    ✅
    hace:   valida + rellena defaults (z.input → z.infer)
    sale:   LLMRequest { …, maxTokens: 256, reasoningEffort: "medium",
                         maxAttempts: 4, timeoutMs: 30000 }
    error:  input inválido → ZodError (no llega a ningún proveedor)
    │
    ▼
t4  application → deps.targetFor("rapido")
    ── salta a ──▶ infrastructure/llm-client.deps.ts → targetFor          ✅
    hace:   ¿"rapido" está en validatedConfig.logical_models?
    sale:   [{ destination: "curso", model: "fast" }]
    error:  "rapdio" → undefined → de vuelta en application → bad_request  ⏳
    │
    ▼
t5  application → coge targets[0] = { destination: "curso", model: "fast" } ⏳
    (en el paso 4: bucle sobre todos los targets = fallback)               🔜
    │
    ▼
t6  application → deps.adapterFor("curso")
    ── salta a ──▶ infrastructure/llm-client.deps.ts → adapterFor         ⏳
    │
    ├─ t6.1  validatedConfig.destinations["curso"]
    │        → { format: "openai", base_url_env: "PRACTICE_API_URL_OPENAI",
    │            api_key_env: "PRACTICE_API_KEY" }
    │
    ├─ t6.2  buildProviderConfig("curso")                                  ⏳
    │        → process.env["PRACTICE_API_URL_OPENAI"], process.env["PRACTICE_API_KEY"]
    │        → ProviderConfig { baseUrl: "https://…", apiKey: "••••" }
    │        error: falta la var → Error que nombra la VARIABLE, nunca su valor
    │
    ├─ t6.3  switch (format)                                               ⏳
    │          "openai"    → openAIAdapter
    │          "anthropic" → anthropicAdapter (de momento "no implementado") 🔜
    │
    └─ t6.4  openAIAdapter("curso", providerConfig)
             ── salta a ──▶ infrastructure/adapters/openai.adapter.ts      ✅
             hace:  new OpenAI({ apiKey, baseURL, maxRetries: 0 })
             sale:  una función LLMAdapter (model, request) => Promise<LLMResponse>
    │
    ▼  (de vuelta en application, con el adapter en la mano)
t7  application → await adapter("fast", request)
    ── salta a ──▶ openai.adapter.ts → la función interna (model, request)  ✅
    │
    ├─ t7.1  start = performance.now()
    ├─ t7.2  desestructura request: messages, maxTokens, systemPrompt,
    │        timeoutMs, reasoningEffort, providerOptions
    ├─ t7.3  traduce LLMRequest → formato OpenAI:
    │          model: "fast"
    │          max_completion_tokens: 256
    │          messages: [{role:"system", content:"RESPONDE…"}, {role:"user", …}]
    │          reasoning_effort: "medium"
    │
    └─ t7.4  client.chat.completions.create(…, { timeout: 30000 })
             ── sale del código ──▶ SDK openai ──HTTP──▶ gateway del curso
```

### Fase 2 — Vuelta (la respuesta sube)

```
t8  gateway ──HTTP──▶ SDK openai → raw (ChatCompletion)
    │
    ▼
t9  openai.adapter.ts → traduce raw → LLMResponse                          ✅
    · choices[0].message.content    → text
    · choices[0].finish_reason      → finishReason ("stop" | "length")
    · usage.prompt_tokens           → inputTokens
    · usage.completion_tokens       → outputTokens
    · raw.model                     → model
    · raw.id                        → providerId
    · "curso" (name de la fábrica)  → destination
    · performance.now() - start     → latencyMs
    error: el SDK lanza (RateLimitError, 400…) → catch
           → hoy: throw new Error("")                                      ✅ (provisional)
           → paso 4: error-translate → LLMError con LLMErrorTypes          🔜
    │
    ▼
t10 application/llm-client.ts → recibe LLMResponse                         ⏳
    · éxito  → la devuelve tal cual
    · LLMError "rate_limit" | "overloaded" | "timeout" → siguiente target  🔜
    · LLMError "bad_request" → lanza, sin fallback                          🔜
    │
    ▼
t11 presentation/app.ts → console.log(response)                            ⏳
    (valores de ejemplo, no de una ejecución real)
    { model: "fast", destination: "curso", text: "Estoy bien, gracias.",
      finishReason: "stop", inputTokens: 18, outputTokens: 6,
      latencyMs: 640, providerId: "chatcmpl-…" }
```

### Resumen: quién toca la petición y en qué forma está

| t   | Fichero                                     | Función                                    | Forma del dato que sale                  |
| --- | ------------------------------------------- | ------------------------------------------ | ---------------------------------------- |
| 0   | `config/config.ts`                          | `configSchema.parse`                       | `validatedConfig` (una vez, al arrancar) |
| 0   | `presentation/app.ts`                       | `createLLMClient(deps)` ⏳                 | función `client`                         |
| 1   | `presentation/app.ts`                       | `app`                                      | `RawLLMRequest`                          |
| 3   | `application/llm-client.ts`                 | `llmRequest.parse`                         | `LLMRequest`                             |
| 4   | `infrastructure/llm-client.deps.ts`         | `targetFor`                                | `Target[] \| undefined`                  |
| 6   | `infrastructure/llm-client.deps.ts`         | `adapterFor` ⏳ → `buildProviderConfig` ⏳ | `ProviderConfig` → `LLMAdapter`          |
| 6   | `infrastructure/adapters/openai.adapter.ts` | `openAIAdapter` (fábrica)                  | `LLMAdapter`                             |
| 7   | `infrastructure/adapters/openai.adapter.ts` | función interna                            | petición en formato OpenAI → HTTP        |
| 9   | `infrastructure/adapters/openai.adapter.ts` | función interna                            | `LLMResponse`                            |
| 10  | `application/llm-client.ts`                 | cliente                                    | `LLMResponse` (o fallback 🔜)            |
| 11  | `presentation/app.ts`                       | —                                          | lo que ve el usuario                     |

### Qué cambia con `"potente"` (paso 4 🔜)

```
targetFor("potente") → [ { destination: "curso",           model: "chaos" },
                         { destination: "curso_anthropic", model: "fast"  } ]

intento 1: adapterFor("curso")           → openAIAdapter    → "chaos" → 429
           error-translate → "rate_limit" → ¿se puede reintentar? sí → siguiente
intento 2: adapterFor("curso_anthropic") → anthropicAdapter → "fast"  → 200
           → LLMResponse { destination: "curso_anthropic", … }
```

Con un **400** en el intento 1, el cliente **lanza** y no prueba el intento 2: reintentar una petición mal formada daría el mismo error.

---

## 9. La prueba de fuego: "¿qué fichero toco si…?"

| Cambio                                 | Toco                                      | Capa                            |
| -------------------------------------- | ----------------------------------------- | ------------------------------- |
| La config pasa de `config.json` a Neon | `targetFor`                               | infra                           |
| Añado Gemini                           | adapter nuevo + un `case` en `adapterFor` | infra                           |
| Un 400 también hace fallback           | `llm-client.ts`                           | application                     |
| La respuesta añade `costUsd`           | `llm-contract.types.ts` + adapters        | domain (se propaga hacia fuera) |
| Cambia el system prompt                | `app.ts`                                  | presentation                    |

**Patrón:** un cambio de fuera no entra hacia dentro. Solo los cambios en el centro (domain) obligan a tocar lo de fuera, y eso es lo esperable: si cambia el contrato, todos los que lo cumplen se adaptan.

---

## 10. ¿Es necesaria la capa de infraestructura?

**Para que funcione, no.** Todo podría vivir en `llm-client.ts`. Es una decisión de diseño.

| Sin infra (todo junto)                                                     | Con infra (deps inyectadas)                                           |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Para probar el fallback necesitas un 429 real (`chaos` falla solo a veces) | Pasas un `adapterFor` falso que **siempre** da 429: test determinista |
| Cambiar `config.json` → Neon obliga a tocar el cliente                     | Solo cambias `targetFor`                                              |
| Nuevo proveedor = editar el cliente                                        | Nuevo proveedor = un `case` + su adapter                              |

La pregunta de fondo es **qué parte del código cambia por motivos distintos**:

- Lógica del cliente → cambia si cambian **tus reglas**.
- Config, env, SDKs → cambian si cambia **el mundo de fuera**.

Separarlas compensa cuando esos cambios llegan por separado. En este lab, el beneficio más visible es **testear el fallback con fakes** (paso 4).

---

## 11. Presentation, composition root y `main.ts`

`app.ts` hace hoy **dos trabajos**:

1. **Presentation**: convierte `UserMessage` → `RawLLMRequest` y define el `SYSTEM_PROMPT`.
2. **Composition root**: enchufa infra con application.

Que presentation importe infra **no rompe la regla**: están en el mismo círculo exterior.

En proyectos más grandes se separan:

```
main.ts  (composition root)                  ← lo ejecuta Node (pnpm lab:04)
  │  importa infra + application
  │  monta: client = createLLMClient({ targetFor, adapterFor })
  │  se lo pasa a presentation
  ▼
app.ts  (presentation)                       ← lo "usa" el usuario
  │  recibe `client` por parámetro, no sabe de dónde viene
  │  recoge { prompt, model } y llama a client(...)
  ▼
application → infra → gateway
```

> `main.ts` **no** es donde el usuario manda el mensaje. Es lo que **arranca** el programa. El usuario escribe en presentation.

**Cuándo separarlo:** en el paso 6, cuando el resumidor también necesite el cliente. Con dos "presentations", montar el cliente en cada una duplicaría el enchufe.

---

## 12. Resumen en una línea por concepto

| Concepto                  | Qué significa                                                           | En este lab                                                          |
| ------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Entity / domain           | Forma de los datos + contratos de lo que necesito de fuera              | `LLMRequest`, `LLMResponse`, `Target`, `LLMAdapter`, `LLMClientDeps` |
| Use case / application    | Los pasos del producto, usando solo los contratos de domain             | `llmClient`                                                          |
| Port                      | "Necesito algo que haga X", declarado dentro                            | `LLMAdapter`, `LLMClientDeps`                                        |
| Adapter                   | "Yo hago X con esta herramienta", fuera; traduce en las dos direcciones | `openAIAdapter`, `targetFor`                                         |
| Framework / driver        | La herramienta en sí                                                    | SDK `openai`, `config.json`, `.env`                                  |
| Dependency rule           | Los imports solo apuntan hacia dentro                                   | `domain` solo importa `zod`                                          |
| Inversión de dependencias | La llamada va hacia fuera, el import hacia dentro                       | `llmClient` → `LLMAdapter` ← `openAIAdapter`                         |
| Inyección                 | Pasar el adaptador por parámetro                                        | `createLLMClient(deps)`                                              |
| Composition root          | Donde se enchufan las piezas concretas                                  | `app.ts` (más adelante `main.ts`)                                    |

---

## 13. Errores de concepto que tuve (y su corrección)

- **"A conecta las piezas"** → No. A **orquesta los pasos** usando contratos. Enchufar piezas concretas es trabajo de la composition root (anillo exterior).
- **"D es solo la forma de los datos"** → Le falta la mitad: D también declara los **puertos** (qué necesita el producto de fuera). Sin eso, A no podría usar I sin importarlo.
- **"El anillo exterior adapta lo que viene de fuera"** → Adapta **en las dos direcciones**: entrada (`raw` → `LLMResponse`) y salida (`LLMRequest` → SDK).
- **"¿Quién importa infra?"** → Hoy nadie. Lo hará `app.ts`, nunca `llm-client.ts`.
- **"`index.ts` es donde el usuario manda el mensaje"** → No. `index.ts`/`main.ts` arranca y enchufa. El usuario escribe en presentation.

---

## 14. Estado actual y siguiente paso

- ✅ `domain/` solo importa `zod`.
- ✅ `application/` solo importa `domain`.
- ✅ `infrastructure/` importa `domain` + `config` + SDKs.
- ✅ `targetFor` hecho.
- ⏳ `buildProviderConfig` + `adapterFor` en `llm-client.deps.ts`.
- ⏳ `createLLMClient(deps)` en application.
- ⏳ Enchufarlo en `app.ts` con `await`.

**Done check del paso:** `pnpm lab:04` imprime un `LLMResponse` real con `destination: "curso"` y `model: "fast"`.

**Pregunta pendiente:** el SDK de OpenAI lanza `OpenAI.RateLimitError`. ¿En qué capa se traduce a `"rate_limit"` y por qué no en el cliente?

---

## Referencias

- The Clean Architecture — Uncle Bob (blog, fuente original, "The Dependency Rule"): https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
