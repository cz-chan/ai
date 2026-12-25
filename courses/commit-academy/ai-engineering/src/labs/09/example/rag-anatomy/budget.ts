/*
en un rag naive podemos saber en todo momento cuál es el consumo de tokens
en la entrada pq sabemos cuántos chunks vamos a enviarle por parte del 
system prompt y por parte del retrieval (system estará cached y más barato será)

(la salida no la sabemos hasta que llega el usage de la respuesta)

pero como no tenemos un tokenizer propio, vamos a usar una librería
qeu se basa en el tokenizer de openai por lo que será algo aprox.
*/

import { getEncoding } from "js-tiktoken";

// este es tokenizador reciente de los modelos de openai. no vamos a saber
// 100% el uso hasta que llegue el usage pero es aprox
const encoder = getEncoding("o200k_base");

export function countTokens(text: string): number {
	return encoder.encode(text).length;
}
