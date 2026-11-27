import type { OwnModels } from "../config/config.types.ts";
import type {
	RawLLMRequest,
	ReasoningEffort,
} from "../domain/llm-contract.types.ts";
import { createLLMClient } from "../application/createLLMClient.ts";
import { adapterFor, targetFor } from "../infrastructure/llm-client.deps.ts";

const SYSTEM_PROMPT = "RESPONDE EN UNA FRASE";

export interface UserMessage {
	prompt: string;
	model: OwnModels;
	maxTokens?: number;
	reasoningEffort?: ReasoningEffort;
}
/*
	esta app sería la puerta de entrada que vería el usuario final donde puede elegir 
	qué preguntar y con qué modelo 
*/

export const userMessage: UserMessage = {
	prompt: "¿Cómo te encuentras hoy?",
	model: "rapido",
};

function app(message: UserMessage): RawLLMRequest {
	const { model, prompt, maxTokens, reasoningEffort } = message;

	return {
		ownModel: model,
		messages: [{ role: "user", content: prompt }],
		maxTokens: maxTokens,
		reasoningEffort: reasoningEffort,
		systemPrompt: SYSTEM_PROMPT,
	};
}

// creo el cliente que será el que haga toda la mágia entre lo que llega del mundo exterior y lo transforma
const client = createLLMClient({ adapterFor, targetFor });

console.log(await client(app(userMessage)));
