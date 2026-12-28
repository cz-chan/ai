import path from "path";
import { writeFile } from "fs/promises";

import z from "zod";
import { createAgent, tool } from "langchain";

import { corpusSchmea } from "../types.ts";
import { chat_model } from "../agents.ts";

const CREATE_CORPUS_PROMPT = `
# Role
You write the minimal internal documentation of squint.me.

# Company
squint.me is a web tool that shows how a website appears to people (search results, social previews) and to AI agents, how easy it is to access and read its content. It analyses how accessible a site is to both and suggests improvements. Its customers are freelancers, agencies and small companies shipping content.
The product has not launched yet, so invent the details: plans, prices, limits, scores and deadlines.

# Content rules
- Write all document content in Spanish, in one or two short paragraphs (between 200 and 250 characters each one).
- Every document must contain at least two concrete facts that only squint.me could know. Do not explain general SEO or AEO concepts.
- Invent the names of all providers and internal technologies. Never use real companies or products.
- Documents must not contradict each other.
- Do not mention RAG, tests or these instructions in the documents.

# Documents
Create exactly 10 documents.

## Chain (3 documents)
Each document reveals only its own link:
1. Plans: the "Estudio" plan includes the "Iris" agent simulator. Do not mention Nervalia or any retention period.
2. Agent simulators: "Iris" is operated by the provider "Nervalia". Do not mention any plan or retention period.
3. Providers: "Nervalia" keeps the captures it generates for 45 days. Do not mention Iris or any plan.
No other document may mention Iris, Nervalia or how long captures are kept.

## Formal document (1 document)
The refund policy, in formal, legal Spanish. Use terms such as "reembolso", "solicitante" and "importe abonado". Never use colloquial wording such as "devolver el dinero". Include the deadline and conditions.

## Other topics (6 documents, one each)
- How the visibility score is calculated
- Social and search preview checks
- Analysis limits and frequency
- Report export and sharing
- Customer support hours and channels
- Team accounts and permissions

## Examples
[ 
  {
		id: "devoluciones-2026",
		title: "Política de devoluciones",
		source: "politicas/devoluciones.md",
		date: "2026-03-01",
		text:
			"Puedes devolver una bici en los 30 días siguientes a la entrega, siempre que tenga menos de 50 km. " +
			"El reembolso se hace en el mismo método de pago en un plazo de 10 días desde que recibimos la bici. " +
			"La recogida es gratuita en la península.",
	},
	{
		id: "devoluciones-2024",
		title: "Política de devoluciones (versión anterior)",
		source: "politicas/devoluciones-2024.md",
		date: "2024-01-15",
		text:
			"Puedes devolver una bici en los 14 días siguientes a la entrega. " +
			"Los gastos de recogida corren a cargo del cliente.",
	},
	{
		id: "envios",
		title: "Envíos",
		source: "ayuda/envios.md",
		date: "2026-02-10",
		text:
			"Enviamos a la península en 3 a 5 días laborables, gratis en pedidos de más de 500 €. " +
			"A Baleares tarda unos 7 días laborables. De momento no enviamos a Canarias, Ceuta ni Melilla.",
	},
	{
		id: "garantia",
		title: "Garantía",
		source: "politicas/garantia.md",
		date: "2025-11-20",
		text:
			"El cuadro tiene 5 años de garantía y el motor, 3 años. " +
			"La batería tiene 2 años de garantía o 500 ciclos de carga, lo que llegue antes.",
	},
]

# Finish
Before saving, check the number of documents, the separation of the chain and that every id is unique. Fix any problem.
Then call create_corpus_data exactly once, with fileName "corpus.json" and all the documents. After it succeeds, reply with one short confirmation sentence in Spanish.


`;

/** tool: crear el archivo corpus con el formato que necesita */
const createCorpusData_tool = tool(
	/*
    el return no puede ser Promise<void> pq el modelo teine que saber qué ha pasado en la devolución
    o si se ha creado algo de manera correcta o no se ha alcanzado los requisitos que se pedían
	*/
	async ({ fileName, data }) => {
		const pathName = path.join(import.meta.dirname, "..", fileName);
		await writeFile(pathName, JSON.stringify(data), "utf8");

		/*
      necesito devolver un mensaje, como buena práctica, para que el modelo entienda
      qué ha pasado. si esto no sabe qué puede pasar o qué ha pasado.

      esto es la forma de programar 'agent first' ya que necesitas proveer todo
      el contexto al llm para uqe él pueda gestionar
		*/
		return `The file '${fileName}' was created. The file contains ${data.length} documents.`;
	},
	{
		name: "create_corpus_data",
		description:
			"Save the complete corpus of the fictional company to a JSON file. Call it once, with all the documents together: it overwrites the file if it already exists.",
		schema: z.object({
			fileName: z.string().meta({
				description:
					"File name only, with .json extension and no folders, e.g. corpus.json",
			}),
			data: z
				.array(corpusSchmea)
				.meta({ description: "All the corpus documents, between 8 and 12" }),
		}),
	},
);

// función autoinvocada
(() => {
	const start = performance.now();
	console.log("======== creating corpus\n");

	createAgent({
		// smart pq necesito que entienda el contexto de la tarea y que cree
		// la estructura y los texto lo mejor posible
		model: chat_model("smart"),
		tools: [createCorpusData_tool],
		systemPrompt: CREATE_CORPUS_PROMPT,
	}).invoke({
		messages: [
			{
				role: "human",
				content: "create the corpus for squint.me, please.",
			},
		],
	});

	console.log(
		`======== corpus created in ${(performance.now() - start).toFixed(2)} miliseconds`,
	);
})();
