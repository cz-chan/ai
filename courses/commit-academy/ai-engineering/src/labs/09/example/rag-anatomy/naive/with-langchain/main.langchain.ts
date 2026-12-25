/*
  en este archivo es donde se hace la llamada y la pregunta
  al modelo. es que el se hace el `pnpm ....`
*/

import { answerQuestionWithLangchainNaive } from "./rag.langchain.ts";
import { createInMemorySearchLangchain } from "./search.langchain.ts";

// es en este search donde se hace la busqueda por similitd ya que es donde
// está cargado el corpus
const search = await createInMemorySearchLangchain();

// se crea la consulta y se coje aquello que devuelve: respuesta y los chunks de la pregunta
const { answer, chunk } = await answerQuestionWithLangchainNaive(
	search,
	"¿Cuántos días tengo para devolver una bici?",
	3,
);
console.log("Chunks recuperados:", chunk.map((c) => c.id).join(", "));
console.log("\nRespuesta:\n" + answer);

// tb podemos crear un conjunto de queries para ver cómo se comporta dependiendo de si están
// o no en el corpus y cuántos k tenemos que añadir para que nos de la correcta
// y haer un par de ciblso for_of y ver cuáles sonlas respuestas
const QUESTIONS = [
	"¿Cuánto tarda un envío a Baleares?", // está en el corpus
	"¿Me devolvéis la pasta si la bici no me convence?", // está, pero con otras palabras
	"¿Tenéis tienda física en Madrid?", // no está en el corpus
];
const K = [3, 5, 9, 12, 15];
