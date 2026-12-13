# Qué es la distancia, cómo se elige entre las distintas tipologías y por qué importa

> La respuesta es agnóstica al framework.

La distancia es la regla que COMPARA dos vectores y DECIDE cuánto se parecen, y TODO EL RETRIEVAL vectorial depende de ella indistintamente de si es búsqueda por similitud, MMR o umbrales, reranking, clustering, deduplicación...

## Las 3 métricas más habituales

- **Euclídea (L2)**: mide la distancia en línea recta entre las puntas de los vectores. Es decir, en distancia euclídea el más parecido es el más corto (más cerca el uno del otro).
- **Coseno (cosine)**: es el coseno del ángulo entre las flechas y aquí se ignora la longitud del vector. Por lo que, cuanto menor es el ángulo entre los vectores, más similares son.
- **Producto escalar (dot o inner)**: se tiene en cuenta tanto la dirección como el tamaño del vector. Se comparan siempre 2 vectores: se multiplica posición a posición y se suma. Cuanto más alineados (misma dirección) y más largos sean, mayor es el valor, lo que indicaría que son vectores similares. Por así decirlo, se potencian entre ambos.

En euclídea hablamos de **DISTANCIAS** (menor distancia = mejor), mientras que en producto escalar y coseno hablamos de **SIMILITUDES** (mayor similitud = menor ángulo = mejor).

## La longitud y la normalización

Pero el concepto de fondo es SI LA LONGITUD DEL VECTOR QUIERES QUE IMPORTE O NO en la medida. **NORMALIZAR** es igualar todas las longitudes a 1 y centrarte solo en la dirección del vector. La dirección son las PROPORCIONES entre las dimensiones: al dividir todas las dimensiones por el mismo número, las proporciones no cambian, así que la dirección y el significado se mantienen (como una receta: el doble de todo sigue siendo el mismo bizcocho).

La longitud de un vector es importante cuando esta provee de un significado que ni las dimensiones ni la dirección de los vectores pueden dar. La longitud, por ejemplo, puede ser importante en recomendaciones, ya que podría indicar la 'intensidad' de la gente por el gusto por una película, es decir, a mayor longitud del vector, más es la cantidad de gente a la que le gusta esa película, por lo que en estos casos SÍ es necesaria la longitud.

Pero en la mayoría de casos dicha longitud no es relevante, por ejemplo en los textos. Por eso en la mayoría de modelos de embedding de texto usar una distancia u otra es indistinto PARA EL ORDEN de los resultados, porque están normalizados (la longitud siempre mide 1). Solo cambia la escala de los números: `euclídea² = 2 − 2·coseno`. Además, normalizar también es útil para aumentar la velocidad (coseno = producto escalar, que es más barato), robustez (cualquier métrica da el mismo ranking) y significado (elimina el ruido de la longitud) en las lecturas y embeddings de los textos.

## Aun estando normalizados, hay 2 casos en los que la métrica SÍ importa

### 1. Cuando usas el VALOR del score y no solo el ORDEN

Con vectores normalizados, todas las métricas ordenan igual, pero cada una da números distintos y en escalas distintas:

```
Q=[1,0], B a 30° de Q, C a 60° de Q
  coseno   (mayor = mejor) -> Q–B = 0.87 | Q–C = 0.50 -> gana B
  euclídea (menor = mejor) -> Q–B = 0.51 | Q–C = 1.00 -> gana B
```

El orden coincide, pero los números no. Por eso:

- un **UMBRAL** ("solo scores ≥ 0.6") deja pasar a B con coseno, pero con euclídea dejaría pasar a C (el peor). Al cambiar de métrica hay que recalibrar el umbral.
- una **FÓRMULA** que suma puntuaciones (MMR, búsqueda híbrida) cambia su equilibrio si cambia la escala, así que el mismo lambda o peso puede dar resultados distintos.

### 2. Cuando MODIFICAS los vectores

Si promedias o recortas vectores normalizados, el resultado deja de medir 1, y entonces las métricas vuelven a no ponerse de acuerdo:

```
D = promedio([0.87, 0.5], [0.87, -0.5]) = [0.87, 0] -> misma dirección que Q, pero mide 0.87.
comparado con un E normalizado a 15° de Q:
  coseno           -> gana D (misma dirección)
  euclídea         -> gana D
  producto escalar -> gana E (castiga a D por ser más corto, no por significar otra cosa)
```

Solución: volver a normalizar el vector después de modificarlo.

## ¿Cómo decidir si importa o no la longitud?

Lo primero que deberías preguntarte es si dicha longitud, para aquello que estás haciendo, va a tener un significado, es decir, si quieres que la representación de una cantidad (sería el tamaño del vector) influya en el resultado. Por lo que podemos decir que si en tu producto una cantidad importa, sí necesitarás tener dicha longitud del vector. Por ejemplo, en recomendaciones de películas, si además de saber de qué tipo es la peli también quieres saber qué tanto le gusta a la gente, porque tienes un sistema de recomendación por temáticas y popularidad.

Sabiendo el caso de uso de tu producto es cuando tiene sentido preguntarse: ¿sirve la longitud? Porque de ello dependerá el modelo de embedding que escojas, porque muchos ya están normalizados (no cuentan la longitud, el tamaño siempre es 1). Por ejemplo, los de OpenAI lo están, por lo que elegir entre una de las 3 dará igual si tu intención es ordenar de más a menos parecido. Pero hay 3 cosas en las que la métrica elegida sí cambia el resultado, y si alguna te importa, sí importa elegir una u otra:

- **No dan el mismo valor en el score**: cada métrica tiene su propia escala (coseno y producto escalar van de -1 a 1, y euclídea de 0 a 2). Si no lo tienes en cuenta, al comparar los resultados con lo que esperas, o con un umbral X que no deben sobrepasar, puede que filtres lo que no deberías sin que salte ningún error, y el fallo no será del modelo de embedding ni del LLM, sino de la métrica elegida. En este ejemplo de MMR, el mismo lambda puede dar otro equilibrio, así que hay que recalibrarlo si cambias entre coseno y euclídea, porque no estarías midiendo en la misma escala.

- **El sentido en el que se dan los resultados**: en la euclídea, MENOR DISTANCIA = MEJOR RESULTADO; en el coseno es al revés, A MAYOR SIMILITUD = MEJOR. Por eso, al ordenar o comparar scores en tu código, tienes que saber qué métrica usa la colección para ordenar hacia el lado correcto (si no, el peor resultado sale el primero).

- **La velocidad de cálculo**:
  - **producto escalar**: el más rápido. Multiplica posición a posición y suma, en una sola pasada por todas las dimensiones.
  - **euclídea**: también una sola pasada, pero en cada dimensión resta, eleva al cuadrado y suma, y al final hace la raíz (muchas bases de datos se la saltan porque no cambia el orden).
  - **coseno**: el más lento. Calcula el producto escalar, después la longitud de cada vector (2 pasadas más, cada una con su raíz) y al final divide: `producto escalar ÷ (longitud a × longitud b)`. Es decir, 3 pasadas frente a 1. Por eso Qdrant, con Cosine, normaliza los vectores al guardarlos y en cada búsqueda solo calcula el producto escalar.

## En este lab

Se usa Euclid y funciona igual que coseno para el orden de los resultados, porque los embeddings de OpenAI (text-embedding-3-small) ya vienen normalizados.
