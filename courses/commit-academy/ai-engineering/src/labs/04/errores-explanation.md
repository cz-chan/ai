# Lab 04 — Cómo viajan los errores, de abajo arriba

Cómo nace un error en el lab, cómo se traduce y quién decide qué hacer con él, desde la respuesta HTTP hasta `app.ts`.

---

## 1. El mapa

Las peticiones **bajan** y los errores **suben** por el mismo camino, capa a capa:

```
                    PETICIÓN ↓                               ERROR ↑
┌──────────────────────────────────────────────────────────────────────────────┐
│ presentation   app.ts                       recibe LLMResponse o LLMError    │
├──────────────────────────────────────────────────────────────────────────────┤
│ application    createLLMClient  (for targets)    → ¿FALLBACK al siguiente?   │
│                  └─ withRetries (for attempts)   → ¿REINTENTO el mismo?      │
├──────────────────────────────────────────────────────────────────────────────┤
│ domain         LLMError { type, destination, status, retryAfterMs, cause }   │
│                errorHasFallback = [timeout, rate_limit, overloaded, network] │
├──────────────────────────────────────────────────────────────────────────────┤
│ infrastructure adapter (openai | anthropic)      → TRADUCE SDK → LLMError    │
│                  └─ SDK (maxRetries: 0)          → lanza sus propias clases  │
├──────────────────────────────────────────────────────────────────────────────┤
│                gateway / red                     → 429, 500, timeout, ...    │
└──────────────────────────────────────────────────────────────────────────────┘
```

Cada capa tiene **un solo trabajo** con el error:

| Capa          | Trabajo                                                           | Qué conoce          |
| ------------- | ----------------------------------------------------------------- | ------------------- |
| SDK           | Convertir el fallo HTTP o de red en una clase (`RateLimitError`…) | HTTP                |
| Adapter       | **Traducir** esa clase al idioma del dominio (`LLMError`)         | el SDK y el dominio |
| `withRetries` | Decidir si **reintenta el mismo** destino                         | solo `LLMError`     |
| Cliente       | Decidir si **pasa al siguiente** destino                          | solo `LLMError`     |
| `app.ts`      | Mostrarlo o actuar                                                | solo `LLMError`     |

De la capa de application hacia arriba **nadie conoce el SDK**. Solo hablan `LLMError`.

---

## 2. Nivel 0 — Dónde nace el error

Un error puede nacer de dos formas. La diferencia importa: dice si hay **respuesta HTTP**, y por tanto `status` y `headers`.

```
fetch() al gateway
  ├─ NO llega respuesta            → no hay status, no hay headers
  │    ├─ tu timeoutMs se agota    → APIConnectionTimeoutError
  │    ├─ DNS, puerto cerrado, red → APIConnectionError   (cause: TypeError de fetch)
  │    └─ tú cancelas (signal)     → APIUserAbortError
  │
  └─ SÍ llega respuesta 4xx / 5xx  → APIError (o una hija) con status y headers
       400 BadRequestError, 401, 403, 404, 408, 429 RateLimitError, 5xx InternalServerError…
```

Lo he comprobado en el código del SDK (`node_modules/openai/client.mjs`): si `fetch` falla, el SDK mira si fue por timeout. Si lo fue, lanza `APIConnectionTimeoutError`. Si no, lanza `APIConnectionError` con `cause: response` (el error original).

### La jerarquía (sale de `core/error.d.ts`, `extends`)

```
Error
 └─ AnthropicError / OpenAIError
     └─ APIError
         ├─ APIUserAbortError
         ├─ APIConnectionError
         │   └─ APIConnectionTimeoutError
         ├─ RateLimitError (429)
         ├─ BadRequestError (400)
         └─ InternalServerError (5xx) …
```

OpenAI y Anthropic tienen **la misma jerarquía**, porque los dos SDKs salen del mismo generador. Por eso los dos adapters tienen el mismo catch.

---

## 3. Nivel 1 — El adapter traduce (infrastructure)

El `catch` del adapter recibe **dos clases** de errores, porque los dos ocurren dentro del mismo `try`:

1. Los del SDK (`await client.messages.create(...)`): son de fuera y hay que traducirlos.
2. Los tuyos (`throw new LLMError(...)` del `stop_reason`): ya están traducidos.

### El orden del catch

