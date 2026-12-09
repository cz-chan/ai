/*
  aquí queremos leer algún archivo y hacer el chunking (dividir por pedazos)
*/

import path from "node:path";
import { writeFile, readFile } from "node:fs/promises";

import { OpenAIEmbeddings } from "@langchain/openai";
// para usar   necesitas instalar '@langchain/textsplitters'
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

import { QdrantVectorStore } from "@langchain/qdrant";

import { envs } from "../../../../config/envs.ts";
import pg from "pg";

//? PASO 1: CREAR/LEER EL ARCHIVO(S)
// puedo hacerlo así porqeu el document.txt está a la misma profundidad que este 01.ts (donde se hace el import.meta...)
const filePath = path.join(import.meta.dirname, "document.txt");
const content = await readFile(filePath, "utf8");

//? PASO 2: TROCEAR EL TEXTO CON EL SPLITTER
/*
  el splitter de langchain tiene 2 variables que te interesan:
    - chunkSize: tamaño de los trozos (length) medida en caracteres
    - chunkOverlap: la cantidad de caracteres extra de otros (contiguos) chunks que quieres que tenga el chunk
    que estás dividiendo

    el overlap es útil para añadir más contexto a cada uno de los chunks ya que cada uno tiene un significado
    semántico distinto pero al añadirle partes de lso contiguos, puedes expandir dicha semántica y tener algo 
    más de contexto
*/

const splitter = new RecursiveCharacterTextSplitter({
	/*
    este tipo de split depende del CONTEXTO del texto que vas a trocear proqeu algunos contenidos
    son más complejos que otros y teienn una mayor cantidad de explicación y que el entendimiento de
    esta puede depender del contexto anterior y si dicha explicación es muy larga, esos chunks anteriores
    se pueden perder por lo que se podría requerir una mayor cantidad de caracteres en ambas variables
    oi para textos pequeños, con poco contexto y no muy relacionado entre cada parte, puede no ser necesario
    el tener tantos caracteres
  */
	chunkSize: 350,
	chunkOverlap: 48,
});

/*
  lo que hace el splitText es cortar primero por "\n\n" (párrafos) y luego por "\n" pero si el 
  archivo viene con CRLF (como en windows) un párrafo termina en "\r\n\r\n", que no contiene "\n\n" seguido
  por lo que no lo detectaría así que sustituyo esa terminación por una que sí entienda como es '\n'
*/
const chunks = await splitter.splitText(content.replace(/\r\n/g, "\n"));
console.log(`Bloques identificados: ${chunks.length}`);

chunks.forEach((chunk, i) => {
	// cada primer párrafo es el título pero puede no serlo. porqeu lo ideal sería coger
	// los títulos del contenido o de lo qeu va el contexto de esos párrafos y no la primera
	// línea del párrafo, en este caso funciona porque el doc está creado para que lo sea
	const title = chunk.split("\n")[0];
	console.log(`  [Bloque ${i + 1}]: ${title} `);
});

/*
  el createDocument permite añadir METADATOS al documento que estás creando esto puede
  ser útil si en elgún momento quieres filtrar por keywords específicas o por fecha,
  el modelo podría encontrar el docuemnto de un solo vistazo y más rápido
*/
const docs = await splitter.createDocuments(
	[content],
	[{ source: "document.txt", date: new Date().toISOString() }], // metadata a añadir
);

//? PASO 3: GENERACIÓN DE EMBEDDING DEL CHUNK A TRAVÉS DE OPENAI
const embeddingModel = new OpenAIEmbeddings({
	/*
    a nivel eficiencia y coste, este, 09/12/2026, es el mejor de openai.
    no todos los proveedores de ia tiene un embedding model y cada uno de ellos
    aunque sean de la misma compañía, tiene una forma de crear embeddings y unas
    dimensiones concretas por lo que si usar un modelo para hacer el embedding,
    solo podrás añadir y traducir esos embeddings a texto con el mismo modelo.

    si uso ...-3-small de openai solo puedo traducir con ...-3-small, no puedo
    usar ...-3-large aunque sea de openai tb pq cada uno tiene unas configuraciones
    distintas par ahcer las transformaciones
  */
	model: "text-embedding-3-small",
});

// esto es lo que hace el vectorizado
const vector = await embeddingModel.embedDocuments(
	docs.map((doc) => doc.pageContent),
);

// este foreach es un simple log para reprensentar los vectores
docs.forEach((doc, i) => {
	const title = doc.pageContent.split("\n")[0];
	const samples = vector[i] // cojo el array del vector en la posición i (que es otro array)
		.slice(0, 4) // cojo las primeras 4 posiciones del array
		.map((sample) => sample.toFixed(4)) // hago que los decimales se queden en 4
		.join(", ");
	console.log(`[chunk ${i + 1}]: '${title}'`);
	console.log(
		`   -> vector: [${samples}, ...] (${vector[i].length} dimensions)`,
	);
});

await writeFile(
	"src/labs/07/example/01/embedding-file.txt",
	`[${vector}]`,
	"utf8",
);

/*
  como resultado obtengo:

  Bloques identificados: 4
  [Bloque 1]: POLÍTICA DE VACACIONES 
  [Bloque 2]: POLÍTICA DE TELETRABAJO 
  [Bloque 3]: DEVOLUCIONES Y REEMBOLSOS 
  [Bloque 4]: SOPORTE TÉCNICO Y GARANTÍA 
  
    [chunk 1]: 'POLÍTICA DE VACACIONES'
      -> vector: [-0.0050, 0.0458, 0.0400, -0.0217, ...] (1536 dimensions)
    [chunk 2]: 'POLÍTICA DE TELETRABAJO'
      -> vector: [-0.0214, 0.0494, 0.0636, 0.0241, ...] (1536 dimensions)
    [chunk 3]: 'DEVOLUCIONES Y REEMBOLSOS'
      -> vector: [-0.0119, 0.0587, 0.0451, 0.0237, ...] (1536 dimensions)
    [chunk 4]: 'SOPORTE TÉCNICO Y GARANTÍA'
      -> vector: [0.0272, 0.0697, 0.0174, 0.0149, ...] (1536 dimensions)
*/

