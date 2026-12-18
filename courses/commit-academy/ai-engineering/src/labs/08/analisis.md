# Análisis

## Diferencia entre búsqueda kNN (k-Nearest Neighbors) y aNN (Approximate Nearest Neighbors)

Ambas **son tipos de búsqueda en bases de datos vectoriales** pero la diferencia entre kNN y aNN es la forma en la que se buscan coincidencias entre la query que se está queriendo consultar (vectorizada) vs. los vectores de la base de datos (vectorial). En la kNN se busca por fuerza bruta, es decir, se compara la query con **todos** los valores de la base de datos para encontrar los _K_ valores más cercanos (o idénticos). Mientras que con aNN recorre el grafo 'saltando' entre vecinos y solo compara con los que visita, por eso puede saltarse alguno y el _accuracy_ ser menor.

La comparativa entre kNN y aNN es que esta primera **siempre** va a ser más precisa porque compara con todos los datos de la db a costa de ser menos eficiente, tanto en tiempo como en recursos de CPU. Hay excepciones donde esta primera sí ganaría y es cuando las dbs tienen una cantidad de vectores relativamente pequeña, cientos de miles, porque son lo suficientemente rápidas como para que la eficiencia no sea un problema. En el momento en que la db supere el millon(es), que serán la mayoría de dbs en producción de productos reales, será menos costoso usar aNN ya que busca en subconjuntos y ajustando parámetros como _m_, _ef_construct_ y _hnsw_ef_ puedes llegar a una calidad prácticamente igual a un menor coste.

## Cómo afectan los parámetros de HNSW a la velocidad, precisión y consumo de memoria

HNSW es **un tipo de búsqueda aNN**, es el algoritmo de indexación que la mayoría de las bases de datos vectoriales usan por debajo, donde las variables que se pueden modificar para afectar a la velocidad, precisión y consumo de memoria son:

- _efConstruction_: esta variable, solo afecta en tiempo de construcción del grafo y hace referencia a la calidad con la que se acabará construyendo el grafo porque es aquella que dice cuántos candidatos vecinos a cada nodo se va a revisar antes de conectarse a los _m_ mejores que acabarán siendo sus vecinos.

- _m_: se ejecuta también en tiempo de construcción del grafo y hace referencia a la cantidad máxima de aristas (conexiones) con las que se van a conectando cada nodo en el grafo. A mayor relación aristas/nodo, mayor será la calidad de la búsqueda. Este valor _m_ deberá ser siempre menor a _efConstruction_ ya _m_ es los mejores nodos de entre todos los visitados, _efConstruction_.

- _hnsw_ef_, _ef_ o _efSearch_: es la única variable que no se ejecuta en tiempo de construcción del grafo, sino en tiempo de búsqueda de la query (no se reconstruye el índice) y hace referencia a la cantidad de nodos que se va a revisar antes de devolver la consulta.

Sabiendo cuáles son las variables podemos distinguir 2 momentos en el tiempo:

- **Construcción del grafo**: en este punto las variables que afectan son _m_ y _efConstruction_. Cuanto mayores sea _m_ mayor será la cantidad de memoria que hace falta para construirlo porque es la que conecta los nodos mientras que _efConstruction_ modifica la velocidad porque es la que dice con cuántos nodos se tiene que revisar antes de conectar.

- **Búsqueda en el grafo**: aquí la única que afecta es _efSearch_ pero sus valores dependerán de cómo se haya construido el grafo. Cuanto mayor sea el valor de esta, mayor será la precisión de la consulta pero también aumentará el tiempo de respuesta de esta ya que necesitará más para revisar todas las conexiones. Dependiendo de cómo se haya construido el grafo, qué tan complejo sea y cuántos número de conexiones entre nodos haya, a un mismo valor de _efSearch_ variará tanto la velocidad como la precisión de la consulta.

> Como _shortcut mental_ podríamos decir que cuanta más precisión queramos en **tiempo de construcción del grafo el aumento de uso de memoria será mayor pero la velocidad menor**. Mientras que **en tiempo de consulta de la query, cuanta mayor precisión queramos, menor velocidad de respuesta tendremos pero no tiene un consumo de memoria ya que no hay ningún tipo de construcción/modificación de grafos**.

Y aunque esas son las variables más importantes que se usan en HNSW (aNN), en el lab tocamos otras como:

