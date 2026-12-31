import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";

import { envs } from "../../config/envs.ts";
import type { Lab09ChatModels } from "./types.ts";
import { ACADEMY_EMBED_MODEL } from "../../types/ai-model-names.types.ts";

export const EMBED_MODEL_DIMENSIONS = 1024;

export const embed_model = new OpenAIEmbeddings({
	configuration: {
		apiKey: envs.PRACTICE_API_KEY,
		baseURL: envs.PRACTICE_API_URL_OPENAI,
	},
	model: ACADEMY_EMBED_MODEL,
	dimensions: EMBED_MODEL_DIMENSIONS,
	encodingFormat: "float",
});

export const chat_model = (model: Lab09ChatModels) =>
	new ChatOpenAI({
		model: model,
		apiKey: envs.PRACTICE_API_KEY,
		configuration: {
			baseURL: envs.PRACTICE_API_URL_OPENAI,
		},
	});
