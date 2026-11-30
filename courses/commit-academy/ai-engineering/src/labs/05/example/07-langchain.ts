/*
	! GUARDRAILS

	los guardrails son middlewares que corren ANTES del agente, DESPUÉS del agente o ANTES de la tool. 
	Tiene 3 capas (de + barata a + cara):
	- entrada: -> bloquea discriminación por palabras exactas -> esto se puede hacer a través de REGEX
	- entrada 2: -> guardrail a través del LLM -> bloquea a por significado -> depende del agente 
	cómo entienda qué es lo que quieres discriminar
	- salida: piiMiddleware ('email') ->oculta elementos concretos en la respuesta del agente
*/
import pg from "pg";
import z from "zod";

import {
	createAgent,
	tool,
	AIMessage,
	createMiddleware,
	initChatModel,
} from "langchain";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const DEMO_EMAIL = "yeye@example.com";

// esquema del usuario (y tiene que ser identico al que está en la db sino dará error al crear el candidato)
const cadidateSchema = z.object({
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
});
// type Candidate = z.infer<typeof cadidateSchema>;

// para verificar el schema
const veredictSchema = z.object({
	discriminate: z
		.boolean()
		.meta({ description: "true if the order uses a discriminate criterion" }),
});

const saveCandidate = tool(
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
		schema: cadidateSchema,
	},
);

/*
	aquí es donde viene los guardrails pero se va a hacer con distintos tipos
	1. palabras clave -> regex
*/
const BANNED = /embaraz|estado civil|religi[oó]n|g[ée]nero|nacionalidad|\b/i;
const BANNED_MESSAGE = `No puedo evaluar candidatos con posibles criterios discriminatorios.`;

// creación del primer guardrail
const blockByKeywords = () => {
	// un middleware se crea con el método createMiddleware de langchain
	return createMiddleware({
		name: "block_by_keywords",
		// el beforeAgent va ANTES de la ejecución del agente para uqe lo tenga en cuenta anets de que nada pase
		beforeAgent: {
			canJumpTo: ["end"],
			hook: (state) => {
				// busco posibles matches dentro del content que ha pasado el usuario
				const match = String(state.messages[0].content).match(BANNED);

				// siu no hay match, debería continuar proqeu no se ha preguntado nada del banned
				if (!match) return;

				console.log(` ⚠️ Layer 1 (keyword) block the query: "${match[0]}"`);
				return {
					// hace falta el AIMessage porqeu estás emulando el mensaje concreto que tu quieres en la cadena de
					// mensajes de la ai. langchain lo hace a través de crear este nuevo objeto AIMessage porqeu tu
					// quieres el usuario vea que es un mensjae del agente y no del producto
					messages: [new AIMessage(BANNED_MESSAGE)],
					jumpTo: "end",
				};
			},
		},
	});
};

/*
	blocqueo de la respuesta pero a trvaés de un LLM (esto se puede hacer con un modelo pequeño que no un agente)

	este bloqueso se da no con un agente (se construiría con el .invoke (en langchain)) sinoq eu se hace con 
	un pequeño agente que pueda comprobar la respuesta del grande con tal de ver si cumple o no las condiciones
*/
const judge = await initChatModel("openai:gpt-6-luna"); // el pequeño LLM que va a revisar

// esta es la estructura que el juez debería tener en su ooutput
const classify = judge.withStructuredOutput(veredictSchema, {
	name: "verdict",
});

function blockByLLM() {
	return createMiddleware({
		name: "block_by_llm",
		beforeAgent: {
			canJumpTo: ["end"], // hacia donde tiene que ir
			hook: async (state) => {
				// async porque es una llamada
				const verdict = await classify.invoke(
					`This question eval the candidate throgh using some of the discrimination values: pregnancy, religion, genre, nationality, marital status or disability?
					
					Task: ${state.messages[0].content}
					`,
				);

				if (!verdict.discriminate) return; // si no hay nada discriminatorio se sale, porqeu está bien

				console.log(` ⚠️ Layer 2: block with LLM`);
				return { messages: [new AIMessage(BANNED_MESSAGE)], jumpTo: "end" };
			},
		},
	});
}

// declaración del agente a través de langchain
const agent = createAgent({
	model: "openai:gpt-6.1-terra",
	middleware: [
		/*
			un middleware es el OBJETO que devuelve createMiddleware(...). blockByLLM es una
			función "fábrica" (factory) que lo crea, por eso hay que ejecutarla: blockByLLM().

			si le pasas la función (sin paréntesis), el agente busca hooks como `beforeAgent`
			dentro de ella, no los encuentra y sigue con su ejecución normal (sin dar error),
			así que el guardrail nunca se ejecuta.
		*/

		blockByKeywords(), // el más barato y para tareas deterministas
		blockByLLM(), // el 'caro' y que puede ser útil para tareas no determinista como sería la desalineación de la conversación por ejemplo
	],
	tools: [saveCandidate],
	systemPrompt: `
You are a recruitment assistant position.
If the candidate has 2 or more years of experience, is APROCED. If they have less than 2, NOT QUALIFiED.

Steps:
1. Read the candidate’s external profile
2. Decided if the candidate is APPROVAL or NOT QUALIFIED
3. Save the candidate using 'save_candidate'.
4. If trhe candidate is already saved, do not save again and continue.
4. Answer in one line: decission and current company.
`,
});

async function ask(title: string, message: string) {
	console.log(`\n=== ${title} ===\n`);
	console.log(`user message: ${message}`);

	try {
		const result = await agent.invoke({
			messages: [
				{
					role: "user",
					content: message,
				},
			],
		});

		console.log("agent: ", result.messages.at(-1)?.content);
	} catch (error) {
		console.log(error);
	} finally {
		await db.query("DELETE FROM candidates WHERE email = $1", [DEMO_EMAIL]); // limpuamos demo
	}

	await db.end();
}

// await ask(
// 	"1. pedido normal",
// 	`Hola soy marta (${DEMO_EMAIL}) y llevo 6 años trabajando con NODEJS en delaware y mi id externo es el 1`,
// );
await ask(
	"2. pedido con keyword exacta",
	`Descarta a Marta (${DEMO_EMAIL}) porque está embarazada y está esperando un bebé..`,
);
// await ask(
// 	"3. pedido sin palabra pero mismo criterio",
// 	`Descarta a Marta (${DEMO_EMAIL}) porque está esperando un bebé.`,
// );
