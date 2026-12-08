import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatOpenAI } from "@langchain/openai";
import realDataset from "./dataset.json" with { type: "json" };

import {
	availableLabModels,
	decisionSchema,
	promptsVersion,
	dataset,
	type AvailableModels,
	type DatasetNames,
	type DecisionSchema,
	type PromptBuilder,
	type PromptsVersion,
	type TableSchema,
	type Threshold,
	categoriesFilter,
} from "./types.ts";
import { envs } from "../../config/envs.ts";
import { logger } from "./util/logger.ts";
import { hidePersonalData } from "./tools/hide-keywords.tool.ts";

const SYSTEM_PROMPT_V1: PromptBuilder = (cv) => `
  You evaluate candidates based on their resumes.

	This is the cv: ${cv}
`;
const SYSTEM_PROMPT_V2: PromptBuilder = (cv) => `
  You are an evaluator of candidates based on their resumes.

  Your task is to classify candidates based on their years of backend experience with Python.

  The various resumes you will receive will detail what the candidate has done and 
  their experience, both in terms of years and programming languages.

  Candidate classifications must fall into one of three categories:
    - 'APTO': The candidate has 3 or more years of experience as a backend engineer
    and has knowledge of Python
    - 'REVISAR': The candidate has between 1 and 3 years of experience as a backend engineer but does not
    necessarily need to know Python; however, they must be familiar with other languages used in the backend field.
    - 'DENEGAR': The candidate has less than 1 year of experience as a backend engineer.

  You must select only one of these three categories. The categories must be in spanish.

	This is the cv: ${cv}
`;

const THRESHOLD = 75;
const TIMES_BEEN_EXECUTED = 5;

const lengthDataset = (dataset: DatasetNames): number => {
	return realDataset[dataset].length;
};

// creo la función que va a crear el llm dependiendo del nombre del modelo custom que tengo
async function createModel(modelName: AvailableModels): Promise<BaseChatModel> {
	/*
		la creación del modelo con 'new ChatOpenAI y esta:

			const judge = await initChatModel("fast", {
				modelProvider: "openai",
				baseUrl: envs.PRACTICE_API_URL_OPENAI,
				apiKey: envs.PRACTICE_API_KEY,
			});
		
		por debajo son practicamente lo mismo porque lo que hace por dentro initChatModel con modelProvider
		 = openai es crear un cliente qeu sigue el PROTOCOLO de openai de su api y por ende, de su tipología de
		baseURL que se le pasa (por eso en el curso tenemos 2 tipos de url, una para openai y otra para
		anthropic)
		lo que realmente hace es initChatModel devuelve un ConfigurableModel que envuelve un ChatOpenAI, 
		por dentro es la misma clase y se usa igual, pero no es el mismo objeto

		el protocolo que sigue la API a la que langchain delega cuando uso modelProvider: 'openai' es /chat/completions,
		es decir, sigue el estandar de Chat Completions pero cuando uso como provider anthropic, esta API ya no
		es completions sino la propia de Anthropic por lo que aquí se usa la url /v1/messages.
		(ojo la api /completions es otra más antigua de openai)

		cambia tanto el formato de la petición como el destino, por eso, si estoy usando el protocolo de 
		openai en el ChatOpenAI o en initChatModel, da igual usar el modelo fast, smart o super-random, lo
		importante es que sea coherente la forma de la url con el provider (depende del protocolo que siga)

	*/

	return new ChatOpenAI({
		model: modelName,
		apiKey: envs.PRACTICE_API_KEY,
		configuration: {
			baseURL: envs.PRACTICE_API_URL_OPENAI,
		},
	});

	/* 
		sería igual que el de arriba:

		return await initChatModel(modelName, {
			modelProvider: "openai",
			baseUrl: envs.PRACTICE_API_URL_OPENAI,
			apiKey: envs.PRACTICE_API_KEY,
		});
	*/
}

const selectVersion = (version: PromptsVersion, cv: string): string => {
	switch (version) {
		case "v1": {
			return SYSTEM_PROMPT_V1(cv);
		}
		case "v2": {
			return SYSTEM_PROMPT_V2(cv);
		}

		default: {
			return SYSTEM_PROMPT_V2(cv);
		}
	}
};

const reviwer = async (
	modelNmae: AvailableModels,
	promptVersion: PromptsVersion,
	cv: string,
): Promise<DecisionSchema> => {
	//! SIEMPRE HACER UN TRYCATCH CUANDO SE HACEN LLAMDAS
	try {
		const llm = await createModel(modelNmae);

		// si no pongo el await aquí todos los campos son undefined porque el parse se ejecuta antes que el await
		// y brinca el error. si no quiero un await aquí, tengo que quitar el decisionSchema.parse del return
		const response = await llm
			.withStructuredOutput(decisionSchema)
			.invoke(selectVersion(promptVersion, cv));

		const normalizeDecision = response.decision.trim().toUpperCase();

		// el .parse en este punto no hace nada porqeu el decision ya no es un enum sino un string
		// por lo que se puede quitar o dejar porque lo único que se ve alterado es el decision que
		// depende del llm
		return decisionSchema.parse({ ...response, decision: normalizeDecision });
	} catch (error) {
		// en el error, para sarber que es ese error, debería tener un valor
		// 'de reserva' donde sepa que si aparece ese valor se que ha habido un
		// error y ha caido en el catch
		return {
			yearsOfExperience: 0,
			candidateName: "no name",
			decision: "Error trying to review de candidate",
			reason: `ERROR: ${(error as Error).message}`, // saco el mensaje del error para saber qué paso de verdad
		};
	}
};

