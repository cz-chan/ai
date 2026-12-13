// qué es MMR, cuándo usarlo y cómo funciona -> ver ./learnings/mmr.md

import { readFile } from "fs/promises";
import path from "path";

import { Document } from "langchain";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";

import { envs } from "../../../config/envs.ts";

const LOCAL_QDRANT_URL = "http://localhost:6333/";
const LOCAL_QDRANT_COLLECTION_NAME = "mmr_search";
const FETCH_K = 8;
const K = 4;
const LAMBDA = 0.5;

const sources = ["web.txt", "faq.txt", "emails.txt", "chat.txt"];

/*
  chunkSize = 200 para que cada tema (párrafo) quede en su propio chunk.

  con chunkSize = 360, cada .txt (~320-370 caracteres) cabía casi entero en UN solo chunk:
    - solo había ~4 chunks en total, así que MMR no tenía nada que diversificar
      (con k = 4 devolvía los mismos 4 que la búsqueda normal)
    - el topic sale de la primera línea del chunk, y los 4 archivos empiezan por
      DEVOLUCIONES, así que todos se etiquetaban así aunque dentro hubiera más temas

  lección: el tamaño del chunk tiene que ir con la unidad de significado (aquí, un tema).
  MMR trabaja con chunks enteros: si un chunk mezcla temas, no puede separarlos.
*/
const splitter = new RecursiveCharacterTextSplitter({
	chunkSize: 200,
	chunkOverlap: 0,
});

const docs: Document[] = [];

for (const file of sources) {
	const content = (
		await readFile(path.join(import.meta.dirname, "files", file), "utf8")
	).replace(/\r\n/g, "\n");

	const chunks = await splitter.createDocuments(
		[content],
		[{ source: file, created_at: new Date().toISOString() }],
	);

	for (const chunk of chunks) {
		chunk.metadata.topic = chunk.pageContent.split("\n")[0]; // el título
	}

	docs.push(...chunks);
}

const embedding = new OpenAIEmbeddings({ model: "text-embedding-3-small" }); // creamos el modelo de embedding

const shop = new QdrantVectorStore(embedding, {
	apiKey: envs.QDRANT_API_KEY,
	url: LOCAL_QDRANT_URL,
	collectionName: LOCAL_QDRANT_COLLECTION_NAME,
	collectionConfig: {
		vectors: {
			size: 1536,
			// distancia: qué es, cómo elegirla y por qué importa -> ver ./learnings/distancias.md
			distance: "Euclid",
		},
	},
}); // hacemos la vectorización con el modelo de embedding

await shop.client
	.deleteCollection(LOCAL_QDRANT_COLLECTION_NAME)
	.catch(() => {});
await shop.addDocuments(docs); // se añaden los vectores a qdrant

//! aquí es donde entra lo distinto de la búsqueda con MMR

type MMROptions = {
	query: string;
	mmr_options: {
		lambda: number;
		k: number;
		fetchK: number;
	};
};

function searchWithMMR(options: MMROptions) {
	const { query, mmr_options } = options;
	return shop.maxMarginalRelevanceSearch(query, {
		k: mmr_options.k,
		fetchK: mmr_options.fetchK,
		/*
      LangChain no calcula MMR: manda este valor a Qdrant como `diversity` y
      Qdrant hace el cálculo en el servidor. `diversity` va al revés que mi lambda:
        - diversity = 0 -> SOLO RELEVANCIA
        - diversity = 1 -> SOLO DIVERSIDAD

      por eso paso 1 - lambda: así sigo pensando en lambda como en la fórmula
      (1 = relevancia) y Qdrant recibe el valor que entiende.

      Qdrant compara los vectores con la distancia configurada en la colección
      (en este caso Euclid).
    */
		lambda: 1 - mmr_options.lambda,
	});
}

async function ask(question: string, context: Document[]) {
	const model = new ChatOpenAI({ model: "gpt-6-luna" });

	const modelResponse = await model.invoke(
		`eres el asistente de una tienda online. Responde en un máximo de cuatro frases cortas usando solo la información del contexto. Si alguna parte de la pregunta no está en el contexto dilo claramente con: "No tengo información sobre...
    
    contexto: ${context.map((doc) => ` - ${doc.pageContent.replace(/\n/g, ": ")}`).join("\n")}
    
    Pregunta: ${question}
    `,
	);

	return modelResponse.content;
}

