import { QdrantClient } from "@qdrant/js-client-rest";

import {
	LOCAL_QDRANT_COLLECTION_NAME_LAB08,
	LOCAL_QDRANT_URL,
} from "./const.ts";
import { searchHitSchema, type SearchHitSchema } from "./types.ts";
import { buildSample, questions } from "./sample-query.ts";
import { createConfigIndex } from "./config-index.ts";
import { saveTable } from "./save-table.ts";

/*
  si lo importo desde el archivo push-data al llamarla ejecuto completamente 
  el archivo y vuelvo a hacer la reingesta

  import { LOCAL_QDRANT_COLLECTION_NAME_LAB08 } from "./push-data.ts";
*/
// valores por defecti
const RETRIEVE_VECTORS = 5;
const HNSW_EF = 5;

const HNSW_EF_OPTIONS = [5, 10, 15, 20];
const M_OPTIONS = [4, 8, 16, 32];
const EF_CONSTRUCT_OPTIONS = [20, 50, 100, 250];

const LAMBDA_DIVERSITY_OPTIONS = [0, 0.5, 1];

// creación del qdrant client en local
const qdrantClient = new QdrantClient({
	url: LOCAL_QDRANT_URL,
});

/*
	para hacer las consultas necesito hacer que la query pase a vector
	para ello necesito el modelo de embeddings de openai

	después de refactorizar el código, el embeddings aquí no es necesario
	
	const embeddings = new OpenAIEmbeddings({
		model: COMMIT_EMBED_MODEL,
		configuration: {
			apiKey: envs.PRACTICE_API_KEY,
			baseURL: envs.PRACTICE_API_URL_OPENAI,
		},
	});
*/

const average = (numbers: number[]): number => {
	let sum = 0;

	for (const n of numbers) sum += n;

	return Number((sum / numbers.length).toFixed(4));
};

/*
	creo un type común a exact, hnsw y mmr para que devuelvan tanto
	los hits como las latencias correspondientes

	pq este esquema es así:
		hits necesita ser un array pq estoy recuperando 5 vectores por búesuqeda (RETRIEVE_VECTORS)
		sin embargo, el latency es lo que tardan esas 5 recuperaciones por lo que es un número
*/
type SearchReturn = {
	hits: SearchHitSchema[];
	latency: number;
};

//* BÚSQUEDA EXACTA
type ExactOptions = {
	retrieve_vectors?: number; // de esta manera lo hago opcional pero con valor por defecto
};

async function exact(
	queryVector: number[],
	// lo hago de esta forma como un objeto para uqe no dependa de la posiución en la que se envie la option
	{ retrieve_vectors = RETRIEVE_VECTORS }: ExactOptions = {}, // de esta manera lo hago opcional pero con valor por defecto
): Promise<SearchReturn> {
	const start = performance.now();
	const resp = await qdrantClient.query(LOCAL_QDRANT_COLLECTION_NAME_LAB08, {
		limit: retrieve_vectors,
		// si coloco aquí el embedQuery estaría ensuciando la latencia porqeu estaría midiendo 2 cosas a la vez
		// query: await embeddings.embedQuery(query),
		query: queryVector,
		with_payload: true,
		with_vector: true,
		params: {
			exact: true,
		},
	});
	const latency = performance.now() - start;

	const hits = resp.points.map((point) =>
		// puedo hacer esto y me devuelve el tipo que quiero gracias al .transform del esuqema de zod
		searchHitSchema.parse(point),
	);

	return {
		hits: hits,
		latency: latency,
	};
}

//* BÚSQUEDA CON HNSW
type HNSWOptions = {
	// de esta forma no depende la manera en la que envie los parámetros
	retrieve_vectors?: number;
	hnsw_ef?: number;
};
async function hnsw(
	queryVector: number[],
	{
		retrieve_vectors = RETRIEVE_VECTORS, // de esta manera lo hago opcional pero con valor por defecto
		hnsw_ef = HNSW_EF,
	}: HNSWOptions = {},
): Promise<SearchReturn> {
	const start = performance.now();
	const resp = await qdrantClient.query(LOCAL_QDRANT_COLLECTION_NAME_LAB08, {
		limit: retrieve_vectors,
		// si coloco aquí el embedQuery estaría ensuciando la latencia porqeu estaría midiendo 2 cosas a la vez
		// query: await embeddings.embedQuery(query),
		query: queryVector,
		with_payload: true,
		with_vector: true,

		//! la explicación clara de hnsw_ef está en config-index.ts
		params: { hnsw_ef },
	});
	const latency = performance.now() - start;

	const hits = resp.points.map((point) =>
		// puedo hacer esto y me devuelve el tipo que quiero gracias al .transform del esuqema de zod
		searchHitSchema.parse(point),
	);

	return {
		hits,
		latency: latency,
	};
}