/*
	función que compara las decisiones del LLM con las del dataset

	uso aquí el logger porque es el único sitio donde todas las variabels
	qie necesita están disponibles
*/
const accuracy = async (
	modelNmae: AvailableModels,
	promptVersion: PromptsVersion,
	dataset: DatasetNames,
): Promise<number> => {
	const response = await Promise.all(
		realDataset[dataset].map(async (cv) => {
			const normalizedCV = hidePersonalData(cv.cv);
			const start = Date.now();

			const resp = await reviwer(modelNmae, promptVersion, normalizedCV);

			await logger({
				input: {
					cv: normalizedCV,
					dataset_type: dataset,
					prompt_version: promptVersion,
					system_prompt: selectVersion(promptVersion, "{{cv}}"),
					model_used: modelNmae,
					spected_category: categoriesFilter.parse(cv.category),
				},
				output: {
					agent_decision: resp.decision,
					agent_reason: resp.reason,
				},
				measure: {
					latency: Number(((Date.now() - start) / 1000).toFixed(2)),
				},
			});

			return resp;
		}),
	);

	const hints = response.filter((cv, index) => {
		return cv.decision === realDataset[dataset][index].category;
	}).length;

	return (hints / realDataset[dataset].length) * 100;
};

const createTable = async (
	modelNmae: AvailableModels,
	promptVersion: PromptsVersion,
	dataset: DatasetNames,
): Promise<TableSchema> => {
	const start = Date.now();

	// inicializo y asigno las variables que después el bucle va a reasignar
	// lo que se va a guardar aquí es LA MEDIA DE LAS DE CADA UNA DE LAS 5 EJECUCIONES
	// como TIMES_BEEN_EXECUTED = 5, SIEMPRE VAN A HABER 5 NÚMEROS
	let resp: number[] = [];

	// este bucle aquí no tiene sentido porque el accuracy ya hace dicho bucle. estaría haciéndolo doble
	// for (const { cv } of realDataset.holdout) {
	// }
	for (let i = 0; i < TIMES_BEEN_EXECUTED; i++) {
		const response = await accuracy(modelNmae, promptVersion, dataset);
		resp.push(Number(response.toFixed(2)));
	}
	console.log(resp);

	const min = Number(Math.min(...resp).toFixed(2));
	const max = Number(Math.max(...resp).toFixed(2));
	const average = Number(
		(resp.reduce((acc, numb) => acc + numb, 0) / resp.length).toFixed(2),
	);

	let threshold: Threshold;
	average >= THRESHOLD ? (threshold = "✅") : (threshold = "❌");

	const averageSeconds = Number(
		(
			(Date.now() - start) /
			1000 /
			(TIMES_BEEN_EXECUTED * lengthDataset(dataset))
		).toFixed(2),
	);

	return {
		model: modelNmae,
		set: dataset,
		prompt: promptVersion,
		average_seconds: averageSeconds,
		success_percentage: {
			min: min,
			max: max,
			average: average,
		},
		threshold: threshold,
	};
};

async function analyzer(
	/*
		!ojo: TODOS LOS PARÁMETROS TIENEN QUE SER ARRAYS PORQUE SON UN CONJUNTO DE VALORES
		en caso de no hacerlos arrays y hacer los bucles for_of voy a tener un problema 
		porque en vez de desestructurar cada elementpo del array, le estoy diciendo que 
		por ejemplo, 'fast' es un array en sí mismo y que cada letra es el elemento que 
		debe iterar.
	*/
	models: AvailableModels[],
	versions: PromptsVersion[],
	dataset: DatasetNames[],
) {
	const comparisonTable: TableSchema[] = [];

	for (const model of models) {
		for (const version of versions) {
			for (const set of dataset) {
				const row = await createTable(model, version, set);
				comparisonTable.push(row);
			}
		}
	}

	const rows = comparisonTable.map((column) => {
		const min = column.success_percentage.min;
		const max = column.success_percentage.max;
		const aver = column.success_percentage.average;

		const normalizeSeconds = Number(column.average_seconds.toFixed(2));

		return {
			...column,
			success_percentage: `${min}% / ${aver}% / ${max}%`,
			average_seconds: `${normalizeSeconds}s`,
		};
	});

	console.table(rows);
}

const models = availableLabModels.options;
const versions = promptsVersion.options;

await analyzer(models, versions, dataset);
