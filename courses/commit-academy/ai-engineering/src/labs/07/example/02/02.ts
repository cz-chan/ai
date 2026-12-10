import path from "path";
import { readFile } from "fs/promises";

import { Document } from "langchain";

import { envs } from "../../../../config/envs.ts";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";

const QDRANT_COLLECTION_NAME = envs.QDRANT_COLLECTION_NAME;
const QDRANT_URL = envs.QDRANT_URL;

const folderPath = path.join(import.meta.dirname, "docs");

//! TANTO STOPWRODS COMO TOKENIZE FORMAN PARTE DEL EJECICIO PARA SEARCH CON KEYWORDS PERO
//! NECESITO COLOCARLO AQUÍ PARA PODER APLICAR SU FUNCINALIDAD A LA HORA DE CREAR LA METADATA
//! DE CADA UNO DE LOS CHUNKS
/*
	necesito un STOPWORDS porque como voy a buscar por keywords, necesito eliminar aquellas
	palabras que puedan estar inlcuidas en todas las queries o texto y que simplemente sean
	ruido para quedarme solo con las 'main' words o con aquellas que aporten un significado
	real a la conversación. por ejemplo 'cual es mi factura' -> se quedaría con: factura 
	como keyword clave para filtrar
	
	van siempre en minúsculas para normalizarlas y se hace en un Set/Map porqeu la búsqueda con
	.has() es directa vs un Array que es .includes() y recorre el array uno a uno, con .has va
	directo
*/
const STOPWORDS = new Set([
	"el",
	"la",
	"los",
	"las",
	"un",
	"una",
	"unos",
	"unas",
	"lo",
	"de",
	"del",
	"a",
	"al",
	"en",
	"con",
	"por",
	"para",
	"sin",
	"sobre",
	"entre",
	"hasta",
	"desde",
	"y",
	"o",
	"u",
	"e",
	"ni",
	"pero",
	"que",
	"si",
	"no",
	"como",
	"cuando",
	"donde",
	"cual",
	"cuales",
	"cuanto",
	"cuantos",
	"cuantas",
	"mi",
	"mis",
	"tu",
	"tus",
	"su",
	"sus",
	"me",
	"te",
	"se",
	"nos",
	"le",
	"les",
	"yo",
	"es",
	"son",
	"esta",
	"estan",
	"hay",
	"ha",
	"he",
	"tengo",
	"puedo",
	"este",
	"esto",
	"esa",
	"ese",
	"eso",
	"muy",
	"mas",
	"ya",
	"tambien",
]);

function tokenize(text: string): string[] {
	return (
		text
			.toLowerCase() // a minusculas
			.trim() // quito espacios en blanco
			.normalize("NFD") // separa las letras de sus marcas/puntuaciones: tildes, dieresis...
			.replace(/[\u0300-\u0302\u0304-\u036f]/g, "") // elimina los caracteres que son tildes y dieresis (la ñ se queda)
			.normalize("NFC") // vuelve a juntar el caracter n +  \u0303 en ñ
			// corta por palabras. cuando no encuentre caracteres que sean a-z (incluyendo ñ) y 0-9, cortará
			.split(/[^a-z0-9ñ]+/)
			.filter((word) => word.length > 0 && !STOPWORDS.has(word))
	);
	// este último filtra espacios vacios y si la palabra NO está dentro del STOPWORDS
}

/*
  el filtrado de estos archivos se puede hacer de manera automática a través de un LLM pidiéndole que revise todos 
  los archivos de una empresa pro ejemplo, y que los categorize según ella considere o según unas categorías ya
  establecidas por el humano o incluso que sea el humano el que haga este trabajo de fultrado para evitar errores

	añado keywords a cada archivo para después usarlo en el search with keywords pero esto se ha 
	añadido a posteriori
*/
const files = [
	{
		file: "clients.txt",
		category: "clients",
		// keywords escritas como las pondría el usuario en su pregunta (incluye variantes: devolver/devolución)
		keywords: [
			"devolver",
			"devolución",
			"devoluciones",
			"reembolso",
			"compra",
			"envío",
			"envíos",
			"pedido",
			"entrega",
			"paquete",
			"seguimiento",
		],
	},
	{
		file: "hr.txt",
		category: "hr",
		keywords: [
			"vacaciones",
			"días",
			"empleado",
			"teletrabajo",
			"remoto",
			"oficina",
			"presencial",
			"horario",
			"recursos",
			"humanos",
		],
	},
	{
		file: "support.txt",
		category: "support",
		keywords: [
			"soporte",
			"técnico",
			"garantía",
			"incidencia",
			"avería",
			"reparación",
			"rotura",
			"defecto",
			"chat",
			"atención",
		],
	},
	{
		file: "billin.txt",
		category: "billin",
		keywords: [
			"factura",
			"facturas",
			"facturación",
			"pago",
			"pagos",
			"fiscales",
			"tarjeta",
			"transferencia",
			"descuento",
			"suscripción",
			"anual",
			"mensual",
		],
	},
];

