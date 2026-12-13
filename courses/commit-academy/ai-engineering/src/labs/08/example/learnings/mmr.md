# MMR search (maximal marginal relevance)

El MMR search es una estrategia de búsqueda de base de datos vectoriales que va más allá de la similitud semántica (como el lab 07). Es una búsqueda más que puede ser útil, igual o más, o menos, que las anteriores para determinados casos de uso concretos.

La diferencia es que en la semántica te pide un número `k` de chunks que será la cantidad de fragmentos más cercanos semánticamente hablando a la petición (input). La búsqueda MMR introduce 3 parámetros:

- **fetchK**: cantidad de chunks INICIALES que se recuperan de la db vectorial
- **k**: el número de resultados con el que te quedas AL FINAL de entre todos los resultados que había en fetchK (esta k siempre será menor o igual a fetchK)
- **lambda**: valor entre 0 y 1 que controla el peso de la relevancia frente a la diversidad de los resultados. Este último parámetro es la clave del algoritmo MMR
  - `lambda = 1.0` → solo relevancia (igual que la búsqueda normal)
  - `lambda = 0.5` → equilibrio
  - `lambda = 0.0` → solo diversidad

## ¿Cuándo tiene sentido usar MMR?

- casos en los que haya mucho contenido similar, parafraseado o idéntico en distintos sitios
- cuando una pregunta/consulta es multitemática y requiere de distintos aspectos para ser resuelta
- cuando quieres evitar que el contexto enviado al LLM sea redundante

Por lo que, para preguntas muy concretas, es mejor usar búsqueda por similitud, pero no existe una búsqueda perfecta para cada cosa: hay mejores o peores soluciones, y dependiendo del caso de uso te será útil una u otra. Y dentro de cada forma, podrás testear miles de veces hasta encontrar la que mejor se ajuste a ti.

## Mecanismo de MMR

1. se hace una búsqueda por similitud con los fetchK valores (imagina que es 8)
2. pides los k valores y se hace la búsqueda de uno en uno hasta completar k (imagina que es 4)
3. la primera búsqueda se hace por similitud (relevancia) más parecida a la query dada (normal)
4. para los siguientes k (3 en el ejemplo), la decisión de elegir uno u otro va en función de 2 valores + 1 peso:
   - **relevancia**: cuánto se parece a la query (qué tan cerca están los vectores a la query, medido con la distancia configurada en la colección de Qdrant, aquí Euclid)
   - **redundancia**: cuánto se parece a los resultados que ya has elegido (qué tan cerca están los vectores del candidato que estoy evaluando vs. TODOS los ya elegidos, quedándome con el mayor, es decir, el más redundante; también con la distancia de la colección)
   - **lambda (peso)**: la variable más importante porque es el PESO que reparte la importancia entre relevancia y redundancia. De 0 a 1, donde 0 sería sólo PENALIZO redundancia, es decir, quiero vectores lo más alejados posible de lo que ya tengo, y 1 es solo cuenta la relevancia con la query, es decir, quiero lo más parecido posible.

   Por lo que la fórmula quedaría:

   ```
   nota = lambda * relevancia − (1 − lambda) * redundancia
   ```

   Te quedas con el candidato (de los que quedan de fetchK) con la nota más alta.

Por lo que, ajustando lambda, podrás modular qué tan abierta quieres que sea la respuesta que el modelo te dé, teniendo en cuenta que todos los candidatos de fetchK son semánticamente viables.

## ¿Cuándo no tendría sentido usar MMR?

- para preguntas que requieran algo MUY específico y necesito una similitud casi exacta
