import z from "zod";
import path from "path";
import { appendFile } from "fs/promises";

import {
	availableLabModels,
	categoriesFilter,
	dataset,
	promptsVersion,
} from "../types.ts";

/*
	qué es lo que necesita grabarse en los logs para que un agente pueda evaluar la respuesta?
	podemos devidirlo en:
	- inputs: cv (sin datos sensibles), modelo seleccionado, system prompt y dataset + respuesta esperada del dataset
	- outputs: respuesta del llm, threshold, success percentage, 
	- measurements: time
	- created_at: cuando se creo el log por lo que no tiene nada que ver con las mediciones
*/
export const logSchema = z.object({
	input: z
		.object({
			model_used: availableLabModels,
			prompt_version: promptsVersion,
			system_prompt: z.string().meta({
				description:
					"System prompt template used in this call, with the placeholder '{{cv}}' where the CV goes. To rebuild the exact text the model received, replace '{{cv}}' with the 'cv' field.",
			}),
			dataset_type: z.enum([...dataset]).meta({
				description: "Dataset split this case belongs to (dev or holdout).",
			}),
			spected_category: categoriesFilter.meta({
				description:
					"Ground-truth label for this CV, taken from the dataset. The model's decision is correct only if it matches this value exactly.",
			}),
			cv: z
				// necesitaré ocultar los datos sensibles con alguna tool
				.string()
				.meta({
					description:
						"CV text exactly as the model received it, with personal data already redacted (emails → '[EMAIL]', phones → '[TELEFONO]'). It replaces the '{{cv}}' placeholder in 'system_prompt'; stored only here to avoid duplicating it.",
				}),
		})
		.meta({
			description:
				"What the model received in this single call: model alias, prompt version, dataset split, the CV and the expected label.",
		}),

	output: z
		.object({
			agent_reason: z
				// aquí tb necesito evitar datos personales
				.string()
				.meta({
					description:
						"Model's explanation of why it chose its decision for this candidate. If it starts with 'ERROR:', the call failed and no real answer was produced.",
				}),
			agent_decision: z.string().meta({
				description:
					"Verdict returned by the model, already normalized (trim + uppercase). Expected values: 'APTO', 'REVISAR' or 'DENEGAR'. Any other value (including the error fallback) counts as a miss when compared with the expected label.",
			}),
		})
		/*
			tanto threshold como successful_percentage no podría ponerlos porque como está hecho el código
			no puedo tenerlos todos en un mismo lugar. en accuracy está todo excepto esto proqeu es lo que
			el modelo devuelve por lo que me debería ir al createTable pero allí no está el cv o el spected_category
		*/
		.meta({
			description:
				"What the model returned in this single call: its decision and the reason behind it.",
		}),

	measure: z
		.object({
			latency: z.number().nonnegative().meta({
				description:
					"Time this single model call took, in seconds (from request sent to response received).",
			}),
		})
		.meta({ description: "Performance measurements of this single call." }),
	called_at: z.iso.datetime().meta({
		description:
			"ISO 8601 timestamp (UTC) of when this log line was written, right after the call finished.",
	}),
});

/*
	el uso el .omit permite crear un schema y omitir cierta información a la hora de crearlo porque no
	se va a enviar donde se va a usar el esquema sino en otro punto.

	el ejemplo de estoe s el called_at ya que no se va a pasar desde testing sino aquí mismo, en el
	momento que se cree el logger. en caso de no tener el omit, al estar haciéndola oblugatoria, se 
	la tendría que pasar.

	este .omit además crea un esquema nuevo por eso usas cada uno para algo distinto: newLogSchema 
	da el tipo de lo que recibe logger, sin called_at, y logSchema.parse sigue validando el objeto completo con called_at
*/
const newLogSchema = logSchema.omit({ called_at: true });

export type LoggerParams = z.infer<typeof newLogSchema>;
type InputLoggerSchema = z.input<typeof newLogSchema>;

const writeLogFile = async (data: string, fileName: string): Promise<void> => {
	const dirname = import.meta.dirname;

	const createPath = path.join(dirname, "..", fileName);

	return await appendFile(createPath, `${data}\n`, "utf8");
};

export const logger = async (params: InputLoggerSchema) => {
	const parsedData = JSON.stringify(
		logSchema.parse({
			...params,
			called_at: new Date().toISOString(), // el .omit es par poder poner aquí la called_at y no donde se usa el logger
		}),
	);

	await writeLogFile(parsedData, "dataset.logs");
};
