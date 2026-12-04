# Análisis

El orden de los guardrails importa por la especificidad de cada uno y los casos de uso que resuelven.

El orden para este lab sería: ocultar información personal -> revisar lo que el usuario pide -> revisar lo que contesta el modelo.

Este orden es así porque TODO empieza con un mensaje del usuario y este es el único que, a priori, no podemos controlar qué es lo que va a venir pero sí podemos ponernos entre dicho mensaje y lo que le llega al LLM. Por este motivo, los 2 primeros middleware son aquellos que revisan el mensaje del usuario.

Dentro de estos, el orden de prioridad, para mí, es evitar filtraciones de información sensible, `hide_keywords`, y después ver qué es lo que está preguntando el usuario y si corresponde con aquello para lo que el agente ha sido configurado, `check_topics`. El primero es determinista y antes de que ningún LLM revise el mensaje del usuario, sustituye los elementos sensibles y ya después, es cuando un LLM específico revisa cuál es el contenido del mensaje y si se ciñe a lo que debería, evitando cualquier filtración.

Los 3 middlewares están diseñados para que el agente central, con el cual interactuaría el usuario, actue como un simple chatbot ya que ahora mismo sólo podría resolver dudas. En caso de que quisieras añadir mayores funcionalidades y pasar de chatbot (pregunta <-> respuesta) a un agente (pregunta <-> acción <-> respuesta), crearía herramientas (tools) que le permitiera ejecutar acciones en el mundo real pero con accesos restringidos a qué es lo que puede o no hacer (haría una categorización entre: usuario, admin y agente), monitorizando qué es lo que hace tanto en los logs como en un .log concreto para tareas y middlewares que pudieran detenerlo de inmediato si se salta algún tipo de limitación y pasarle dicha acción a un humano de forma inmediata.
