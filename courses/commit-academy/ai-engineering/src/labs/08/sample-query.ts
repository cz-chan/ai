import { existsSync, readFileSync, writeFileSync } from "fs";
import { OpenAIEmbeddings } from "@langchain/openai";

import { envs } from "../../config/envs.ts";
import { COMMIT_EMBED_MODEL } from "./const.ts";

const embeddings = new OpenAIEmbeddings({
	model: COMMIT_EMBED_MODEL,
	configuration: {
		apiKey: envs.PRACTICE_API_KEY,
		baseURL: envs.PRACTICE_API_URL_OPENAI,
	},
	encodingFormat: "float", // explicación en push-data.ts
});

export const questions = [
	// si coloco la misma query que lo que hay en la db, debería ser score practicamente 1
	"El buque de contenedores más grande que ha llegado a Colombia atracó en Buenaventura",
	"convocatoria para los Masters",
	"políticas económicas de Petro y Hernández",
	"pobreza y desempleo en Colombia",
	"subida de la inflación y los tipos de interés",
	"reforma de las pensiones",
	"explotación de petróleo y fracking",
	"calificación crediticia de países latinoamericanos",
	"compra de una empresa emergente",
	"acuerdos entre países y civilizaciones",
	"consejos para juntas directivas",
	"bodas de famosos y presentadoras",
	"gira musical cancelada",
	"muerte de un cantante popular",
	"eventos astronómicos y lluvia de estrellas",
	"robots aplicados a la medicina",
	"tiendas de moda y marcas digitales",
	"empleo para personas con discapacidad",
	"guerra en Ucrania y la Unión Europea",
	"seguridad informática en las empresas",
	"impuestos y Hacienda",
	"despidos masivos en bancos",
	"normas para las aerolíneas",
	"accidentes de tráfico en vacaciones",
	"leyes sobre el matrimonio y las parejas",
	"protestas ecologistas",
	"contaminación y cambio climático",
	"películas y series de estreno",
	"daños causados por un huracán",
	"asesinato de un político en México",
	"retrasos en proyectos de energía",
	"alimentos buenos para el cerebro",
];

/*
	para evitar tener que hacer el buildSample siempre, creo un .json que contenga
	la solución y evitar llamadas innecesarias si siempre va a ser lo mismo
*/
// busco si existe el archivo
const CACHE_FILE = new URL("./sample-vectors.json", import.meta.url);

// formato que va a tener el json
type SampleCache = {
	questions: string[];
	vectors: number[][];
	created_at: string;
};

export const buildSample = async (questions: string[]): Promise<number[][]> => {
	// en caso de existir ya el archivo lo retorno
	if (existsSync(CACHE_FILE)) {
		const cache: SampleCache = JSON.parse(readFileSync(CACHE_FILE, "utf-8"));

		// en el momento que cambie alguna pregunta de questions, ya no vale el sample y hey
		// que hacer de nuevo el build
		const sameQuestions =
			JSON.stringify(cache.questions) === JSON.stringify(questions);
		if (sameQuestions) return cache.vectors;
	}
	const vectors: number[][] = [];

	for (const question of questions) {
		vectors.push(await embeddings.embedQuery(question));
	}

	const cache: SampleCache = {
		questions,
		vectors,
		created_at: new Date().toISOString(),
	};

	writeFileSync(CACHE_FILE, JSON.stringify(cache));
	return vectors;
};
