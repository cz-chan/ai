import type { ErrorType } from "./llm-contract.types.ts";

/*
	error propio del dominio: el idioma de errores que entiende mi producto.
	los adapters (infra) traducen los errores de su SDK a LLMError y el cliente (application)
	solo mira `type` para decidir si prueba el siguiente destination o lanza.

	!! es una clase (y no un schema de zod) porque:
	- se puede lanzar con `throw` y reconocer en el catch con `instanceof LLMError`
	- al extender Error tengo stack trace y `cause` nativos
	- zod sirve para validar datos que vienen de fuera; este error lo creo yo

	erasableSyntaxOnly: no puedo usar `constructor(public type: ...)` (parameter properties)
	porque Node no sabe ejecutarlo, por eso declaro los campos arriba y los asigno a mano
*/

type LLMErrorOptions = {
	// status del error que me da el provider
	status?: number;
	// error origunal que me pasa el provider
	cause: unknown;
	// opción para los headers de retry -> esto necesita estar aquí y no en un retry porque este error
	// sucede debajo y solo tengo acceso a través de /domain por lo qeu si quiero usarlo en las distintas
	// partes de la app, no puedo romper los imports de la clean arch por lo que tengo que tenerla aquí
	// y pasar guardar los valores de este headers e ir subiéndolo hasta usarla en la capa de application
	retryAfterMs?: number;
};

export class LLMError extends Error {
	type: ErrorType; // error custom que yo decido el nombre
	destination: string; // dónde se ha dado el error -> en qué punto de la redirección a destination
	status: number | undefined; // esto viene por parte del ai provider, el error que me lanza
	retryAfterMs: number | undefined;

	/*
		type y message van a parte por una decisión de legibilidad ya que lo primero que pasarías
		sería el tipo, después el mensaje y por último el destinations (las obligatorioas) y solo después, 
		las opciones que son opcionales que tienen el código de error y la causa

		esta causa es unknown porque viene del provider por lo que no se si es un string, un objeto...
	*/
	constructor(
		type: ErrorType,
		message: string,
		destination: string,
		options: LLMErrorOptions,
		/*
			status no está aquí y está en options porque en caso de ponerla únicamente como declaracióna
			de la clase y luego pasarla en el constructor como parámetro, al ser opcional, quedaría después
			de las options pq en el constructor, los parámetros opcionales SIEMPRE tienen que ir al final
			y queidaría como un número suelto que costaría leer a no ser que tengas la firma delante.
			
			qeudaría: new LLMError("rate_limit", "curso: 429", "curso", { cause: error }, 429)
		*/
		// status?: number,
	) {
		// `cause` lo gestiona Error de forma nativa: queda en error.cause
		super(message, { cause: options.cause });
		this.name = "LLMError";
		this.type = type;
		this.destination = destination;
		this.status = options.status;
		this.retryAfterMs = options.retryAfterMs;
	}
}
