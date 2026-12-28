# Enunciado

**Objetivo:** construir un agentic RAG con el bucle del agente escrito a mano, compararlo con un naive RAG sobre las mismas preguntas y decidir con números cuándo compensa.

Programa en Python o TypeScript, a mano o con ayuda de una IA: lo importante es que entiendas el concepto y cómo funciona. Las funciones van en inglés (`run_agent` en Python, `runAgent` en TypeScript).

## Actividades a realizar

### Preparación

1. Crear una carpeta `laboratorio-agentic-rag` e instalar la librería oficial de OpenAI y la que carga el `.env`:

   - **Python:** crear el entorno, activarlo e instalar las dependencias:

     ```bash
     python3 -m venv .venv
     # activar el entorno
     pip install openai python-dotenv
     ```

   - **TypeScript:**

     ```bash
     npm init -y
     npm pkg set type=module
     npm install openai dotenv
     npm install --save-dev tsx
     ```

2. Crear el archivo `.env` con tu clave del curso:

   ```env
   OPENAI_API_KEY=<tu clave del curso>
   OPENAI_BASE_URL=https://ai.commitacademy.io/v1
   MODELO=fast
   MODELO_EMBEDDING=embed
   ```

### El corpus

Inventa una empresa pequeña (una academia, un gimnasio, una tienda...) y escribe entre 8 y 12 documentos cortos, de uno o dos párrafos. Tiene que ser inventada: así el modelo no puede saber nada de ella, y cualquier dato correcto que dé tiene que venir de tus documentos.

Cada documento tiene `id`, `titulo`, `fuente`, `fecha` y `texto`. Entre ellos tiene que haber, a propósito:

- **Una cadena de tres documentos:** un dato que solo se responde enlazando los tres. Por ejemplo, el catálogo dice qué proveedor tiene un producto, otro documento da la garantía de esa pieza y otro dice dónde fabrica ese proveedor.
- **Un documento escrito con vocabulario formal** sobre algo que la gente pregunta de forma coloquial ("reembolso" frente a "me devolvéis el dinero").

Con un documento por chunk basta.

### Lo que tiene que hacer tu código

1. **Un buscador en memoria:** calcula los embeddings una vez y guárdalos en `indice.json`. `search(consulta, k)` devuelve los `k` chunks más parecidos con `id`, `titulo`, `fuente`, `fecha`, `texto` y `similitud` (similitud coseno: más es mejor).
2. **Un naive RAG de referencia:** `answerQuestion(search, pregunta, k)` busca una vez con `k=3` y responde con ese contexto.
3. **El agentic RAG:** `runAgent(search, pregunta)`:
   - Le da al modelo una herramienta `buscar_documentacion(consulta)` que devuelve 2 chunks con su `id`.
   - Con un system prompt que diga cuándo buscar y cuándo no.
   - Con un límite de 5 iteraciones. Si se agota, no inventa una respuesta: devuelve un aviso claro.
4. **Una traza por consulta**, en `trazas.json`, para los dos sistemas:
   - la pregunta
   - el sistema (`naive` o `agentic`)
   - cada búsqueda con su consulta y los ids que devolvió
   - el número de llamadas al modelo
   - los tokens de entrada y salida sumando todas las llamadas
   - la latencia total
   - la respuesta

### Dos pistas

> - Un mismo mensaje del modelo puede traer varias `tool_calls`. Recórrelas todas y responde a cada una con su `tool_call_id`, o la siguiente llamada fallará.
> - Pasa `encoding_format: "float"` al pedir los embeddings. Con el formato por defecto, el servicio del curso devuelve vectores que no sirven.

## 📦 Entregable

El estudiante deberá enviar un archivo `.zip` que contenga:

- 💻 El código fuente, el corpus y un README breve con cómo ejecutarlo.
- 📄 El archivo `trazas.json` con las ejecuciones.
- 📄 Un archivo con:
  - Una tabla con una fila por pregunta y sistema: búsquedas (mínimo y máximo de las tres ejecuciones), llamadas al modelo, tokens totales, latencia media y si la respuesta fue correcta.
  - Para tu empresa, ¿qué preguntas mandarías al naive RAG y cuáles al agente? Justifícalo con la tabla.

## 🔒 Buenas prácticas

- No incluir el `.env` ni las carpetas de dependencias (`.venv`, `node_modules`) en el `.zip`.
- No mostrar la clave en capturas ni en las trazas.
- Calcular los embeddings una sola vez y reutilizar `indice.json`.
