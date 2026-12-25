/*
  un grafo es una estructura de datos matemática que está compuesta por nodos/vértices (vertex),
  los puntos de infomación, y aristas (edge), las conexiones que existen entre los nodos que
  estas 'llevan' el tipo de conexión que se hace entre los nodos y la dirección en la que se hace.
  
  los grafos resultan útiles en los rags cuando la información está distribuida y se 
  requiera una búsqueda a través de las relaciones para encontrar las piezas necesarias. 
  el peaje a pagar es la cantidad de tiempo extra que se necesita para mantener y
  construir el grafo ya que por cada modificación o nuevo documento, se necesita hacer
  la reindexación (en grafos es la creación o actualización del grafo para que sea útil para
  la tarea que buscamos)

  otros problemas de los grafos son:
    - tienen un alto coste: como el llm tiene que leer las conexiones y los textos
    para encontrar aquello que busca, consume tiempo y tokens en lugares que quizá
    no sería necesario
    - fragilidad de los pasos: en caso de que un llm se salte un paso, o no entienda
    alguna conexión o la confunda, la respuesta será inútil y tendrá que volver a hacer
    la búsqueda con lo que eso conlleva

  pero lo bueno de los grafos es que puedes responder preguntas en varios 'saltos' pq
  el llm tiene la capacidad de encontrar la información que está interconectada.
*/

import z from "zod";
import { CORPUS } from "../corpus.ts";
import { academy_openaiClient } from "../naive/with-openai/embed-model.openai.ts";
import { zodResponseFormat } from "openai/helpers/zod.mjs";

/*
  array don de se van a crear las relaciones qeu tendrá el origen, destino y 
  qué es lo que las une
*/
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
/*
  hacemos el type con ["relations"][number] para obtener el elemento
  relations del objeto (sería como una desestructuración de un nivel)
  y después usamos el [number] para decirle que use el tipo de dato
  que es el objeto en la posición [number] que en este caso como son
  iguales, te da el {from, to, relation} (aka sacar el obj interno)

  otra opción sería tener el objeto que esta dentro del array separado
  y coger únicamente el tipo de dato de ese obj:

    const relationObj = z.object({
      from: z.string().meta({ description: "where vertex come from" }),
			to: z.string().meta({ description: "where is the vertex going to" }),
			relation: z.string().meta({
				description:
					"how the two vertex are connected. use a sigle word like: use, build, cost...",
			}),
    })

  sacar el tipo de ese objeto para usarlo
  type Relation = z.infer<typeof relationObj>

  después pasarle el relation al array de relations:
    const relations = z.object({
      relations: z.array(relationObj),
    });

*/
type Relation = z.infer<typeof relations>["relations"][number];

const graph: Relation[] = [];

// con este bucle pretendemos hacer el push de todo el contenido 'grafeado' a graph
for (const doc of CORPUS.filter((doc) =>
	// estamos filtrando aquella documentación que nos interesa de la doc para el caso
	// concreto de ModelPermissions, baterias, empresas y lugares
	// pero en un caso real esto no lo haríamos ya que se usa toda
	["modelos", "proveedores", "aviso-b500"].includes(doc.id),
)) {
	/*
    usamos .parse() y no .create() pq en este caso nos interesa que nos
    de una respuesta con un formato concreto y para evitar hacer de manera
    manual el JSON.parse(...) de la respuesta del llm y validar con el schema de zod
    response.parse(...) lo hace directamente el sdk.

    en caso de hacer el .create() cmoo viene en un string, tienes que hacer todo
    el proceso de convertir el string en el objeto que esperas. con .parse llega
    además de message.content un message.parse que es el obj validado

    aquí tb pueden pueden haber errores como que el modelo se niegue a respunde
    y de un null o que aunque cumpla el esquema, puede que no sea correcta la relación

    cuándo usar cada uno: .parse para structured outputs, .create para texto libre
  */
	const response = await academy_openaiClient.chat.completions.parse({
		model: "fast",
		response_format: zodResponseFormat(relations, "relations"),
		messages: [
			{
				role: "user",
				content: `Extrae las relaciones entre entidades (modelos, baterías, empresas, lugares) de este texto.
					Escribe cada entidad siempre con el mismo nombre que aparece en el texto: \n\n
					${doc.text}`,
			},
		],
	});

	/*
    hacemos el push de la respuesta parseada no del content pq esta viene parseada
    aunque ambas sean lo mismo

      message.content; // '{"relations":[{"source":"A","target":"B"}]}'  ← string
      message.parsed;  // { relations: [{ source: "A", target: "B" }] }  ← objeto

    por eso si coges el .content tienes que hacer: parsed = schema.parse(JSON.parse(content));
  */
	graph.push(...(response.choices[0].message.parsed?.relations ?? []));
}

console.log("GRAFO:");
for (const r of graph) console.log(`  ${r.from} —${r.relation}→ ${r.to}`);

/*
  ahora aquí es donde se hacen las consultas. lo que queremos buscar es
  desde un nodo origen vamos sigyuiendo las relaciones que existen hasta
  un número determinado de saltos (hops)

  esto se hace a través de algoritmos de grafos. en este caso este 
  se basa en revisar quiénes son los vecinos a través de comparar
  
*/
const neighborhood = (start: string, hops: number): Relation[] => {
	const normalizer = (text: string) => text.toLowerCase().trim();

	/*

  */
	let frontier = new Set([normalizer(start)]);

	// donde se guardan las encontradas y es lo que se devuelve como grafo
	const found = new Set<Relation>();

	for (let i = 0; i < hops; i++) {
		const next = new Set<string>();

		/*
      como las relation están formadas por {from, to, relation}
      queremos saber si en la posición en la que estás en el relation
      tanto el from como el to existen y en caso de hacerlo, se hace 
      push de ese obj relation al found

      esto se hace pq puede no tener conexiones de las cuales venga o 
      puede no tener ninguna hacia a la que ir. solo en caso de tener
      se hace el push
      
      una vez hecho el push de los nodos que te interesan, hacer el 
      push a next de los nodos siguientes que teiens que revisar pq
      sabes que esos son conexiones del nodo del que vienes
    */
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

// Valencia → Voltara → B500 y B700 → City y Trail: tres saltos que ningún chunk contiene juntos.
const query = "¿Qué modelos de bici dependen de un proveedor de Valencia?";
const hechos = neighborhood("Valencia", 3);
const response = await academy_openaiClient.chat.completions.create({
	model: "fast",
	messages: [
		{
			role: "system",
			content:
				"Responde usando solo estas relaciones:\n" +
				hechos.map((r) => `${r.from} —${r.relation}→ ${r.to}`).join("\n"),
		},
		{ role: "user", content: query },
	],
});
console.log(`\n${query}\n${response.choices[0].message.content}`);
