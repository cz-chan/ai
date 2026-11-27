import z from "zod";

import config from "./config.json" with { type: "json" };
import { llmModelNames } from "../../../types/ai-model-names.types.ts";
import { englishLF } from "../../../helpers/helpers.ts";

/*
  necesito hacer tanto los types con keyof typos como obtener las keys si quiero el autocompletado
  y que TS me de los valores posibles a la hora de completarlo

  si no tengo los types las constantes Object.keys me dan como valor un genérico: string[]
  con ambos, le estoy diciendo que el genérico sigue el schema concreto que es el que me 
  proporciona el propio json por lo que nunca va a haber ninguna discordancia y se puede usar
  el 'as' con seguridad. por ejemplo customModles para este lab04 algo como: ("rapido" | "potente")[]
*/
export type OwnModels = keyof typeof config.logical_models;
export type Destinations = keyof typeof config.destinations;

export const ownModels = Object.keys(config.logical_models) as OwnModels[];
const destinations = Object.keys(config.destinations) as Destinations[];

const availableModels = llmModelNames.extract(["chaos", "fast"]);
export const providers = z.enum(["openai", "anthropic"]);

export const configSchema = z.object({
	logical_models: z
		.record(
			z.enum(ownModels).meta({
				description: `Logical model name used by the app. Accepts ${englishLF.format(ownModels.map((model) => `'${model}'`))}.`,
			}),
			z
				.array(
					z.object({
						destination: z.enum(destinations).meta({
							description: "Destination key from `destinations` to call.",
						}),
						model: availableModels.meta({
							description:
								'Real provider model ID sent to the API (e.g. "fast").',
						}),
					}),
				)
				.meta({
					description: "Destinations to try, in fallback order.",
				}),
		)
		.meta({
			description:
				"Maps each logical model to its ordered list of real models.",
		}),
	destinations: z.record(
		z.enum(destinations).meta({ description: "Destination name." }),
		z.object({
			format: providers.meta({
				description:
					"API format of the destination; picks which adapter is used.",
			}),
			base_url_env: z.string().meta({
				description: "Name of the env var holding the base URL.",
			}),
			api_key_env: z.string().meta({
				description:
					"Name of the env var holding the API key. Never log its value.",
			}),
		}),
	),
});

// console.log(
// 	configSchema.shape.logical_models.valueType.unwrap().shape.destination
// 		.options,
// );
