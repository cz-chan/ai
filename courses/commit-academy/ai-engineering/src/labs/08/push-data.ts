import { OpenAIEmbeddings } from "@langchain/openai";
import type { Document } from "langchain";
import { QdrantVectorStore } from "@langchain/qdrant";

import colombian_news from "./documentos.json" with { type: "json" };

import { envs } from "../../config/envs.ts";
import type { ColumbianSpanishNewsSchema, VectorSchema } from "./types.ts";
import {
	COMMIT_EMBED_MODEL,
	EMBED_MODEL_DIMENSIONS,
	LOCAL_QDRANT_COLLECTION_NAME_LAB08,
	LOCAL_QDRANT_URL,
} from "./const.ts";
// si la exporto desde aquí hago reingesta cada vez que la llamen porq se ejecuta too el archivo
// export const LOCAL_QDRANT_COLLECTION_NAME_LAB08 = "news_db";

const docs: Document[] = []; // variable donde se van a guardar los chunks antes de hacer el push a qdrant

//* 1º creas la conexión al modelo de embeddings a usar: Embed
const embeddingModel = new OpenAIEmbeddings({
	/*
		el gateway (LiteLLM + Bedrock) limita cuántos textos se procesan en poco
		tiempo, no cuántas peticiones HTTP se hacen. por defecto OpenAIEmbeddings
		usa batchSize 512 y maxConcurrency 2: los 1000 titulares salen casi a la vez
		y el gateway responde 429 (too many requests).
		subir el batchSize no lo arregla, solo concentra la carga en una petición.
		lo que funciona es repartirla en el tiempo: lotes pequeños y de uno en uno.
	*/
	// batchSize: 1001, // esto en 1001 no serviría de nada
	model: COMMIT_EMBED_MODEL,
	configuration: {
		apiKey: envs.PRACTICE_API_KEY,
		baseURL: envs.PRACTICE_API_URL_OPENAI,
	},
	/*
		!por qué ha hecho falta el encodingFormat: 'float'?

			si no lo pongo, la librería de openai pide los vectores en "base64" por defecto y es una
			buena forma y funciona, ya que es	solo una forma más compacta de ENVIAR los mismos decimales.

			el problema es que el gateway (LiteLLM) traduce ese "base64" a "binary" al hablar con
			Bedrock, y "binary" es OTRO vector: solo guarda ceros y unos, por lo que se pierde
			casi toda la información (he dejado dicho documento como pueba: sample-vectors.fail.json)
				- con float:  -0.065, 0.088, -0.053, 0.023...   (correcto)
				- sin float:   0, 1, 0, 1...                    (incorrecto)

			! no da ningún error: siguen siendo 1024 números y qdrant los acepta, así que los
			! resultados parecen buenos. solo lo vi al mirar los vectores por dentro

			tiene que estar igual aquí y en sample-query.ts: si los titulares y las preguntas
			tienen formatos distintos, no se pueden comparar bien

			al añadir float permite que los vectores tengan la forma que deberían tener por defecto
			con sus número positivos y negativos y sus respectivos decimales
	*/
	encodingFormat: "float",
});

//* 2º creas la vectore store de qdrant
const vectorStore = new QdrantVectorStore(embeddingModel, {
	url: LOCAL_QDRANT_URL,
	collectionName: LOCAL_QDRANT_COLLECTION_NAME_LAB08,
	collectionConfig: {
		vectors: {
			size: EMBED_MODEL_DIMENSIONS,
			distance: "Cosine", // esto me lo proporciona el enunciado
		},
	},
});

//* 3º limpio la db para evitar duplicados en caso de hacer pruebas
await vectorStore.client
	.deleteCollection(LOCAL_QDRANT_COLLECTION_NAME_LAB08)
	.catch(() => {});

//* 4º pasamos del esquema que viene en huggingface al que nuestra db entiende
function normalize(data: ColumbianSpanishNewsSchema[]): VectorSchema[] {
	const normalizeData = data.map(({ texto, categoria, id }) => ({
		id: id,
		text: texto,
		category: categoria,
	}));

	return normalizeData;
}

//* 5º hacemos el chunking de los distintos datos
/*
	no hace falta hacer ningún tipo de split de los chunks ya que esta técnica
	se suele hacer para la obtención de fragmentos de texto pequeños para qeu sea
	más fácil la ingesta en la db, la transformación a vector y la posterior
	búsqueda porque el texto es muy largo y/o abarca distintos temas

	otra consecuencia de hacer el split sería la problemática con los ids de 
	los distintos registros ya que se partirían y tendrían nuevos o tendría que 
	revisar estos nuevos registros.

	const splitter = new RecursiveCharacterTextSplitter({
		chunkSize: 200,
		chunkOverlap: 0,
	});

	lo que sí tengo que hacer es normalizar para pasar de categoria a category y
	convertir el objeto que me devuelve en algo que pueda entender Document con 
	pageContent e introducir en la metadata el category y el id
*/
const normalizedData = normalize(colombian_news);
const data = normalizedData.map((value) => {
	const { text, category, id } = value;

	return {
		pageContent: text,
		metadata: { id: id, category: category, created_at: new Date() },
	};
});

// necesito el spread para 'desempaquetar' el array data y pasarlo como objetos
// y que el propio docs cree el array sino sería: [ [ {...} ] ]
docs.push(...data);

//* 6º hacemos el push la única vez que lo vamos a hacer para que podamos usarlo de
// forma continua en esta práctica sin tener que hacer reingesta constantemente

/*
	no puedo ejecutar el addDocuments de esta manera porque el embed de openai no 
	permite estos 1000 de golpe por lo que tengo que ir troceándolos de un máximo de 
	50/100 para que el rate limit no salte a través de un batch size

	await vectorStore.addDocuments(docs);
*/

/*
	a la hora de hacer el ingest he tenido varios problemas de rate limit (429) por culpa de 
	LiteLLM por eso he tenido que bajar la cuota que se sube a 25 archivos y dándole una
	pausa de 10s entre subidas ya que sino saltaba.

	un batch de 1000 de golpe es inviable. he ido probando bajando el bach a 500, 200, 100
	e incluso 50 sin sleep y no iba, al añadir el sleepo, con baches demasiados altos tampoco
	funcionaba pq la limitante es el ritmo: textos / tiempo por lo que he tenido que disminuir
	el bach size a 25 y aumentar el sleep a unos 10 segundos.

	dando como resultado, una ingesta de 1000 archivos en: 8:25.750 (m:ss.mmm) 🫠
*/
const BATCH_SIZE = 25;

async function sleep(ms: number) {
	return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

console.time("ingesta"); // para calcular lo que tarda la ingesta en total
for (let i = 0; i < docs.length; i += BATCH_SIZE) {
	await vectorStore.addDocuments(docs.slice(i, i + BATCH_SIZE));
	await sleep(10_000);
	console.log(`subidos ${i + BATCH_SIZE} de ${docs.length}`);
}
console.timeEnd("ingesta");
