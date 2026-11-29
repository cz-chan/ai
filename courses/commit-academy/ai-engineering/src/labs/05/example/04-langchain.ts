// First install: npm install langchain zod @langchain/openai
import { createAgent, providerStrategy } from "langchain";
import z from "zod";

const contactInfoSchema = z.object({
	name: z.string().describe("The name of the person"),
	email: z.string().describe("The email address of the person"),
	phone: z.string().describe("The phone number of the person"),
	address: z.string().describe("The address number of the person"),
});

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
				"Extract contact info from: John Doe, jonhdoe@google.com, (1)8479375.",
		},
	],
});

console.log(response.structuredResponse);
