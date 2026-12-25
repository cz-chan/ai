/**
 * El buscador de los ejemplos (versión OpenAI), con el contrato de `common/types.ts`.
 * Aquí no hay framework: la similitud coseno y la consulta SQL están escritas a mano.
 *
 * - Sin `DATABASE_URL` en el `.env`, busca en memoria: los ejemplos funcionan sin nada más.
 * - Con `DATABASE_URL`, consulta la tabla `chunks` de Postgres con pgvector
 */

import { CORPUS } from "../../corpus.ts";
import type { Search } from "../../types.ts";
import { academy_openaiEmbed } from "./embed-model.openai.ts";

// obtenemos de manera 'offline' la similitud por coseno
const cosineSimilarity = (num_a: number[], num_b: number[]): number => {
	/*
    fórmula en la que se calcula el coseno para la similitud de chunks
 
    cos(A, B) = (A * B) / (‖A‖ * ‖B‖)

      donde 
        - (A * B):  producto punto: Σ aᵢ * bᵢ
        - ‖A‖ = norma: √(Σ aᵢ²)
        - ‖B‖ = norma: √(Σ bᵢ²)

    en mi ejemplo: 
      - dot = suma ( (A * B) ) = multiplicar cáda número por su simetrico en posición 
      - normA = sumatorio de cada número multiplicado por si mismo (elevar al cuadrado)
      - normB = sumatorio de cada número multiplicado por si mismo (elevar al cuadrado)

    teniendo las variables guardadas, solo hago la cuenta (raiz cuadrada = Math.sqrt({numero aqui}))
  */

	let dot = 0;
	let normA = 0;
	let normB = 0;

	for (let i = 0; i < num_a.length; i++) {
		dot += num_a[i] * num_b[i];
		normA += num_a[i] * num_a[i];
		normB += num_b[i] * num_b[i];
	}

	return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

// función para guardar en memoria si no tenemos pgvector en una db cloud
export async function createInMemorySearchOpenai(): Promise<Search> {
	// se crea el vector con todos los text que tengo
	const vectors = await academy_openaiEmbed(CORPUS.map((doc) => doc.text));

	return async (question, k) => {
		// hacemos el vector de la question
		const [questionVectorized] = await academy_openaiEmbed([question]);

		return (
			CORPUS
				// este filter nos ayuda a saber a partir de qué fecha debe consultar
				.filter((doc) => doc.date > "2026-01-01")
				.map((doc, i) => ({
					...doc,

					// creamos la similitud entre la pregunta y los vectores que tenemos para
					// poder filtrar después por esta similitud
					similarity: cosineSimilarity(questionVectorized, vectors[i]),
				}))
				.sort((a, b) => b.similarity - a.similarity) // ordenamos de mayor a menor similitud
				.slice(0, k)
		); // devolvermos los k valores más similares
	};
}
