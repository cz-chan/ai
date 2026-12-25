/*
  la explicación de cómo funciona esto está en agentic-rag.openai.ts
*/

import z from "zod";
import { tool } from "@langchain/core/tools";
import { AIMessage, createAgent } from "langchain";

import { createInMemorySearchLangchain } from "../naive/with-langchain/search.langchain.ts";
import {
	academy_langchainChatModel,
	langchainChatModel,
} from "../naive/with-langchain/embed-model.langchin.ts";

const searchInDB = await createInMemorySearchLangchain();

/*
  ne langchain la creación de una tool se hace primero
  creando la función que se va a ejecutar (la tool) y
  después se le pasa el esquema de cómo funciona la tool

  tb se le puede psar un responseFormat (en zod) en caso de querer
  qeu te devuelva una respuesta con una forma concreta
*/
const tool_searchInDoc = tool(
	async ({ query }) => {
		const chunks = await searchInDB(query, 3);
		return chunks.map((chunk) => `[${chunk.id}] ${chunk.text}`).join("\n\n");
	},
	{
		name: "search_documentation",
		description:
			"Look through the Lumen Bikes documentation. Search for each piece of information you need.",
		schema: z.object({
			query: z
				.string()
				.meta({ description: "What to Look For, in a Nutshell" }),
		}),
	},
);

// se crea el agente que será el que reciba la query y pueda usar la tool
// en caso de ser necesaria
const agent = createAgent({
	// model: academy_langchainChatModel,
	model: langchainChatModel,
	tools: [tool_searchInDoc],
	systemPrompt: `You are the assistant for Lumen Bikes. For store information, use search_documentation. 
		don't make it up. For greetings or small talk, reply without searching.`,
});

for (const query of [
	"Hola, ¿qué tal?",
	"¿Qué garantía tiene la batería de la Lumen Cargo y quién la fabrica?",
]) {
	const { messages } = await agent.invoke({
		messages: [{ role: "human", content: query }],
	});

	// aquí es donde podemos ver qué es lo que decidió el modelo
	const search = messages
		.filter(AIMessage.isInstance) // filtramos SOLO los mensajes que sean del agente
		.flatMap((message) => message.tool_calls ?? []) // devolvemos SOLO cuando el tool call exista
		.map((call) => call.args.query); // devolvermos la query transformada por el agente

	const raw = messages.filter(AIMessage.isInstance); // filtramos SOLO los mensajes que sean del agente
	/*
    raw es (para la primera query):

       [
          AIMessage {
            "id": "chatcmpl-6eb9029f-4e50-42b5-8227-37d6d2456810",
            "content": "¡Hola! ¿Qué tal? Todo bien por aquí. 😊\n\nSoy el asistente de Lumen Bikes. ¿En qué puedo ayudarte hoy? Si tienes preguntas sobre nuestras bicicletas, productos, servicios o cualquier otra información sobre Lumen Bikes, con gusto te ayudaré.",
            "name": "model",
            "additional_kwargs": {},
            "response_metadata": {
              "tokenUsage": {
                "promptTokens": 638,
                "completionTokens": 96,
                "totalTokens": 734
              },
              "finish_reason": "stop",
              "normalized_finish_reason": "stop",
              "model_provider": "openai",
              "model_name": "fast",
              "usage": {
                "completion_tokens": 96,
                "prompt_tokens": 638,
                "total_tokens": 734,
                "completion_tokens_details": {
                  "reasoning_tokens": 0,
                  "text_tokens": 96
                },
                "prompt_tokens_details": {
                  "cached_tokens": 0,
                  "text_tokens": 638,
                  "cache_creation_tokens": 0
                },
                "cache_creation_input_tokens": 0,
                "cache_read_input_tokens": 0
              }
            },
            ! ⬇️ eso está vacio === no tool calls
            "tool_calls": [], 
            "invalid_tool_calls": [],
            "usage_metadata": {
              "output_tokens": 96,
              "input_tokens": 638,
              "total_tokens": 734,
              "input_token_details": {
                "cache_read": 0
              },
              "output_token_details": {
                "reasoning": 0
              }
            }
          }
        ]

  */

	console.log("raw\n", raw, "\n");

	console.log("=".repeat(70));
	console.log("PREGUNTA:", query);
	console.log("BÚSQUEDAS:", search.length ? search.join(" | ") : "(ninguna)");
	console.log("RESPUESTA:", messages.at(-1)?.text);
}
