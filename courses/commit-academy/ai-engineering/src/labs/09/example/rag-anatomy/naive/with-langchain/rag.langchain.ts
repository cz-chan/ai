/*
  en este archivo se hace la construcción del rag naive.

  se entroduce la query y se transforma en chunks y 
  se le pasa al modelo un system SIMPLE con ese contexto
  y esperamos la respuesta
*/

import type { Chunk, Search } from "../../types.ts";
import { academy_langchainChatModel } from "./embed-model.langchin.ts";

export const answerQuestionWithLangchainNaive = async (
	search: Search,
	question: string,
	k: number,
): Promise<{ answer: string; chunk: Chunk[] }> => {
	// 1º se hace el retrieval de la question
	const questionChunks = await search(question, k);

	// 2º se juntan los distintos textos que me devuelve el chunk ya que estos devuelven
	// un array de objetos Chunk y al modelo lo que le quieres pasar son los textos
	const context = questionChunks.map((chunk) => chunk.text).join("\n");

	// 3º se genera la respuesta con el modelo (usando el conetxto) + pregunta del usuario
	const response = await academy_langchainChatModel.invoke([
		{
			role: "system",
			content: `Responde a la pregunta usando solo este contexto:\n\n ${context}`,
		},
		{
			role: "human",
			content: question,
		},
	]);

	return {
		answer: response.text,
		chunk: questionChunks,
	};
};
