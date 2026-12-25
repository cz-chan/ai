/*
  este advanced rag tb llamado modular rag (modular pq estamos aplicando las
  buenas prácticas de ingeniería de software y usamos arquitectura y patrones
  de diseño con tal de simplificar y modular los conceptos) es igual que el 
  naive pero con un par de pasos intermedios

  un pre-retrieval y un post-retrieval

    -pre: esto sucede ANTES de hacer ningún tipo de búsqueda y lo que 
    buscamos es 'normalizar' la query a nuestra db para intentar que encaje
    lo mejor posible con algún tipo de información que haya en ella.
    hay un par de te´cnicas para hacer esto:
      a. reescribir la query
      b. descomposición en múltiples queries

    normalmente ambas se hacen a través de un LLM (pequeño) que te pueda
    reescribir esa(s) query.
    el porblema de esto es que suma latencia, coste, puede fallar la llamada
    al llm, o la respuesta del llm. Por eso tb se busca alguna forma determinista
    de obtener esa mejor query


    - post: buscamos que se ejecute antes de pasarle al modelo llm aquello
    que se ha devuelto del retrieval (búsqueda de query en la db) y comprobar
    qué tan buena es la calidad de ese contenido.

    ya que esta búsqueda se hace por similitud, no siempre el contenido que
    nos devuelve es el mejor. hay 2 técnicas comunes que se peuden hacer aquí:
      
      - overquerying + re-ranking: devolver más chunks de los necesarios y usar 
      un modelo (ya sea llm ajeno o un¡o específico para el re-ranking) para que
      seleccione los mejores chunks para la query dada

      - retrieval híbrido: es usar tanto la búsqueda por similitud ocmo la 
      búsqueda por keywords (esta devuelve resultados exactos de palabras) 
      y ambas se combinan para conseguir las mejores respuestas para enviarle 
      al llm. 
      obtienes X de cada uno (20/40) y los fusionas, comparas y eliminas los 
      duplicados y hacer un reranking y el top-k de qué tantos quieres y es 
      después de todo esto cunaod puedes pasarle al llm con lo que va a crear
      la respuesta
*/

import { academy_openaiClient } from "../naive/with-openai/embed-model.openai.ts";
import { createInMemorySearchOpenai } from "../naive/with-openai/search.openai.ts";
import type { Chunk } from "../types.ts";

// este pre podría ser una query qeu se le envia a un modelo y devuelve otra query
type PreStep = (question: string) => Promise<string>;

// este post puede ser el overquerying + reranking o el híbrido. ambos devuelven los nuevos chunks
// con los que el modelo va a responder
type PostStep = (query: string, chunks: Chunk[]) => Promise<Chunk[]>;

/*
  ejemplo simple e inútil (por ahora) de la mejora de la pregunta

  imagina que el preRetrieval es un objeto que dentro tiene 
  varias funciones que la una se llamara a la siguiente hasta
  devolver aquello que se espera después de haber ejecutado todas.
  
  en el preretrieval lo que buscamos es 'normalizar'
  la query del usuario para que encaje mejor con los datos que tenemos
  en la db.

  en este caso simple lo que hacemos es pasar la query y devolver
  la misma query pero aquí habría una llamada a un llm pequeño que 
  pueda entender qué se pide y si el lenguaje es correcto o si tiene
  que dividir la query en más de una
*/
const preRetrieval: Record<string, PreStep> = {
	rewrite: async (question) => question,
};

/*
  mejora del orden de los chunks

  en este ejemplo lo que estarúamos buscando sería hacer un overquerying + re-ranking
  porque estámos pidiendo k+n chunks para que el llm que está medio, o cualqueir otro
  mecanismo determinista, a partir de la query (que no usamos en este caso) y 
  los chunks uqe le pasamos, haga un ranking de los mejores para así poder quedarnos
  con los k mejores
*/
const postRetrieval: Record<string, PostStep> = {
	reorder: async (_query, chunks) => chunks,
};

// hacemos el searcg
const search = await createInMemorySearchOpenai();

async function advancedRagOpenai(original_question: string) {
	let question = original_question;
	/*
    los bucles for_of son únicamente para mostrar las ejecuciones de 
    cada una de las funciones que huebieran en el objeto post/preRetrieval
  */
	for (const [name, step] of Object.entries(preRetrieval)) {
		question = await step(question);
		console.log(`pre  · ${name}: "${question}"`);
	}

	// aquí se recuperan mas chunks de los que se van a usar para despues poder elegir
	let chunks = await search(question, 9);
	console.log(`búsqueda: ${chunks.map((chunk) => chunk.id).join(", ")}`);

	for (const [name, step] of Object.entries(postRetrieval)) {
		chunks = await step(question, chunks);
		console.log(
			`post · ${name}: ${chunks.map((chunk) => chunk.id).join(", ")}`,
		);
	}

	const context = chunks
		.slice(0, 3) // me quedo solo con los 3 que voy a usar
		.map((chunk) => chunk.text)
		.join("\n\n");

	const response = await academy_openaiClient.chat.completions.create({
		model: "fast", // modelo de la academia
		messages: [
			{
				role: "system",
				content: "Responde usando solo este contexto:\n\n" + context,
			},
			{ role: "user", content: original_question },
		],
	});

	return response.choices[0].message.content;
}

console.log(
	"\n" +
		(await advancedRagOpenai(
			"¿Me devolvéis la pasta si la bici no me convence?",
		)),
);
