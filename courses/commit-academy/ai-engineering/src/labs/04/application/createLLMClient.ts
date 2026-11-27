import {
	llmRequest,
	type CreateLLMClient,
} from "../domain/llm-contract.types.ts";
import { LLMError } from "../domain/llm-error.ts";
import { isTransient, withRetries } from "./retry.ts";

/*
  este createLLMClient se dedica a traducir el ownModel al tipo de dato LLMResponse
  que es lo saldría en la terminal con la respuesta del AI Provider si en el app.ts
  se muestra el resultado de este createLLMClient con un log
*/

export const createLLMClient: CreateLLMClient = (deps) => {
	const { adapterFor, targetFor } = deps;

	return async (input) => {
		// parselo los datos para poner aqeullos valores uqe no eran obligatorios con el valor por defecto
		const request = llmRequest.parse(input);

		// saco los targets a través del targetFor
		const targets = targetFor(request.ownModel);

		// si no hay targets, puede ser que el modelo que ha pasado no exista o que no se haya puesto
		// el array con el destination y el modelo real aún
		if (!targets) {
			throw new LLMError(
				"bad_request",
				`The model "${request.ownModel}" do not exist.}`,
				`Destination dooes not exist becasue '${request.ownModel}' does not exist yet.`,
				{
					cause: `Targets: ${targets}`,
				},
			);
		}

		// creo la variable para asignar el posible error SOLO en le caso de que sea un LLMError
		// si no es aquí, no sé que va a esar el error por ende, undefined
		let lastError: LLMError | undefined = undefined;

		// obtengo del request después de parsearlo los maxAttempts que quiero que tenga para reintentar
		const { maxAttempts } = request; // si lo cojo del input podría ser undefined, después del parse

		// supongo que la prioridad del destination va de mayor a menor, por lo qeu siempre voy a intentar
		// hacer el primer target
		for (const target of targets) {
			try {
				// adapter es del tipo LLMAdapter que a su vez es una función que necesita (model, request)
				// y devuelve LLMResponse
				const adapter = adapterFor(target.destination);

				// sin await en el adapter ninca llega el fallback
				// aquí necesito el qithRetries que es donde le pasas los maxAttempts y chekea las vueltas
				// pero NO se hace aquí el withRetries (bucle)
				return await withRetries(() => adapter(target.model, request), {
					maxAttempts: maxAttempts,
				});
			} catch (error) {
				/*
						la regla de mi app: fallback = fallo transitorio del destino; 
						throw = fallo permanente o de la petición.
						con throw lanza el error y corta todo, sale del bucle y de la función y sube el error a app.ts
	
						con el fallback, no haces nada porque así el bucle continua
	
						cuándo tiene sentido lanzar un error y que no sihga intentándolo? -> error del dev
						es decir, un bad_request, o algún tipo de error distinto a lso withRetry
	
						cuándo teine sentido reintento? -> casos "rate_limit" | "overloaded" | "timeout" | "network"
	
						para saber qué tip de error es, necesito hacer que el error sea una instancia de LLMError que
						a su vez es coger la instancia de Error y de ahí sacar el status y el message
					*/

				// fallo transitorio del destino → lo apunto y paso al siguiente target
				if (error instanceof LLMError && isTransient(error.type)) {
					// SOLO en el caso de ser un tipo fallback, se reinicia el bucle, sino, quiero salir de él
					lastError = error;
					continue;
				}

				// lo demás (error de la petición o bug mío) → sube tal cual
				throw error;
			}
		}
		// solo llego aquí si TODOS los targets fallaron con errores de fallback
		throw new LLMError(
			lastError?.type ?? "unknown",
			"All destinations failed",
			lastError?.destination ?? "none",
			{ cause: lastError, status: lastError?.status },
		);
	};
};