const docs: Document[] = [];

const splitter = new RecursiveCharacterTextSplitter({
	chunkSize: 360,
	chunkOverlap: 30,
});

// este bucle itera cada uno de los contenidos que hay en files y va creando los distintos chunks
// y añadíendolos al docs que es el array donde están todos los chunks juntos
for (const { file, category, keywords } of files) {
	// se lee el archivio y se remplaza los saltos de linea de windows por los '\n'
	const content = (await readFile(path.join(folderPath, file), "utf8")).replace(
		/\r\n/g,
		"\n",
	);

	/*
		preceso de chunking + metadata

		el resultado de chunks + metadata que se va a guardar en docs es:
		[
			{
				pageContent: "Política de vacaciones\nCada empleado tiene 23 días...",
				metadata: {
					source: "hr.txt",
					category: "hr",
					created_at: "2026-12-10T10:00:00.000Z",
					// lo añade el splitter y es dónde está el chunk dentro del texto original
					loc: { lines: { from: 1, to: 6 } },  
					section: "Política de vacaciones",   // lo añades tú en el for
				},
				id: undefined, // opcional, Qdrant genera uno
			},
			{
				pageContent: "...siguiente trozo de hr.txt",
				metadata: { source: "hr.txt", category: "hr", created_at: "...", loc: {...}, section: "..." },
			},
			...
		]
	*/
	const chunks = await splitter.createDocuments(
		[content],
		[
			{
				source: file,
				category: category,
				keywords: keywords.flatMap((key) => tokenize(key)), // para búsqueda con key
				// keywords: keywords.flatMap(tokenize), // sería lo mismo que arriba pero simplificado
				created_at: new Date().toISOString(),
			},
		],
	);

	// guardado de cada primera línea de cada chunk como título
	for (const chunk of chunks) {
		// el .section no existe pero lo estoy asignando como la primera línea del pageContent
		chunk.metadata.section = chunk.pageContent.split("\n")[0];
	}

	docs.push(...chunks);
}

// ahora se hace el embedding y el guardado en qdrant

// instancia donde se genera el embedding
const embeddings = new OpenAIEmbeddings({ model: "text-embedding-3-small" });

// instancia donde se genera el vector
const vectorStore = new QdrantVectorStore(embeddings, {
	apiKey: envs.QDRANT_API_KEY,
	url: QDRANT_URL,
	collectionName: QDRANT_COLLECTION_NAME,
	collectionConfig: {
		vectors: {
			// dimensiones del model: "text-embedding-3-small"
			size: 1536,
			// forma de medir la precisión: menor distancia = más cerca = más preciso (no es la única forma)
			distance: "Euclid",
		},
	},
});

// esta linea solo es para limpiar toda la db de qdrant para no tener duplicados al ejecutar varias veces
await vectorStore.client
	.deleteCollection(QDRANT_COLLECTION_NAME)
	.catch(() => {});

// añadimos los documentos a la db de qdrant
await vectorStore.addDocuments(docs);

// índice de payload para poder filtrar por keywords (Qdrant Cloud lo exige en strict mode)
// va DESPUÉS de addDocuments: la colección se borra al inicio y addDocuments la vuelve a crear
await vectorStore.client.createPayloadIndex(QDRANT_COLLECTION_NAME, {
	field_name: "metadata.keywords", // misma ruta que la "key" del filtro
	field_schema: "keyword", // tipo "keyword" = valores de texto exactos, sirve para match value/any
	wait: true, // espera a que el índice esté listo antes de seguir con las búsquedas
});

//! AQUÍ ES DONDE ESTÁ EL ASUNTO: LA BÚSQUEDA
/*
	van a existir siempre distintos tipos de estrategias para esta búsqueda:
	distintps algoritmos, top_k, o distintas distancias... pero la clave para
	saber cuál es mejor es práctica y error y probar durante X semanas, ver las
	analíticas y decidir si son lo suficientemente buenas y necesitas probar otras
	formas.

	cada caso de uso y forma de los datos tendrá una mejor o peor forma de hacer
	la búsqueda
*/

