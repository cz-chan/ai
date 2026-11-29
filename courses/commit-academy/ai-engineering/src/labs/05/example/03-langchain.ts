// First install: npm install langchain zod @langchain/openai
import { createAgent, providerStrategy } from "langchain";

const contactInfoSchema = {
	type: "object" as const, // si no pongo as const salta el error por culpa de TS
	description: "Información de contacto para una persona",
	properties: {
		name: {
			type: "string",
			description: "Nombre de la persona",
		},
		email: {
			type: "string",
			description: "Email de la persona",
		},
		phone: {
			type: "string",
			description: "Teléfono de la persona",
		},
		address: {
			type: "object", // aquí as const no es necesario
			description:
				"The address of the person with their street, number and location.",
			properties: {
				street: {
					type: "string",
					description: "the street of the house",
				},
				number_house: {
					type: "number",
					description: "the house number",
				},
				location: {
					type: "string",
					description: "the location of the house",
				},
			},
			// las propiedades requeridas tb se le deben pasar como parámetro obligatorio
			// justo dentro del objeto que se ha declarado
			required: ["street", "number_house", "location"],
			additionalProperties: false, // en openai esta property es necesaria
		},
	},
	required: ["name", "email", "phone", "address"],
	additionalProperties: false, // en openai esta property es necesaria
};

const agent = createAgent({
	model: "openai:gpt-6-luna",
	systemPrompt: `Eres un agente que se encarga de recolectar datos de personas.`,
	responseFormat: providerStrategy(contactInfoSchema),
});

const response = await agent.invoke({
	messages: [
		{
			role: "user",
			content:
				"Extract contact info from: John Doe, jonhdoe@google.com, (1)8479375. I live in Delawer, Dover 001",
		},
	],
});

console.log(response.structuredResponse);
