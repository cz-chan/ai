import path from "path";
import { writeFile } from "fs/promises";

import z from "zod";

import corpusData from "../corpus.json" with { type: "json" };

import { embed_model } from "../agents.ts";
import { corpusSchema, type CorpusSchema } from "../types.ts";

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
const corpusListSchema = z.array(corpusSchema);
if (!corpusListSchema.safeParse(corpusData).success) {
	throw new Error(`
    Be sure that you has the corpus.json file and follows the next structure:\n
      [
        {
          id: 'string',
          title: 'string'
          text: 'string'
          source: 'string'
          date: '2020-12-09'
        },
        ...
      ]
      
    If you have not the corpus, please run 'pnpm lab:09:corpus'
    `);
} else {
	const start = performance.now();
	console.log(`========== creating embeddings\n`);

	await embed_corpus(corpusData);

	console.log(
		`========== emebdding created in ${(performance.now() - start).toFixed(2)} miliseconds`,
	);
}
