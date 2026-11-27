// esto es una 'copia' del lab 03 donde añado la capa de retries al cliente createLLMCliente

import {
	errorHasFallback,
	retryOpt,
	type ErrorType,
	type RetryOptions,
} from "../domain/llm-contract.types.ts";
import { LLMError } from "../domain/llm-error.ts";

export const isTransient = (type: ErrorType): boolean => {
	return errorHasFallback.validate(type);
};

export async function sleep(ms: number) {
	return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export async function withRetries<T>(
	call: () => Promise<T>,
	retryOptions?: Partial<RetryOptions>,
) {
	const { baseMs, capMs, maxAttempts } = retryOpt.parse(retryOptions);
	for (let attempt = 0; ; attempt++) {
		try {
			return await call();
		} catch (error) {
			// validando primero lo que no quiero, puedo evitarme el último throw error
			const ownError = error instanceof LLMError;
			if (!ownError) throw error;

			if (!isTransient(error.type) || attempt === maxAttempts - 1) throw error;
			// SOLO podría hacer el retryAfter si error es instancia de LLMError, porqeu es aquí de donde
			// viene, en caso de no serlo, no podría estar ese retry
			const waitMs =
				error.retryAfterMs ??
				Math.random() * Math.min(capMs, baseMs * 2 ** attempt);

			// cogemos la razón del error para mostrárselo al usuario
			const reason = error.message;
			console.log(
				`[reintento ${attempt + 1}] ${reason} (próximo reintento: ${waitMs.toFixed(0)} milisegundo)`,
			);

			await sleep(waitMs);
		}

		// si llega hasta aquí es que no es un tipo de error qeu conozco y lo lanzo tal cual
		// throw error -> este me lo evito
	}
}
