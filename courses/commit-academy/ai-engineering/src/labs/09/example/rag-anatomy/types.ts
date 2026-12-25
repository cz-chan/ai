/**
 * El contrato del buscador, el mismo en la versión OpenAI y en la versión LangChain:
 * `search(pregunta, k)` devuelve los k chunks más parecidos con su similitud coseno
 * (de -1 a 1, más es mejor), venga de donde venga.
 */

import z from "zod";

export type Search = (question: string, k: number) => Promise<Chunk[]>;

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
*/
export const chunkSchema = z.object({
	id: z.string().meta({ description: "" }),
	title: z.string().meta({ description: "" }),
	source: z.string().meta({ description: "" }),
	date: z.iso.date().meta({ description: "" }),
	text: z.string().meta({ description: "" }),
	similarity: z.number().meta({ description: "" }),
});
export type Chunk = z.infer<typeof chunkSchema>;

// con el pick puedo seleccionar los elementos que hay en chunkSchema para
// usarlos en otro y no tener que escribirlos de nuevo ya que son los que están ahí
// el método contrario a pick sería .omit() y tendría uqe omitir los que no quiero
export const metadataSchema = chunkSchema.pick({
	id: true,
	title: true,
	date: true,
	source: true,
});
export type MetadataSchema = z.infer<typeof metadataSchema>;