- _indexing threshold_: esta variable se ejecuta (o no) en el momento que se va a hacer la indexación en la base de datos y le dice a esta si necesita hacer el grafo con los indices. Siendo el valor por defecto para crear el grafo 10_000 KB, si es menor, el grafo no se creará.

- _full scan threshold_: esta le dice a la base de datos si debería hacer una búsqueda por fuerza bruta, kNN, o si debería usar aNN dependiendo de si la cantidad de vectores almacenados supera el valor por defecto que también es para esta de 10000 KB. Por lo que, si el segmento ocupa menor que el umbral se usará la fuerza bruta.

Por eso en el lab hemos tenido que modificar estas variables y pasarlas de 10_000 a 100 para que a la hora de subir los vectores, se cree el grafo y se use a la hora de buscar con HNSW ya que con 1000 datos el tamaño era de 4000 KB.

Estas diferencias se pueden ver en las siguientes tablas (todas se encuentran en la carpeta `tables/`):

- Modificación de _efSearch_ o _hnsw_ef_ manteniendo constante tanto _m_ (16) como _efConstruction_ (100)

  ![comparativa hnsw_ef](./assets/comparativa-hnsw_ef.webp)

  Donde podemos observar que conforme aumentamos la variable _efSearch_, el recall (la proporción de los resultados encontrados de KNN que también encuentra HNSW) aumenta. Lo que significa que es una forma barata de aumentar el _accuracy_ de HNSW en comparación con la Fuerza Bruta porque es la única que no obliga a reconstruir el grafo. Usa el grafo ya creado para recorrerlo.

  En cuanto al tiempo con 1000 titulares, no hay una diferencia real.`hnswMs` se mantiene entre 3.91 y 3.98 ms para todos los valores de _hnsw_ef_ al igual que se mantiene estable `exactMs` aunque no usa esta variable.

  Para que la primera medición no saliera más lenta por el 'inicio en frío', antes de medir hago una búsqueda de calentamiento: `await exact(queryVectors[0]);`.

- Modificación de _efConstruction_ manteniendo constantes _m_ (16) y _efSearch_ (5)

  ![comparativa ef_construct](./assets/comparativa-ef_construct.webp)

  Aquí se puede ver que conforme aumento el _efConstruction_ el recall va aumentando hasta mantenerse prácticamente estable en valores altos de este. Lo que nos viene a decir que en cierto punto, la mejora del recall en comparación al aumento de _efConstruct_ es marginal e incluso perjudicial ya que este aumento puede verse llevado a pérdidas en la velocidad de creación del grafo.

- Modificación de _m_ manteniendo constantes _efSearch_ (5) y _efConstruction_ (100)

  ![comparativa m](./assets/comparativa-m.webp)

  Se puede visualizar que conforme aumentamos el número de conexiones de cada nodo en el grafo, el recall también aumenta pero no de manera proporcional. A _m_ pequeñas la subida es más brusca que con valores más altos. Lo que nos viene a decir que llegados a un punto, el aumento del recall aumentando _m_ es marginal en comparación al coste en el uso de memoria.

## Cuándo usaría MMR (y cuándo no)

Mientras que kNN y aNN son formas de buscar vectores similares a la query, MMR permite decidir con cuáles de esos vectores encontrados te vas a querer quedar equilibrándolos entre la relevancia y la diversidad.

Las variables que tenemos en cuenta para aplicar este algoritmo son:

- _fetchK_: cantidad de vectores que recupera la base de datos cuando se va a hacer la consulta sobre una query. Esta primera búsqueda preliminar se hace por similitud a la query.
- _k_: esta es la cantidad de vectores que quieres tener en cuenta, dentro de los _fetchK_ valores obtenidos, para dar la respuesta a la query. Sería como de todos los valores que vas a revisar, con cuántos de ellos quieres quedarte al final. Esta siempre debe ser **menor o igual** a _fetchK_.
- _lambda o diversidad_: es valor entre 0 y 1 que controla el peso de la relevancia frente a la diversidad de los resultados. Uso lambda o diversity porque son mecanismos opuestos que dependiendo de la herramienta de base de datos que uses, tendrá en cuenta diversidad o lambda (relevancia).

