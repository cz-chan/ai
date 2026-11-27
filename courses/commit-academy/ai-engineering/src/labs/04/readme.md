# README

## Instalaciones y cómo funciona el proyecto

Cómo hacer las instalaciones previasa para que funcione:

1. Haz una copia del archivo `.env.template` y renómbralo a `.env`.
2. Busca las variables de entorno dentro de la academia de `commit academi``
3. Instala las dependencias con `pnpm install`

Cómo funciona el proyecto:

La base de este proyecto está en el archivo `app.ts` (sería el resumidor, la puerta de entrada) y para ejecutarlo, solo tienes que usar el comando, estándo en el root, `pnpm lab:04`.

Este archivo simula una llamada a los distintos modelos con sus respectivas _destinations_. La variable que, como usuario, puedes modificar para comprobar el resultado es el userMessage donde como obligatorios están los parámetros `prompt` y `model`. Como opcionales tienes: `maxTokens` y `reasoningEffort` aunque esta última dependerá de si maxTokens es mayor o menos a 1024 ya que OpenAI no permite pasar al modelo un reasoning effort con unos max token se salida mayor o igual a 1024 (lo he descubierto por las malas).

Los modelos permitidos son los que hay en `config.json` ya que esta es la fuente de la verdad del lab 04. Es algo dinámico y dependiendo de los que hayan, el autocompletado de TypeScript permitirá unos u otros. Por ahora, para este lab solo están: `rapido` y `potente`.

```ts
export const userMessage: UserMessage = {
	prompt: "¿Cómo te encuentras hoy?",
	model: "potente",
};
```
