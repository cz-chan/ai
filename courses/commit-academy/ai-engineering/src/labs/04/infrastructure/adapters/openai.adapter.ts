import OpenAI from "openai";
import type { AIProviderAdapter } from "../../domain/llm-contract.types.ts";
import { LLMError } from "../../domain/llm-error.ts";
import {
	retryAftertMs,
	statusToErrorType,
} from "../helpers/error-translate.helper.ts";

export const openAIAdapter: AIProviderAdapter = (destination, config) => {
	const { apiKey, baseUrl } = config;

	const client = new OpenAI({
		apiKey: apiKey,
		baseURL: baseUrl,
		maxRetries: 0, // quiero gestinarlo yo
	});

	return async (model, request) => {
		try {
			/*
				docs: https://developer.mozilla.org/en-US/docs/Web/API/Performance/now

				no es lo mismo el performance.now() que el Date.now(). Ambos miden milisegundos
				pero el primero está hecho para medir el tiempo de un proceso, desde el momento que empieza
				al no tener un .end() lo que ghago para medir el tiempo es la diferencia entre el start
				y cunado llega al return
			*/
			const start = performance.now();
			const {
				/*
          dentro de request existe otro 'model' que si lo desestructuras teniéndo el mismo nombre que el que
          recibe al función acabaría usando este último (shadowing). lo he renombrado a logicalModel

          este customModel es el que pasa el cliente a la función clientLLM y son los que los usuarios
          'tienen acceso' ya que por detrás, dependiendo del que elijan, el config.json será el que 'decida'
          hacia qué porveedor y modelo (del proveedor, el modelo real) va la petición. -> lo que entra es un
          RawLLMRequest

          pero lo que tengo que devolver al servidor del proveedor es el modelo real, el que después de la
          conversión por config.json me pasas porque es él el que va a responder la cuestión y va a devolver
          la respuesta

          por lo que solo me haría falta usar el logicalModel en el cliente final que recoge el modelo que
          el usuairo va a usar y que posteriormente se 'traduce' al modelo real junto con su destination
        */
				messages,
				maxTokens,
				systemPrompt,

				// opcionales (aunque no ponga '| undefined' es gracias al .default por eso providerOptions si lo pone
				// porque estoy usando .optional(). porqeu al estar todos parseados ya (por el .infer) ninguno sale como
				// undefined
				timeoutMs,
				// maxAttempts,
				reasoningEffort,
				providerOptions,
			} = request;

			const raw = await client.chat.completions.create(
				{
					model,
					max_completion_tokens: maxTokens,
					messages: [{ role: "system", content: systemPrompt }, ...messages],

					/*
						reasoning effor no va a llegar aquí undefined porqeu le he puesto un .default('medium')
						...(reasoningEffort && { reasoning_effort: reasoningEffort }), <- no se va a dar nunca

						⬆️ esto creía que iba a ir así pero par aeste caso en concreto, anthropic tiene una excepción:
						max_tokens > budget_token. en mi caso son 256 y budget por defecto es 1024. este es el error
						qeu da claude:

						400 BadRequest: `max_tokens` must be greater than `thinking.budget_tokens`

						request: maxTokens = 256 (default) · reasoningEffort = "medium" (default)
						gateway: "fast" es en realidad un Claude detrás de LiteLLM/Bedrock
							reasoning_effort "medium" → lo traduce a thinking.budget_tokens ≈ 1024+
							regla de Anthropic: max_tokens > budget_tokens  →  256 > 1024? NO  →  400

						por lo que tengo que hacer el reasoning_effort opcional y es lógico porque sino el modelo
						podría estar pensando y antes de acabar que se haya consumido la cuota de max_tokens porqeu
						estos siempre son de salida tanto output como thinking tokens ambos se cuentan como salida.

						!por eso en el esquema de zod, el reasoningEffort va con .optional() y no .default
					*/
					...(reasoningEffort && { reasoning_effort: reasoningEffort }),
					...providerOptions,
				},
				{
					// maxRetries: maxAttempts, // si pongo esto aquói siginifica que va a reintentar cada petición maxAttempts
					// y lo que busco es crear un bucle que sea el que se ejecute tántas veces como esto diga pero que
					// por defecto sea una única vez (la petición)
					timeout: timeoutMs,
				},
			);

			const { choices, usage } = raw;

			const { message, finish_reason } = choices[0];

			let llmMessage: string;

			if (message.content !== null) {
				llmMessage = message.content;
			} else {
				throw new LLMError(
					// no tiene sentido traducir a un error http con statusToErrorType pq no lo es
					// solo que este error al ser un chat, sí seria un error
					"unknown",
					"The content message was empty",
					destination,
					{
						cause: message,
					},
				);
			}

			if (finish_reason !== "length" && finish_reason !== "stop") {
				throw new LLMError(
					// no tiene sentido traducir a un error http con statusToErrorType pq no lo es
					// solo que este error quizá no lo sea pero en mi app sí lo es
					"unknown",
					`Error inesperado. Error: ${finish_reason}`,
					destination,
					{
						cause: finish_reason,
					},
				);
			}

			return {
				model: raw.model,
				text: llmMessage,
				destination: destination,
				providerId: raw.id,
				finishReason: finish_reason,
				inputTokens: usage?.prompt_tokens ?? 0,
				outputTokens: usage?.completion_tokens ?? 0,
				latencyMs: Math.round(performance.now() - start),
			};
		} catch (error) {
			/*
				en el caso de que el error ya sea un LLMError significa que ha saltado alguno
				de los errores más arriba por lo que si no valido si es de tipo LLMError, este
				error se perderá y lanzará alguno de los siguientes que están en el catch
			*/
			if (error instanceof LLMError) {
				throw error;
			}

			/*
				necesito validar todas estas ramas antes de que APIError porque todas son hijas de esa
				por lo que son una variación de esta por loq ue tengo que ir de lo más específico a lo más 
				general (del hijo del hijo al padre, SIEMPRE)

				https://github.com/openai/openai-node#handling-errors
			*/
			if (error instanceof OpenAI.APIConnectionTimeoutError) {
				// aquí puede ser timeout o network y sería uno de los caso sne lo qeu sí se reintenta
				throw new LLMError("timeout", error.message, destination, {
					cause: error,
					// status: error.status, // no hay status para connection error
				});
			}

			// est ano tiene un código porqeu puede haber fallado cualquier conexión, desde el internet, como
			// que el usuario le haya dado parar conexión
			if (error instanceof OpenAI.APIConnectionError) {
				throw new LLMError("network", error.message, destination, {
					cause: error,
					// status: error.status,
				});
			}

			// igual que la APIConnectionError, son problemas de network por parte del usuairo: aborted
			if (error instanceof OpenAI.APIUserAbortError) {
				throw new LLMError("aborted", error.message, destination, {
					cause: error,
					// status: error.status,
				});
			}

			if (error instanceof OpenAI.APIError) {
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
							de error es el que ha sucedido. en los demás headers === undefined
						*/
						retryAfterMs: retryAftertMs(error.headers),
					},
				);
			}
			throw new LLMError(
				"unknown",
				"Unknown error has ocurred, try again later.",
				destination,
				{ cause: error },
			);
		}
	};
};
