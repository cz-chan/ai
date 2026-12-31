import z from "zod";
import { llmModelNames } from "../../types/ai-model-names.types.ts";
import { EMBED_MODEL_DIMENSIONS } from "./agents.ts";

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

export const vectorDBSchema = z.array(
	z.array(z.number()).length(EMBED_MODEL_DIMENSIONS),
);
export type VectorDBSchema = z.infer<typeof vectorDBSchema>;

export const corpusDBSchema = z.array(corpusSchema);
export type CorpusDBSchema = z.infer<typeof corpusDBSchema>;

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

export const reviewSchema = z
	.object({
		reason: z.string().meta({
			description:
				"Brief explanation of the verdict, in Spanish: which facts of the answer match, contradict or are missing from the corpus",
		}),
		was_correct: z.boolean().meta({
			description:
				"True only if the answer is supported by the corpus and adds no invented facts; if the corpus does not contain the answer, true only if it invents nothing and admits it lacks the information when the question asks for it",
		}),
	})
	.meta({
		description:
			"Verdict of the reviewer model on the final answer given to the user",
	});
export type ReviewSchema = z.infer<typeof reviewSchema>;

export const traceRecordSchema = traceSearchSchema.extend({
	/*
		por qué no sirve este trace?
			sirve para evaluar cómo se ha comportado el modelo y el prompt que tiene 
			de la manera más fidedigna posible pero me tocaría a mí, como humano, crear
			los expected_sources de cada uno de los textos del corpus cosa que sería 
			sencillo con pocos documentos pero muy laborioso con muchos.

			podría hacerlo un agente y yo revisar que lo ha hecho bien, sí, pero 
			seguiría siendo parcialmente inútil pq esto depende la user_query por lo que
			tendría que inventarme tantas queries como fuera posible para comprobar
			que las directrices que sigue y lo que devuelve está bien (o solo probar los
			casos límite, que sería lo mejor) pero seguiría sin ser efectivo. pro ese 
			motivo he decidido quitarlo. 

			tb podría ser útil para un few-shot como ejemplos de cómo responder pero 
			sería redundante con el system prompt + el juez que es lo que sí sirve.
	*/
	// trace: z.object({
	// 	expected_sources: z.array(z.string()).meta({
	// 		description:
	// 			"Ids of the documents needed to answer the question, set by hand; empty if the corpus has no answer",
	// 	}),
	// 	returned_sources: z.array(z.string()).meta({
	// 		description:
	// 			"Unique ids of the documents returned across all the searches; empty if nothing was found",
	// 	}),
	// 	recall_score: z.number().nonnegative().max(100).nullable().meta({
	// 		description:
	// 			"Percentage (0-100) of the expected documents that were returned: hits / expected * 100; null if no documents were expected",
	// 	}),
	// 	precision_score: z.number().nonnegative().max(100).nullable().meta({
	// 		description:
	// 			"Percentage (0-100) of the returned documents that were expected: hits / returned * 100; null if no documents were returned",
	// 	}),
	// }),
	review: reviewSchema,
	judge_usage_tokens: z.object({
		input_judge_tokens: z.int().nonnegative().meta({
			description: "Input tokens for judge agent",
		}),
		output_judge_tokens: z.int().nonnegative().meta({
			description: "Output tokens for judge agent",
		}),
		cache_read: z.int().nonnegative().meta({
			description: "Cache input tokens for judge agent",
		}),
	}),
});
export type TraceRecordSchema = z.infer<typeof traceRecordSchema>;

export const traceDBSchema = z.array(traceRecordSchema);
export type TraceDBSchema = z.infer<typeof traceDBSchema>;
