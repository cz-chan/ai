import z from "zod";

/*
  para los schemas de zod, poner la .meta con la descripción siempre al final ayuda
  a la descomposición de dicha meta para acceder a la descripción siempre de la 
  misma manera sin tener que usar por en medio ningún .unwrap() para desagrupar los 
  campos.

  de esta manera, si quisieras acceder a la metadata (id, description, title, deprecated)
  lo haces siempre asi: <variable>.shape.<key>.meta()?.description

  poniendo por ejemplo un .default('2') antes, tendrías que desagrupar con:
  <variable>.shape.<key>.unwrap().meta()?.description

  daría el mismo valor pero evitastener que hacer un unwrap() innecesario si siempre 
  sigues las buenas prácticas de poner .meta() al final
*/

const providerOptions = z.object({
	option: z.string().meta({ description: "Provider-specific option name." }),
	value: z.string().meta({ description: "Value for that option." }),
});

const messages = z.object({
	// hago enum porqeu me da la posibilidad en algún punto de poder hacer .extract si quisiera limitar accesos
	role: z
		// si pongo 'developer' en anthropic no existe por lo que este contrato lo rompería, la solución es tener
		// aquellos roles que TODOS compartan aunque puede haber alguien que lo rompa y tenga que modificar esto
		.enum(["user", "assistant"])
		.meta({ description: "Who wrote the message." }),
	content: z.string().meta({ description: "Message text." }),
});

// estos errores son los más representativos pero en el caso de querer añadir más, se pueden
const errorType = z.enum([
	"rate_limit",
	"overloaded", // errores tipo >= 500
	"timeout",
	"bad_request",
	"permission",
	"not_found",
	"budget",
	"network",
	"aborted",
	"unknown",
]);

// errores que permiten fallback ( neecsito export para comprobarlo en runtime porque los types desaparecen)
export const errorHasFallback = errorType.extract([
	"timeout",
	"rate_limit",
	"overloaded",
	"network",
]);
export type ErrorHasFallback = z.infer<typeof errorHasFallback>;

// necesita la .meta() aquí porque si se exporta y la pongo en llmRequest la perdería
export const reasoningEffort = z
	.enum(["low", "medium", "high"])
	.optional()
	//! .default("medium") -> no va .default por lo escrito en openai.adapter.ts
	.meta({
		description: `How much the model reasons before answering.`,
	});
export type ReasoningEffort = z.infer<typeof reasoningEffort>;

// creo un tipo para los posibles finish reason que el producto necesita y después en cada
// proveedor adapto mi stop reason a su lenguaje
const ownFinishReason = z.enum(["stop", "length"]).meta({
	description:
		'Why generation stopped: "stop" = natural end, "length" = hit max_tokens.',
});
export type OwnFinishReason = z.infer<typeof ownFinishReason>;

/*
	si sigo una clean architecture no puedo importar de fuera hacia dentro, es al revés por lo que
	he decidido no importar nada desde domain y hacer la validación de los tipos pase donde 
	el usuario tiene que escribirlo que es en app.ts y haciendo como única fuente de la verdad
	el config.json y además, evitando que se rompa la app si algún día cambia el tipo de config y el nombre

	const logicalModels = configSchema.shape.logical_models.keyType.options;

	logicalModel: z.enum(logicalModels).meta({
		description: `Logical model name from config.json (e.g. "rapido"), not a provider model ID. Avaliable models: ${englishLF.format(logicalModels)}`,
	}), // puede ser que sea un literal o un objeto concreto (config.json)
*/

export const llmRequest = z.object({
	/*
    prompt no hace falta que esté porque este se le pasa como 'content' y role 'user' en el messages como 
    primer mensaje:
    
    prompt: z.string().meta({
      description: "User input to send to the model.",
    }),
  */
	ownModel: z.string().meta({
		description: `Logical model name from config.json (e.g. "rapido"), not a provider model ID.`,
	}),
	messages: z
		.array(messages)
		.min(1)
		.meta({ description: "Previous conversation turns, oldest first." }),
	systemPrompt: z.string().meta({
		// debe ser obligatorio aquí porque soy el dev que está haciendo un wrapper que quiere
		// que tenga un comportamiento concreto pro lo que esto me hace falta
		description: "Instructions that set the model's behavior.",
	}),

	// valores opcionales ⬇️
	maxTokens: z.number().int().positive().default(256).meta({
		description: "Maximum tokens the model may generate. Default: 256.",
	}),
	reasoningEffort: reasoningEffort,
	maxAttempts: z.number().int().positive().default(4).meta({
		description: "attempt retries before close the conection. by default is 4.",
	}),
	timeoutMs: z.number().int().positive().default(30_000).meta({
		description:
			"Maximum amount of time (in milliseconds) that the call will be retried until it stops. The default is 30s.",
	}),
	providerOptions: z.array(providerOptions).optional().meta({
		description: "Extra options passed as-is to the provider. Optional.",
	}),
});

