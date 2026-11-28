import { createAgent } from "langchain";

const system_prompt = `
# ROL
Eres un extractor de información para el CRM de una tienda online.

# CONTEXTO
Los clientes preguntan por pedidos, retrasos, devoluciones y cambios.

# TAREA
Identifica nombre, pedido_id, motivo y urgencia.
Motivos: estado_pedido, retraso_entrega, devolucion, cancelacion,
cambio_producto, reclamacion_reiterada, multiples_pedidos, otro.

# FORMATO
Devuelve exclusivamente un objeto JSON con cuatro propiedades:
{"nombre":null,"pedido_id":null,"motivo":"otro","urgencia":"baja"}

# RESTRICCIONES
- Usa null si falta el nombre o el pedido.
- Conserva los ceros iniciales y las letras del pedido_id.
- Si aparecen dos IDs distintos, pedido_id=null y motivo="multiples_pedidos".
- Si hay reclamación reiterada, urgencia="alta".
- Si el pedido no llega, motivo="retraso_entrega" y urgencia="media".
- En otros casos, urgencia="baja".
- No inventes datos ni agregues texto fuera del JSON.
`;

const agent = createAgent({
	model: "openai:gpt-6-luna",
	systemPrompt: system_prompt,
	tools: [], // Se añadirán herramientas en módulos posteriores
});

const result = await agent.invoke({
	messages: [
		// zero shot (solo un mensaje, el de marianico)
		{
			role: "user",
			content: `Soy Manrianico y aún no me ha llegado mi pedido 90087`,
		},
	],
});

const fewShotResult = await agent.invoke({
	messages: [
		// EJEMPLO 1
		{ role: "user", content: "Soy Ana, ¿dónde está el pedido A102?" },
		{
			role: "assistant",
			content:
				'{"nombre":"Ana","pedido_id":"A102","motivo":"estado_pedido","urgencia":"baja"}',
		},

		// EJEMPLO 2 (caso borde/edgecases: ceros iniciales)
		{ role: "user", content: "Mi pedido 00044 sigue sin llegar" },
		{
			role: "assistant",
			content:
				'{"nombre":null,"pedido_id":"00044","motivo":"retraso_entrega","urgencia":"media"}',
		},

		// EJEMPLO 3 (cambio de producto)
		{ role: "user", content: "Soy Pedro. Necesito otra talla del pedido C-10" },
		{
			role: "assistant",
			content:
				'{"nombre":"Pedro","pedido_id":"C-10","motivo":"cambio_producto","urgencia":"baja"}',
		},

		/*
			los prompts de arriba son todos ejemplos que se le pasa al modelo antes de empezar cualquier cosa.
			es tu 'pre entreno' para decirle al modelo cómo debería comportarse.

			la ventaja: es más 'listo' o sabe actuar mejor
			desventaja: consume más tokens porque está teniendo un input mayor

		*/

		// NUEVO MENSAJE: el modelo debe generalizar el patrón
		{ role: "user", content: "Soy Laura. No ha llegado mi pedido 00087" },
	],
});

const content = result.messages.at(-1)?.text;
const content2 = fewShotResult.messages.at(-1)?.text;
const inJSON = (input: any) => JSON.parse(input);

if (typeof content2 !== "string") {
	throw new Error("El content no es un string");
}

try {
	// console.log(`"################ zero-shot output"\n`, inJSON(content));
	console.log(`"################ zero-shot output"\n`, inJSON(content2));
} catch (error) {
	console.log(`Contenido no interpretable como JSON`, content);
}
