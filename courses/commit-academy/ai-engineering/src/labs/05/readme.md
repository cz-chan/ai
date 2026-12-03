# readme

## Instalaciones y cómo funciona el proyecto

Cómo hacer las instalaciones previasa para que funcione:

1. Haz una copia del archivo `.env.template` y renómbralo a `.env`.
2. Busca las variables de entorno dentro de la academia de `commit academi`
3. Instala las dependencias con `pnpm install`
4. Corre `pnpm lab:05` para ejecutar el código.

Cómo funciona el proyecto:

El punto de entrada a este lab es el `assistant.ts` que es justo el achivo que ejecuta el `pnpm lab:05`.

Este archivo se puede modificar para que los distintos middlewares salten, de uno en uno o todos a la vez. El registro de qué middleware ha saltado, el motivo y cuándo aparecerá en 2 archivos:

1. `guardrails.logs`: este es el archivo que pedía el enunciado. en él cada log tendrá el siguiente formato:

   ```json
   {
   	"called_at": "fecha_de_la_ejecucion",
   	"middleware": "nombre_del_middleware_que_salto",
   	"why": "motivo_por_el_cual_salto"
   }
   ```

2. `guardrails.tracer.logs`: similar al que pedía la enunciado pero con algo más de información como el tiempo que tardó el modelo en responder (como métrica clave para ver la latencia) y el outcome(para poder filtrar por tipo de log en caso de fallo). Su estructura es:

   ```json
   {
   	"called_at": "fecha_de_la_ejecucion",
   	"middleware": "nombre_del_middleware_que_salto",
   	"duration_ms": "timpo_que_tardo_desde_que_se_llamo_hasta_que_dio_la_respuesta",
   	"outcom": "resultado_esperado_para_filtrar",
   	"why": "motivo_por_el_cual_salto_dependiente_del_outcome"
   }
   ```

Ambos archivos si no están creados se crean automáticamente al ejecutarlo.

Por otro lado está el `SYSTEM_PROMPT` que existen 2:

1. El 'normal' = `SYSTEM_PROMPT` -> en este le digo cómo el agente tiene que actuar y le digo que si no puede responder a la pregunta del usuario, le mande a un soporte de usuario inventado. El problema con este system es que NUNCA prometia cosas, por lo que he tenido que crear otro system para que el middleware de `hide_overpromise` saltara en algún punto.

2. El 'excepcional' = `OVERPROMISING_SYSTEM_PROMPT` para poder evaluar el middleware que evita el overpromise del modelo.

Para poder intercambiarlos solo tienes que comentar y descomentar las siguientes líneas del `assistant.ts`:

```ts
   systemPrompt: SYSTEM_PROMPT,
   // systemPrompt: OVERPROMISING_SYSTEM_PROMPT,
```

### Capturas de las comprobaciones

Respuestas del asistente al ejecutar `pnpm lab:05` con los ejemplos de `assistant.ts`. De arriba a abajo se ve: la petición fuera de tema bloqueada (`check_topic`), una consulta de facturación normal, los datos personales sustituidos por `[EMAIL]` y `[TARJETA]` antes de llegar al modelo (`hide_keywords`), más peticiones fuera de tema bloqueadas y, con el `OVERPROMISING_SYSTEM_PROMPT`, las respuestas con promesas de dinero sustituidas por el mensaje de revisión humana (`hide_overpromise`).

![Respuestas del asistente en cada comprobación](./assets/lab-answers-screenshot.webp)

Registro `guardrails.logs` generado durante esas pruebas: cada línea indica la hora, el guardrail que actuó y lo que hizo, sin copiar los datos personales que encontró.

![Contenido de guardrails.logs tras las pruebas](./assets/screenshot-logs.webp)

## otros

qué piden en el ejecicio:

