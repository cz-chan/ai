# analisis

Aquí está la captura del dashboard de qdrant:

![Dashboard de Qdrant con la actividad de la base de datos](./assets/qdrant-activity-db.webp)

Y en vez de hacer una única captura de las primeras búsquedas, he decidido crear un archivo `output.json` en el cual se muestre un objeto con **todas** las preguntas que he hecho en los 3 tipos de preguntas (`with_keywords`, `similar_topic` y `random_topic`) para los ejercucios de Busqueda por significado, Filtrar por categoría y Experimentar que pedía el enunciado. El formato del .json sería:

```jsonc
[
	{
		"question": "cuánto vale un triple en baloncesto?",
		"question_type": "with_keywords", // with_keywords | similar_topic | random_topic
		"search_mode": "filtered_vector", // only_vector | filtered_vector
		"filter_by": "nature", // solo aparece si search_mode es filtered_vector
		"answers": [
			// TOP_K (3) resultados, de más a menos similar
			{
				"text": "Los océanos cubren más del setenta por ciento...",
				"category": "nature",
				"score": 0.53547084, // similitud coseno: más alto = más parecido (máx. 1)
			},
			// ...
		],
	},
	// ... 18 entradas: 9 preguntas × 2 modos (sin filtro y con filtro)
]
```

## diferencia entre búsqueda semántica y por palabras clave

La diferencia entre una búsqueda semántica vs. keywords es que esta segunda sería más acertada ya que se filtra por palabras exactas (vectores excatos) que estén tanto en el texto que se está analizando como en la pregunta que se ha hecho ya que la primera, dejas al modelo de embeddings hacer una búsqueda por similitud de distancias (en el caso del ejercicio, distancia de coseno).

Pero esta respuesta no siempre es cierta como puedo corroboarar en mi `output.json` con los distintos scores que devuelve una misma pregunta que tiene busqueda con y sin keywords (en mi caso, _category_) ya que si obligas a que siempre siga una búsqueda por keyword, y no permites al modelo decidir si no existe dicha keyword qeu haga una búsqueda semántica, puede retornarte respuestas que nada tienen que ver.

Ejemplo del .json con y son keyword (en la búsqueda con keywords, me da resultados totalmente erróneos cuando debería ser lo contrario):

```json
{
    "question": "cuánto vale un triple en baloncesto?",
    "question_type": "with_keywords",
    "search_mode": "only_vector",
    "answers": [
      {
        "text": "En el baloncesto, cada canasta lanzada desde fuera de la línea de triple vale tres puntos. Los tiros libres valen un punto y el resto de canastas, dos. Cada equipo tiene cinco jugadores en pista y un tiempo limitado para lanzar en cada posesión. La NBA estadounidense es la liga más famosa y reúne a los mejores jugadores del mundo.",
        "category": "sports",
        "score": 0.6616694
      },
      {
        "text": "Correr una maratón exige meses de entrenamiento y una buena planificación de la alimentación. La distancia oficial es de 42,195 kilómetros, y muchos corredores sufren el famoso muro hacia el kilómetro 30. Para evitarlo, es clave aumentar el volumen de entrenamiento de forma progresiva. También es importante hidratarse y tomar carbohidratos durante la",
        "category": "sports",
        "score": 0.5720485
      },
      // ...
    ]
  },
  {
    "question": "cuánto vale un triple en baloncesto?",
    "question_type": "with_keywords",
    "search_mode": "filtered_vector",
    "filter_by": "nature",
    "answers": [
      {
        "text": "Los océanos cubren más del setenta por ciento de la superficie de la Tierra. Absorben gran parte del calor y del dióxido de carbono de la atmósfera, por lo que son clave para el clima. Sus profundidades siguen siendo en gran medida desconocidas para la ciencia. La contaminación por plásticos y la sobrepesca ponen en riesgo a muchas especies marinas.",
        "category": "nature",
        "score": 0.53547084
      },
      {
        "text": "Las abejas son esenciales para polinizar las plantas y los cultivos. Al ir de flor en flor transportan el polen que permite que se formen frutos y semillas. Una gran parte de los alimentos que consumimos depende de este trabajo. El uso de pesticidas y la pérdida de hábitats están provocando un descenso preocupante de sus poblaciones.",
        "category": "nature",
        "score": 0.52157605
      },
      // ...
    ]
  }
```

Por lo que, aún siendo más acertada y rápida la búsqueda por keywords, deberíamos tener siempre un guardrail donde un modelo LLM pequeño revise la temática de la pregunta del usuario ya que siempre se va a devolver una respuesta por parte del modelo embedding siempre y cuando el umbral y el top_k sean aceptables ya que si los hacemos muy estructictos (salvo en muy contados casos donde quieres que sea lo más determinista posible, por ejemplo, un LLM para asistencia médica) puede que nunca nos devuelva una respuesta porqeu no ha encontrado similitud.

## Por qué se debe usar el mismo modelo para la vectorización y las consultas

Esto se debe a cómo están configurados y creados los modelos de embeddings. Cada modelo tiene unas variables con las que ha sido entrenado: como son la candidad de dimensiones o qué significa cada una de las coodernadas.

Por lo que, si se usa distintos modelos para las consultas y la vectorización inicial podría no dar respuestas acertadas ya que para cada modelo, cada una de las palabras sería un vector distinto y una dimensión distinta.

## Evitar devolver resultados irrelevantes

La forma mas sencilla de esto es crear un modelo guardrail delante de cada consulta que se haga a la base de datos vectorial la cual tenga un. conocimiento o contexto de qué es lo que hay y pueda filtrar de se hace la consulta o se descarta con algún tipo de mensaje hacia ese usuario diciendo algo como _Solo puedes hacer preguntas relacionadas con X._
