# Índices vectoriales

Los índices vectoriales definen CÓMO SE ESCANEAN Y RECUPERAN LOS VECTORES dentro de una base de datos vectorial ANTES de aplicar la búsqueda por similitud.

## Los principales índices

### Fuerza bruta (Flat / Exact Search)

Consiste en comparar el vector de la consulta contra TODOS los vectores que haya en la db.

- **Ventaja**: si existe esa similitud, la va a encontrar, porque lo revisa todo. Es el resultado exacto, sin aproximaciones.
- **Desventaja**: lo revisa TODO.

No es una búsqueda escalable para millones de vectores, ni para dbs donde haya muchos datos o sepas que los va a haber.

### IVF (Inverted File Index)

Agrupa los vectores en clusters por similitud dentro de la db. Al buscar, el sistema primero mira qué clusters son los más relevantes para la query y, una vez encontrados, busca solo dentro de ellos, pero a fuerza bruta.

- **Ventaja**: reduce mucho el rango de búsqueda frente a la fuerza bruta pura.
- **Desventaja**: si esos clusters tienen millones de datos, sigue siendo ineficiente, porque dentro de ellos se sigue buscando a fuerza bruta.

> **Dato sobre Qdrant**: Qdrant no implementa IVF. Su documentación indica que, a gran escala, la gestión de memoria se vuelve insostenible con este enfoque, por lo que usa HNSW de forma nativa. También tiene fuerza bruta, pero hay que pedirla de forma manual (`params: { exact: true }` en la query), porque por defecto usa HNSW.

### HNSW (Hierarchical Navigable Small World)

Construye un **grafo** en el momento en el que se indexan los datos en la db, conectando cada nodo con sus vecinos más cercanos mediante aristas. Al buscar, navega ese grafo de forma jerárquica: parte de los nodos de más alto nivel y se va refinando hasta llegar a los de nivel más bajo, que son los más precisos y donde estará la similitud con la query.

> Un **grafo** es un conjunto de nodos conectados entre sí. En el contexto de vectores y dbs vectoriales, estas conexiones representan similitudes semánticas.

- **Ventaja**: a medida que hay más nodos, el coste computacional no crece al mismo ritmo. Tiene una escala logarítmica.
- **Posible desventaja**: para conseguirlo, hay que construir el grafo en el momento en que se suben los vectores a la db, y eso conlleva un coste de cómputo y de tiempo.

#### Parámetros de HNSW en Qdrant

Se configuran en `hnsw_config` al crear la colección (`m`, `ef_construct`) o en cada query (`hnsw_ef`):

- **m** (por defecto 16): con cuántos vecinos se conecta cada nodo en el grafo. A más vecinos, más precisión (hay más caminos para revisar), pero más coste de RAM. Para búsquedas muy exactas: de 32 a 64; para ahorrar memoria: de 4 a 8.
- **ef_construct** (por defecto 100, debe ser mayor que `m`): cuántos candidatos revisa Qdrant al GUARDAR un documento para decidir cuáles son sus `m` mejores vecinos. A más candidatos, más preciso es el grafo, pero más tarda el guardado. SOLO afecta a la escritura.
- **hnsw_ef** (en la query): cuántos candidatos mantiene en la lista mientras recorre el grafo al BUSCAR. A más alto, más preciso pero más lento. Debe ser al menos igual a `limit` y se puede cambiar en cada consulta sin tocar la colección.

Resumen: `m` define cómo es el grafo, `ef_construct` lo bien que se construye y `hnsw_ef` lo bien que se recorre en cada búsqueda.

Docs: https://qdrant.tech/documentation/manage-data/indexing/#vector-index

## Otros índices (no se ven en este módulo)

- **TreeAH**: combina una estructura tipo árbol con el Asymmetric Hashing del algoritmo.
- **ScaNN**: optimizado para consultas por lotes grandes (cientos o más vectores). Reduce la latencia y el coste, potencialmente en órdenes de magnitud frente a IVF. Recomendado por Google BigQuery para tablas de hasta 200 millones de filas.
- **PQ (cuantificación de producto)**: comprime los vectores dividiéndolos en subespacios que se cuantifican de forma independiente. Permite almacenar grandes volúmenes con menos memoria, a costa de algo de precisión.
