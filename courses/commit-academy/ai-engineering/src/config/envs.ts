function getString(key: string): string {
	const value = import.meta.env?.[key] ?? process.env[key];

	if (value === undefined || value === "")
		throw new Error(`Missing env variable: ${key}`);
	return value;
}

export const envs = {
	PRACTICE_API_URL_OPENAI: getString("PRACTICE_API_URL_OPENAI"),
	PRACTICE_API_URL_ANTHROPIC: getString("PRACTICE_API_URL_ANTHROPIC"),
	PRACTICE_API_KEY: getString("PRACTICE_API_KEY"),

	DATABASE_URL_VECTORE_STORE: getString("DATABASE_URL_VECTORE_STORE"),

	GROQ_API_KEY: getString("GROQ_API_KEY"),
	GROQ_BASE_URL: getString("GROQ_BASE_URL"),

	QDRANT_API_KEY: getString("QDRANT_API_KEY"),
	QDRANT_URL: getString("QDRANT_URL"),
	QDRANT_COLLECTION_NAME: getString("QDRANT_COLLECTION_NAME"),
} as const;
