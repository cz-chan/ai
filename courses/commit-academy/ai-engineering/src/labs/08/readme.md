# readme

## Instalaciones y cómo funciona el proyecto

Cómo hacer las instalaciones previas para que funcione:

1. Haz una copia del archivo `.env.template` y renómbralo a `.env`. Para este lab, sólo deberías tener que usar las variables `PRACTICE_API_URL_OPENAI`, `PRACTICE_API_URL_ANTHROPIC` y `PRACTICE_API_KEY` ya que las demás son de pago y solo te serán útiles en caso de querer correr los distintos ejercicios que he ido haciendo para practicar.
2. Busca las variables de entorno dentro de la academia de `commit academy`
3. Instala las dependencias con `pnpm install`
4. Instala (si no lo tienes) y levanta Docker con `docker run -d --name qdrant-avanzado -p 127.0.0.1:6333:6333 -v qdrant_avanzado_storage:/qdrant/storage qdrant/qdrant`
5. Corre `pnpm lab:08:ingest` para crear la ingesta de los datos que están en `documentos.json` en la base de datos de qdrant (tardará alrededor de 10 minutos. esto es así por el rate limit que tiene LiteLLM y Bedrock en la academia)
   5.1. En caso de no tener `documentos.json`, corre primero el archivo `descargar.py` para que se cree. Con [uv](https://docs.astral.sh/uv/) no hace falta instalar nada más (hay que hacerlo dentro de la carpeta del lab, porque el archivo se crea donde se ejecuta el comando):

   ```bash
     cd src/labs/08
     uv run --python 3.13 --with datasets descargar.py
     cd ../../..
   ```

6. Corre `pnpm lab:08` para hacer la comparación entre las distintas búsquedas con las preguntas que están en la variable _questions_ del archivo `sample-query.ts`. Las tablas se guardan en la carpeta `tables/`

## Cómo funciona el proyecto

Este proyecto compara búsquedas vectoriales sobre 1000 titulares de noticias: la exacta (KNN), que compara
la pregunta con todos (O(n)), y la aproximada (HNSW), que recorre un grafo y es más rápida (O(log n)), pero
puede saltarse algún resultado. También prueba MMR, que busca resultados relevantes pero distintos entre sí.

### Flujo

```
1. pnpm lab:08:ingest (una sola vez, ~10 min)

   documentos.json ──▶ push-data.ts ──embeddings──▶ Qdrant (colección news_db)

2. pnpm lab:08 (tantas veces como haga falta)

   config-index.ts ──▶ construye el grafo HNSW en Qdrant
   sample-query.ts ──▶ convierte las 32 preguntas en vectores
                              │
                              ▼
   vector-search.ts ──▶ por cada pregunta:
                          exact + hnsw ──▶ Recall@5 y latencia
                          exact + mmr  ──▶ similitud entre los 5 resultados
                              │
                              ▼
   save-table.ts ───▶ guarda las 4 tablas en tables/
```

### Archivos

| Archivo                 | Qué hace                                                                         | ¿Se ejecuta?              |
| ----------------------- | -------------------------------------------------------------------------------- | ------------------------- |
| `descargar.py`          | descarga los titulares y crea `documentos.json`                                  | una vez                   |
| `push-data.ts`          | **guarda**: borra la colección, genera los embeddings y los sube a Qdrant        | `pnpm lab:08:ingest`      |
| `vector-search.ts`      | **busca y mide**: lanza KNN, HNSW y MMR, y calcula recall, latencia y diversidad | `pnpm lab:08`             |
| `config-index.ts`       | **organiza**: configura el grafo HNSW (`m`, `ef_construct` y umbrales)           | lo usa `vector-search.ts` |
| `sample-query.ts`       | las 32 preguntas y sus vectores, que guarda en `sample-vectors.json`             | lo usa `vector-search.ts` |
| `save-table.ts`         | convierte los resultados en tablas de markdown y las guarda en `tables/`         | lo usa `vector-search.ts` |
| `types.ts` / `const.ts` | esquemas de zod y constantes compartidas                                         | los usan los demás        |

Otros archivos y carpetas:

| Archivo / carpeta          | Qué es                                                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `statement.md`             | el enunciado del lab                                                                                                                                                          |
| `analisis.md`              | las respuestas a las 4 preguntas del enunciado, con los resultados                                                                                                            |
| `documentos.json`          | los 1000 titulares que crea `descargar.py` (no se entrega)                                                                                                                    |
| `sample-vectors.json`      | caché de los vectores de las 32 preguntas, para no generar los embeddings en cada ejecución (se crea solo)                                                                    |
| `sample-vectors.fail.json` | la caché errónea con vectores de ceros y unos (sin `encodingFormat: "float"`); la guardo como ejemplo del error                                                               |
| `tables/`                  | las 4 tablas de resultados que genera `pnpm lab:08` (se sobrescriben en cada ejecución)                                                                                       |
| `assets/`                  | capturas de las tablas y de la búsqueda con y sin MMR que se usan en `analisis.md`                                                                                            |
| `example/`                 | prácticas previas al lab: `vector-index.ts` (KNN frente a HNSW), `mmr-search.ts` (MMR con LangChain), `distancias.html` (métricas de distancia) y mis apuntes en `learnings/` |

### A tener en cuenta

- `push-data.ts` **borra la colección al empezar**, por eso ningún archivo debe importarlo.
- La ingesta sube 25 titulares cada 10 segundos para no superar el límite del gateway (429).
- Los embeddings se piden con `encodingFormat: "float"`. Sin esa opción, el SDK pide `base64`
  y el gateway devuelve vectores de ceros y unos.
- Qdrant construye el grafo en segundo plano. `config-index.ts` espera a que termine antes de buscar,
  para no medir el grafo anterior.
- Cada vez que se reconstruye el grafo, las conexiones cambian un poco. Por eso el recall puede variar
  algunas centésimas entre ejecuciones, aunque la configuración sea la misma.
- Las latencias incluyen el viaje a Qdrant y los vectores de los resultados, y dependen de lo ocupado
  que esté el ordenador.

### Resultados

Cada tabla cambia una sola variable y deja fijas las demás. Todas usan las mismas 32 preguntas y k = 5.

| Tabla                                                             | Qué cambia                         | Qué se mantiene fijo                |
| ----------------------------------------------------------------- | ---------------------------------- | ----------------------------------- |
| [resultados-hnsw-ef.md](./tables/resultados-hnsw-ef.md)           | `hnsw_ef`: 5, 10, 15, 20           | `m` = 16, `ef_construct` = 100      |
| [resultados-m.md](./tables/resultados-m.md)                       | `m`: 4, 8, 16, 32                  | `ef_construct` = 100, `hnsw_ef` = 5 |
| [resultados-ef_construct.md](./tables/resultados-ef_construct.md) | `ef_construct`: 20, 50, 100, 250   | `m` = 16, `hnsw_ef` = 5             |
| [resultados-mmr.md](./tables/resultados-mmr.md)                   | `diversity`: 0, 0.5, 1 (y sin MMR) | 50 candidatos                       |

Qué significa cada columna:

- `recall`: Recall@5, la proporción de los 5 resultados de la búsqueda exacta que también encuentra HNSW (1 = todos).
- `exactMs` / `hnswMs` / `ms`: latencia media de cada búsqueda en milisegundos, sin contar la generación de embeddings.
- `similarity`: similitud media del coseno entre los 5 resultados (más baja = más variados).

La misma pregunta con y sin MMR:

![Resultados con y sin MMR](./assets/with-without-mmr.webp)

El análisis está en [analisis.md](./analisis.md).

## otros

qué me están pidiendo hacer:

- crear un buscador que pueda tener distintos tipos de búsquedas para comparar entre ellas
  - las búsquedas deben ser:
    - KNN: búsqueda exacta `exact:true` con k = 5
    - ANN: usar HNSW con k = 5 y modificar los parámetros `indexing_threshold` y `full_scan_threshold`
      - Configuarar esta búsqueda con `m`, `ef_construct` y `hnsw_ef` para ver como afectan las velocidades y las preciosiones de la búsqueda
    - MMR: usar este tipo de búsqueda, acostando a 50 registros, con una k = 5 modificando las lambdas en 0, 0.5 y 1.

- ejecutar al menos 20 consultas que tengan las siguientes columnas:
  - latencia media de las búsquedas
  - qué tan acertado ha sido la búsqueda de HNSW (esto se puede comparar con la fuerza bruta porque esta siempre encuentra el resultado exacto)

- KNN y ANN son dos formas de encontrar los vectores más parecidos (fuerza bruta o asociaciones). MMR va después: elige cuáles de esos encontrados te quedas

## assets

- https://ai-tldr.dev/es/learn/embeddings-vector-databases/similarity-search-indexing/hnsw-explained/
