/*
  toda la explicación de cómo funciona y porqué está en ./pre-post-retrival.openai.ts
*/

import type { Chunk } from "../types.ts";
import { createInMemorySearchLangchain } from "../naive/with-langchain/search.langchain.ts";
import { academy_langchainChatModel } from "../naive/with-langchain/embed-model.langchin.ts";

type PreStep = (question: string) => Promise<string>;
type PostStep = (query: string, chunks: Chunk[]) => Promise<Chunk[]>;

const preRetrieval: Record<string, PreStep> = {
	rewrite: async (question) => question,
};

const postRetrieval: Record<string, PostStep> = {
	reorder: async (_query, chunks) => chunks,
};

// hacemos el searcg
const search = await createInMemorySearchLangchain();

async function advancedRagLangchain(original_question: string) {
	let question = original_question;
	/*
    los bucles for_of son únicamente para mostrar las ejecuciones de 
    cada una de las funciones que huebieran en el objeto post/preRetrieval
  */
	for (const [name, step] of Object.entries(preRetrieval)) {
		question = await step(question);
		console.log(`pre  · ${name}: "${question}"`);
	}

	// aquí se recuperan mas chunks de los que se van a usar para despues poder elegir
	let chunks = await search(question, 9);
	console.log(`búsqueda: ${chunks.map((chunk) => chunk.id).join(", ")}\n\n`);

	for (const [name, step] of Object.entries(postRetrieval)) {
		chunks = await step(question, chunks);
		console.log(
			`post · ${name}: ${chunks.map((chunk) => chunk.id).join(", ")}\n`,
		);
	}

	const context = chunks
		.slice(0, 3) // me quedo solo con los 3 que voy a usar
		.map((chunk) => chunk.text)
		.join("\n\n");

	const response = await academy_langchainChatModel.invoke([
		{
			role: "system",
			content: "Responde usando solo este contexto:\n\n" + context,
		},
		{ role: "user", content: original_question },
	]);

	return response.content;
}

console.log(
	"\n" +
		(await advancedRagLangchain(
			"¿Me devolvéis la pasta si la bici no me convence?",
		)),
);
