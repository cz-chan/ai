import { createAgent } from "langchain";

const agent = createAgent({
	model: "openai:gpt-6-luna",

	tools: [], // Se añadirán herramientas en módulos posteriores
});

const result = await agent.invoke({
	messages: [
		{
			role: "user",
			content: `Extrae los datos: nombre, ciudad, pedido y cantidad del mensaje.
			 devuelve exclusivamente la respuesta en formato JSON
				si no se ha provisto de un dato devuelve null. 
				Mensaje: ana gonzález, pedido número 09987, está en madrid. cantidad por determina.`,
		},
	],
});

/*
	en el ejemplo usa .content, eso es un obj y siempre dará error, en la actualidad es .text
	
	el .content devuelve esto:
	[
		{
			type: 'text',
			text: '{"nombre":"Ana González","ciudad":"Madrid","pedido":"09987","cantidad":null}',
			annotations: [],
			phase: 'final_answer'
		}
	]
*/
const lastMessage = result.messages.at(-1)?.text;
const inJSON = (input: any) => JSON.parse(input);

console.log("=== SALIDA ===");
console.log(inJSON(lastMessage));
console.log("=== FIN DE LA SALIDA ===");
