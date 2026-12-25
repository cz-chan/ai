// toda la explicaciónde cómo funciona está en rag-graph.openai.ts

import z from "zod";

import { CORPUS } from "../corpus.ts";
import { academy_langchainChatModel } from "../naive/with-langchain/embed-model.langchin.ts";

const relations = z.object({
	relations: z.array(
		z.object({
			from: z.string().meta({ description: "where vertex come from" }),
			to: z.string().meta({ description: "where is the vertex going to" }),
			relation: z.string().meta({
				description:
					"how the two vertex are connected. use a sigle word like: use, is in, build, cost...",
			}),
		}),
	),
});
type Relation = z.infer<typeof relations>["relations"][number];

const graph: Relation[] = [];

// en langchain el output estructurado se le pasa de manera distnta que en openai
const extractor = academy_langchainChatModel.withStructuredOutput(relations);

const grafo: Relation[] = [];
for (const doc of CORPUS.filter((doc) =>
	["modelos", "proveedores", "aviso-b500"].includes(doc.id),
)) {
	const { relations } = await extractor.invoke(
		`Extrae las relaciones entre entidades (modelos, baterías, empresas, lugares) de este texto. 
    Escribe cada entidad siempre con el mismo nombre que aparece en el texto: \n\n
		${doc.text}`,
	);
	grafo.push(...relations);
}

console.log("GRAFO:");
for (const r of graph) console.log(`  ${r.from} —${r.relation}→ ${r.to}`);

const neighborhood = (start: string, hops: number): Relation[] => {
	const normalizer = (text: string) => text.toLowerCase().trim();

	let frontier = new Set([normalizer(start)]);
	const found = new Set<Relation>();

	for (let i = 0; i < hops; i++) {
		const next = new Set<string>();

		for (const relation of graph) {
			if (
				frontier.has(normalizer(relation.from)) ||
				frontier.has(normalizer(relation.to))
			) {
				found.add(relation);
				next.add(normalizer(relation.from)).add(normalizer(relation.to));
			}
		}
		frontier = next;
	}

	return [...found];
};

const query = "¿Qué modelos de bici dependen de un proveedor de Valencia?";
const hechos = neighborhood("Valencia", 3);
const response = await academy_langchainChatModel.invoke([
	{
		role: "system",
		content:
			`Responde usando solo estas relaciones:\n` +
			hechos.map((r) => `${r.from} —${r.relation}→ ${r.to}`).join("\n"),
	},
	{
		role: "human",
		content: query,
	},
]);
console.log(`\n${query}\n${response.text}`);
