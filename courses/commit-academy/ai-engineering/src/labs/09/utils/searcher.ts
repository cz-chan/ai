/*
  para poder creat el searcher necesito conectar 3 piezas y
  construir cómo se hará la búsqueda para que sea este searcher 
  pueda buscar en ella.

  las 3 piezas son:
    - los embeddings: indice.json -> vectorDB
    - los contenido: corpus.json -> corpusDB
    - la query

  para construir la búsqueda de manera local, sin store que haga 
  los cálculo por mi, necesito decirle al searcher cúal es el vector
  correcto para la query. esto lo voy a hacer a través de la similitud
  por coseno (lo propone el enunciado del lab).

  La similitud por coseno se basa en medir cuánto coinciden las direcciones
  de los vectores que está comparando contra la query a través de la siguiente fórmula:

    coseno = producto escalar / (longitud de a × longitud de b)

      donde:
        - producto escalar -> es el sumatorio de las multiplicaciones de cada uno 
        de las coordenadas de los vectores en sus respectivos índices
          ∑j( query[j] * vector[i][j] ) 

        - longitud -> es la raíz cuadrada de la suma de todos índices elevados
        al cuadrado
          √( ∑j( vector[j]^2 ) )
        - a y b -> a puede ser el vector de la query y b el vector de un chunk
        concreto de la db vectorial, o viceversa.

    cada coordenada de la db se tiene que comparar con la query para poder obtener
    un array con todos los vectores comparados la la única query. los más similares
    serán los que mejor respondan a la query

  lo que significa que, cuanto mayor sea el resultado (entre 0 y 1)
  mayor será la similitud entre los vectores y por ende, más posibilidades
  de responder a la query.

  sabiendo qué es lo que necesito, el flujo de comparación para el searcher
  sería:

    1. calculamos los vectores de la query
    2. creamos la db para los vectores del corpus (se crea en create-embedding.ts)
    3. usando la fórmula del coseno para calcular las distancias entre cada uno
    de los vectores y la query y los guardamos en un array de números
    4. ordenamos dicho array para que los más grandes estén en las primeras posiciones
    5. cogemos los K valores más relevantes (el enunciado nos pide  K = 3)
    6. de esos 3 valores, cogemos cuáles son los ids para comprarlos con los ids
    que estan el corpus (ya uqe al ordenar de mayro a menor el array, hemos perdido 
    el orden) y obtener los textos que los contienen
    7. esos textos + query es lo que se le pasa al llm para responder a ducha qyery

*/

// estos imports son una MALA práctica ya que pueden dar error sin saberlo
// son imports estáticos (comentario al final del porqué)
// import vectorDB from "../indice.json" with { type: "json" };
// import corpusDB from "../corpus.json" with { type: "json" };

import { embed_model } from "../agents.ts";
import {
	type CorpusDBSchema,
	type RetrieveSchema,
	type VectorDBSchema,
} from "../types.ts";
import { loadCorpusDB, loadVectorDB } from "./load-json.ts";

// fórmula del coseno
const cosineFormula = (num_a: number[], num_b: number[]): number => {
	/*
    tanto el array num_a como nom_b deberían ser iguales ya que ambos 
    deberían haberse hecho la vectorización con el mismo modelo. si no
    son iguales, habrá un error al calcular las distancias y por ende,
    darán resultados erróneos.
  */
	if (num_a.length !== num_b.length) {
		throw new Error(
			"The arrrays must have the same length. Create the embeddings (db and query) with the same embedding model.",
		);
	}

	/*
    guardamos las distintas variables de la fórmula del 
    consine para después poder hacer el cálculo de la distancia
  */
	let dot = 0;
	let length_a = 0;
	let length_b = 0;

	for (let i = 0; i < num_a.length; i++) {
		dot += num_a[i] * num_b[i]; // producto escalar
		// potencia -> sería igual que Math.pow(num_a[i], 2) o num_a[i] ** 2
		// pero la multiplicación simple es más eficiente
		length_a += num_a[i] * num_a[i];
		length_b += num_b[i] * num_b[i];
	}

	return dot / (Math.sqrt(length_a) * Math.sqrt(length_b));
};

