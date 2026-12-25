import OpenAI from "openai";
import { envs } from "../../../../../../config/envs.ts";
import { ACADEMY_EMBED_MODEL } from "../../../../../../types/ai-model-names.types.ts";

// esto debería leer directamente la api key de openai (usar: node --env-file=.env ...)
export const openaiClient = new OpenAI();

export async function openaiEmbed(texts: string[]): Promise<number[][]> {
	const response = await openaiClient.embeddings.create({
		model: "text-embedding-3-small",
		dimensions: 1536, // es lo que tiene el modelo 3-small ( se puede ajsutar tb via dimensions)
		input: texts,
		/*
      para decirle explicitamente que queremos los textos normales, en array de números
      y no en boniario (base64). este pesa menos para transferirlo por la red pero 
      requiere decodificarlo después

      de esta manera, con float le puedo pasar de manera automática a pg vector el 
      array de vectores que me da.

      Nota: el SDK oficial de Node suele pedir base64 por debajo y decodificarlo solo.
      Con el gateway del curso no , en el lab 07 me dio problemas pq me daba el binario

      y sí, confiirmado por la academia, sin esto, si vas a usar los modelos de la academia
      se rompe y devuelve el binario
		*/
		encoding_format: "float",
	});

	return response.data.map((item) => item.embedding);
}

//! modo academia
export const academy_openaiClient = new OpenAI({
	apiKey: envs.PRACTICE_API_KEY,
	baseURL: envs.PRACTICE_API_URL_OPENAI,
});

export async function academy_openaiEmbed(
	texts: string[],
): Promise<number[][]> {
	const response = await academy_openaiClient.embeddings.create({
		model: ACADEMY_EMBED_MODEL,
		dimensions: 1024, // el modelo de la academia trae 1024 (lo saco del lab07)
		input: texts,
		/*
      para decirle explicitamente que queremos los textos normales, en array de números
      y no en boniario (base64). este pesa menos para transferirlo por la red pero 
      requiere decodificarlo después

      de esta manera, con float le puedo pasar de manera automática a pg vector el 
      array de vectores que me da.

      Nota: el SDK oficial de Node suele pedir base64 por debajo y decodificarlo solo.
      Con el gateway del curso no , en el lab 07 me dio problemas pq me daba el binario

      y sí, confiirmado por la academia, sin esto, si vas a usar los modelos de la academia
      se rompe y devuelve el binario
		*/
		encoding_format: "float",
	});

	return response.data.map((item) => item.embedding);
}
