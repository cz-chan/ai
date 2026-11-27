import "dotenv/config"; // Carga automáticamente el archivo .env

import { createAgent } from "langchain";

const agent = createAgent({
	model: "gpt-5",

	tools: [], // Se añadirán herramientas en módulos posteriores
});

const result = await agent.invoke({
	messages: [
		{
			role: "user",
			content: "Extrae los datos del siguiente mensaje: ...",
		},
	],
});

const lastMessage = result.messages[result.messages.length - 1];

console.log("=== SALIDA ===");
console.log(lastMessage.content);
console.log("=== FIN DE LA SALIDA ===");
