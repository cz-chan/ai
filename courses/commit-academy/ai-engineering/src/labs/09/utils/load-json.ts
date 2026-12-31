/*
	es una mala práctica y un posible error el importar de manera estática los json
		import corpusData from "../corpus.json" with { type: "json" };
	
	pq en caso de no existir, al ser lo primeor que se ejecuta, no hay una 
	validación hasta que se va a usar y se rompe con un mensaje de tipo 
	ERR_MODULE_NOT_FOUND y no sirve ni un if ni try/catch para solucionarlo

	la única solución es crear una función que ejecute la lectura del archivo
	que estamos queriendo usar y valide su extructura conun esquema de zod
	para que así podamos verificar si existe y si cumple el esquema que 
	esperamos y en caso de no hacerlo, devolver el errror pq poddría ser
	junto con cómo solucionarlo que en este caso sería con los pnpm ... respectivos

	necesitamos crear esa comprobación en TIEMPO DE EJECUCIÓN
*/

import { readFile } from "fs/promises";

import { corpusDBSchema, traceDBSchema, vectorDBSchema } from "../types.ts";
import path from "path";

export const loadVectorDB = async () => {
	try {
		const pathName = path.join(import.meta.dirname, "..", `indice.json`);
		return vectorDBSchema.parse(JSON.parse(await readFile(pathName, "utf8")));
	} catch (error) {
		// ENOENT = el archivo no existe
		if (error instanceof Error && "code" in error && error.code === "ENOENT") {
			throw new Error(
				"indice.json no existe. Para crearlo ejecuta 'pnpm lab:09:embed' pero asegúrate antes de tener un 'corpus.json' creado con su estructura correspondiente.",
			);
		}
		throw error; // JSON roto, esquema inválido...
	}
};

export const loadCorpusDB = async () => {
	try {
		const pathName = path.join(import.meta.dirname, "..", `corpus.json`);
		return corpusDBSchema.parse(JSON.parse(await readFile(pathName, "utf8")));
	} catch (error) {
		// ENOENT = el archivo no existe
		if (error instanceof Error && "code" in error && error.code === "ENOENT") {
			throw new Error(
				"corpus.json no existe. Para crearlo ejecuta 'pnpm lab:09:corpus'",
			);
		}
		throw error; // JSON roto, esquema inválido...
	}
};

export const loadTraces = async () => {
	try {
		const pathName = path.join(import.meta.dirname, "..", `trazas.json`);
		return traceDBSchema.parse(JSON.parse(await readFile(pathName, "utf8")));
	} catch (error) {
		// ENOENT = el archivo no existe
		if (error instanceof Error && "code" in error && error.code === "ENOENT") {
			return [];
		}
		throw error; // JSON roto, esquema inválido...
	}
};
