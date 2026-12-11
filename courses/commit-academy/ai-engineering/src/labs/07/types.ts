import z from "zod";
import { llmModelNames } from "../../types/ai-model-names.types.ts";

/*
  a diferencia del lab 06, este archivo va a ser la fuente de verdad
  por lo que si entran en el .json datos sucios, dará error también
*/

export const hobbyCategories = z
	.enum(["sports", "technology", "nature", "cooking", "health", "travel"])
	.meta({
		description:
			"Text topic (e.g. technology, travel). Stored in the payload and used to filter the search by category.",
	});
export type HobbyCategories = z.infer<typeof hobbyCategories>;

export const objectTextsSchema = z.object({
	id: z.number().nonnegative().meta({
		description: "Unique text identifier. Used as the point id in Qdrant.",
	}),
	text: z.string().meta({
		description:
			"Original text. It is embedded with the `embed` model and stored in the payload to show it in the results.",
	}),
	category: hobbyCategories,
});
export const textSchema = z.array(objectTextsSchema);
export type TextSchema = z.infer<typeof textSchema>;

export const availableEmbedModel = llmModelNames.extract(["embed"]);
export type AvailableEmbedModel = z.infer<typeof availableEmbedModel>;

export const questionsSchema = z.object({
	with_keywords: z.array(z.string()).meta({
		description:
			"Queries that share words with the stored texts. Sanity check: the matching text should come first with a high score.",
	}),
	similar_topic: z.array(z.string()).meta({
		description:
			"Queries that use synonyms or paraphrases instead of the texts' words. Tests that the search works by meaning, not by keywords.",
	}),
	random_topic: z.array(z.string()).meta({
		description:
			"Queries unrelated to any stored text. The search still returns results, so their low scores help pick a relevance threshold.",
	}),
});
export type QuestionsSchema = z.infer<typeof questionsSchema>;

/*
	el questionsSchema.keyof() me devuelve un enum ya tipado con aquello que tengo
	en el questionSchema. de esta manera solo tendría una única fuente de la verdad
*/
export const questionTypes = questionsSchema.keyof().meta({
	description:
		"Group the question belongs to (keywords, similar topic or random topic). Used to compare scores across groups when analysing results.",
});
export type QuestionTypes = z.infer<typeof questionTypes>;

export const searchMode = z.enum(["only_vector", "filtered_vector"]).meta({
	description:
		"How the search was run: pure vector search (`only_vector`) or vector search restricted by a metadata filter such as category (`filtered_vector`). Used to compare results with and without the filter.",
});
export type SearchMode = z.infer<typeof searchMode>;

// el answer es así por como es la forma que qdrant de devolver la respuesta
export const answerSchema = z
	.object({
		question: z.string().meta({
			description: "Query sent to the vector store.",
		}),
		question_type: questionTypes,
		search_mode: searchMode,
		filter_by: hobbyCategories.optional().meta({
			description:
				"Category used to filter the search. Absent when the search was `only_vector`.",
		}),
		answers: z
			.array(
				z.object({
					text: z.string().meta({
						description: "Retrieved text (the document's pageContent).",
					}),
					category: hobbyCategories,
					score: z.number().meta({
						description:
							"Cosine similarity between the question and the text. Higher is more similar (max 1).",
					}),
				}),
			)
			.meta({
				description:
					"Top K results for the question, each with its text, category and similarity score, ordered from most to least similar.",
			}),
	})
	.meta({
		description:
			"Search result for one question: the query and the texts it retrieved.",
	});
export type AnswerSchema = z.infer<typeof answerSchema>;

export const answerObjSchema = z.array(answerSchema);
export type AnswerObjSchema = z.infer<typeof answerObjSchema>;

export const filterSchema = z.object({
	must: z
		.array(
			z.object({
				key: z.string().meta({
					description:
						"Payload field to filter on, as a path (e.g. `metadata.category`).",
				}),
				match: z.object({
					any: z.array(hobbyCategories).meta({
						description:
							"Allowed values: the point matches if its field equals any of them. Always an array, even for a single value.",
					}),
				}),
			}),
		)
		.meta({
			description:
				"Conditions that must ALL be true for a point to be returned (logical AND).",
		}),
});
export type FilterSchema = z.infer<typeof filterSchema>;
