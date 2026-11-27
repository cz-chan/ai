import Anthropic from "@anthropic-ai/sdk";
import { AGENT_SYSTEM_PROMPT } from "./system-prompt.ts";
import type { AgentResponse } from "../types/provider.types.ts";
import { ALL_TOOLS_DEFINITION } from "./tool-registry.ts";
import { anthropicClient } from "../llm/anthropic/anthropic.ts";
import { configLLM } from "../config.ts";

const MAX_TOOL_CALLS = 8;

interface InitialDevAssistantAgent {
	messages: Anthropic.Messages.MessageParam[];
	totalInputTokens: number;
	totalOutputTokens: number;
	turns: number;
	toolCallsLastTurn: number;
}

const createInitialDevAssistantAgentState = (): InitialDevAssistantAgent => ({
	messages: [],
	totalInputTokens: 0,
	totalOutputTokens: 0,
	turns: 0,
	toolCallsLastTurn: 0,
});

export class DevAssistantAgent {
	private readonly systemPrompt: string;
	private state: InitialDevAssistantAgent;

	/*
    el constructor SOLO debe pedir aquello que varía desde fuera, es decir el system prompt
    
    lo demás cuando se hace la instancia de la clase se asignan como valores por defecto y 
    lo que quieres es uqe cada instancia de la clase siempre se inicialice con los mismos 
    valores y no que puedan ser mandados a la clase (en esta clase no tendría sentido esto)
    por eso lo único que hay en el constructor es el system prompt
  
    por lo que todo lo comentado dentro del constructor sobra y se deben inicializar arriba
    para que cuando la instancia de la clase se haga, ya se haya creado esos valores
  */
	constructor(
		systemPrompt: string = AGENT_SYSTEM_PROMPT,
		// messages: Anthropic.Messages.MessageParam[] = [],
		// totalInputTokens: number = 0,
		// totalOutputTokens: number = 0,
		// turns: number = 0,
		// toolCallsLastTurn: number = 0,
	) {
		this.systemPrompt = systemPrompt;
		this.state = { ...createInitialDevAssistantAgentState() };
		// this.messages = messages;
		// this.totalInputTokens = totalInputTokens;
		// this.totalOutputTokens = totalOutputTokens;
		// this.turns = turns;
		// this.toolCallsLastTurn = toolCallsLastTurn;
	}

	/*
    
  */
	async chat(
		userMessage: string,
		onChunk?: (fragment: string) => void,
	): Promise<AgentResponse> {
		this.state.turns++;

		const toolsUsed: string[] = [];
		let inputTokensThisTurns = 0;
		let outputTokensThisTurns = 0;

		this.state.messages.push({ role: "user", content: userMessage });
		console.log(`agent processing tunr ${this.state.turns}...`);

		const sdkTools = ALL_TOOLS_DEFINITION as Anthropic.Messages.Tool[];

		// loop de llamadas a claude pero no pueden ser en forma de streaming porque
		// necesitas inspeccionar el "stop reason" y los bloques de contenido

		while (this.state.toolCallsLastTurn < MAX_TOOL_CALLS) {
			const response = await anthropicClient.messages.create({
				model: configLLM.model,
				max_tokens: 4096,
				system: this.systemPrompt,
				tools: sdkTools,
				messages: this.state.messages,
			});

			// acumulaación de token
			inputTokensThisTurns += response.usage.input_tokens;
			outputTokensThisTurns += response.usage.output_tokens;
			this.state.totalInputTokens += response.usage.input_tokens;
			this.state.totalOutputTokens += response.usage.output_tokens;

			//
			if (response.stop_reason === "end_turn") {
				const finalText = response.content
					.filter(
						(block): block is Anthropic.Messages.TextBlock =>
							block.type === "text",
					)
					.map((block) => block.text)
					.join("\n");

				// esto if hace una SEGUNDA llamada a claude para entregar el contenido en forma
				// de streaming lo que es un doble gasto porqeu ya tenemos hemos hecho la primera
				// llamada y tenemos el contenido
				if (onChunk) {
					const stream = anthropicClient.messages.stream({
						model: configLLM.model,
						max_tokens: 4096,
						system: this.systemPrompt,
						tools: sdkTools,
						messages: this.state.messages,
					});

					let streamedText = "";
				}
			}
		}
	}
}
