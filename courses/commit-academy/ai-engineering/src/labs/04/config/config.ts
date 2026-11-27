import config from "./config.json" with { type: "json" };
import { configSchema } from "./config.types.ts";

export const validatedConfig = configSchema.parse(config);
