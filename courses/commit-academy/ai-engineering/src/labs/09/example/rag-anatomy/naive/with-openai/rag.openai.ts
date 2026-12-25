/*
  en este archivo se hace la construcción del rag naive.

  se entroduce la query y se transforma en chunks y 
  se le pasa al modelo un system SIMPLE con ese contexto
  y esperamos la respuesta
*/

import type { Chunk, Search } from "../../types.ts";
import { academy_openaiClient } from "./embed-model.openai.ts";

export const answerQuestionWithOpenaiNaive = async (
	search: Search,
	question: string,
	k: number = 3,
): Promise<{ answer: string; chunk: Chunk[] }> => {
	// 1º se crea el retrieval
	const questionChunk = await search(question, k);

	// 2º se juntan los distintos textos que me devuelve el chunk ya que estos devuelven
	// un array de objetos Chunk y al modelo lo que le quieres pasar son los textos
	const context = questionChunk.map((chunk) => chunk.text).join("\n");

	// 3º generamos la response dándole el contexto + la question
	const response = await academy_openaiClient.chat.completions.create({
		model: "fast", // pq es el de la academia
		messages: [
			{
				role: "system",
				content: `Responde a la pregunta usando solo este contexto:\n\n ${context}`,
			},
			{
				role: "user",
				content: question,
			},
		],
	});

	// 4º devolvemos la response y los chunks recuperados de esta
	return {
		answer: response.choices[0].message.content ?? "",
		chunk: questionChunk,
	};
};