/*
  la db que voy a usar para crear los embeddings va a ser qdrant pero para 
  proyectos pequeños que están escalando / empezando es mejor tener todo en
  una única db como podría ser postgre y añadir el modulo de pgvector para
  gestionarlo

  poer cunaod aún no tiens millones de peticiones y quieres optimizar la 
  db de vectores, no teine sentido hacer una sobreingeniería y añadir complejidad
  a algo que no sabes si va a funcionar. piensa uqe tienes que mantener 2 dbs
  que se comunican entre sí

  docs: https://docs.langchain.com/oss/javascript/deepagents/rag#store-chunks-and-embeddings-in-vectorstore
*/
const QDRANT_COLLECTION_NAME = envs.QDRANT_COLLECTION_NAME;
const vectorStore = await QdrantVectorStore.fromDocuments(
	docs,
	embeddingModel,
	{
		url: envs.QDRANT_URL,
		apiKey: envs.QDRANT_API_KEY,
		collectionName: QDRANT_COLLECTION_NAME,
		collectionConfig: {
			// esta configuarción del vectors es COMO funciona el openai embedding small 3
			vectors: {
				size: 1536, // dimensiones del modelo
				distance: "Euclid", // cómo se relacionan las distancias entre ellas,
			},
		},
	},
);
console.log(
	` ✅${docs.length} documentos guardados en Qdrant (${QDRANT_COLLECTION_NAME}) `,
);
const questions = "¿cuántos días tengo para devolver una compra?";
const result = await vectorStore.similaritySearch(questions, 2);

console.log(`\n Pregunta: ${questions}`);
for (const doc of result) {
	console.log(` - ${doc.pageContent.replace(/\n/g, " ")}\n`);
}

/*
  este caso de uso es para guardar estos vectores en neon.com ya que sería lo 
  lógico si tienes un producto pequeño y una db ya en neon

  docs: https://neon.com/docs/extensions/pgvector

  1. añadir a la db de postgres la capacidad de usar vectores:
    'CREATE EXTENSION IF NOT EXISTS vector;'
  2. confirmas que se ha instalado bien (debe dar una respuesta con la versión de la extensión vector)
    'SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';'
  3. creas la tabla donde vas a guardar el contenido incluyendo la columna de vector. por ejemplo:
    CREATE TABLE embedding_table (
      id UUID PRIMARY KEY,
      embedding VECTOR(1536) NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL
    );
    !ojo: en la columna para embedding, se llama VECTOR y dentro debes pasarle el número de dimensiones 
    !que va a tener tu vector. en nuestro caso el modelo ...-3-small de openai usa 1536 dimensiones
  4. creo la consulta a la propia dbinsertando los embedding y el propio texto. tengo que insertar
  ambos porque es la única forma gratis de pasar dela consulta de embedding a texto
    await sql(`INSERT INTO embedding_table (id, embedding, content, created_at) VALES ($1, $2, $3, $4), [...]`)
*/
const db = new pg.Pool({ connectionString: envs.DATABASE_URL_VECTORE_STORE });
await db.query(`CREATE TABLE IF NOT EXISTS embedding_table (
      id UUID PRIMARY KEY,
      embedding VECTOR(1536) NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )`);

for (const [i, doc] of docs.entries()) {
	/*
    !por qué tiene que tener esta estructura para hacer el embedding en neon?
    
      !por qué un ciclo for pero con las .entries() y no con un for(const doc of docs){} ?  
        la variable 'vector' es un number[][], es decir, un array de arrays numéricos por lo que
        lo que yo quiero no es el array más alto sino el correspondiente al índice que ocupa la
        iteración que se está haciendo. es decir, busco el vector[i] para el doc concreto de esa iteración
        por lo que necesito usar algún tipo de iterador que me de los índices.
        
        el .map no puedo usarlo porqeu al ser una peticion asíncrona (necesito await) el map lanza
        las x peticiones de golpe sin esperar a qeu la db conteste o se ejecute la query por lo que
        no me sirve. pero un ciclo for_of sí porque este hace la consulta por cada elemento del array
        qeu se va iterando

      !para qué sirve .entries()?
        porque me devuelve un iterados [indice, valor] que puedo usar para recorrer ambos arrays,
        tanto el de docs como el de vector a la vez. el de docs de manera 'natural' porque es el
        propio bucle el que lo itera y en vector de manera 'manual' porque le paso el índice: [i].
        y además, es la forma más limpia que respeta el await

      ! pro qué hace falta .stringlify para la columna de VECTOR?
        es por cómo se envían los datos a postgres porque el driver pg envía cada parámetro ($1, $2…) 
        como texto, y para eso convierte cada valor de JS según su tipo
    
  */
	const parsedVector = JSON.stringify(vector[i]);

	await db.query(
		`INSERT INTO embedding_table IF NOT EXISTS (id, embedding, content) VALUES ($1, $2, $3)`,
		[crypto.randomUUID(), parsedVector, doc.pageContent],
	);
}

console.log((await db.query(`SELECT count(*) FROM embedding_table;`)).rows); // rows: [ { count: '4' } ], ✅

await db.end();