//* BÚSQUEDA BÁSICA
console.log("=========== búsqueda básica por similitud de vector");
const basicSearch = await vectorStore.similaritySearch(
	"cuántos días tengo para devolver una compra?", // esta podría ser la query del usuario
	/*
    este es el top_k: se refiere a la cantidad de elementos más cercanos a la 
    pregunta que tiene que devolver. cuantos más elementos, mayor accuracy pero 
    más coste en tiempo y token ya uqe le require de más data y computo
	*/
	2,
);
for (const doc of basicSearch) {
	console.log(` - [${doc.metadata.category}] ${doc.metadata.section}`);
}

//* BÚSQUEDA CON SCORE
/*
  este humbral de distancia es la distancia euclídea ('linea recta') que estás aceptando como 
  resultado válido y cada modelo de embedding tiene unos umbrales.

  para ...-3-small de openai las distancias van del 0,00 al 1,41 aprox. donde:
    - 0,00 -> son textos idénticos
    - 0,7 -> podría ser temas similares/iguales con relación (pasan el filtro)
    - >1,25 -> el tema no tiene relación alguna (se descartan para no pasar basura al LLM) 

  ! este numero se calibra haciendo prueba/error
*/
console.log("=========== búsqueda con umbral de distancia");

const DISTANCE_THRESHOLD = 1.15; // margen de tolerancia

const questions = [
	"cómo cambio los datos fiscales de mi factura?",
	"cómo se fabrica un zapato?",
];

// bucle para sacar las distancias y descartar aquellas que sí son buenas vs las que no
for (const question of questions) {
	const withScore = await vectorStore.similaritySearchWithScore(
		question.toLowerCase().trim(),
		2,
	);

	// solo quiero que devuelva aquellos que tienen un umbral menor (son los correctos)
	const correct = withScore.filter(
		([, distance]) => distance <= DISTANCE_THRESHOLD,
	);

	console.log(` ❓ preguntas: ${question} `);
	if (correct.length === 0) {
		console.log(
			` Noy hay resultados relevantes porque todos sobrepasan el umbral (${DISTANCE_THRESHOLD})`,
		);
		for (const [doc, distance] of withScore) {
			console.log(
				`    descartado (${distance.toFixed(3)}) [${doc.metadata.category}] ${doc.metadata.section}`,
			);
		}
	} else {
		for (const [doc, distance] of correct) {
			console.log(
				`   ✅ (${distance.toFixed(3)}) [${doc.metadata.category}] ${doc.metadata.section}`,
			);
		}
	}
}

//* BÚSQUEDA CON FILTROS DE METADATA (con must/ must_not)
/*
	este tipo de búsqueda restringe la búsqueda por categoria (en mi caso) o 
	cualquier tipo de metadata que se haya colocado en el documento antes de 
	que devuelva los resultados más cercanos.

	1o va el filtro -> 2o la búsqueda vectorial
	en @langchain/qdrant guarda el 'doc.metadata' en 'metadata.<campo>

	! EL GRAN PROBLEMA DE ESTE MÉTODO ES EL VOCABULARY MISMATCH porque dependo
	! de cómo el usuario haga la pregunta y cómo esté redactado el texto porque:
	! como devuelvo X != como se devuelve X != quiero devolver X != como hacer devoluciones de X
*/
console.log("======== búsuqeda con filtros de metadata");
/*
	para hacer la búsqueda por keywords hay distintos pasos que teines que seguir:

		1. crear un Set de palabras vacias para eliminar y así quedarte solo con aquellas
		que tienen un significado potente
		2. normalizar el texto: cuando se hace este tipo de búsquedas, se busca por palabra
		EXACTA por lo que -> factura != Factura != FACTURA != factura? <- hay que normalizarlo
		y lo mismo pasaría con las tildes
		3.
*/

