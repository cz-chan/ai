import { englishLF } from "../../../helpers/helpers.ts";
import { validatedConfig } from "../config/config.ts";
import {
	providers,
	type Destinations,
	type OwnModels,
} from "../config/config.types.ts";
import type {
	LLMClientDeps,
	ProviderConfig,
} from "../domain/llm-contract.types.ts";
import { anthropicAIAdapter } from "./adapters/anthropic.adapter.ts";
import { openAIAdapter } from "./adapters/openai.adapter.ts";

export const targetFor: LLMClientDeps["targetFor"] = (ownModel) => {
	// compruebo que el ownModel que me pasa el cliente (llmClient) está incluido en logical_models
	if (!Object.keys(validatedConfig.logical_models).includes(ownModel)) {
		return undefined;
	}

	// en caso de que esté, como no ha cambiado el tipo (string) tengo que decirle
	// manualmente que por ende, es un tipo de OwnModels.
	// se que ownModel es tipo string por el tipo de la función LLMClientDeps['targetFor']
	return validatedConfig.logical_models[ownModel as OwnModels];
};

/** función para comprobar si el destination y las variables de entorno asociadas a este detination existen */
export function buildProviderConfig(
	destination: string,
): ProviderConfig | undefined {
	if (!Object.keys(validatedConfig.destinations).includes(destination)) {
		return undefined;
	}

	const { api_key_env, base_url_env } =
		validatedConfig.destinations[destination as Destinations];

	/*
		el problema de este switch es que estaría dejando de tener una única fuente de la verdad
		el config.json porque si cambiase allí algo, tendría que cambiarlo aquíu tb por lo
		que necesito tener una forma de hacerlo de manera dinámica

		process.env[nombre-de-la-key-y/o-base-url]

		 switch (format) {
			 case "openai": {
				 const openaiKey = envs.PRACTICE_API_KEY;
				 const openaiBaseUrl = envs.PRACTICE_API_URL_OPENAI;
	
				 return {
					 baseUrl: base_url_env,
					 apiKey: api_key_env,
				 };
			 }
			 case "anthropic": {
				 const anthropicKey = envs.PRACTICE_API_KEY;
				 const anthropicBaseUrl = envs.PRACTICE_API_URL_ANTHROPIC;
				 return {
					 baseUrl: base_url_env,
					 apiKey: api_key_env,
				 };
			 }
	
			 default:
				 return undefined;
		 }
	*/

	const key = process.env[api_key_env];
	const url = process.env[base_url_env];

	// puede ser que el destination sí esté pero aún no se hayan incluido en el .env
	if (!url) {
		throw new Error(`Missing env var: ${base_url_env}`);
	}
	if (!key) {
		throw new Error(`Missing env var: ${api_key_env}`);
	}

	return {
		apiKey: key,
		baseUrl: url,
	};
}

export const adapterFor: LLMClientDeps["adapterFor"] = (destination) => {
	const config = buildProviderConfig(destination);

	if (!config) {
		throw new Error(`The destination "${destination}" not exist.`);
	}

	// puedo hacer el 'as Destination' de forma segura porque he validado que destination venga con config
	const { format } = validatedConfig.destinations[destination as Destinations];
	const { apiKey, baseUrl } = config;

	switch (format) {
		case "openai": {
			return openAIAdapter(destination, { apiKey, baseUrl });
		}
		case "anthropic": {
			return anthropicAIAdapter(destination, { apiKey, baseUrl });
		}

		default:
			const unknownProvider: never = format;
			throw new Error(
				`Unknown provider: "${unknownProvider}". Only acept ${englishLF.format(providers.options)}`,
			);
	}
};