// el queryVectors hace la vectorización de todas las queries (32)
const queryVectors = await buildSample(questions);

const recall = (
	exactHits: SearchHitSchema[],
	hnswHits: SearchHitSchema[],
): number => {
	const e_c = exactHits.map((values) => values.metadata.id);
	const h_c = hnswHits.map((values) => values.metadata.id);

	let count = 0;

	for (let i = 0; i < e_c.length; i++) {
		if (h_c.includes(e_c[i])) {
			count += 1;
		}
	}

	// puedo jhacer el length de cualquiera pq ambas usan el mismo array
	return count / e_c.length;
};

// esta línea crea el grafo para hnsw que vamos a usar antes de hacer la búsqueda
// sin ella, fuerza bruta como hnsw buscarán de la misma forma
await createConfigIndex(16, 100);

// calentamiento: abre la conexión y no cuenta en la medida. en caso de no hacerlo,
// la primera medisa siempre sale 5/7x mayor a las demás
await exact(queryVectors[0]);

// lanza las 32 preguntas con un hnsw_ef concreto y devuelve las medias
async function measure(hnsw_ef: number) {
	/* 
	en este array se guadan las medias de todas las llamadas. por lo que si hay 32 queries
	se van a guardar 32 número entre el 0 y 1. por cada 1 conseguido siginifca que tanto
	la búsqueda por hnsw como por fuerza bruta han encontrado las mismas queries, cualquier
	número menor, es que hnsw no las ha encontrado todas.
	y es hnsw porqeu por fuerza bruta, al revisarlas todas, siempre va a dar el máximo posible

	necesito los arrays de latencias para guardar el tiempo de cada búsqueda para poder
	hacer la media con el average cuando haya acabado todo
*/
	const recalls: number[] = [];
	const exactLatencies: number[] = [];
	const hnswLatencies: number[] = [];

	for (const vector of queryVectors) {
		const exactCall = await exact(vector);
		const hnswCall = await hnsw(vector, { hnsw_ef });

		recalls.push(recall(exactCall.hits, hnswCall.hits));
		exactLatencies.push(exactCall.latency);
		hnswLatencies.push(hnswCall.latency);
	}

	return {
		recall: average(recalls),
		exactMs: average(exactLatencies),
		hnswMs: average(hnswLatencies),
	};
}

//* TABLA 1: cambia hnsw_ef, pero el grafo es siempre el mismo
type ResultRow = {
	hnsw_ef: number;
	recall: number;
	exactMs: number;
	hnswMs: number;
};
const hnsw_rows: ResultRow[] = [];

for (const hnsw_ef of HNSW_EF_OPTIONS) {
	const result = await measure(hnsw_ef);
	hnsw_rows.push({ hnsw_ef: hnsw_ef, ...result });
}

console.table(hnsw_rows);
saveTable("resultados-hnsw-ef.md", "Comparativa según hnsw_ef", hnsw_rows);

//* TABLA 2: cambia m, hnsw_ef se mantiene fijo en 5 para que se noten las diferencias
type M_Row = { m: number; recall: number; exactMs: number; hnswMs: number };
const m_rows: M_Row[] = [];

for (const m of M_OPTIONS) {
	await createConfigIndex(m, 100); // reconstruye el grafo con esta m y espera
	const result = await measure(5);
	m_rows.push({ m: m, ...result });
}

console.table(m_rows);
saveTable("resultados-m.md", "Comparativa según m", m_rows);

//* TABLA 3: cambia ef_construct manteniendo m fijo (16, como está por defecto)
//! ojo ef nunca debería ser menor a m (como poco, iguales)
type Ef_Row = {
	ef_construct: number;
	recall: number;
	exactMs: number;
	hnswMs: number;
};
const ef_rows: Ef_Row[] = [];

for (const ef_c of EF_CONSTRUCT_OPTIONS) {
	await createConfigIndex(16, ef_c); // reconstruye el grafo con esta m y espera
	const result = await measure(5);
	ef_rows.push({ ef_construct: ef_c, ...result });
}