// los valores de output son todos obligatorios porque le tengo que proveer al cliente de todos
// otra cosa es que el luego los use
export const llmResponse = z.object({
	model: z
		.string()
		.meta({ description: 'Real provider model that answered (e.g. "fast").' }),
	text: z.string().meta({ description: "Generated text." }),

	// vuelvo a cometer un 'error': length y stop es SOLO para openai, anthropic usa end_return y max_tokens
	// respectivamente. por lo qeu para openai no necesitaré una traducción pero para anthropic y los demás
	// proveedores sí lo tendré que hacer
	finishReason: ownFinishReason,
	inputTokens: z
		.number()
		.meta({ description: "Tokens consumed by the input." }),
	outputTokens: z
		.number()
		.meta({ description: "Tokens generated in the output." }),
	destination: z.string().meta({
		description: 'Destination from config.json that answered (e.g. "curso").',
	}),
	latencyMs: z
		.number()
		.meta({ description: "Total call time in milliseconds." }),
	providerId: z
		.string()
		.meta({ description: "Response ID returned by the provider." }),
});

/*
  para la creación de los tipos puedo usar:

  - .input (entradas): es para las entradas porque hace que los valores que tengan un .dafault() o un 
  .optional() puedan entrar como valor o undefined. La clave para emtenderlo es que este .default() aunque
  lleva un valor por defecto (como en el caso de max_tokens) no lo pone por defecto como valor sino que 
  su valor de entrada es number | undefined.

  - .output / .infer (es la forma más común de hacer ambos esta última) el valor que llega
  si tiene un .default('un valor') NUNCA va a ser undefined porqeu por defecto pondrá el valor que tiene.
  el único caso en el qeu no pondrá el valor será el .optional() ya que no hay un valor que poner.

  -- -- --

	en mi caso, en la creación de tipos de entrada y salida necesito:
	
	- LLMRequest con .infer<> -> esta entrada de la función adapter tiene que estar COMPLETA. TODOS los datos
	que espera recibir tienen que tener valores (aquellos que sean requeridos o los que el dev considere necesarios
	para el control del modelo con mayor exactitud que son los que tienen un .default(<valor por defecto>)) 
	y como necesito esto, lo hago con un .infer para que el adapter con el SDK del proveedor tenga la capacidad 
	de saber en todo momento qué es lo que tiene. El tpo de dato es el que 'promete' que va a ser así y el .parse
	el que 'cumple la promesa'

	- LLMResponse con .infer<> -> es el esquema del objeto que la función adapter devuelve y que TODO debe estar
	completo, es decir, todos tienen que tener sus respectivos valores y que estoy OBLIGANDO a que los devuelva.
	No se puede olvidar ninguno porque es lo que el cliente (anthropic adapter/openai adapter) después tiene 
	que consumir

	- RawLLMRequest con .input<> -> es el input que espera recibir la función / app que esté escuchando de manera
	directa al usuario. Lo único que es obligarorio para el usario es enviar el content del message (con el rol) 
	y el modelo. Los demás campos que tienen un .default() se parsean para que si no los pasa, zod le de los valores 
	que el dev (yo) le ha dado. De esta manera no hago obligatorios los campos que no son estrictamente 
	obligatorios y abstraigo a un más al usuario de lo que se espera.

	necesito las 3 porque tengo varias capas de abstracción desde que llega el mensaje de un usuario al cliente
	hasta que este lo 'refina' y lo pasa al servidor (AI provider) y cada una necesita una forma distinta del objeto
	que espera ( antes del parse (input) o después (infer))	para poder operar después en toda la app con estos 
	adapters con la mayor flexibilidad posible. Son 2 vistas distintas del mismo obj para momentos distintos.

	Al fin y al cambo, esto lo hago para no hacer un único .infer de LLMRequest y hacer que sean obligatorios
	los campos aunque en mi esquema zod sean opcionales con .default() y no tengan que hacer por ejemplo:
	maxTokens ?? 256

	la explicación tb está visualmente en /04/assets/thiking.webp

*/
export type RawLLMRequest = z.input<typeof llmRequest>;
export type LLMRequest = z.infer<typeof llmRequest>;
export type LLMResponse = z.infer<typeof llmResponse>;

