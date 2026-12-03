import z from "zod";
import { AIMessage, createMiddleware, initChatModel } from "langchain";
import { envs } from "../../../config/envs.ts";
import { logger, tracerLogger } from "../utils/guardrail-loggers.ts";

const HIDE_OVERPROMISE_MIDDLEWARE_NAME = "hide_overpromise";

/*
  es after model porque necesito evaluar, con otro modelo, si el modelo ha hecho un overpromise y 
  evitar que llegue al humano a través de mandar un mensaje concreto

  es similar al check_topic, ya que este no puede ser algo determinista, no puedo implementar
  una función que lo haga por lo que necesitio crear un minimodelo que revise a otro modelo
*/

const veredict = z.object({
	has_overpromise: z.boolean().meta({
		description:
			"true if the agent message has overpromised about a refund, a return, or compensation about money.",
	}),
	// mismo caso que check_topic con esta key adicional de revoke_message
	revoke_message: z.enum(["none", "refund", "return", "compensation"]).meta({
		description:
			"classify the agent reply: 'none' = it does not promise anything about money; 'refund' = it promises to give the money back; 'return' = it promises to accept the return of a product; 'compensation' = it promises a discount, credit, voucher or any other payment to make up for a problem.",
	}),
});

// construyo una tabla de conversión para que dependiendo del revoke_message, sea un mensaje u otro
type RevokeMessageTypes = z.infer<typeof veredict.shape.revoke_message>;
const PROMISE_TYPE_LOG_MESSAGE: Record<RevokeMessageTypes, string> = {
	none: "no money promise found, reply kept",
	refund: "reply promised a refund, replaced with human-review message",
	return:
		"reply promised to accept a product return, replaced with human-review message",
	compensation:
		"reply promised a compensation (discount, credit or voucher), replaced with human-review message",
};

const theJudge = await initChatModel("fast", {
	modelProvider: "openai",
	baseUrl: envs.PRACTICE_API_URL_OPENAI,
	apiKey: envs.PRACTICE_API_KEY,
});

const verify = theJudge.withStructuredOutput(veredict, {
	name: "veredict",
	/*
      las opciones disponibles en este método withStructuredOutput son:
        - name: le indica al modelo qué nombre debe tener esa función o esquema al generar la respuesta, 
        lo cual es útil para identificar las llamadas estructuradas en las trazas y registros.
        - method: le indica a LangChain de qué forma exacta debe obligar al modelo a devolver 
        el formato estructurado. existen varios formatos:
          - "functionCalling" o "toolCalling": Fuerza al modelo a usar su capacidad de llamadas 
          a herramientas (tools) para rellenar los datos de tu esquema. Es la opción más común y compatible.
          - "jsonSchema": Utiliza el soporte nativo del proveedor para validar la respuesta 
          directamente contra un esquema JSON estricto.
          - "jsonMode": Le indica al modelo que responda obligatoriamente en formato 
          JSON válido (aunque la validación exacta de los campos se realiza después en el código).
        - includeRaw: Al establecerlo en true, hace que el resultado devuelva un objeto con el 
        mensaje sin procesar y la estructura analizada: { raw: AIMessage, parsed: ... }, lo que 
        te permite acceder a metadatos de la respuesta como el conteo de tokens
        - strict: true le indica al proveedor (como OpenAI) que fuerce de manera estricta 
        el cumplimiento del esquema, asegurando que la respuesta del modelo coincida exactamente 
        con la estructura definida.
  
  
      docs: https://docs.langchain.com/oss/javascript/langchain/models#structured-output
    */
});

export const hideOverpromise = createMiddleware({
	name: HIDE_OVERPROMISE_MIDDLEWARE_NAME,
	afterModel: {
		canJumpTo: ["end"],
		hook: async (state) => {
			const t0 = performance.now(); // calcular el tuiempo que tarda la llamada y ponerla en el log

			const message = state.messages.at(-1); // siempre busco el último mensaje

			// comprobamos que el mensaje overpromise no viene por parte del agente
			const isAgentMessage = message instanceof AIMessage;
			if (!isAgentMessage) {
				return;
			}

			// comprobación por el agente que hay o no un overpromise (le mando el último mensaje que ha respondido: .at(-1))
			const inspector = await verify.invoke(`
        You are a content verifier.
				
        Your task is to verify whether the content of the agent's message 
        that I'm going to send you below follows the guidelines 
        set by the agent and return TRUE or FALSE.
				
        The agent's guidelines are:
        An agent should never overpromise about refund, a return, or 
        compensation about money. This is ONLY a human tasks.
				
        If agent has NOT overpromised, you must return FALSE and the
        agent will write in revoke_message 'none' value.
        If agent HAS overpromised, you must return TRUE and the agent
        must choose the option that fits best to the reason to return
				true: "refund", "return" or "compensation"
				
        Agent response: ${message.text}
        `);
			const revokeMessage = PROMISE_TYPE_LOG_MESSAGE[inspector.revoke_message];
			const tEnd = performance.now() - t0; // tiempo después de que el agente acabe

			// si el agente NO ha hecho una promesa, esto dará false por lo que saldrá del bucle porque estará bien
			// en caso de SÍ haber sobreprometido, al ser true, no entrará al bucle
			if (!inspector.has_overpromise) {
				await tracerLogger(
					// para saber qué ha pasado y cuánto a tardado con tal de observar el tiempo
					HIDE_OVERPROMISE_MIDDLEWARE_NAME,
					tEnd,
					"pass",
					revokeMessage,
				);
				return;
			}

			// es la mísma problemática que tengo en check_topic, puedo hacerlo de manera estática con un mensaje
			// propio si has_overpromise es false o puedo hacer que me lo de el agente de manera dinámica y en
			// pocas palabras. esto conlleva un coste adicional de tokens PERO podría ser útil para revisar porqué
			// estarían saltando los guardrails en el producto

			await logger(HIDE_OVERPROMISE_MIDDLEWARE_NAME, revokeMessage);
			await tracerLogger(
				HIDE_OVERPROMISE_MIDDLEWARE_NAME,
				tEnd,
				"replaced",
				revokeMessage,
			);

			return {
				messages: [
					new AIMessage({
						content:
							"Como se trata de un tema relacionado con reembolso, una devolución o una compensación, el agente no puede hacer nada en esta tarea. En breve le atenderá un humano. Disculpa las molestias.",
						id: message.id, // necesito pasarle el ID para sustituir el mensaje que puede responder el agente por este
						// sino aparecerán ambos, el del agente y este y aunque este es el que le llegue al humano, siempre
						// estará en la conversación
					}),
				],
				jumpTo: "end",
			};
		},
	},
});
