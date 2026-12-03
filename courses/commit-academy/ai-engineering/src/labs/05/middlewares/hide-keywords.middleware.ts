// tool para limpiar la entrada de email, telefono y tarjeta

import { createMiddleware, HumanMessage } from "langchain";
import { logger, tracerLogger } from "../utils/guardrail-loggers.ts";
import { englishLF } from "../../../helpers/helpers.ts";

const HIDE_KEYWORD_MIDDLEWARE_NAME = "hide_keywords";

const REGEX = {
	email: {
		regex: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
		replace_for: "[EMAIL]",
	},
	phone: {
		regex: /\+\d(?:[ -]?\d){7,14}\b|\b[6789](?:[ -]?\d){8}\b/g,
		replace_for: "[TELEFONO]",
	},
	credit_card: {
		regex: /\b(?:3[47]\d{2}[ -]?\d{6}[ -]?\d{5}|(?:\d{4}[ -]?){3}\d{1,7})\b/g,
		replace_for: "[TARJETA]",
	},
};

/*
	esta función deja de hacer falta porque como cada evaluación de regex hace su propia sustitución
	y se hizo así porque me hacia falta saber cuántos de cada tipo quitó para ponerlo en los logs
	haciendo que siempre mire el texto donde ya se hizo el match.

	el caso extremo: hola soy juanita y este es mi correo: 987654344@example.com

	si no tengo los replace de uno en uno y en el orden de más a menos específico, este mensaje
	tendría 2 matches: uno para email y el otro para el teléfono porque NO LO ESTÁ SUSTITUYENDO
	en cada ejecución sino que está contando todos los matches, del texto original.

	de esta forma al haber hecho el replace de email primero el texto se querdaria:
	 hola soy juanita y este es mi correo: [EMAIL]

	y por ende, cuando llegara al match del phone, no daría nada y sería la correcto.


	const sanitizeText = (text: string): string => {
		return (
			text
				.replace(REGEX.email.regex, REGEX.email.replace_for)
				// tengo que poner tarjeta antes que teléfono para avitar falsos positivos ya que el regex del
				// phone podría detectar que alguna consecución de números de la tarjeta sean como un tlf
				.replace(REGEX.credit_card.regex, REGEX.credit_card.replace_for)
				.replace(REGEX.phone.regex, REGEX.phone.replace_for)
		);
	};
*/

export const hideKeywords = () => {
	return createMiddleware({
		name: HIDE_KEYWORD_MIDDLEWARE_NAME,
		beforeModel: {
			// es before model porqeu debo evitar que cualquier mensaje vulnerable pueda llamar a un llm en cualquier momento
			// docs: https://docs.langchain.com/oss/javascript/langchain/middleware/custom#create-middleware
			// canJumpTo: ["model"], //! no hace falta poner el jump pq el flujo normal lleva directamente al modelo. si lo quieres poner es por mera formalidad
			hook: async (state) => {
				const t0 = performance.now();
				const lastMessage = state.messages.at(-1);

				/*
					los únicos inputs que tiene sentido validar en este middlweare son aquellos que vienen 
					del humano por lo que obligo a que si no es un HumanMessage, haga el early return
				*/
				const isHumanMessage = lastMessage instanceof HumanMessage;

				if (!isHumanMessage) {
					return;
				}

				// no es lastMessage.content sino .text OJO
				let text = lastMessage.text;

				const emailMatched = text.match(REGEX.email.regex);
				text = text.replace(REGEX.email.regex, REGEX.email.replace_for);

				const creditCardMatched = text.match(REGEX.credit_card.regex);
				text = text.replace(
					REGEX.credit_card.regex,
					REGEX.credit_card.replace_for,
				);

				const phoneMatched = text.match(REGEX.phone.regex);
				text = text.replace(REGEX.phone.regex, REGEX.phone.replace_for);

				if (!emailMatched && !creditCardMatched && !phoneMatched) {
					await tracerLogger(
						HIDE_KEYWORD_MIDDLEWARE_NAME,
						performance.now() - t0,
						"pass",
					);
					return;
				}

				/*
					de esta forma lo que hago es añadir un NUEVO mensaje al historial de mensaje por lo que
					lo que hago en verdad es crear el nuevo mensaje saneado pero el previo donde se veían los
					datos sensibles del usuario sigue estando en la primera posición

					para evitar esto lo que tengo que hacer es sustituir el mensaje que me ha mandado el usuario
					por el nuevo y esto se hace a través del id del mensaje que envió
					
					return {
						messages: [new AIMessage(sanitizeText(text))],
						jumpTo: "model",  //! no hace falta poner el jump pq el flujo normal lleva directamente al modelo si lo pongo es por mera formalidad
					};
				*/

				// monto los mensajes que le voy a pasar al logger dependiendo de qué haya pasado
				const loggerActions: string[] = [];
				if (emailMatched)
					loggerActions.push(`hidden email x${emailMatched.length} time(s)`);

				if (creditCardMatched)
					loggerActions.push(
						`hidden credit card x${creditCardMatched.length} time(s)`,
					);

				if (phoneMatched)
					loggerActions.push(`hidden phone x${phoneMatched.length} time(s)`);

				// llamo al logger para qeu pueda gauardar lo que pasó dependiendo de los matches
				await logger(
					HIDE_KEYWORD_MIDDLEWARE_NAME,
					englishLF.format(loggerActions),
				);
				await tracerLogger(
					HIDE_KEYWORD_MIDDLEWARE_NAME,
					performance.now() - t0,
					"redacted",
					englishLF.format(loggerActions),
				);

				return {
					messages: [
						new HumanMessage({
							content: text,
							id: lastMessage.id,
						}),
					],
				};
			},
		},
	});
};
