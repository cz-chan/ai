import z from "zod";
import path from "node:path";
import { appendFile } from "node:fs/promises";
/*
	la diferencia entre node:fs/promises ( appendFile, writeFile ) y node:fs (appendFileSync, writeFileSync)
	es la forma en la que te avisa cuando algo a cabado

	el  node:fs/promises tienes que hacerlo con el await y te permite seguir ejecutando cosas y solo
	ene l momento que haya acabado te avisa, no bloquea nada mientras que node:fs SÍ bloquea la ejecución
	de todo esperando a que estas funciones del módulo acaben

	para este proyecto es indiferente pero para una db que recibe muchas peticiones
	es IMPRESCINDIBLE uqe se puedan seguir ejecutando funciones sin tener que hacer
	esperar a ninguna de ellas.

	por lo que, en la mayoría de casos, lo más útil es usar siempre node:fs/promise con await
	con tal de no bloquear procesos y que todo se sienta más fluido
*/

const logsSchema = z.object({
	called_at: z.iso
		.datetime()
		.meta({ description: "the date has ocurred the call." }),
	middleware: z
		.string()
		.meta({ description: "the name of the middleware that was called." }),
	why: z.string().meta({
		description:
			"the reason the tool was called and what did it do in a few words without user's personal data.",
	}),
	// type: z
	// 	.enum(["info", "warning", "error"])
	// 	.meta({
	// 		description:
	// 			"this field will be useful to filter the different logs. If type is 'info' the middleware was called successfully, but if type is 'warning', ",
	// 	}),
});
type LogSchema = z.infer<typeof logsSchema>;

const outcomeTypes = z.enum(["pass", "blocked", "redacted", "replaced"]);
type OutcomeType = z.infer<typeof outcomeTypes>;

const tracerLogsSchema = logsSchema.extend({
	/*
		outcome tiene estos valores porque cada guardrail actua de una manera distinta:
			hide_keywords    → pass | redacted
			check_topic      → pass | blocked
			hide_overpromise → pass | replaced
	*/
	outcome: outcomeTypes.meta({
		description:
			"what the middleware did: 'pass' = no action, the message continues unchanged; 'blocked' = the run stopped before the main model (check_topic); 'redacted' = personal data was replaced by marks (hide_keywords); 'replaced' = the model reply was swapped for a safe message (hide_overpromise).",
	}),
	duration_ms: z.number().nonnegative().meta({
		description:
			"time the middleware hook took to run, in milliseconds (performance.now() difference). It includes the judge LLM call when there is one.",
	}),
	why: logsSchema.shape.why.optional(), // para no perder la meta del why de logsSchema y sobreescribo con optional
});
type TracerLogSchema = z.infer<typeof tracerLogsSchema>;

// abstraigo la creación de la ruta y el archivo para que ambas funciones puedan usarla
const writeLogFile = async (data: string, fileName: string): Promise<void> => {
	// direname = path donde se encuentra este archivo con respecto al ordenador del usuario
	// no puedo usar process.cwd() porque esto daría la ruta donde se ejecuta el comando
	// que en mi caso este lugar es el package.json
	const dirname = import.meta.dirname;

	// como quiero guardarlo en el root de labs/05/ lo que hago es coger la ruta de este archivo
	// y subirla un directorio para que en vez de caer en utils/ caiga en 05/ y con el nombre concreto
	const createPath = path.join(dirname, "..", fileName);

	return await appendFile(createPath, `${data}\n`, "utf8");
};

/*
	es una función normal y no un middleware o una tool porque en esto 2 últimos casos
	es langchain la que ejecutaría la función pero lo que tu quieres es que sea algo
	determinitas que TÚ, como dev, quieres ejecutar cada vez que se llama a un middleware
	con aquello que haya hecho.

	si logger fuera un middleware SOLO tendría el contexto (state) de su propia ejecución.
	no podría acceder a los demás estados de los middlewares

	esta función DEBE ser llamada en cada uno de los middlewares previo a los returns
*/
export const logger = async (middlwware: string, action: string) => {
	const data: LogSchema = {
		called_at: new Date().toISOString(),
		middleware: middlwware,
		why: action,
	};

	// tengo que parsearla sino sale [object Object] porque es un objeto y solo se puede escribir strings
	const parsedData = JSON.stringify(data);

	//! ojo -> writeFile SOBREESCRIBE el texto
	// await writeFile(file, "hola\n", "utf8");
	await writeLogFile(parsedData, "guardrails.logs");
};

// await logger("hide_overpromise", "the action was x");
// setTimeout(
// 	async () => await logger("hide_overpromise", "the action was y"),
// 	6000,
// );

export const tracerLogger = async (
	middlwware: string,
	duration: number,
	outcome: OutcomeType,
	action?: string,
) => {
	const data: TracerLogSchema = {
		called_at: new Date().toISOString(),
		middleware: middlwware,
		duration_ms: duration,
		outcome: outcome,
		why: action, // en caso de que outcome sea pass, nunca habrá un why
	};

	const parsedData = JSON.stringify(data);

	await writeLogFile(parsedData, "guardrails.tracer.logs");
};
