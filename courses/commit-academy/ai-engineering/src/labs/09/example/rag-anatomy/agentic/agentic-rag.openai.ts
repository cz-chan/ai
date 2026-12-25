/*
  en este archivo está la creación de un agentic rag.

  la diferencia con los otros dos (advanced y naive) es que
  en este hay un modelo que se interpone entre la query y qué
  es lo que se va a tener que hacer.
  o dicho de otra forma, es una llamada normal a un modelo pero
  que tiene una tool que es el rag.

  por lo que el funcionamiento es igual al de una llamada normal
  a un modelo + tools que le permite hacer ciertas acciones en código
  más allá de ser un chat.

  este llm 'guardian' tendrá un system prompt que dependiendo de este
  y la query que le llegue podrá o no activar el rag. de esta manera
  conseguimos que no se hagan llamadas innecesarias a la base de datos
  ni se haga el embedding de queries que no tiene  sentido para el 
  caso de uso del rag que nosotros tenemos, como por ejemplo saludar.
*/

import type OpenAI from "openai";
import { zodFunction } from "openai/helpers/zod";

import { createInMemorySearchOpenai } from "../naive/with-openai/search.openai.ts";
import z from "zod";
import { academy_openaiClient } from "../naive/with-openai/embed-model.openai.ts";

// habilitamos la búsqueda en la base de datos (en este caso en memoria)
const searcInDB = await createInMemorySearchOpenai();

// creamos la tool / rag
// la definición de la tool se puede hacer con json o con zod (me gusta más zod y siento que es más entendible y mantenible)
const toolWithJSON: OpenAI.ChatCompletionTool[] = [
	{
		type: "function",
		function: {
			name: "documentation_searcher",
			description:
				"Search the documentation about Lumen Bikes. Search for each piece of information you need",
			parameters: {
				type: "object",
				properties: {
					query: "string",
					description: "What to Look For, in a nutshell",
				},
				required: ["query"],
			},
		},
	},
];

// doc de como crear estos zodFunctions:
// https://github.com/openai/openai-node/blob/main/docs/helpers.md
// https://github.com/openai/openai-node/blob/main/docs/tools.md

/*
	la ventaja de usar los esquemas de zod es que sirve para
	el modelo, los tipos y la validación haciéndola la única fuente
	de la verdad
*/
const querySchema = z.object({
	// esta query lo que le dice es que rescriba la query si hace falta para encontrarla de mejor manera
	query: z.string().meta({ description: "What to Look For, in a nutshell" }),
});
const toolWithZod = [
	zodFunction({
		name: "documentation_searcher",
		description:
			"Search the documentation about Lumen Bikes. Search for each piece of information you need",
		parameters: querySchema,
	}),
];

const runAgent = async (
	query: string,
): Promise<{ response: string; searchs: string[] }> => {
	// creamos de manera 'artificial' el primer mensaje que se le envia al llm
	const messages: OpenAI.ChatCompletionMessageParam[] = [
		{
			role: "system",
			content: `Eres el asistente de Lumen Bikes. Para datos de la tienda, 
			usa buscar_documentacion no los inventes. Para saludos o charla, responde sin buscar.`,
		},
		{ role: "user", content: query },
	];

	// aquí se van a guardar las distintas búsquedas
	// que tuvo que hacer el agente para encontrar la respuesta
	const searchs: string[] = [];

	/*
		el bucle es para poder definir un número de vueltas finito pq
		siempre quieres que entre al loop pq es donde se ejecuta la
		llamada al modelo pero quieres tener un número concreto de
		vueltas que de con la que como mucho, devolverá aquello que 
		haya encontrado pq cada vuelta al ser una llamada, es cote

		la intención es que si después de ejecutar la primera vuelta
		ha habido una llamada a una tool, significa que no ha encontrado
		respuesta (o lo que es lo mismo, que ha tenido que hacer el 
		embedding por lo que es una respuesta que necesita de búsqueda
		en la db para responderse)


	*/
	for (let loop = 0; loop < 5; loop++) {
		const response = await academy_openaiClient.chat.completions.create({
			model: "fast",
			messages: messages,
			tools: toolWithZod,
		});

		const llmMessage = response.choices[0].message;
		// de aquello que nos devuelva el llm con la respuesta lo pusheamos a la
		// cadena de messages para añadirlo al contexto
		messages.push(llmMessage);

		// si no ha habido una llamada a la tool, salimos pq ha encontrado la respuesta
		if (!llmMessage.tool_calls?.length) {
			return { response: llmMessage.content ?? "", searchs };
		}

		/*
			el tipo de la llamada depende de cómo definimos la tool:
				- 'function': llega un JSON con los campos de nuestro schema (zod)
				- 'custom': llega un único string de texto libre, sin campos. llegaría
				algo como (imagina un objeto) si estuviera con json.stringlify, lleno de
				comillas y \n

			aquí todas nuestras tools son 'function', (pq uso zodFunction) en el esquema
			así que saltamos cualquier otra. además, con este if TypeScript ya sabe 
			que existe call.function y los campos son name y arguments y es dentro de
			estos arguments donde tengo el esquema de zod que en este caso solo es query
		*/

		for (const call of llmMessage.tool_calls) {
			/*
				en caso de no ser una función lo que se ha llamado, no nos interesa porque
				para este caso estamos creando siempre funtions pero el otro valor es 
				'custom' que equivale a un texto libre con los parámetros que yo quiera.

				en caso de function tiene una estructura concreta
			*/
			if (call.type !== "function") continue;

			console.log(call.function.name, call.function.arguments);

			// este raw solo devuelve el obj de zod: {query: '...'} por eso desestructuro
			// const raw = JSON.parse(call.function.arguments);
			const { query } = JSON.parse(call.function.arguments);

			searchs.push(query);
			const chunks = await searcInDB(query, 3);
			messages.push({
				role: "tool",
				tool_call_id: call.id,
				content: chunks
					.map((chunk) => `[${chunk.id}] ${chunk.text}`)
					.join("\n\n"),
			});
		}
	}

	return { response: "(el agente no terminó en 5 vueltas)", searchs };
};

for (const pregunta of [
	"Hola, ¿qué tal?", // esta no debería llamar al rag
	"¿Qué garantía tiene la batería de la Lumen Cargo y quién la fabrica?", // aquí si debería llamar
]) {
	const { response, searchs } = await runAgent(pregunta);
	console.log("=".repeat(70));
	console.log("PREGUNTA:", pregunta);
	console.log("BÚSQUEDAS:", searchs.length ? searchs.join(" | ") : "(ninguna)");
	console.log("RESPUESTA:", response);
}
