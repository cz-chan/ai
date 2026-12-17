import { QdrantClient } from "@qdrant/js-client-rest";
import {
	LOCAL_QDRANT_COLLECTION_NAME_LAB08,
	LOCAL_QDRANT_URL,
} from "./const.ts";

// para búsqueda HNSW
const FULL_SCAN_THRESHOLD = 100;
const INDEXING_THRESHOLS = 100;

const qdrantClient = new QdrantClient({
	url: LOCAL_QDRANT_URL,
});

async function sleep(ms: number) {
	return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

// pregunta a qdrant cada segundo si ya ha terminado de construir el grafo
async function waitForIndex(maxSeconds = 120) {
	for (let i = 0; i < maxSeconds; i++) {
		await sleep(1000);
		const { status, indexed_vectors_count } = await qdrantClient.getCollection(
			LOCAL_QDRANT_COLLECTION_NAME_LAB08,
		);
		if (status === "green" && (indexed_vectors_count ?? 0) > 0) {
			return;
		}
	}
	throw new Error("el grafo HNSW no se ha construido a tiempo");
}

export async function createConfigIndex(m: number, ef_construct: number) {
	// actualizo qdrant para que ahora sea usable a través de hnsw y vuelvo a hacer la llamada con query
	await qdrantClient.updateCollection(LOCAL_QDRANT_COLLECTION_NAME_LAB08, {
		/*
      cada uno de los parámetros que le paso a hnsw significa una cosa y se da en momentos del tiempo distintos
        * indexing_threshold: 
          esta variable se ejecuta en el momento que se va a hacer la indexación en qdrant (compilación) y 
          le dice a esta si necesita hacer el grafo con los indices. el valor por defecto es 10_000 KB
          por lo que en aquellos casos en los que los datos indexados sean menor a este valor,
          no se creará el grafo por defecto.

          esto viene a decir que, en caso de ser menor a esos 10K KB es más eficiente hacer una búsqueda
          exacta (fuerza bruta) que construir los grafos y buscar a través de ellos.
        * full_scan_threshold:
          esta variable se ejecuta cuando se hace la búsqueda (en tiempo de ejecución) y le dice a 
          la db si la cantidad de vectores es mayor al valor por defecto (10_000 KB). en caso de no
          serlo, es más eficiente hacer la búsqueda por fuerza burta y compararlos todos que una 
          búsqueda aproximada a través de los grafos

      ambas variables son por defecto 10k KB y para nostro lab ninguna es superada con los valores
      qeu tenemos guardados en la db ni al hacer la búsqueda. 
      la confi de qdrant y mis datos son:
        1 número            = 4 bytes     Qdrant guarda cada número como float32 (32 bits)
        1 vector            = 1024 × 4    = 4096 bytes ≈ 4 KB
        1000 vectores       = 1000 × 4 KB = 4000 KB
        ÷ 3 segmentos       ≈ 1333 KB cada uno

          [ lso segmentos (lso configura qdrant por defecto dependiendo de los núcleos de CPU aunque se puede 
          modificar con default_segment_number: 0) y son trozos de la misma colección que se han dividido en 
          minicolecciones. el criterio de división es por tamaño de vectores no por contenidos/temáticas del mismo
          por lo que al hacer una b´suqueda siempre va a trener que consultar en los 3 (en este caso son 3) porque
          los 5 titulares más parecidos pueden estar en cualquiera de ellos.

          lo que hace la confifuración de hnsw es crear dentro de estos segmentos un grafo y aquí si por
          similitud loq ue le permite manejar la semejanza de la query a lo que hay en la db (en cada segmento)
          de una forma más eficiente pq no busca en todos, sino en aquellos que más se le parezcan ]
      
      por lo que necesito bajar ambas variables a un punto donde sepa con certeza que se van a aplicar
      esos fultros. en ambos voy a tener la configuración de 100

      las siguientes variables que paso, y estas sí las voy ha hacer modificables son:
        * ef_construct:
          esta variable le dice a qdrant cuando vaya a hacer el grafo a cúantos candidatos
          vecinos debería revisar para hacer la conexión (los que elija serán los más relevantes).
          por defecto son 100.
            - más alto: conexiones mejor elegidas, pero tarda más en construirlo
            - cada vez que lo cambias qdrant reconstruye el grafo

        * m:
          de los dandidatis elegidos en ef_ con cuántos debería quedarse (será los mejores) para
          crear el grafo. esta variable SIEMPRE deberá ser menor o como igual qeu ef_construct
          lo que se guarda en el grafo es m, no ef_. 
            - más alto: más caminos, pero más memoria

        * hnsw_ef:
          esta variable le dice a qdrant de todos los candidatos que ha visitado en la búsqueda
          para la query X con cuántos se tiene que quedar. de antemano NO SE CUANTOS
          VECTORES VA A VISITAR pero lo que sí puedo decirle es con cuántos quiero que se quede, 
          que es esta variable y seguirá visitando candidatos hasta que la lista (valor de hnsw_ef) 
          está llena y nada la mejora que le haya indicado.
          llegado a este, se quedará con los mejores dependiendo de cuán parecidos sean los vectores
          por distancia coseno

          cuanto más grande sea esta variable, más tiempo tardará en hacer la búsqueda pero más 
          probable es que encuentre mejores candidatos o no, porque puede haberlos encontrado
          en los 5 primeros resultados. por eso se hace el ejecicio de modificar el hnsw_ef para
          las 20 preguntas distintas porque quieres encontrar cuál es el mínimo valor que más útil
          sea para la mayoría de preguntas
          
      tanto ef_construct como m se hacen en momento de 'COMPILACIÓN' (al crearse) del grafo (1º ef_. 2º m) pero 
      hnsw_ef se hace en tiempo de 'EJECUCIÓN' (por cada búsqueda). este último (_ef) no modifica nada, 
      solo hace búsquedas y por ende, es el más barato de cambiar, pero se paga en cada búsqueda

    */
		hnsw_config: {
			full_scan_threshold: FULL_SCAN_THRESHOLD,
			m: m,
			ef_construct: ef_construct,
		},
		optimizers_config: {
			indexing_threshold: INDEXING_THRESHOLS,
		},
	});

	await waitForIndex(); // ← esta línea
}

/*
  !comentario para commit cuando me entere de qué está pasando

  Buenas! me ha surgido un problema (no se si a mi solo, o es algo de OpenAI, Bedrock, la academia o era a posta) con el laboratorio de 'Comparativa índices'.

cuando estaba subiendo a Qdrant los vectores del 'documentos.json' el modelo de embeddings de OpenAI (OpenAIEmbeddings) usa por defecto un ' encodingFormat: "base64" 'y al pasarlo por Bedrock me lo ha convertido todo a binarios (solo habían ceros y unos)
*/