Para elegir cada resultado (excepto el primer valor de K, ya que este lo elige por similitud), MMR calcula una nota para cada candidato y se queda con el que tenga la más alta. Esta nota se calcula con 2 valores + 1 peso:

- **relevancia** (valor): cuánto se parece el candidato a la pregunta.
- **redundancia** (valor): cuánto se parece el resultado a los K ya elegidos.
- nota: es la medida que inclina la balanza hacia relevancia o diversidad. La fórmula de la nota es: **lambda \* relevancia - diversidad \* redundancia**

Siendo: diversidad = 1 - lambda. Y siendo lambda el _peso_.

Es decir, **lambda es el peso de la relevancia** mientras que **diversity es el peso de la redundancia** por eso es importante saber qué es lo que está usando la base de datos para inclinar la balanza. Para las bases de datos que usan el valor diversidad (como qdrant), cuanto mayor sea dicho valor, mayor será la diferencia entre los siguientes K a elegir en comparación a los que ya hay. Mientras que si la base de datos se rige por lambda, relevancia, a mayor sea esta, querrá decir que más parecidos serán a la query.

Esto es importante conocerlo para entender cómo interpretar los datos y decirle al retrieval cómo queremos los K siguientes valores. Por ejemplo, en Qdrant usa la diversidad, por lo que si necesitamos que nos devuelvan los valores más parecidos a la query porque no necesitamos diversidad, buscaremos valores que sean cercanos a cero. Pero en el caso de querer diversidad para tener un mayor contexto, vectores más dispares para generar una respuesta más amplia, querremos que nos devuelva vectores donde esa diversidad sea más cercana a 1 posible o al menos, a un umbral relativamente alto.

Usar este tipo de técnicas tendrá sentido cuando la cantidad de contenido duplicado en la base de datos sea un problema para responder los distintos casos de uso. Es decir, cuando dichos duplicados no aporten valor real. Por ejemplo:

- Cuando un contenido duplicado no aporte ningún tipo de contexto nuevo
- Cuando la ventana de contexto de un LLM es crítica (en la mayoría de casos lo es, a mayor cantidad de contexto, más coste) y mayor contexto no implique nuevo conocimiento.

El cuándo no tendría sentido sería en aquellos casos en lo que no te puedes permitir ningún tipo de diversidad, necesitas un _accuracy_ exacto. En estos casos, una búsqueda por similitud aunque también podemos usar este tipo de búsqueda pero pasando a cero el parámetro _diversidad_.

Para llevar estas hipótesis a la práctica está la siguiente tabla de la cantidad de diversidad que podemos obtener dependiendo de cómo modifiquemos el parámetro lambda:

![diversity mmr](./assets/diversity-mmr.webp)

Podemos observar que como Qdrant usa el valor _diversity_, cuanto mayor es el parámetro (más cerca de 1 está) mayor será la diversidad de los resultados obtenidos, es decir, mayor será el peso en la redundancia vs. relevancia.

## Por qué los resultados similares no siempre son los más útiles

Porque en ocasiones querremos proveer al LLM de un mayor contexto con datos más dispares entre sí para que pueda armar una respuesta más completa. Esto lo querremos cuando sean preguntas abiertas o en una misma pregunta, requiera de varios temas a revisar para responder lo mejor posible.

En los casos en los que una query tenga una respuesta concreta, será más útil usar búsquedas donde los resultados sean exactos.

Esto lo podemos ver en el screenshot de búsqueda con y sin MMR: ![búsqueda con y sin MMR](./assets/with-without-mmr.webp)

Donde ante la query `pobreza y desempleo en Colombia`, sin MMR nos responde de forma más acertada vs. con MMR ya que en esta última (usando diversidad 0,5) se cuela una pregunta sobre España y esta no tendría que ver con la query.

Esto se podría llegar a solucionar bajando la diversidad a valores cercanos a cero.

---

P.D. Ha sido muy complejo (para mi) hacer este lab y conectando todos los campos y conceptos hasta llegar a la solución y sin Claude no podría haber construido todas las piezas ya que me ha ayudado más de la cuenta en algunos casos pero todo lo que tiene que ver con comentarios entendimiento sí es cosa mía. Escribo esto solo para que tengas en cuenta que este lab, aún habiéndolo hecho, no habría sido posible sin Claude aunque sabiendo conceptos, es simplemente hacer mil y un proyectos con estos conceptos.
