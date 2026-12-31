// es mala práctica importar estáticamente un json pq puede fallar (explicación en load-json.ts)
// import corpusData from "../corpus.json" with { type: "json" };

import path from "path";
import { writeFile } from "fs/promises";

import { embed_model } from "../agents.ts";
import { type CorpusSchema } from "../types.ts";
import { loadCorpusDB } from "./load-json.ts";

const embed_corpus = async (corpus: CorpusSchema[]) => {
	const pathName = path.join(import.meta.dirname, "..", "indice.json");
	const corpusParsed = corpus.map((c) => `${c.title}\n${c.text}`);

	/*
    en este punto no hace falta el chunking pq los textos son lo 
    suficientemente pequeños y tratan tan pocos temas en ellos que
    podemos mantenerlos en un mismo vector con su título.

    el problema residiría en si son textos muy largos ya que
    habría que hacer el chunking e insertar el título o partes
    de los otros chunks
  */
	const embedding = await embed_model.embedDocuments(corpusParsed);

	await writeFile(pathName, JSON.stringify(embedding));
};

// necesitamos esta función porque el corpusSchema es un objeto y el .json un array de esos obj

const corpusDB = await loadCorpusDB();
const start = performance.now();

console.log(`========== creating embeddings\n`);

await embed_corpus(corpusDB);

console.log(
	`========== emebdding created in ${(performance.now() - start).toFixed(2)} miliseconds`,
);
