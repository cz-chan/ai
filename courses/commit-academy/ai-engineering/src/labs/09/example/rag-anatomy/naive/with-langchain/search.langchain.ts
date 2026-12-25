/**
 * El buscador de los ejemplos (versión LangChain), con el contrato de `common/types.ts`.
 * Aquí no hay framework: la similitud coseno y la consulta SQL están escritas a mano.
 *
 * - Sin `DATABASE_URL` en el `.env`, busca en memoria: los ejemplos funcionan sin nada más.
 * - Con `DATABASE_URL`, consulta la tabla `chunks` de Postgres con pgvector
 */

import { Document } from "@langchain/core/documents";

// docs: https://docs.langchain.com/oss/javascript/deepagents/rag#memory
// hace falta para trabajar conlangchain en memoria
import { MemoryVectorStore } from "@langchain/classic/vectorstores/memory";

import { metadataSchema, type Chunk, type Search } from "../../types.ts";
import { CORPUS } from "../../corpus.ts";
import { academy_langchainEmbed } from "./embed-model.langchin.ts";

/*
  yo se que a la hora de crear los chunks voy a tener en la metadata
  title, source, date, id y quizá más elementos que me hagan falta,
  es algo que voy a tener que crear en un esquema de zod para que
  a la hora de subir el contenido, eso exista y que cumpla ese esquema
  antes de subirlo.

  por lo que al llamarlo en toChunk, el doc que llega, debería estar 
  tipado pero al decirle que es de tipo Document (esto es un genérico),
  aun sabiendo que tengo los campos, como es genérico, no salen.
  Para validarlo tengo que decirle que ese Document es del tipo que espero
  para extraer de él lo que sé que viene

	!ojo el doc: Document<MetadataSchema> en el toChunk, cunaod lo llamo en 
	toChunk(doc, similarity) da error pq espera el tipo MetadataSchema y sin
	embargo recibe un <Record<string, any>> por lo que he tenido que darle
	un tipo genérico, Document, pero usar el parse del metadataSchema para
	crear esos tipos que se que van a venir y de esta manera el doc funciona bien
*/
function toChunk(doc: Document, similarity: number): Chunk {
	const {
		title,
		source,
		date,
		id: metadataId,
	} = metadataSchema.parse(doc.metadata);

	const id = doc.id ?? metadataId;
	return { id, title, source, date, text: doc.pageContent, similarity };
}

//* búsqueda en local
export async function createInMemorySearchLangchain(): Promise<Search> {
	const docs = CORPUS.map(
		({ text, ...metadata }) => new Document({ pageContent: text, metadata }),
	);

	// creo en la memoria el store con los vectores
	const memoryStore = await MemoryVectorStore.fromDocuments(
		docs,
		academy_langchainEmbed,
	);

	return async (question, k) => {
		// se crea la búsqueda de la question y se le pasa qué tantos k quieres
		const hits = await memoryStore.similaritySearchWithScore(
			question,
			k,
			/*
				en langchain, los filtros a la hora de hacer la búsqueda en la vector stroe
				se hacen a través de la metadata pro lo que lo que no esté ahí
				no se podrá filtrar.

				y el tipo del filtro tiene que ser una función del tipo: 
				((doc: Document) => boolean) | undefined

				recibe un doc y devuelve un boolean o undefined por lo que,
				aqyellos que sean true, pasarán ese fultro

				si quiero tipar la metadata pq se que tiene esos tipos concretos,
				ya que he sido yo el que los ha creado en la parte de docs (al inicio
				de esta función) y necesito hacer el parse de docs.metadata para 
				coger los tipos y asegurarme de que los nombres son correctos ya que 
				si no lo hago y me equivoco y hago algo como: doc.metadata.dtae >= "2025-01-01"
				no romperá el código en compilación pero sí en ejecución ya que dará undefined
				pero pasará como error silencioso.

				tp podría tipar el tipo docs desde la función de fultro haciendo algo 
				como:  (doc: Document<MetadataSchema>) =>{...}
			*/
			(docs) => {
				const parsedDocMetadata = metadataSchema.parse(docs.metadata);

				return parsedDocMetadata.date > "2025-01-01";
			},
		);
		return hits.map(([doc, similarity]) => {
			return toChunk(doc, similarity);
		});
	};
}

//* búsqueda en neon (uso la misma db que labs/07/example/01)
// const DATABASE_NAME = "embedding_table";
// export async function createPgSearch(
// 	connectionString: string,
// ): Promise<Search> {}
