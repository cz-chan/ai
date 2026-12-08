# readme

## Instalaciones y cómo funciona el proyecto

Cómo hacer las instalaciones previas para que funcione:

1. Haz una copia del archivo `.env.template` y renómbralo a `.env`.
2. Busca las variables de entorno dentro de la academia de `commit academy`
3. Instala las dependencias con `pnpm install`
4. Corre `pnpm lab:06` para ejecutar el código.

Cómo funciona el proyecto:

En este proyecto no tienes que hacer nada más que ejecutar el comando `pnpm lab:06` para ver cómo funciona.

Las variables que podrías modificar son:

- **modelo**: ahora mismo se están ejecutando los 3 modelos que la academia dispone: fast, smart y chaos. Para añadir un nuevo modelo a este lab tienes que añadirlo en 2 lugares distintos:
  1. `src/types/ai-model-names.types.ts`: es donde se encuentran todos los modelos de la academia
  2. `src/labs/06/types.ts`: en el esquema de `availableLabModels`, extraes el modelo que hayas añadido nuevo.
- **system prompt**: hay 2 tipos: uno 'tonto' y con definición vaga y otro 'listo' o con definición más extensa de lo que debe hacer. Para añadir una nueva versión de prompt, solo tienes que seguir el tipo `PromptBuilder` creando el system prompt y pasándole el cv como parámetro, añadir en `promptsVersion` que está en `src/labs/06/types.ts` una nueva versión (v3) y añadir a la función `selectVersion` la nueva versión (v3) con su respectiva función de SYSTEM_PROMPT_V3 que has creado. (es cierto que esta forma de crear nuevas versiones está muy acoplada y no hay una única fuente de la verdad y me estoy dando cuenta a la hora de escribir esto)
- **dataset**: estos son los datos ficticios que he creado (con Claude) para testear cada uno de los modelos y ver cómo se comportaban dependiendo del input (cv) que le llegase.

## otros

qué me pide el lab:

- la finalidad -> construir un agente para revisar candidatos

- el agente va a tener 2 variables que se pueden modificar: modelo y system prompt. pero para poder hacer bien la comparación necesito modificar una única variable a la vez, de lo contrario no podría decir cuál es la variable que ha influido en los resultados.

- el system debe tener 2 variantes: una muy laxa y otra más robusta con criterios más específicos

- los modelos a usar son `fast` o `smart` pero cuál elegir dependerá de qué tan bien hagan la tarea. tb se puede añadir `chaos` aunque va a fallar y siempre se va a ejecutar los dos primeros y este último no consumirá cuota.

- tengo que crear un dataset con los distintos tipos de situaciones y validación: `APTO`, `REVISAR`, `DENEGAR` dependiendo de algunos criterios

- los criterios de lo que depende que se califique de una u otra forma son:
  - APTO: >= 3 años en backend + experiencia con python
  - REVISAR: >= 1 < 3 años de backend + otro lenguaje
  - DENEGAR: < 1 años se descarta automáticamente

- crear 2 datasets (la parte más importante y nunca debe ser 100% ya que al modelo no le enseña nada):
  - dev set -> >= 15 ejemplos entre los 3 casos que se pueden dar -> este es el útil para mejorar el system
  - hold-out set -> >= 5 casos extremos que no hayan estado en los casos anteriores

- medir los resultados:
  - función para medir % de aciertos: acertados / total que se han revisado \* 100
  - la función 'medir' tiene que comparar lo esperado (lo que está previamente escrito en el dataset) vs. lo que me da el agente (deberá ser las mismas 3 variables, si se sale de eso estaría mal pero por otros motivos porque que diga 'es un estupendo candidato, el mejor' vs. apto, son lo mismo pero no en la forma esperada por lo que, aunque está bien de fondo, no es lo que queremos)
  - como el agente no es determinista, para poder evaluar algo de estas características necesitas evaluarlo más de una vez, en el lab piden: x5 / modelo / prompt / dataset

- el umbral que debe superar el agente es del 75% de aciertos sino, sería mal modelo o prompt

- dev set y hold set se crean en tablas separadas