```
catch (error: unknown)
  1. ¿LLMError?                   → throw error          (ya es mío, no lo toco)
  2. ¿APIConnectionTimeoutError?  → "timeout"            ┐
  3. ¿APIConnectionError?         → "network"            │ sin respuesta HTTP:
  4. ¿APIUserAbortError?          → "aborted"            ┘ el type sale de la CLASE
  5. ¿APIError?                   → statusToErrorType(status)   con respuesta HTTP:
                                    + retryAfterMs(headers)     el type sale del STATUS
  6. nada de lo anterior          → "unknown"            (un bug: TypeError…)
```

**Por qué va primero el `LLMError`:** si no lo pones, tu propio error del `refusal` caería hasta el paso 6 y saldría envuelto en otro `LLMError("unknown", "Unknown error...")`. El mensaje real quedaría escondido dentro de `cause`, y si mañana le pusieras `"bad_request"`, el `type` de fuera seguiría diciendo `"unknown"`.

**Por qué de la clase hija a la padre:** si `A extends B`, `instanceof B` también da `true` con una `A`. Si el paso 3 fuese antes que el 2, los timeouts saldrían como `"network"`.

**Por qué los pasos 2-4 no usan `statusToErrorType`:** en esos errores no llegó respuesta, así que `status` es `undefined` y `statusToErrorType(undefined)` solo puede responder `"unknown"`, que no hace fallback. Ahí es la **clase** la que te dice qué pasó.

### De status a type (`statusToErrorType`)

| status             | type          | ¿transitorio? |
| ------------------ | ------------- | ------------- |
| 400, 422           | `bad_request` | no            |
| 401, 403           | `permission`  | no            |
| 402                | `budget`      | no            |
| 404                | `not_found`   | no            |
| 408                | `timeout`     | **sí**        |
| 429                | `rate_limit`  | **sí**        |
| ≥ 500              | `overloaded`  | **sí**        |
| otro / `undefined` | `unknown`     | no            |

### Lo que se lleva el `LLMError`

```ts
new LLMError(type, message, destination, {
	status, // solo si hubo respuesta HTTP
	retryAfterMs, // solo si hubo respuesta Y traía la cabecera retry-after
	cause: error, // EL OBJETO ORIGINAL ENTERO
});
```

- **`cause: error`**, nunca `error.cause` ni un texto. `error.cause` está **un nivel por debajo** del error que atrapaste y muchas veces es `undefined`. Con el timeout de Anthropic, `cause: error.cause` daba `undefined`, y `cause: error` da `APIConnectionTimeoutError`.
- **`retryAfterMs` es un número, no los headers.** El header es un concepto de HTTP y se queda en infrastructure. Al dominio solo sube lo que significa para el producto: "espera 2000 ms".

---

## 4. Nivel 2 — `withRetries` decide si reintenta (application)

`withRetries` envuelve **una** llamada al adapter y la repite si merece la pena:

```
catch (error)
  ¿NO es LLMError?                          → throw   (un bug no se arregla reintentando)
  ¿no transitorio  o  último intento?       → throw   (un 400 no mejora; se acabaron los intentos)
  si no → sleep(error.retryAfterMs ?? backoff con jitter) → otra vuelta
```

- `error.retryAfterMs` lo **lee**, no lo calcula: lo dejó calculado el adapter. Application no importa nada de infrastructure.
- Backoff con full jitter: `Math.random() * Math.min(capMs, baseMs * 2 ** attempt)`. Lo que crece es el **máximo**, y la espera es aleatoria dentro de ese rango.
- Todas las salidas terminan en `return` o en `throw`. Si un bucle se agota sin lanzar nada, devuelve `undefined` y el fallo queda escondido.

---

## 5. Nivel 3 — El cliente decide si hace fallback (application)

```
for (target of targets)
  try   return await withRetries(() => adapter(model, request), { maxAttempts })
  catch
    LLMError transitorio → lastError = error; continue   (siguiente destino)
    lo demás             → throw error                   (sube a app.ts tal cual)

// solo se llega aquí si TODOS los destinos fallaron con errores transitorios
throw new LLMError(lastError.type, "All destinations failed", ..., { cause: lastError })
```

- Un `catch` que termina sin `throw` significa "lo he gestionado", así que el `for` sigue con la siguiente vuelta. Así funciona el fallback.
- Un `throw` **sube** al `catch` de quien llamó a la función. Nunca baja a un `throw` que esté más abajo en la misma función.
- **Solo una capa reintenta.** El SDK tiene `maxRetries: 0` y el cliente no tiene bucle de intentos. Si reintentasen dos capas, los intentos se multiplicarían: lo vimos con 2 × 4 = 8 llamadas por destino.