// Dibuja una tabla con bordes en la consola (`pie`: filas de resumen al final)
function imprimirTabla(
	cabeceras: string[],
	filas: string[][],
	pie: string[][] = [],
) {
	const anchos = cabeceras.map((cabecera, i) =>
		Math.max(
			cabecera.length,
			...[...filas, ...pie].map((fila) => fila[i].length),
		),
	);
	const linea = (izq: string, medio: string, der: string) =>
		izq + anchos.map((ancho) => "─".repeat(ancho + 2)).join(medio) + der;
	const fila = (celdas: string[]) =>
		"│" +
		celdas.map((celda, i) => ` ${celda.padEnd(anchos[i])} `).join("│") +
		"│";

	console.log(linea("┌", "┬", "┐"));
	console.log(fila(cabeceras));
	console.log(linea("├", "┼", "┤"));
	for (const celdas of filas) console.log(fila(celdas));
	if (pie.length > 0) {
		console.log(linea("├", "┼", "┤"));
		for (const celdas of pie) console.log(fila(celdas));
	}
	console.log(linea("└", "┴", "┘"));
}

async function exampleSearchMMR({
	lambda = LAMBDA,
	k = K,
	fetchK = FETCH_K,
} = {}) {
	const question = `antes de comprar un portatil, qué pasa si no me gusta, cuándo llega, cóm pago y qué garantía tiene?`;

	// para la question de arriba, el modelo DEBERÍA tocar los 4 temas
	const topics = ["DEVOLUCIONES", "ENVÍOS", "PAGOS", "GARANTÍA"];

	console.log(`\n=== MMR · búsqueda normal vs MMR ===`);
	console.log(`❓ "${question}"`);
	console.log(`   Temas que necesita la respuesta: ${topics.join(", ")}`);
	console.log(`   fetchK=${fetchK} · k=${k} · λ=${lambda}\n`);

	// se hacen 2 búsquedas para ver la diferencia entre la 'normal' y la MMR
	const normalSearch = await shop.similaritySearch(question, k);
	const mmrSearch = await searchWithMMR({
		query: question,
		mmr_options: {
			fetchK,
			k,
			lambda,
		},
	});

	const summary = (results: Document[]) => {
		// devuelvo el topic que NO está dentro de los docs (sería el que no ha usado)
		const missing = topics.filter(
			(topic) => !results.some((doc) => doc.metadata.topic === topic),
		);

		const covered = topics.length - missing.length;

		return (
			`${covered}/${topics.length} temas` +
			(missing.length > 0 ? ` (falta ${missing.join(", ")})` : " (completo)")
		);
	};

	// Marca los chunks que repiten un tema ya recuperado (huecos desperdiciados)
	const celdas = (results: Document[]) =>
		results.map((doc, i) => {
			const repeated = results
				.slice(0, i)
				.some((previous) => previous.metadata.topic === doc.metadata.topic);
			return `${doc.metadata.topic} · ${doc.metadata.source}${repeated ? "  ← repetido" : ""}`;
		});

	const celdasNormal = celdas(normalSearch);
	const celdasMMR = celdas(mmrSearch);

	console.log("Contexto que recibiría el LLM:");
	imprimirTabla(
		["#", "Búsqueda normal", `Búsqueda MMR (λ=${lambda})`],
		celdasNormal.map((celda, i) => [String(i + 1), celda, celdasMMR[i] ?? ""]),
		[["", summary(normalSearch), summary(mmrSearch)]],
	);

	// Lo que de verdad importa: la respuesta final que recibe el cliente
	console.log("\n🤖 Respuesta del LLM con la búsqueda NORMAL:");
	console.log(await ask(question, normalSearch));

	console.log(`\n🤖 Respuesta del LLM con MMR (λ=${lambda}):`);
	console.log(await ask(question, mmrSearch));
	console.log();
}

await exampleSearchMMR();
