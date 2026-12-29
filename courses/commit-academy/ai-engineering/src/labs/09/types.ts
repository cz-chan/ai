import z from "zod";
import { llmModelNames } from "../../types/ai-model-names.types.ts";

export const lab09_chat_models = llmModelNames
	.extract(["smart", "fast"])
	.meta({ description: "Models that we are using in lab 09 for prompting." });
export type Lab09ChatModels = z.infer<typeof lab09_chat_models>;

export const corpusSchema = z.object({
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
export type CorpusSchema = z.infer<typeof corpusSchema>;

export const retrieveSchema = corpusSchema.extend({
	similarity: z.number().meta({
		description:
			"Similarity score between the query and the document; higher is closer",
	}),
});
export type RetrieveSchema = z.infer<typeof retrieveSchema>;

export type SearchFunction = (
	query: string,
	k: number,
) => Promise<RetrieveSchema[]>;

export const searchRetrieval = z
	.array(
		z.object({
			chunk_id: z.string().meta({
				description: "Id of the retrieved document, e.g. returns-policy",
			}),
			chunk_source: z.string().meta({
				description:
					"Internal document the chunk comes from, e.g. catalogo-2026.pdf",
			}),
		}),
	)
	.meta({
		description:
			"Documents returned by a single search; empty if nothing was found",
	});
export type SearchRetrieval = z.infer<typeof searchRetrieval>;

export const searchResponseSchema = z
	.object({
		search_query: z.string().meta({
			description:
				"Text sent to the search function; in agentic, written by the model",
		}),
		search_latency_ms: z.number().nonnegative().meta({
			description:
				"Time from start the search to retrive the chunks, in milliseconds",
		}),
		search_retrieval: searchRetrieval,
	})
	.meta({
		description:
			"One search made by the RAG system: its query, duration and results",
	});
export type SearchResponseSchema = z.infer<typeof searchResponseSchema>;

export const traceSearchSchema = z.object({
	user_query: z.string().meta({
		description: "Original question asked by the user",
	}),
	search_type: z.enum(["naive", "agentic"]).meta({
		description: "RAG system that produced the trace",
	}),
	search_response: z.array(searchResponseSchema),
	// .positive es > 0 y excluye el 0 y .int() que solo acepta números enteros
	llm_calls: z.int().positive().meta({
		description: "Number of requests made to the model, not tool calls",
	}),
	total_usage: z.object({
		// .nonnenegative es >= 0 por lo que incluye el 0
		input_tokens: z.int().nonnegative().meta({
			description: "Input tokens, summed over all model calls",
		}),
		output_tokens: z.int().nonnegative().meta({
			description: "Output tokens, summed over all model calls",
		}),
	}),
	latency_ms: z.number().nonnegative().meta({
		description: "Total time from question to final answer, in milliseconds",
	}),
	llm_response_latency_ms: z.number().nonnegative().meta({
		description:
			"Time from prompt to llm to llm response answer, in milliseconds",
	}),
	llm_response: z.string().meta({
		description: "Final answer given to the user",
	}),
});
export type TraceSearchSchema = z.infer<typeof traceSearchSchema>;
