import type { AvailableEmbedModel } from "./types.ts";

export const LOCAL_QDRANT_COLLECTION_NAME_LAB08 = "news_db";
export const LOCAL_QDRANT_URL = "http://localhost:6333/";
export const COMMIT_EMBED_MODEL: AvailableEmbedModel = "embed";
export const EMBED_MODEL_DIMENSIONS = 1024; // dimensiones con las que trabaja el modelo embed de commit
