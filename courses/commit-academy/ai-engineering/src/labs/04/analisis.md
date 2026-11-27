# Análisis

Lo único que tuve que cambiar a priori fue el tipo de dato que podía obtener en el `stop_reason` ya que para OpenAI son los mismo que me obligaba el lab `stop` y `length` por lo que tuve que hacer una pequeña modificación para adaptar los errores de Anthropic a la interfaz que había creado con los 2 tipos de errores dados.

Y la segunda pregunta del análisis, un error 400 no debería llevar un fallback ya que es un tipo de error `bad_request` [http.cat](https://http.cat/status/400) lo que significa que ha sido un error del programador a la hora de hacer / crear la petición al proveedor y su API no entiende el mensaje por lo que, por mucho que se vuelva a intentar, nunca dará como éxito.

## Capturas de pantalla

- Pantallazo que muestra el uso de la variable `ownModel` (potente o rapido) da como resultado una respuesta de chaos o un retry y contesta

Query:

```ts
export const userMessage: UserMessage = {
	prompt: "¿Cómo te encuentras hoy?",
	model: "potente",
};
```

![Screenshot caso 1: uso del modelo 'potente'](./assets/potente-model.webp)

- Pantallazo de muestra con la variable `ownModel` como modelo 'rapido'.

Query:

```ts
export const userMessage: UserMessage = {
	prompt: "¿Cómo te encuentras hoy?",
	model: "rapido",
};
```

![Screenshot caso 2: uso del modelo 'rapido'](./assets/rapido-model.webp)
