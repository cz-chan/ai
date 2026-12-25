/**
 * 7.1 - El prompt de RAG en tres capas: instrucciones (system), contexto y pregunta.
 * Es solo texto, así que es igual con el SDK de OpenAI y con LangChain.
 */

import type { Chunk } from "./types.ts";

/** Capa 1: las instrucciones. Van en el system prompt, nunca mezcladas con los documentos. */
export const RAG_SYSTEM_PROMPT = [
	"Eres el asistente de atención al cliente de Lumen Bikes.",
	"Responde solo con la información de los fragmentos del bloque <contexto>.",
	"Si dos fragmentos se contradicen, usa el de fecha más reciente.",
	"Si el contexto no contiene la respuesta, dilo.",
].join("\n");

/** 7.6 - Reglas de grounding: se añaden al system prompt para que no rellene huecos. */
export const GROUNDING_RULES = [
	"Tu conocimiento general no es una fuente válida: no añadas datos que no estén en el contexto.",
	"Si el contexto solo responde a una parte de la pregunta, responde esa parte y di qué falta.",
].join("\n");

/** 7.4 - La regla de las citas. */
export const CITATION_RULES =
	"Termina cada afirmación con el número del fragmento que la sustenta, por ejemplo [2]. Si usas dos, [1][3].";

/** Cada chunk con una cabecera: el número para citarlo, el título, la fuente y la fecha. */
export function formatChunk(chunk: Chunk, n: number): string {
	return `[${n}] ${chunk.title} · ${chunk.source} · ${chunk.date}\n${chunk.text}`;
}

/** Capa 2: el contexto, entre delimitadores para que no se confunda con las instrucciones. */
export function buildContext(chunks: Chunk[]): string {
	return (
		"<contexto>\n" +
		chunks.map((chunk, i) => formatChunk(chunk, i + 1)).join("\n\n") +
		"\n</contexto>"
	);
}

/** Capas 2 y 3 en el mensaje del usuario: el contexto y, al final, la pregunta. */
export function buildUserMessage(chunks: Chunk[], question: string): string {
	return `${buildContext(chunks)}\n\nPregunta: ${question}`;
}
