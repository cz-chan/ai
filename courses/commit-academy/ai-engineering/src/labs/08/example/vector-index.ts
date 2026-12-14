// la documentación a esto esta en ./learnings/vector-index.md

import { QdrantClient, type Schemas } from "@qdrant/js-client-rest";

import { docs, question } from "./files/docs.ts";

const LOCAL_QDRANT_URL = "http://localhost:6333/";
const LOCAL_QDRANT_COLLECTION_EXACT_NAME = "vector_index_exact_search";
const LOCAL_QDRANT_COLLECTION_HNSW_NAME = "vector_index_hnsw_search";

const qdrantClient = new QdrantClient({
	url: LOCAL_QDRANT_URL,
});

/*
  uso Schema de qdrant para obtener los tipos de las estructuras que me interesan para
  no hacerlo con zod ya que en el momento que cambie algo en la api de qdrant lo mio se
  quedará desactualizado.

  Config: es la forma en la que qdrant crea las colecciones y uso Omit sobre vectors
  para poder pasarselo yo de manera manual
  Points: es el retorno que hace la búsqueda de qdran que trae consigo: id, score, payload?, 
  vector?, version...
*/
type Config = Omit<Schemas["CreateCollection"], "vectors">;
type Points = Schemas["ScoredPoint"][];

async function createCollection(
	name: string,
	points: { vector: number[]; payload: Record<string, unknown> }[],
	config: Config = {},
) {
	// borro todos los datos cada vez que la ejecute para evitar basura oi duplicados
	await qdrantClient.deleteCollection(name).catch(() => {});

	// creo la collection con el nombre concreto y el vector que yo quiero para hacer así el ejemplo simple
	await qdrantClient.createCollection(name, {
		vectors: {
			// tiene un tamaño 2 porque en files/docs.ts está puesto como un vector de 2 dimensiones: [x,y]
			size: 2,
			distance: "Euclid",
		},
		...config,
	});

	/*
    upsert es la función que tiene qdrant para actualizar (update) y grabar (insert) en su db

      wait: true -> esto hace que el await espere de verdad a que qdrant haya aplicado los cambios de verdad
      sin este, qdrant responde con un 'acknowledged' pero con el wait te aseguras de que está.
      se pone porqeu si justo después intentas buscar ese mismo dato a tavrés de una query puedes no 
      encontrarlo, con el wait:true te aseguras de ello
  */
	await qdrantClient.upsert(name, {
		wait: true,
		points: points.map((point, index) => ({ id: index + 1, ...point })),
	});
}

function print(points: Points) {
	console.table(
		points.map((point) => ({
			text: point.payload?.text,
			distance: Number(point.score.toFixed(2)),
		})),
	);
}

export async function exact() {
	console.log("=== 1. Fuerza bruta (exact: true) ===");

	// le pasamos a la collection los datos que le hacen falta.
	// el payload es simplemente apra tener mas datos y el nombre es el que identidicará a la collectión en qdranrt
	await createCollection(
		LOCAL_QDRANT_COLLECTION_EXACT_NAME,
		docs.map((doc) => ({
			vector: doc.vector,
			payload: { text: doc.text },
		})),
	);

	// query que se le hace a la db
	const response = await qdrantClient.query(
		LOCAL_QDRANT_COLLECTION_EXACT_NAME,
		{
			query: question.vector,

			// este limpit es el top_k (o k): el número de chunks más cescanos que quieres
			// que recupere (por defecto son 10)
			limit: 3,
			/*
      en el {exact: true} es donde reside la fuerza bruta
      compara contra todos los vectores, sin aproximar, y te da los `limit` más cercanos a la query
      (no tienen por qué ser idénticos a ella: "exact" es el método, no el resultado)
    */
			params: { exact: true },

			// esto es para tener más datos
			with_payload: true,
		},
	);

	print(response.points);
}

export async function hnsw() {
	console.log("=== 2. HNSW (m, ef_construct, hnsw_ef) ===");

	await createCollection(
		LOCAL_QDRANT_COLLECTION_HNSW_NAME,
		docs.map((doc) => ({
			vector: doc.vector,
			payload: { text: doc.text },
		})),
		/*
      para HNSW esta es la clave, pasarle la configuración que nosotros queremos que tenga
      dicha búsqueda. este objeto hnsw_config viene ya en qdrant y los parámetros predeterminados
      que trae y que nos interesan son:
        - m: trae por defecto 16 y esto significa con qué tantos nodos vecinos se va a conectar
        en el grafor para hacer la búsqueda. a más vecinos más precisión porque más caminos está
        revisando pero mayor coste en RAM. 
        para búsquedas muy exactas: 32 a 64 nodos y para ahorrar memoria de 4 a 8 nodos
        y cómo sabe qdrant cuáles son esos m vecinos? a través del ef_contruct
        - ef_construct: el valor por defecto es 100 y esto SIEMPRE debe ser mayor a m. 
        esta variable le dice a qdrant a la hora de guardar documentos en la db cuántos nodos
        debería revisar antes de hacer la indexación para encontrar cuáles son los más parecidos
        a dicho documento.
        a mayor número de nodos, más preciso será el grafo (habrá revisado más nodos y así poder
        encontrar mejores vecinos y lugar donde colocarlo) pero mayor es el tiempo que tarda en
        hacer el guardado del doc.
        ESTE ef SOLO AFECTA A LA HORA DE GUARDAR DOCS, NO EN LA LECTURA (en la lectura es hnsw_ef,
        que se pasa en cada query; m solo influye de forma indirecta porque define cómo es el grafo)

      docs: https://qdrant.tech/documentation/manage-data/indexing/?q=hns#vector-index
    */
		{
			hnsw_config: {
				m: 16,
				ef_construct: 64,
			},
		},
	);

	const res = await qdrantClient.query(LOCAL_QDRANT_COLLECTION_HNSW_NAME, {
		query: question.vector,
		limit: 3,
		params: {
			// Al buscar, mantiene una lista de 64 candidatos mientras recorre el grafo.
			// Más alto = más preciso, pero más lento (solo afecta a esta búsqueda).
			// Debe ser al menos igual a limit; se puede cambiar en cada consulta sin tocar la colección.
			hnsw_ef: 64,
		},
		with_payload: true,
	});

	print(res.points);
}

await exact();
await hnsw();
