import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { envs } from "../../../../../../config/envs.ts";
import { ACADEMY_EMBED_MODEL } from "../../../../../../types/ai-model-names.types.ts";

// la api key si está la coge por defecto
// ojo si invocas esto necesitas pasarle el modelo a usar sino usará gpt-3.5-turbo y está deprecated
export const langchainChatModel = new ChatOpenAI({
	model: "gpt-6-luna",
	/*
		en langchain, para usar modelos de razonamiento y tools a la vez
		no puedo usar la api v1/chat/completions (la antigua) tengo que
		usar v1/responses pero en langchain no viene activada por defecto
		por lo que tengo 2 opciones:

			- mantenerme en la versión antigua de completions y apagar el reasoning

				sería únicamente colocar: reasoning: { effort: "none" },

			- cambiar a la api de responses
				sería:
					1. activo response api:  useResponsesApi: true,
					2. puedo dejar el reason por defecto o modificarlo a mi antojo: reasoning: { effort: "low" },

		haciendo estos cambios en langchain ya podría usar gpt-6-luna para los rags.
		sin ninguna de esta configuración, me saltaría este mensaje de error:
			error: {
				message: "On this model, function tools conflict with the default 'reasoning_effort' in Chat Completions. To disable reasoning in Chat, set 'reasoning_effort' to 'none'. For reasoning across tool turns, check whether /v1/responses supports your model and settings.",
				type: 'invalid_request_error',
				param: 'reasoning_effort',
				code: null
			},
	*/
	useResponsesApi: true,
	// reasoning: { effort: "none" },
});
export const langchainEmbed = new OpenAIEmbeddings({
	model: "text-embedding-3-small",
	dimensions: 1536,
	encodingFormat: "float",
});

// funciones para usar la academia
export const academy_langchainChatModel = new ChatOpenAI({
	model: "fast",
	apiKey: envs.PRACTICE_API_KEY,
	configuration: {
		baseURL: envs.PRACTICE_API_URL_OPENAI,
	},
});
export const academy_langchainEmbed = new OpenAIEmbeddings({
	configuration: {
		apiKey: envs.PRACTICE_API_KEY,
		baseURL: envs.PRACTICE_API_URL_OPENAI,
	},
	model: ACADEMY_EMBED_MODEL,
	dimensions: 1024,
	encodingFormat: "float",
});
