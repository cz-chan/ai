import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";

import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";

import { envs } from "../../config/envs.ts";
import {
	textSchema,
	type AnswerObjSchema,
	type AvailableEmbedModel,
	type FilterSchema,
	type HobbyCategories,
	type QuestionsSchema,
	type QuestionTypes,
	type SearchMode,
} from "./types.ts";

const LOCAL_QDRANT_URL = "http://localhost:6333/";
const LOCAL_QDRANT_COLLECTION_NAME = "activities_db";
const COMMIT_EMBED_MODEL: AvailableEmbedModel = "embed";
const TOP_K = 3;

const splitter = new RecursiveCharacterTextSplitter({
	chunkSize: 360,
	chunkOverlap: 30,
});

const pathData = path.join(import.meta.dirname, "texts.json");
const content = await readFile(pathData, "utf8");

/*
  leer archivos .json tb se puede hacer con readFile pero ese contenido es un string
  por lo que para que el parse del textSchema pueda crearlo y así tener las ventajas
  de TS necesito pasarlo a objetop con JSON.parse
*/
const texts = textSchema.parse(JSON.parse(content));

// creamos el modelo de embedding con las credenciales de commit
const embeddingModel = new OpenAIEmbeddings({
	model: COMMIT_EMBED_MODEL,
	configuration: {
		apiKey: envs.PRACTICE_API_KEY,
		baseURL: envs.PRACTICE_API_URL_OPENAI,
	},
});

/*
  ! de esta manera he podido averiguar que 'embed' tiene 1024 dimensiones
  console.log((await embeddingModel.embedQuery("hola, como estas")).length);
  */
const EMBED_MODEL_DIMENSIONS = 1024;

// esto sería el 'símil' al bucle for_of del 02 pero con .maps ya que aquí
// viene todo de un único lugar y ya están ñas categorías e identificadores creados

const conetnt = texts.map(({ text }) => text);
const metadata = texts.map(({ category, id }) => {
	return {
		category,
		id,
	};
});

/*
  funciona bien porqeu ambos .maps salen de la misma fuente de datos por lo 
  que ambas tienen la estructura que quiero que tenga en la metadata y 
  están en el mimso orden
*/
const docs = await splitter.createDocuments(conetnt, metadata);

const vectorStore = await QdrantVectorStore.fromDocuments(
	docs,
	embeddingModel,
	{
		url: LOCAL_QDRANT_URL,
		collectionName: LOCAL_QDRANT_COLLECTION_NAME,
		collectionConfig: {
			vectors: {
				size: EMBED_MODEL_DIMENSIONS,
				distance: "Cosine", // esto me lo proporciona el enunciado
			},
		},
	},
);

// esta linea la hago para eliminar información duplicada en el store de qdrant y después vulevo a llamar
// la petición para que lo añada y así poder tener todo una única vez, sin duplicados, aunque testee
await vectorStore.client
	.deleteCollection(LOCAL_QDRANT_COLLECTION_NAME)
	.catch(() => {});
await vectorStore.addDocuments(docs);

const answers: AnswerObjSchema = [];

const questions: QuestionsSchema = {
	with_keywords: [
		// temas relacionados con keywords iguales
		"cuánto vale un triple en baloncesto?",
		"qué ingredientes puede llevar una paella de conejo",
		"cómo puedo hacer un pan casero?",
	],
	similar_topic: [
		// temas relacionados pero sin keywords
		"de dónde viene la miel?",
		"qué son las plantas caducifolias?",
		"quiero hacer una competición que sea más exigente que el footing y de aproximadamente 50_000 metros, qué podría hacer?",
	],
	random_topic: [
		// sin temas relacionados
		"qué documentos necesito para salir del país?",
		"quién es perico?",
		"si tuviera un perro que se llamara Perro, podría decir que tengo un Perro perro o un perro Perro?",
	],
};

const natureFilter: HobbyCategories = "nature";

const filterByCategory = (category: HobbyCategories): FilterSchema => {
	return {
		must: [
			{
				key: "metadata.category",
				match: {
					any:
						// any SIEMPRE espera un array, nunca un valor simple
						[category],
				},
			},
		],
	};
};

