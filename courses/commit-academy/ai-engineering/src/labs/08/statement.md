# Enunciado

## Contexto

**Objetivo:** implementar y comparar diferentes técnicas de búsqueda vectorial con Qdrant: búsqueda exacta (KNN), búsqueda aproximada mediante índices HNSW y diversificación de resultados mediante MMR.

## Actividades a realizar

### Preparación

1. Si no tienes Docker, instálalo siguiendo la documentación oficial.
2. Ejecutar Qdrant en local:

   ```bash
   docker run -d --name qdrant-avanzado -p 127.0.0.1:6333:6333 -v qdrant_avanzado_storage:/qdrant/storage qdrant/qdrant
   ```

3. Acceder al dashboard en <http://localhost:6333/dashboard>.
4. Descargar el conjunto de datos. Utilizaremos 1.000 titulares de noticias del dataset _Colombian Spanish News_.

   Para descargar los datos utilizaremos Python. Si no lo tienes instalado, puedes descargarlo desde su página oficial.

   Instala la dependencia necesaria:

   ```bash
   pip install datasets
   ```

   Crea un archivo `descargar.py` con el siguiente código:

   ```python
   from datasets import load_dataset
   import json

   dataset = load_dataset(
       "hacktoberfest-corpus-es/colmbian_spanish_news",
       split="train",
       streaming=True
   )

   documentos = [
       {
           "id": i,
           "texto": noticia["news_title"],
           "categoria": noticia["category"]
       }
       for i, noticia in enumerate(dataset.take(1000))
   ]

   with open("documentos.json", "w", encoding="utf-8") as f:
       json.dump(documentos, f, ensure_ascii=False, indent=2)

   print(f"Documentos descargados: {len(documentos)}")
   ```

   Ejecuta `python descargar.py` (o `python3 descargar.py`). Se generará un archivo `documentos.json` con los titulares y sus categorías.

   A partir de este punto, puedes desarrollar el laboratorio en Python o TypeScript.

5. Generar los embeddings de los titulares utilizando el modelo `embed` de la academia y almacenarlos en una colección de Qdrant utilizando la similitud del coseno.

### Lo que tiene que hacer tu buscador

1. **Búsqueda exacta (KNN).** Recupera los 5 vectores más cercanos mediante una búsqueda exhaustiva (`exact=True`).
2. **Búsqueda aproximada (ANN).** Recupera los 5 vecinos más cercanos utilizando HNSW. Ajusta los parámetros `indexing_threshold` y `full_scan_threshold` para que Qdrant construya y utilice el índice con este volumen de datos.
3. **Configurar HNSW.** Experimenta con diferentes valores de `m`, `ef_construct` y `hnsw_ef`. Observa cómo afectan a la velocidad y precisión de las búsquedas.
4. **Búsqueda MMR (Maximal Marginal Relevance).** Recupera 5 resultados de entre 50 candidatos, equilibrando relevancia y diversidad. Experimenta con valores de `diversity` de `0`, `0.5` y `1`.
5. **Comparar resultados.** Ejecuta al menos 20 consultas y genera una tabla comparativa con:
   - Latencia media de las búsquedas.
   - Recall@5 de HNSW (proporción de resultados de la búsqueda exacta recuperados por HNSW).
   - Diversidad de los resultados con y sin MMR, medida mediante la similitud media del coseno entre los documentos recuperados.

## 📦 Entregable

Un archivo `.zip` que contenga:

- 💻 Código fuente, **sin** el conjunto de datos, y `README` con instrucciones de ejecución.
- 📸 Capturas de búsquedas con y sin MMR.
- 📊 Tabla comparativa de las diferentes configuraciones.
- 📄 Un archivo `analisis.md` que responda:
  - ¿Qué diferencias existen entre KNN y ANN?
  - ¿Cómo afectan los parámetros de HNSW a la velocidad, precisión y consumo de memoria?
  - ¿Por qué los resultados más similares no siempre son los más útiles?
  - ¿En qué situaciones utilizarías MMR en un sistema RAG?

## 📚 Documentación de referencia

- Qdrant: indexación vectorial HNSW
- Qdrant: búsqueda y relevancia (MMR)

## 🔒 Buenas prácticas

- No incluir las carpetas de dependencias (`.venv`, `node_modules`) ni claves de API en el `.zip`.
- Utilizar variables de entorno para las credenciales.
- Generar los embeddings una sola vez y reutilizarlos durante los experimentos.
- Excluir el tiempo de generación de embeddings al medir la latencia de búsqueda.
