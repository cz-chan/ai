# Enunciado

## Contexto

**Objetivo:** construir un buscador semántico utilizando el modelo de embeddings `embed` de la academia y Qdrant como base de datos vectorial.

## Actividades a realizar

### Preparación

1. Si no tienes Docker, instálalo siguiendo la documentación oficial.
2. Ejecutar Qdrant en local:

   ```bash
   docker run -d --name qdrant -p 127.0.0.1:6333:6333 -v qdrant_storage:/qdrant/storage qdrant/qdrant
   ```

3. Acceder al dashboard de Qdrant en <http://localhost:6333/dashboard>.
4. Preparar 30 textos cortos de diferentes temáticas.

### Lo que tiene que hacer tu buscador

1. **Generar embeddings.** Utiliza el modelo `embed` de la academia para vectorizar los textos e identificar el número de dimensiones.
2. **Almacenar embeddings.** Crea una colección en Qdrant utilizando la similitud del coseno. Guarda los vectores junto con el texto original y su categoría.
3. **Buscar por significado.** Dada una consulta, devuelve los 3 textos más similares y sus puntuaciones de similitud.
4. **Filtrar por categoría.** Permite limitar los resultados a una temática concreta.
5. **Experimentar.** Prueba búsquedas con sinónimos y consultas sin relación con los textos almacenados.

## 📦 Entregable

Un archivo `.zip` que contenga:

- 💻 Código fuente, conjunto de datos y `README` con instrucciones de ejecución.
- 📸 Capturas del dashboard de Qdrant y de cinco búsquedas.
- 📄 Un archivo `analisis.md` que responda:
  - ¿Qué diferencia hay entre una búsqueda semántica y una búsqueda por palabras clave?
  - ¿Por qué debemos utilizar el mismo modelo para vectorizar los textos y las consultas?
  - ¿Cómo podemos evitar devolver resultados irrelevantes?

## 🔒 Buenas prácticas

- No incluir carpetas de dependencias ni claves de API en el `.zip`.
- Utilizar variables de entorno para las credenciales.
- No utilizar textos con datos personales.
