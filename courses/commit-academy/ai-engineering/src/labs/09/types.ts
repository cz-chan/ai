import z from "zod";
import { llmModelNames } from "../../types/ai-model-names.types.ts";

export const lab09_chat_models = llmModelNames
	.extract(["smart", "fast"])
	.meta({ description: "Models that we are using in lab 09 for prompting." });
export type Lab09ChatModels = z.infer<typeof lab09_chat_models>;

export const corpusSchmea = z.object({
	id: z.string().meta({
		description: "Unique document id in kebab-case, e.g. returns-policy",
	}),
	title: z.string().meta({
		description: "Short, specific document title, in Spanish",
	}),
	text: z.string().meta({
		description:
			"Document content in Spanish, one or two short paragraphs with concrete facts (names, prices, deadlines)",
	}),
	source: z.string().meta({
		description:
			"Internal company document the text comes from, e.g. catalogo-2026.pdf",
	}),
	date: z.iso.date().meta({
		description: "Publication or creation date. e.g. 2026-03-15",
	}),
});
export type CorpusSchema = z.infer<typeof corpusSchmea>;

export const retrieveSchema = corpusSchmea.extend({
	similarity: z.number().meta({ description: "" }),
});
export type RetrieveSchema = z.infer<typeof retrieveSchema>;

export type SearchFunction = (
	query: string,
	k: number,
	vector_db: number[][],
	corpus_db: CorpusSchema[],
) => Promise<RetrieveSchema[]>;
