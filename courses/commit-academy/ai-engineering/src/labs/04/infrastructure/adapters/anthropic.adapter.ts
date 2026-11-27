import Anthropic from "@anthropic-ai/sdk";
import type {
	AIProviderAdapter,
	OwnFinishReason,
} from "../../domain/llm-contract.types.ts";
import { LLMError } from "../../domain/llm-error.ts";
import {
	retryAftertMs,
	statusToErrorType,
} from "../helpers/error-translate.helper.ts";

// esta es una copia de openaiAdapter pero con sus configuraciones específicas (allíu se explica todo)
export const anthropicAIAdapter: AIProviderAdapter = (destination, config) => {
	const { apiKey, baseUrl } = config;

	const client = new Anthropic({
		apiKey: apiKey,
		baseURL: baseUrl,
		maxRetries: 0,
	});

	return async (model, request) => {
		try {
			const start = performance.now();

			const {
				messages,
				timeoutMs,
				maxTokens,
				// maxAttempts, // será necesaria en el momento en el que queira hacer un bucle de intentos
				systemPrompt,
				providerOptions,
				reasoningEffort,
			} = request;

			const raw = await client.messages.create(
				{
					max_tokens: maxTokens,
					system: systemPrompt,
					model: model,
					messages: messages,
					output_config: {
						// docs: https://platform.claude.com/docs/en/build-with-claude/effort
						effort: reasoningEffort,
					},
					...providerOptions,
				},
				{ timeout: timeoutMs },
			);

			const { content, id, usage, stop_reason } = raw;

			const message = content
				.filter((block) => block.type === "text")
				.map((block) => block.text)
				.join("");

			// end_return equivale a stop en openai y max_tokens a length
			// docs: https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons
			if (stop_reason !== "end_turn" && stop_reason !== "max_tokens") {
				throw new LLMError(
					"unknown",
					`Error inesperado. Error: ${stop_reason}`,
					destination,
					{
						cause: raw,
					},
				);
			}

			const finishReason: OwnFinishReason =
				stop_reason === "end_turn" ? "stop" : "length";

			return {
				model: model,
				text: message,
				providerId: id,
				destination: destination,
				inputTokens: usage.input_tokens,
				outputTokens: usage.output_tokens,
				finishReason: finishReason,
				latencyMs: Math.round(performance.now() - start),
			};
		} catch (error) {
			/*
				el orden de los errores importa porqeu exiwten varios puntos en los que se puede dar el error
				dentro del try y todos los recoge el catch por lo que quieres dividir aquellos que ya están
				en el idioma que habla tu app (LLMError) y aquellos que no y necesitas transformarlos para 
				que los entiendas.

				el try puede lanzar 2 tipos de errores:
				 	1. al hacer await client.messages.create(...) -> no se este idioma, pero sí se que lo puedo
					traducir al mio viendo la doc de anthropic y los tipos de errores
					2. stop_reason !== stop y length -> este lo he hecho yo, por loq ue ya lo enteindo

				como hay uno que ya conozco, necesito tener una validación de si el error es del tipo que yo
				se que es porque ya lo he convertido, lo lanzo y no lo modifico.

				en caso de no ser del error que yo quiero, es donde empiezan las validaciones y empezarán de lo
				más específico a lo más genérico para ir cazando los errores concretos hasta llegar al error
				que no sé poruqé pasó y no hay nada que previamente me lo indique.

				para saber esta jerarquía un truco es mirar la jerarquía de cómo están construidos los errores
				aquel error que herede de otro, por lo general será que es hijo de y por ende, necesitará
				ser evaluado antes qeu del que hereda aunque no siempre se puede saber de quién hereda.
				un truco para intentar detectarlo es ir al archivo dentro de node_modules de la librería y 
				bucar un '{}.d.ts'.

				docs: https://platform.claude.com/docs/en/api/errors#sdk-error-types
			*/
			if (error instanceof LLMError) {
				throw error;
			}

			if (error instanceof Anthropic.APIConnectionTimeoutError) {
				throw new LLMError("timeout", error.message, destination, {
					cause: error,
					status: error.status,
				});
			}

			if (error instanceof Anthropic.APIConnectionError) {
				throw new LLMError("network", error.message, destination, {
					cause: error,
					status: error.status,
				});
			}

			if (error instanceof Anthropic.APIUserAbortError) {
				throw new LLMError("aborted", error.message, destination, {
					cause: error,
					status: error.status,
				});
			}

			// innecesaria proque ya la he mirado con statusToErrorType
			// if (error instanceof Anthropic.RateLimitError) {
			// 	throw new LLMError("rate_limit", error.message, destination, {
			// 		cause: error,
			// 		status: error.status,
			// 	});
			// }

			if (error instanceof Anthropic.APIError) {
				throw new LLMError(
					statusToErrorType(error.status),
					error.message,
					destination,
					{
						cause: error,
						status: error.status,
						/*
							aquí es ÚNICAMENTE donde se busca el header Retry-After porque es el único punto donde
							hay un apetición http, en las demás no la hay, soy yo el que le dice qué tipo
							de error es el que ha sucedido. en los demás headers === undefined y status
							tb es undefined aunque lo paso para que se pueda saber que no ha llegado nada
						*/
						retryAfterMs: retryAftertMs(error.headers),
					},
				);
			}

			// y si nada sucede, es un error que tu no has sabido manejar porque no ha sido ninguno
			// de los anteriores y quieres que te lo devuelva tal cual para analizarlo
			throw new LLMError(
				"unknown",
				"Unknown error has ocurred, try again later.",
				destination,
				{ cause: error },
			);
		}
	};
};
