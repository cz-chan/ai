import { createAgent, providerStrategy, tool } from "langchain";
import pg from "pg";
import z from "zod";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

const generateUUID = tool(() => crypto.randomUUID(), {
	name: "generateUUID",
	// las descriptions de las tools son útiles para que el LLM la use para decidir cuándo
	// invocar la tool durante la conversación
	description: "create a unique uuid for the user",
	schema: z.object({
		uuid: z.uuid().meta({ description: "the uuid for the user" }),
	}),
});

const saveCandidates = tool(
	async (context) => {
		/*
    lo que entra/llega como contexto es aquello que llega por el esquema que se ha indicado abajo
    es decir, el propio esquema
    */
		const { decision, email, name, id } = context;
		// const uuid = crypto.randomUUID();

		/*
			cuando quiero crear un elemento desde el código y no desde el esquema (porque no se lo puedo pasar)
			lo hago a través de código y no añado en la posición en la que está la columna con el 
			array y el número/posición que debería coger en la db
		*/
		const created_at = new Date();

		//esto es lo que se va a ejecutar
		await db.query(
			// esta query es lógica de negocio, puede ser cualquier cosa que el negocio necesite o incluso no
			// ser una query pero para este ejemplo lo es
			`INSERT INTO candidates (id, name, email, decision, created_at) values ($1, $2, $3, $4, $5)`,
			[id, name, email, decision, created_at], // valores de los parámetros a los que pertenece (en el mismo orden)
		);
		return `${name} candidate saved.`;
	},
	{
		/*
      el formato del objeto es:
        nombre
        descripción
        esquema que tiene que tener el objeto el cual voy a querer validar

			!ojo
			el schema de una tool SOLO describe lo que el LLM tiene que inventar o extraer por lo que
			en mi caso, el created_at sobraría porque no tiene que extraerlo el modelo de ningún sitio
			sino que soy yo el que lo crea en runtime

			pero si quiero aún hacerlo más abstracto, podría poner en la columba de created_at, cuando se crea
			una bandera de 'DEFAULT now()' para que cada vez que se cree un registro esto se haga automáticamente
			sin tene que crear nada de código y sea la propia db la que lo haga

			!! ojo 2
			el id está en el esquema porque le estoy diciendo al modelo que use la tool generateUUID para que lo
			haga por lo qeu necesita conocer esa propiedad pero si no quisiera lo la conociera, simplemente
			creo el  const uuid = crypto.randomUUID(); en esta funciçon como el date y listo.
			esto tb ahorra tokens ya que cualquier inferencia son output tokens
    */

		// este nombre hace referencia al nombre de la función que ejecuta la constante saveCandidates (no a la constante)
		name: "save_candidate",
		description:
			"Save the candidate in the database when you have their decision.",
		schema: z.object({
			// aquí no debo pasar el id ya que es otra función la que lo crea, esta tool no debería saber nada
			// de la existencia de las otras. ACID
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
				// .date() // esto da error porque langchain traduce todo a json schema y los datos aquí solo
				// son: string, number, boolean, object, array y null y zod tiene un .iso que convierte esto a string
				// docs: https://zod.dev/api#iso-datetimes
				.meta({ description: "the timestamp for the postulation" }),
		}),
	},
);

// esquema que queremos que tenga la salida que te va a dar el agente
const candidateSchema = z.object({
	name: z.string().meta({ description: "Candidate name" }),
	email: z.string().meta({ description: "Candidate email" }),
	yearsOfExperience: z.number().meta({ description: "Years of experience" }),
	skills: z
		.array(z.string())
		.meta({ description: "Technologies the candidate mentions" }),
	decision: z
		.enum(["APPROVED", "TO REVIEW", "NOT QUALIFIED"])
		.meta({ description: "Final decision" }),
	reason: z
		.string()
		.meta({ description: "Reason for the decision in one sentence" }),
});

// declaración del agente a través de langchain

const agent = createAgent({
	model: "openai:gpt-6-luna",
	tools: [generateUUID, saveCandidates],
	/*
		las herramientas y formas en las que el agente neceita los datos para creaer la query (o cualquier
		otro acto) puede no ser idéntica al formato de salida que se le requiere ye stá bien.

		qué necesites hacer (y los datos necesarios para hacerlo) y lo que necesites mostrar al usuario 
		final (o dev) puede ser totalmente distinto y dependerá de tu lógica de negocio y que es lo que
		hace falta
	*/
	responseFormat: providerStrategy(candidateSchema),
	systemPrompt: `
You are a recruitment assistant for the Backend Developer position.

Rules:
- APPROVED: 2 years or more of experience with Node.js/TypeScript.
- TO REVIEW: Does not specify how many years of experience the candidate has.
- NOT QUALIFIED: Less than 2 years of experience.
- USE the tools available to complet the schema for the db.

Steps:
1. Read the candidate’s message and make a decision.
2. Create the user identifier (uuid) with generateUUID.
3. Save the candidate using 'save_candidate'.
4. Return the candidate’s profile.
`,
});

const result = await agent.invoke({
	messages: [
		{
			role: "user",
			content:
				"Hola soy marta (martayoyo@google.com) y llevo 6 años trabajando con typescript en delaware.",
		},
	],
});

try {
	console.log(result.structuredResponse);
	/*
		el structuredResponse es la respuesta que me da el agente en el formato que yo quiero
		pero si queires ver todo el mensaje tienes uqe usar el result.message y ahí te dará
		tanto la respuesta que esperas como todo lo que pasa por detrás y que langchain está 
		manejando
	*/
} catch (error) {
	console.log(error);
}

await db.end();
