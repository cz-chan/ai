# readme

## Instalaciones y cómo funciona el proyecto

Cómo hacer las instalaciones previas para que funcione:

1. Haz una copia del archivo `.env.template` y renómbralo a `.env`. Para este lab, sólo deberías tener que usar las variables `PRACTICE_API_URL_OPENAI`, `PRACTICE_API_URL_ANTHROPIC` y `PRACTICE_API_KEY` ya que las demás son de pago y solo te serán útiles en caso de querer correr los distintos ejercicios que he ido haciendo para practicar.
2. Busca las variables de entorno dentro de la academia de `commit academy`
3. Instala las dependencias con `pnpm install`
4. Corre `pnpm lab:07` para ejecutar el código.

Cómo funciona el proyecto:

En este proyecto aquellas variables que puedes modificar son:

- El tipo de preguntas que haces y se pueden añadir o modificar a través de `questions` y poniéndolas en el grupo al que pertenezca:
  - `with_keywords`: preguntas que comparten palabras iguales con los textos con los que se van a evaluar (`texts.json`)
  - `similar_topic`: preguntas que son de temas relacionados pero no tienen exactamente las mismas palabras
  - `random_topic`: preguntas random que no tienen nada que ver con nada que esté en el archivo de textos a comparar
- El tipo de filtro que añades. Los filtros permitidos son los que están en `labs/07/types.ts` en `hobbyCategories` y los puedes añadir en el archivo `searching.ts` en el array `testCategories`. Este array también tiene undefined ya que es la forma con la cual **no** se busca con metadata.
- El archivo `texts.json`, está creado con Claude, y es el que se ha subido a Qdrant y con el que se compara las preguntas una vez vectorizadas.

## otros

aprendizajes:

- las distancias **NO SON IGUALES NI SIGNIFICAN LO MISMO** si usas _Euclid_ o _Cosine_ o cualquier otra forma de medirlas. En este caso, euclid y cosine son CONTRARIAS, es decir, para euclid, a menor distancia (es sinónimo de más cerca) y por ende, más parecido, pero para cosine, es constrario, cuanta mayor sea la distancia (hasta llegar a 1 que sería un texto identico (es 1 el máximo por la forma que tiene el coseno)) más parecidos serán los datos.

qué me están pidiendo en el lab:

- ✅ sacar las dimensiones que tiene el modelo `embed` -> como no sé qué modelo usan en la academia por debajo, necesito lanzar una query y encontrar cuántas dimensiones me devuleve para poder crear en la db de Qdrant las dimensiones exactas ya que si no lo son, saltará un error porqeu Qdrant rechaza los vectores que no coinciden al insertarlos. Como resultado me ha dado un modelo que tiene `1024` dimensiones, lo que he hecho ha sido:

```ts
const embeddings = new OpenAIEmbeddings({
	model: "embed",
	configuration: {
		apiKey: envs.PRACTICE_API_KEY,
		baseURL: envs.PRACTICE_API_URL_OPENAI,
	},
});
console.log((await embeddings.embedQuery("hola, cómo estas")).length);
```