const search = async (
	question: string,
	top_k: number,
	question_type: QuestionTypes,
	category?: HobbyCategories,
): Promise<void> => {
	const search_mode: SearchMode =
		category !== undefined ? "filtered_vector" : "only_vector";

	const basicSearch = await vectorStore.similaritySearchWithScore(
		question,
		top_k,
		category !== undefined ? filterByCategory(category) : undefined,
	);

	/*
		pongo score y no distance porque al ser cosine puede malentenderse e interpretarse
		al revés de lo que me mide ya que a mayor distancia, más acertado es el resultado
		para el caso de distance: euclid SÍ tiene sentido que le ponga distance porqeu
		a menor distancia, más acertada es la respuesta (más cerca están los vectores)
	*/
	const answer = basicSearch.map(([{ pageContent, metadata }, score]) => {
		return {
			text: pageContent,
			category: metadata.category,
			score: score,
		};
	});

	answers.push({
		question: question,
		question_type: question_type,
		search_mode: search_mode,
		filter_by: category,
		answers: answer,
	});
};

// categorías para testear las llamadas: undefined = sin filtro
const testCategories = [undefined, natureFilter];

/*
//* Buscar por significado. Dada una consulta, devuelve los 3 textos más similares y sus puntuaciones de similitud.

for (const question of questions.with_keywords) {
	const basicSearch = await vectorStore.similaritySearchWithScore(
		question,
		TOP_K,
	);
	const answer = basicSearch.map(([{ pageContent, metadata }, distance]) => {
		return {
			text: pageContent,
			category: metadata.category,
			score: distance,
		};
	});

	answers.push({
		question: question,
		question_type: "with_keywords",
		search_mode: "only_vector",
		answers: answer,
	});
}
*/

/*
//* Filtrar por categoría. Permite limitar los resultados a una temática concreta.

for (const question of questions.with_keywords) {
	const filterByCategory = await vectorStore.similaritySearchWithScore(
		question,
		TOP_K,
		{
			must: [
				{
					key: "metadata.category",
					match: {
						any:
							// any SIEMPRE espera un array, nunca un valor simple
							[natureFilter],
					},
				},
			],
		},
	);

	const answer = filterByCategory.map(
		([{ pageContent, metadata }, distance]) => {
			return {
				text: pageContent,
				category: metadata.category,
				score: distance,
			};
		},
	);

	answers.push({
		question: question,
		question_type: "with_keywords",
		search_mode: "filtered_vector",
		answers: answer,
	});
}

*/

//* Experimentar. Prueba búsquedas con sinónimos y consultas sin relación con los textos almacenados.

/*
	con este bucle de forma automática consigo testear las 3 variables de preguntas que me 
	pide el enunciado con las 3 preguntas dentro de estas añadiendole a todas ellas la capacidad
	de poder o no filtrar por categoria

	y puediendo así tener a traves del writeFile un archivo .json que permite ver cómo los 
	distintos outputs de los vectores con y sin filtros y con temas o no relacionados 
*/
for (const [key, values] of Object.entries(questions)) {
	const questionType = key as QuestionTypes;
	for (const question of values) {
		for (const category of testCategories) {
			await search(question, TOP_K, questionType, category);
		}
	}
}

/*
	necesito desdestructurarlo así como string para que se pueda ver el objeto completo
	sino se vería algo como:
		[
			{
				question: 'cuánto vale un triple en baloncesto?',
				answers: [ [Object], [Object], [Object] ]
			},
			{
				question: 'qué ingredientes puede llevar una paella de conejo',
				answers: [ [Object], [Object], [Object] ]
			},
			{
				question: 'cómo puedo hacer un pan casero?',
				answers: [ [Object], [Object], [Object] ]
			}
		]
	porque el log solo desestructura hasta una profundidad de 2
*/

console.log(JSON.stringify(answers, null, 2));

const outputFile = path.join(import.meta.dirname, "output.json");
await writeFile(outputFile, JSON.stringify(answers, null, 2), "utf8");
