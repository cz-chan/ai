import { writeFileSync } from "node:fs";

// convierte las filas en una tabla de markdown y la guarda al lado de este archivo
export function saveTable(
	fileName: string,
	title: string,
	rows: Record<string, string | number>[],
) {
	if (rows.length === 0) throw new Error("no hay filas que guardar");

	// las columnas salen de los nombres de los campos de la primera fila
	const columns = Object.keys(rows[0]);
	const toLine = (cells: (string | number)[]) => `| ${cells.join(" | ")} |`;

	const content = [
		`## ${title}`,
		"",
		toLine(columns),
		toLine(columns.map(() => "---")),
		...rows.map((row) => toLine(columns.map((column) => row[column]))),
		"",
		`created_at: ${new Date().toISOString()}`,
	].join("\n");

	writeFileSync(new URL(`./tables/${fileName}`, import.meta.url), content);
}