/** esta función devuelve un array de chunkschema que están ordenados
 * de mayor a menor similitud.
 *
 * esta función recibe:
 *
 *  - query: pq necesito hacer el embedding de esta para sacar el vector para comparar
 *  - k: que es el número de vectores máximo que voy a querer devolver por similitud
 *  - los vectores de la db -> indice.json, para poder hacer la distancia coseno
 *  - el corpus (db de los textos) pq este es el que voy a pasarle al llm para hacer la respuesta.
 *
 * el problema estaría en hacer el sort de la vectorDB unicamente sin hacer
 * el sort a su vez de corpusDB ya que al no tener esta ningún identificador
 * no tengo ninguna forma de trasladar al corpusDB cuál es el orden de los textos
 * para obtener los K chunks. por esto necesito ambas para esta función.
 *
 * lo que se me a ocurrido ha sido crear un nuevo esquema apra un objeto igual
 * que el corpus pero que tenga una propiedad más: similarity. esta será el
 * cálculo de la distancia coseno que he sacado del cálculo de la query vs
 * la db de vectores. al hacer el cálculo en ese orden, haré el push de cada
 * uno de los similarirties a la db de corpus ya que ambas están en el mismo
 * orden.
 *
 * y al final, después de haber hecho todo el cálculo de las similitudes,
 * puedo hacer el sort del objeto que me devuelva esta función para que
 * me devuelva los K valores
 *
 * la idea de crear una factory function para el search es para poder reutilizar
 * una misma instancia las dbs y sólo las tenga que importar aquí. Y así solo
 * exportar el search que pedirá la query y el k.
 *
 * de la otra manera, voy a tener que usar la query y k en más de un punto
 * dentro de los naive y agentic rags, de esta manera, no necesito más que
 * un único punto donde hacer la query y k
 *
 * esta es la otra forma:
 * 
    export const search: SearchFunction = async (
      query,
      k,
      vector_db,
      corpus_db,
    ) => {
      const [vector] = await embed_model.embedDocuments([query]);
      const retrieve: RetrieveSchema[] = [];
      for (let i = 0; i < vector_db.length; i++) {
        const similarity = cosineFormula(vector, vector_db[i]);
        retrieve.push({ ...corpus_db[i], similarity });
      }
      return retrieve.slice(0, k);
    };

    console.log(
      await search(
        "qué es squint.me y cuáles son sus suscripciones?",
        3,
        vectorDB,
        corpusDB,
      ),
    );
 * dato: esto es uno de los motivos por los cuales es tan 'caro' el hacer
 * el embedding y usar bases de datos vectoriales. cada vez que cambia el
 * corpus o tu db y añades nueva información, necesitas hacer una reingesta
 * completa de todos los datos a embeddings pq has alterado el corpus pero
 * no el vector_db o la columna de vectores. y más aún si estas columnas están
 * conectadas entre sí.
 *
 */

// factory function
const createSearch = (vector_db: VectorDBSchema, corpus_db: CorpusDBSchema) => {
	return async (query: string, k: number) => {
		// quiero que devuelva el vector number[] y no el array de arrays, number[][]
		// por eso cojo el elemento quee está dentro del array (es como una desestructuración)
		const [vector] = await embed_model.embedDocuments([query]);

		// variable del tipo RetrieveSchema donde voy a guardar los valores
		// de los retrieve con el similarity
		const retrieve: RetrieveSchema[] = [];

		// hago el blucle sobre cualqueira de las dbs pq ambas tienen las mismas
		// longitudes, pq son datos que nacen uno a partir del otro
		for (let i = 0; i < vector_db.length; i++) {
			const similarity = cosineFormula(vector, vector_db[i]);
			retrieve.push({ ...corpus_db[i], similarity });
		}

		return retrieve.sort((a, b) => b.similarity - a.similarity).slice(0, k);
	};
};

const vectorDB = await loadVectorDB();
const corpusDB = await loadCorpusDB();

if (vectorDB.length !== corpusDB.length) {
	throw new Error(
		"The length of vectorDB and corpusDB must be equals. Try run 'pnpm lab:09:corpus' and 'pnpm lab:09:embed' in that order to create them.",
	);
}

export const search = createSearch(vectorDB, corpusDB);
