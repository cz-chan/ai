// este ejemplo es una extrensión del 05
//! PARA OBTENER TRAZABILIDAD ESTÁ LANGCHAIN SMITH que te permite observar cómo se ha comportado el agente

import pg from "pg";
import z from "zod";

import { stampRetryable } from "@langchain/core/errors";
import {
	createAgent,
	tool,
	toolCallLimitMiddleware,
	toolRetryMiddleware,
} from "langchain";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const DEMO_EMAIL = "yeye@example.com";

const saveCandidates = tool(
	async (context) => {
		const { decision, email, name } = context;

		const created_at = new Date();

		const uuid = crypto.randomUUID(); // no le estoy pasando la función al agente para uqe lo cree

		console.log(`[tool] save_candidate -> ${name} (${decision})`);

		await db.query(
			`INSERT INTO candidates (id, name, email, decision, created_at) values ($1, $2, $3, $4, $5)`,
			[uuid, name, email, decision, created_at],
		);
		return `Candidate ${name} saved.`;
	},
	{
		name: "save_candidate",
		description:
			"Save the candidate in the database when you have their decision.",
		schema: z.object({
			id: z.uuid().meta({
				description:
					"the user id. this is a random and unique identifier for the db. Use the 'generateUUID' tool to generate it.",
			}),
			name: z.string().meta({ description: "cadidate name" }),
			email: z.string().meta({ description: "cadidate email" }),
			decision: z
				.enum(["APPROVED", "TO REVIEW", "NOT QUALIFIED"])
				.meta({ description: "final decision" }),
			created_at: z.iso
				.date()
				.meta({ description: "the timestamp for the postulation" }),
		}),
	},
);

// llamada a una api externa
const getExternalProfile = tool(
	async ({ userId }) => {
		console.log(`reintentando...`);

		// https://jsonplaceholder.typicode.com/
		const response = await fetch(
			`https://jsonplaceholder.typicode.com/users/${userId}`,
		);

		if (!response.ok) {
			const error = new Error(`JSONPlaceholder responses ${response.status}`);

			/*
			este stamp... viene por parte de langchin y le dice al framework que reintente la petición
			en aquellos casos en lso que tenga sentido por el status code.

			como se vio en el lab04, tiene sentido los 5xx y el 429 con el retry after pero los demás
			4xx no tendría sentido ya que es culpa del peyload o de loq eu le estamos pidiendo nosotros
		*/
			throw stampRetryable(error, false);
		}

		// esta firma la puedo hacer porque es la forma en la que viene los datos simplifi. de usuarios de placeholder
		// docs: https://jsonplaceholder.typicode.com/users
		const user = (await response.json()) as {
			name: string;
			company: { name: string };
			address: { city: string };
		};
		const { name, company, address } = user;

		console.log(` ✅ respuesta recibida!`);
		return JSON.stringify({
			name: name,
			company: company.name,
			city: address.city,
		});
	},
	{
		name: "get_external_profile",
		description:
			"Check the user external profile (current company and city) through their id",
		schema: z.object({
			userId: z.number().meta({ description: "external profile candidate id" }),
		}),
	},
);

// declaración del agente a través de langchain
const agent = createAgent({
	model: "openai:gpt-6-luna",
	tools: [saveCandidates, getExternalProfile],
	middleware: [
		toolRetryMiddleware({
			// esto es la lógica de negocio que está en el lab 04 en domain: llmRequest
			maxRetries: 3, // cuántas veces va a hacer el REINTENTO
			initialDelayMs: 500,
			backoffFactor: 2,
		}),
		toolCallLimitMiddleware({
			toolName: "get_external_profile", // ojo que el nombre debe ser igual que el name puesto en el schema
			/*
				este run limit limita la cantidad de veces que se va a hacer la función async de getExternalProfile
				!ojo cuantas veces va a limitar la EJECUCIÓN, NO EL REINTENTO
				este control de reintentos lo lleva el toolRetry
			
			*/
			runLimit: 1,
		}),
	],
	systemPrompt: `
You are a recruitment assistant for the Backend Developer position.
If the candidate has 2 or more years of experience, is APROCED. If they have less than 2, NOT QUALIFiED.

Steps:
1. Read the candidate’s external profile
2. Decided if the candidate is APPROVAL or NOT QUALIFIED
3. Save the candidate using 'save_candidate'.
4. If trhe candidate is already saved, do not save again and continue.
4. Answer in one line: decission and current company.
`,
});

try {
	const result = await agent.invoke(
		{
			messages: [
				{
					role: "user",
					content: `Hola soy marta (${DEMO_EMAIL}) y llevo 6 años trabajando con NODEJS en delaware y mi id externo es el 1`,
				},
			],
		},
		// este es el máximo de pasos que va a poder hacer el agente para realizar la tarea. por defecto son 25
		//  es el parámetro que actúa como 'interruptor de emergencia' para evitar que un agente entre en un bucle infinito de llamadas a tools
		{ recursionLimit: 10 },
	);

	console.log(result.messages.at(-1)?.content);
	const savedQuery = await db.query(
		"SELECT name, decision FROM candidates WHERE email = $1",
		[DEMO_EMAIL],
	);

	console.log(`\n en la db:`, savedQuery.rows);
} catch (error) {
	console.log(error);
} finally {
	await db.query("DELETE FROM candidates WHERE email = $1", [DEMO_EMAIL]); // limpuamos demo
}

await db.end();
