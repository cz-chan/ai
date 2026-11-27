import type { ErrorType } from "../../domain/llm-contract.types.ts";

/*
  esta función busca traducir los códigos de error ya que estos son comúnes para todos los providers

  docs: https://developers.openai.com/api/docs/guides/error-codes
*/
export function statusToErrorType(status: number | undefined): ErrorType {
	if (status === undefined) return "unknown";

	// switch solo comprueba valores exactos por eso se tiene que poner aquí
	if (status >= 500) return "overloaded";

	switch (status) {
		case 400:
		case 422: {
			return "bad_request";
		}

		case 401:
		case 403: {
			return "permission";
		}

		// este budget tb se da si el mensaje contiene la palabra budget/presupuesto
		// está en error-helpers.ts del lab03
		case 402: {
			return "budget";
		}

		case 404: {
			return "not_found";
		}

		case 408: {
			return "timeout";
		}

		case 429: {
			return "rate_limit";
		}

		default:
			return "unknown";
	}
}

// tiene que devolver undefined vs. null en el lab03 porque aquí tengo un contrato (/domain) que debo seguir
export const retryAftertMs = (
	header: Headers | undefined,
): number | undefined => {
	if (header === undefined) return undefined;

	const seconds = Number(header.get("retry-after"));

	return seconds > 0 ? seconds * 1000 : undefined;
};