### Retry vs fallback: la misma pregunta, dos respuestas

Las dos decisiones usan `isTransient(error.type)`, que consulta la lista `errorHasFallback` del dominio:

```
¿transitorio? ──no──▶ throw (ni reintento ni fallback)
      │sí
      ▼
¿quedan intentos? ──sí──▶ REINTENTO, mismo destino   (withRetries)
      │no
      ▼
¿quedan destinos? ──sí──▶ FALLBACK, siguiente destino (cliente)
      │no
      ▼
throw "All destinations failed" { cause: lastError }
```

Primero reintentas porque el fallback **cambia de provider**, con otro coste y otra calidad. Un 429 que dura medio segundo no es motivo para cambiar.

---

## 6. Cinco viajes completos

Con `maxAttempts: 4` y la config `[A: curso_openai, B: curso_anthropic]`.

### 6.1 — 429 con `retry-after: 2`, que luego se recupera

```
gateway   429 + retry-after: 2
SDK       RateLimitError { status: 429, headers }
adapter   paso 5 → LLMError("rate_limit", { status: 429, retryAfterMs: 2000, cause: RateLimitError })
withRetries  transitorio, intento 1/4 → sleep(2000) → otra vuelta
             intento 2 → 200 OK → return LLMResponse { destination: "curso_openai" }
cliente   return
app.ts    imprime la respuesta de A. Nunca supo que hubo un 429.
```

### 6.2 — Timeout en A todas las veces, y B responde

```
SDK       APIConnectionTimeoutError { status: undefined }
adapter   paso 2 → LLMError("timeout", { cause: APIConnectionTimeoutError })   (sin retryAfterMs)
withRetries  4 intentos con backoff (~0.5 s, ~1 s, ~2 s…) → el 4º → throw
cliente   transitorio → lastError = error → continue → B
          B responde → return LLMResponse { destination: "curso_anthropic" }
```

### 6.3 — 400 (`max_tokens` demasiado grande)

```
gateway   400 "max_tokens: 10000000 > 64000…"
adapter   paso 5 → LLMError("bad_request", { status: 400, cause: BadRequestError })
withRetries  no transitorio → throw (1 llamada)
cliente   no transitorio → throw error
app.ts    recibe LLMError bad_request con el mensaje real del provider. Ni reintento ni fallback.
```

### 6.4 — Un bug tuyo (`TypeError`) dentro del adapter

```
adapter   paso 6 → LLMError("unknown", { cause: TypeError })
withRetries  no transitorio → throw
cliente   throw
app.ts    "unknown" con la causa real dentro. El bug queda a la vista, no se esconde con un fallback.
```

### 6.5 — `stop_reason: "refusal"` en Anthropic

```
adapter   la llamada fue bien, pero tú lanzas LLMError("unknown", { cause: raw })
          catch paso 1 → ya es LLMError → throw tal cual
withRetries / cliente  no transitorio → throw
app.ts    recibe el error, y `cause` es la respuesta cruda (id, usage, content) para depurar
```

---

## 7. Cómo leer el error final

Node imprime la cadena de `cause` de forma recursiva:

```
LLMError: All destinations failed          ← cliente
  type: 'timeout', destination: 'curso_anthropic'
  [cause]: LLMError: Request timed out.    ← adapter de B
    [cause]: APIConnectionTimeoutError     ← SDK
```

Léelo de arriba abajo: **qué** decidió el producto, **dónde** falló y **por qué** según el SDK. Si algún nivel pusiera `cause: error.message` o `cause: "texto"`, la cadena se cortaría en ese punto.

---

## 8. Reglas para recordar

1. **Traduce en el borde.** Solo el adapter conoce el SDK y HTTP. Hacia dentro solo viajan valores del dominio (`type`, `retryAfterMs: number`).
2. **`cause` = el objeto atrapado**, entero.
3. **En el catch, primero deja pasar lo tuyo** y luego traduce lo de fuera, de la clase hija a la padre.
4. **Sin respuesta HTTP, clasifica por la clase**. Con respuesta, por el status.
5. **Transitorio = el destino falló, pero la petición sigue haciendo falta** (429, 5xx, timeout, red). Un abort no lo es, porque quien llama ya no la quiere.
6. **Solo una capa reintenta.**
7. **Toda ruta termina en `return` o `throw`.**
8. **"Compila" no es "funciona" cuando hay `as` o `any`.** Por ejemplo, `error.headers` es `any` después de `instanceof APIError`. Pruébalo con valores reales.