console.table(ef_rows);
saveTable(
	"resultados-ef_construct.md",
	"Comparativa según ef_construct",
	ef_rows,
);

//* TABLA 4: comparación con búsqueda MMR cambiando lambda (diversidad) entre 0, 0.5 y 1
type MMROptions = {
	diversity?: number; // lambda = 1 - diversity
	k?: number;
	fetchK?: number;
};
/*
	el enunciado me pide: Recupera 5 resultados de entre 50 candidatos
	por lo que:
		fetchK = 50
		k = 5
		lambda por defecto va a ser 0.5 pero para la tabla va a cambiar
		a lo largo del for_of par acomparar
		aunque para NO CONFUNDIR su valor, voy a poner diversity pq en este caso
		es cuánta diversisdad quiero, 0 = ninguna, 1 = toda. de la otra manera
		se entiende al reves ya que lambda = 1-diversity
*/
async function mmr(
	queryVector: number[],
	{ diversity = 0.5, k = 5, fetchK = 50 }: MMROptions = {},
): Promise<SearchReturn> {
	const start = performance.now();
	// despues de haber 'modificado' la db, vuelvo a hacer la query con la nueva config
	const resp = await qdrantClient.query(LOCAL_QDRANT_COLLECTION_NAME_LAB08, {
		limit: k, // cuántos elementos devuelve
		query: {
			nearest: queryVector,
			mmr: {
				diversity: diversity,
				candidates_limit: fetchK,
			},
		},
		with_payload: true,
		with_vector: true,
	});
	const latency = performance.now() - start;

	const hits = resp.points.map((point) =>
		// puedo hacer esto y me devuelve el tipo que quiero gracias al .transform del esuqema de zod
		searchHitSchema.parse(point),
	);

	return {
		hits,
		latency: latency,
	};
}

/*
	========== medición para saber cómo de variados son los cosenos entre las búsquedas
*/

// cuánto se parecen dos vectores. qdrant los guarda con longitud 1, así que
// el coseno es multiplicar posición a posición y sumar
const cosine = (a: number[], b: number[]): number => {
	let sum = 0;
	for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
	return sum;
};

// compara los 5 resultados entre sí, de dos en dos (10 parejas), y hace la media
const averageSimilarity = (hits: SearchHitSchema[]): number => {
	const similarities: number[] = [];

	for (let i = 0; i < hits.length; i++) {
		// empieza en i + 1 para no repetir parejas ni comparar uno consigo mismo
		for (let j = i + 1; j < hits.length; j++) {
			similarities.push(cosine(hits[i].vector, hits[j].vector));
		}
	}

	return average(similarities);
};

// lanza las 32 preguntas con una búsqueda y devuelve las medias
async function measureDiversity(
	search: (vector: number[]) => Promise<SearchReturn>,
) {
	const similarities: number[] = [];
	const latencies: number[] = [];

	for (const vector of queryVectors) {
		const { hits, latency } = await search(vector);
		similarities.push(averageSimilarity(hits));
		latencies.push(latency);
	}

	return { similarity: average(similarities), ms: average(latencies) };
}

type DiversityRow = { search: string; similarity: number; ms: number };
const diversityRows: DiversityRow[] = [];

// sin MMR: la referencia para comparar
diversityRows.push({ search: "sin MMR", ...(await measureDiversity(exact)) });

for (const diversity of LAMBDA_DIVERSITY_OPTIONS) {
	const result = await measureDiversity((vector) => mmr(vector, { diversity }));
	diversityRows.push({ search: `MMR ${diversity}`, ...result });
}

console.table(diversityRows);
saveTable("resultados-mmr.md", "Diversidad con y sin MMR", diversityRows);

//* screenshot: la misma pregunta con y sin MMR
const demoQuestion = "pobreza y desempleo en Colombia";
const demoVector = queryVectors[questions.indexOf(demoQuestion)];

const withoutMMR = await exact(demoVector);
const withMMR = await mmr(demoVector, { diversity: 0.5 });

console.log(`\nPregunta: ${demoQuestion}`);
console.log("\nSIN MMR");
for (const hit of withoutMMR.hits) console.log(" -", hit.content);
console.log("\nCON MMR (diversity 0.5)");
for (const hit of withMMR.hits) console.log(" -", hit.content);