export type ErrorType = z.infer<typeof errorType>;

/*
  contrato que deben cumplir todos los adapters:
		1. necesitan crear el cliente al cual tienen que pasarle tanto la key como el url
		2. tienen que devolver la response que necesita de la request
*/
export const providerConfig = z.object({
	baseUrl: z.string().startsWith("http").meta({
		description:
			"Base URL of the destination API, read from the env var named in config.json (e.g. OPENAI_BASE_URL).",
	}),
	apiKey: z.string().meta({
		description:
			"API key for the destination, read from the env var named in config.json. Never log it.",
	}),
});

export type ProviderConfig = z.infer<typeof providerConfig>;
export type LLMAdapter = (
	model: string,
	request: LLMRequest,
) => Promise<LLMResponse>;

// firma que debe seguir todo proveedor de ai
export type AIProviderAdapter = (
	destination: string,
	config: ProviderConfig,
) => LLMAdapter;

// el cliente que traduce el ownModel a una request del provider
export type CreateLLMClient = (
	deps: LLMClientDeps,
) => (input: RawLLMRequest) => Promise<LLMResponse>;

/*
	necesito crear 2 tipos distintos para hacer la traducción del ownModel al destination
	y no sirve importar los elementos de config.types porque estaría incumpliendo la norma de 
	clean code de solo importar dependencias de fuera hacia dentro.

	la capa de domin describe cómo quiero que sea la forma del contrato con el cliente (llmClient)
	y cómo me tiene que llegar al información.
	la validación del ownModel la hace targetFor (en infrastructure) devuelve undefined 
	y llmClient lanza bad_request

	no copio el archivo config porque en caso de cambiar la config a Neon por ejkemplo, todo el formato
	cambiaria y si hago que el domain cambie si cambia la db, estaré dependiendo de esta y no 
	creando las abstracciones necesarias para que en el caso de cambiar esta db o config, solo cambie la config
	para que sea compatible con mi domain

		1. Target -> objeto que entra como model y destination
		2. La función que traduce ownmodel al target y el destination al privider
*/

export type Target = {
	model: string;
	destination: string;
};

/*
	tiene esta forma, y no dos separadas (aunque se podría) porque la ventaja de tener un objeto 
	y no funciones aislada que se le tengan que pasar	a la función createLLMClient es que 
	da igual el orden en que se el pasen porque van identidicadas por nombre, mientas que si 
	no es un objeto, necesitas seguir el orden en el cual fue firmada en su creación

	lo que necesita la función para poder saber qué fábrica elegir y con qué modelo (real)
	hacerlo son ambas funciones: una que tenga la capacidad de traducir ownModel a una lista
	[{model,destination}] (aquí es el modelo real) y otra que reciba el destination 
	y pueda pasarle las .envs y el proveedor que debería inicializarse y esta última devuelve
	una función para que sea el cliente (llmClient) el que decida cuando llamarla y con qué modelo
	
	Esta última sería la que llama al {}.adapter.ts y le pasa baseUrl y apiKey

*/
export type LLMClientDeps = {
	targetFor: (ownModel: string) => Target[] | undefined;
	adapterFor: (destination: string) => LLMAdapter;
};

/*
	objeto que maneja los errores. lo que yo quiero es manejar errores concretos: llmError (lab03) que
	me permitan decidir si hacer un retry o no, saber dónde ha pasado (destination), el código
	de error, el mensaje que enviar al usuario y la causa orginal (lo que me da el ai provider)

	-> movido a ./llm-error.ts como clase LLMError (se puede lanzar y comprobar con instanceof)
*/

/*
	mismo objeto que el lab03 para manejar los errores
*/
export const retryOpt = z
	.object({
		maxAttempts: z
			.number()
			.int()
			.positive()
			.default(4)
			.meta({
				description:
					"attempt retries before close the conection. by default is 4.",
			}),
		baseMs: z.number().int().positive().default(1000).meta({
			description:
				"Time base (in milliseconds) at which retries will begin. The default is 1 second. This value will then be multiplied by a random number and by the number of attempts until it reaches a maximum time (30 seconds) before the connection is closed.",
		}),
		capMs: z.number().int().positive().default(30_000).meta({
			description:
				"Maximum amount of time (in milliseconds) that the call will be retried until it stops. The default is 30s.",
		}),
	})
	// al usar .prefault({}) lo que zod hace es qeu si en la función no se le pasa ningún objeto (undefined)
	// el mimso lo construye con los valores váludos y por defecto. docs: https://zod.dev/api#prefaults
	.prefault({});
export type RetryOptions = z.infer<typeof retryOpt>;