/*
	necesito un STOPWORDS porque como voy a buscar por keywords, necesito eliminar aquellas
	palabras que puedan estar inlcuidas en todas las queries o texto y que simplemente sean
	ruido para quedarme solo con las 'main' words o con aquellas que aporten un significado
	real a la conversación. por ejemplo 'cual es mi factura' -> se quedaría con: factura 
	como keyword clave para filtrar
	
	van siempre en minúsculas para normalizarlas y se hace en un Set/Map porqeu la búsqueda con
	.has() es directa vs un Array que es .includes() y recorre el array uno a uno, con .has va
	directo

	! esto ⬇️ ahora vive arriba del todo para crear los filtros en la metadata
	const STOPWORDS = new Set([
		"el",
		"la",
		"los",
		"las",
		"un",
		"una",
		"unos",
		"unas",
		"lo",
		"de",
		"del",
		"a",
		"al",
		"en",
		"con",
		"por",
		"para",
		"sin",
		"sobre",
		"entre",
		"hasta",
		"desde",
		"y",
		"o",
		"u",
		"e",
		"ni",
		"pero",
		"que",
		"si",
		"no",
		"como",
		"cuando",
		"donde",
		"cual",
		"cuales",
		"cuanto",
		"cuantos",
		"cuantas",
		"mi",
		"mis",
		"tu",
		"tus",
		"su",
		"sus",
		"me",
		"te",
		"se",
		"nos",
		"le",
		"les",
		"yo",
		"es",
		"son",
		"esta",
		"estan",
		"hay",
		"ha",
		"he",
		"tengo",
		"puedo",
		"este",
		"esto",
		"esa",
		"ese",
		"eso",
		"muy",
		"mas",
		"ya",
		"tambien",
	]);
	
	function tokenize(text: string): string[] {
		return (
			text
				.toLowerCase() // a minusculas
				.trim() // quito espacios en blanco
				.normalize("NFD") // separa las letras de sus marcas/puntuaciones: tildes, dieresis...
				.replace(/[\u0300-\u0302\u0304-\u036f]/g, "") // elimina los caracteres que son tildes y dieresis (la ñ se queda)
				.normalize("NFC") // vuelve a juntar el caracter n +  \u0303 en ñ
				// corta por palabras. cuando no encuentre caracteres que sean a-z (incluyendo ñ) y 0-9, cortará
				.split(/[^a-z0-9ñ]+/)
				.filter((word) => word.length > 0 && !STOPWORDS.has(word))
		);
		// este último filtra espacios vacios y si la palabra NO está dentro del STOPWORDS
	}
*/
async function keywordSearch(question: string, k: number) {
	if (question === "") {
		throw new Error("Tienes que hacer una preguunta válida.");
	}

	// tokenizamos la pregunta para que tenga la misma semántica que las keywords
	const tokenizeQuestion = tokenize(question);

	// para la búsqueda con score y keywords necesitas pasarle el must
	// que busco por la metadata keywords y que hgafa match con cualquiera
	// de las pañlabras de la question
	const search = await vectorStore.similaritySearchWithScore(question, k, {
		must: [{ key: "metadata.keywords", match: { any: tokenizeQuestion } }],
	});

	// filtramos por distancia, para eso la hemos usardo en similaritySearchWithScore
	// sino solo sería similaritySearch
	const correct = search.filter(
		([, distance]) => distance <= DISTANCE_THRESHOLD,
	);

	// si no viene vacio es que ha encontrado una similitud, en caso de no haberlo hecho
	// hacemos una búsqueda SIN keywords porque al ser una búsqueda que puede variar el
	// tipo de words (question) con las que se busca o las que existen en los archivos,
	// hacemos un segundo filtro pero solo con la distancia, sin keywords y verificamos
	// si hay length en el array o si no
	if (correct.length > 0) {
		return { result: correct, usedFilter: true };
	}

	const regularSearch = await vectorStore.similaritySearchWithScore(
		question,
		k,
	);
	const correctRegularSearch = regularSearch.filter(
		([, distance]) => distance <= DISTANCE_THRESHOLD,
	);

	if (correctRegularSearch.length > 0) {
		return { result: correctRegularSearch, usedFilter: false };
	}

	return {
		result: [],
		usedFilter: false,
	};
}

for (const question of questions) {
	// desestructuramos los dos campos que devuelve keywordSearch. estos campos
	// son lo que yo he decidodo que tenga. pero para que ts me ayude debería poner
	// algo como as {result, userdFilter} con sus respectivos tipos
	const { result, usedFilter } = await keywordSearch(question, 2);

	console.log(`❓ ${question}`);
	// el flag dice qué camino se usó: tags o búsqueda vectorial normal
	console.log(
		usedFilter ? "   🔑 filtro por keywords" : "   ↩️  sin filtro (fallback)",
	);

	if (result.length === 0) {
		console.log(
			`   no hay resultados relevantes (se ha superado el umbral ${DISTANCE_THRESHOLD})`,
		);
		continue; // pasa a la siguiente pregunta
	}

	// cada elemento es un par [documento, distancia], como en tu búsqueda con umbral
	for (const [doc, distance] of result) {
		console.log(
			`   ✅ (${distance.toFixed(3)}) [${doc.metadata.category}] ${doc.metadata.section}`,
		);
	}
}
