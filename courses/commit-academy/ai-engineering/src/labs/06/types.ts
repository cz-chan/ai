import z from "zod";
import datasets from "./dataset.json" with { type: "json" };
import { llmModelNames } from "../../types/ai-model-names.types.ts";

export type PromptBuilder = (cv: string) => string;

export const categoriesFilter = z.enum(["APTO", "REVISAR", "DENEGAR"]).meta({
	description:
		"Candidate screening verdict. APTO: >= 3 years of backend experience with Python. REVISAR: 1-3 years of backend, or backend experience with another language. DENEGAR: < 1 year of backend experience.",
});
export type CategoriesFilter = z.infer<typeof categoriesFilter>;

export type DatasetNames = keyof typeof datasets;

export type DatasetsStructure = {
	cv: string;
	category: CategoriesFilter;
};

export const promptsVersion = z.enum(["v1", "v2"]).meta({
	description:
		"System prompt variant under evaluation. v1: lax prompt with loose criteria. v2: strict prompt with specific, detailed criteria.",
});
export type PromptsVersion = z.infer<typeof promptsVersion>;

export const dataset = Object.keys(datasets) as DatasetNames[];

// modelos disponibles para el lab
export const availableLabModels = llmModelNames.extract([
	"fast",
	"smart",
	"chaos",
]);
export type AvailableModels = z.infer<typeof availableLabModels>;

export const threshold = z.enum(["✅", "❌"]).meta({
	description: "If the percentage of correct answers exceeds the 75% threshold",
});
export type Threshold = z.infer<typeof threshold>;

// creo el esquema de validación que la tabla con las respuestas tiene que tener
export const tableSchema = z.object({
	model: availableLabModels.meta({
		description: "Alias of the model evaluated in this combination",
	}),
	prompt: promptsVersion,
	set: z
		.enum(dataset)
		.meta({ description: "The entire evaluated dataset (dev or holdout)" }),
	success_percentage: z
		.object({
			min: z.number().nonnegative().meta({
				description: "Accuracy rate: the minimum of all.",
			}),
			average: z.number().nonnegative().meta({
				description: "Accuracy rate: the average.",
			}),
			max: z.number().nonnegative().meta({
				description: "Accuracy rate: the maximum of all.",
			}),
		})
		.meta({ description: "Accuracy rate: correct cases / total cases * 100" }),

	average_seconds: z
		.number()
		.nonnegative()
		.meta({ description: "Average time per call to the model, in seconds" }),
	threshold: threshold,
});
export type TableSchema = z.infer<typeof tableSchema>;

// schema de validación para lo que debe devolver el modelo en su respuesta
export const decisionSchema = z.object({
	candidateName: z.string().meta({
		description:
			"Candidate's full name as written in the CV. Use 'No especificado' if the CV does not include it.",
	}),
	yearsOfExperience: z
		.number()
		/*
		.min(0) -> puede resultar como error porque se traduce a z.number().min(0) → { "type": "number", "minimum": 0 }
		y como la pasarela del curso (litellm) reenvía la petición a un proveedor real. Según el error, en esos casos 
		el proveedor era Bedrock, este solo admite una parte de JSON Schema para structured output. Las restricciones 
		numéricas como minimum no están en esa parte, así que rechaza la petición entera con un 400 antes de llamar al modelo

		esto SOLO pasaba A VECES porque la pasarela no envía siempre al mismo proveedor: unos aceptan minimum y 
		otros, como Bedrock, no.
	*/
		.meta({
			description:
				"Total years of backend experience stated in the CV, rounded down to a whole number. Use 0 if there is none.",
		}),
	decision: z.string().meta({
		description:
			"Screening verdict for the candidate, based only on years of backend experience and the languages used. The 3 options are: 'APTO': >= 3 years of backend experience with Python. 'REVISAR': 1-3 years of backend, or backend experience with another language. 'DENEGAR': < 1 year of backend experience.",
	}),
	reason: z.string().meta({
		description:
			"Short explanation (1 sentences, in Spanish) of why this decision was made, citing the years and languages from the CV.",
	}),
});
export type DecisionSchema = z.infer<typeof decisionSchema>;

export type ReviwerProps = {
	modelNmae: AvailableModels;
	promptVersion: PromptsVersion;
	cv: string;
};
