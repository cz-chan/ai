# readme

readme para entender qué hace este example.

[doc de los distintos rags](https://arxiv.org/pdf/2312.10997)

## qué estamos buscando con estos ejemplos

buscamos ejemplificar cómo se construyen los distintos tipos de RAGs que hay:

1. naive -> es el más simple pq solo tiene 2 pasos: retrieval (búsqueda) + respuesta (llm)
2. avanzado -> similar al naive pero añade una fase pre-retrieval y otra post-retrieval
3. agentico / modular ->

**ficheros comunes**:

- `budget.ts`: mide el coste de cada uno de los rags
- `corpus.ts`: donde está la información que se va a hacer el chunking y embedding y la cual se va a usar para hacer el retrieval
- `types.ts`: tipos necesarios que comparten los ejemplos
- `prompts.ts`: donde se encuentran los system prompts, las reglas que rigen los llms

### naive rag (tb llamado 2-step rag)

está dentro de la carpeta `naive` y a su vez se subdivide dependiendo de la herramienta que use para hacer el chunking. si lo hago 'nativo' está en `with-openai` pero si uso langchain en `with-langchain`

dentro de cada uno de estos archivos tenemos:

- `embed-model.{framework}.ts`: creación del modelo de embedding con su respectivo framework. En cada uno tengo tanto los modelos 'originales' con la api key propia y los que usa la academia para tener ambas opciones.
- `search-{framework}.ts`: donde se crean las variables que hacen la búsqueda. dentro de este está:
  - `createInMemorySearch{framework}` que es la función que trabaja de manera local
  - `createPgSearch{framework}` que es la que usa una base de datos apra hacer las búsquedas. en este lab voy a estar usando tanto neon como supabase. ambas estarán usando pgVector ya que son postgreSQL. es una extensión que hay que activar en cada base de datos (CREATE EXTENSION vector;)
- `rag.{framework}.ts`: aquí es donde se crea el rag naive: se crea el embed de la query, se le pasa al modelo el 'system' + contexto (corpus) y se le pasa la query y nos devuelve el answer del modelo + lso chunks que ha revisado (como contexto para entender dónde puede fallar)
- `main.{framework}.ts`: lugar donde se ejecuta el código. aquí se le pasa la query al rag y esperamos la respuesta

**cosas a tener en cuenta sobre los naive rags**:

- implican llamadas innecesarias al vector store -> no hay nada ni nadie que le diga qué está o no por lo que para comprobarlo tiene que ir a revisar. esto se podría solucionar a través de un umbral de similitud que por debajo del cual, no queremos que nos haga el embedding de la query ni la búsqueda.

- como la info está distribuida en distintos chunks, para responder a una pregunta que conlleva varios chunks, necesita recuperar todos aquellos que sea necesario para responderla. el problema es que si aumentamos ese k, el contexto con el que se plante el modelo para responder se ve 'saturado' costando más en computo de input o output pq le está llegando más contenido, y por ende, tiene que revisar más contenido

- en este tipo de búsquedas, los arneses que se usen para crear la búsqueda por similitud pueden dar diferentes valores. cambiar únicamente la función de retrieval, sin tocar el modelo ni el corpus, puede cambiar completamente la calidad de la respuesta.

### advanced / modular rag

en el folder `modular-advanzed` solo están los archivos de cada uno de los frameworks respectivos. En ellos se ejecuta las distintas funciones pre/post retrieval mostrando dónde y cuándo son ejecutadas.

la explicación de cómo funciona está en `pre-post-retrival.openai.ts`
