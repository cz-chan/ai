import z from "zod";

import { llmModelNames } from "../../types/ai-model-names.types.ts";

export const availableEmbedModel = llmModelNames.extract(["embed"]);
export type AvailableEmbedModel = z.infer<typeof availableEmbedModel>;

// esquema que viene por parte los datos de huggingface
// https://huggingface.co/datasets/hacktoberfest-corpus-es/colmbian_spanish_news
export const columbianSpanishNewsSchema = z.object({
	id: z.number().meta({ description: "Original dataset row id" }),
	texto: z.string().meta({ description: "News headline in Spanish" }),
	categoria: z.string().meta({ description: "News category in Spanish" }),
});
export type ColumbianSpanishNewsSchema = z.infer<
	typeof columbianSpanishNewsSchema
>;

// es el esquema que voy a tener en la db porque quiero que esté todo en inglés
export const vectorSchema = z.object({
	id: z.number().meta({ description: "Original dataset row id" }),
	text: z.string().meta({ description: "News headline" }),
	category: z.string().meta({ description: "News category" }),
});
export type VectorSchema = z.infer<typeof vectorSchema>;

// esquema que debe devolver la respuesta de las búsquedas para que todas sean iguales
// y pueda parsearlas
export const searchHitSchema = z
	.object({
		score: z
			.number()
			.meta({ description: "Cosine similarity to the query (-1 to 1)" }),
		vector: z.array(z.number()).meta({
			description: "Headline embedding, used to compare results with each other",
		}),
		payload: z
			.object({
				content: z
					.string()
					.meta({ description: "Headline text that was embedded" }),
				metadata: z.object({
					id: z.number().meta({
						description: "Original dataset row id, used for Recall@5",
					}),
					category: z.string().meta({ description: "News category" }),
					created_at: z.iso
						.datetime()
						.meta({ description: "Ingestion date (ISO 8601)" }),
				}),
			})
			.meta({ description: "Data stored with the vector in Qdrant" }),
	})
	/*
		este transform me permite transformar un input a un output usando los campos que entran
	*/
	.transform(({ score, vector, payload }) => ({
		score,
		vector,
		content: payload.content,
		metadata: payload.metadata,
	}));
export type SearchHitSchema = z.infer<typeof searchHitSchema>;