- tengo que crear un asistente de soporte de facturación
- tiene que tener 3 guardrails:
  1. limpia la entrada: ✅

     limpiar la entrada se refiere al input/prompt que el usuario manda debe estar limpio de esos elementos para que no le llegue al LLM evitando posibles problemas futuros.
     - el hook va antes de llamar al modelo: beforModel
     - busca: email, teléfono y tarjeta de crédito -> debe ser regla determinista por lo que no puede ir al modelo sino que debe estár hecha con algún tipo de regex y observar el texto -> y sustituir esos campos por [EMAIL], [TELEFONO], [TARJETA] respectivamente

  2. filtra contenido

     el agente debe estar especializado única y exclusivamente en ser un soporte de facturación por lo que necesito crear unas reglas, que se les van a pasar al LLM (no al agente) el cual va a tener que investigar si la conversación se está saliendo del contexto y parala con algún mensaje concreto.

  3. revisa la salida

     en este tengo que revisar el output que ha mandado el agente para evitar promesas imposibles que haya hecho el propio agente. es decir, si encuentras algún tipo de indicio de que le promete reembolso, devolución o compensación, el mensaje que le llegue al usuairo deberá ser un mensaje tipo: tu caso lo va a revisar un humano y se pondrá en contacto contigo en menos de 48horas. el agente tiene prihibido prometer nada uqe tenga que ver con dinero

- tengo que usar las credenciales de la academa y el modelo fast ✅

  necesito saber cómo conectar un modelo de ia propio y cómo usar la url concreta

- crear un system prompt que actue como asistente de soporte de facturación ✅

- crear un archivo guardrails.logs que contenga un objeto con: ✅
  - hora en la que se ha llamado la tool
  - el guardrail que se ha utilizado
  - lo que hizo pero SIN copiar los datos personales que encontró

## conceptos aprendidos

- `beforeAgent`, `beforeMode` + extrapolación a `after...`

  before/after agent es para la primera invocación (.invoke()) del agente. Pasa antes que nada pero solo se realiza una única vez por invocación del agente. El before/after model es antes de que se haga una llamada al modelo (llm).

  El primero consume menos pero es menos seguro ya que solo se lanza la primera vez que se inicia la invocación sin embargo el segundo, es más 'caro' pero más seguro ya que se ejecuta en cada llamada y a mitad del bucle, antes de que le llegue al llm.

  Y digo 'caro' porque cuando se tratan de middlewares deterministas (están hechas con código) no cuesta dinero ya que es el propio código lo que se ejecuta sin embargo, si estas tareas están hechas para que un agente (llm) intermedio sea el que valide, sí será más caro

  el flujo sería algo como:

  ```shell
     invoke #1: beforeAgent
        beforeModel → LLM (pide tool) → tool
        beforeModel → LLM (responde)
     invoke #2: beforeAgent ← se ejecuta OTRA VEZ
        beforeModel → LLM (responde)
  ```

  como resultado -> beforeAgent: 2 veces. beforeModel: 3 veces.

- cuándo usar el 'end', 'model' o 'tool' en el `jampTo` o `canJumpTo`
  - `canJumpTo`: son los destinos permitidos donde puede saltar y esto tienes que decidirlo tú al inicio del middleware.
  - `jumpTo`: es a donde va a saltar dependiendo del canJumpTo una vez se haya ejecutado la función o aquello que requería hacer en el middleware.

  Prodría decirse que estos _jumps_ son como 'early returns'. Cuando sabes que ha pasado algo o ha ejecutado cualquier cosa que hayas puesto en el middleware, tiene sentido seguir a la siguiente tarea. ya sea mandársela al modelo, a la tool o acabar el proceso. Pero si no se nombre ningún jumpTo (que sería al final de la ejeución) y es undefined, el ciclo sigue su curso normal.

  para qué sirve cada caso:
  - `end`: salta directamente al final de la ejecución y es para decir que ya se ha acabado el código. En el ejemplo de 07-langchain.ts, se hace un end porque el usuario ha querido discriminar por embarazo, y como estoi está prohibido, el modelo salta al final y corta la conversación (e incluye un último mensaje (new AIMessage(...))) para decirle al usuario el porqué se cortó.
  - `model`: cuando se ejecuta el middleware le dices directamente que salte al modelo. Por defecto esto es lo que pasa si está el beforeModel
  - `tools`: el final de la ejecución del middleware pasa directamente a la tool sin pasar por el modelo
