# Planificador de viajes

Aplicación web estática (versión 1.0.0) para planificar viajes multidestino y comparar combinaciones de transporte y alojamiento. HTML, CSS y JavaScript nativos: sin backend, compilación ni servicios externos. La exportación a PDF carga su biblioteca local bajo demanda.

## Alcance y funcionalidades

- Editor gráfico de un multigrafo dirigido de **ubicaciones** (domicilio, aeropuerto, estaciones, puerto, alojamiento…), con varias opciones de transporte por conexión.
- Horarios fijos, servicios regulares y bajo demanda.
- Ruta obligatoria ordenada, de solo ida o ida y vuelta, con noches mínimas, fechas límite y márgenes.
- Cobertura por tramo y comparador de itinerarios completos por coste, duración, equipaje o noches, con el motivo de los descartes.
- Guardado local, exportación e importación JSON y temas claro (predeterminado) y oscuro.

No busca ofertas, no consulta precios ni horarios reales, no usa mapas ni geolocalización y no convierte divisas.

## Guía de navegación

La primera pestaña, **Instrucciones**, ilustra los seis pasos con datos ficticios. El inicio sigue en **Planificación**. Las acciones de creación mantienen sus etiquetas y las herramientas del grafo tienen iconos con ayuda al pasar el cursor o enfocar con el teclado.

En **Precio y condiciones** de cada opción, registra cambios, cancelación, asientos y otras condiciones. Añade enlaces con nombre y URL web. La modalidad de compra del itinerario procede del cálculo de ofertas. El esquema 5 conserva la URL original y admite los campos opcionales `terms`, `linkName` y `links`.

El **Comparador** muestra todas las combinaciones calculadas sin paginación. Se mantienen los límites de exploración del optimizador.

En **Comparador**, abre «Equipaje y restricciones del viaje» para ajustar los criterios. Selecciona una fila para consultar el detalle junto a los resultados o encima de ellos en pantallas estrechas. «Usar este itinerario» guarda la elección. En **Itinerario**, consulta la cronología con el equipaje, las condiciones, los enlaces y las notas siempre visibles. La duración total incluye las estancias. El tiempo en transporte excluye las esperas y se etiqueta como estimado si hay servicios flexibles.

**Exportar PDF** descarga el itinerario en A4 con el recorrido, los transbordos y el detalle completo. El selector aplica la hora local de cada extremo o una zona común de salida o llegada a cada pareja de horas. La duración real se conserva. El PDF utiliza la misma referencia horaria. Las notas extensas continúan en tarjetas independientes.

La vista y la exportación comparten `js/ui/itinerary/model.js`. Los ajustes de impresión, etiquetas y URL pública se encuentran en `js/constants/itinerary.js`. Se incluye pdfmake 0.2.23 con Liberation Sans en `js/vendor/pdfmake/`, junto con sus licencias. La generación se realiza en el navegador.

## Requisitos de desarrollo

Node.js 24 (mínimo 24.15, ver `engines` y `.nvmrc`) y Python 3 para el servidor local. La aplicación en sí solo necesita un navegador moderno.

## Ejecución local

```bash
npm start   # http://localhost:8000
```

El servidor es obligatorio: los módulos ES no se cargan abriendo `index.html` como fichero.

## Comandos

```bash
npm ci               # instalación reproducible
npm start            # servidor local
npm run lint         # ESLint, Stylelint y Prettier
npm run format       # corrige y formatea
npm test             # pruebas unitarias y de integración (node:test)
npm run test:e2e     # tres recorridos con Playwright y Chromium
```

Antes de ejecutar las pruebas E2E por primera vez: `npx playwright install chromium`.

## Despliegue en GitHub Pages

En _Settings → Pages_ selecciona **GitHub Actions** como origen. El flujo `.github/workflows/pages.yml` valida cada push y pull request a `main` (lint, pruebas unitarias y E2E) y, solo fuera de los pull requests y desde `main`, publica `index.html`, `favicon.svg`, `css/`, `js/` y `.nojekyll`. Las rutas son relativas, por lo que funciona en el subdirectorio de un repositorio de proyecto.

## Cómo usarlo

Al entrar por primera vez se carga un **escenario ficticio** con dos viajeros: de casa en Valencia a Incheon vía Madrid, vía Zúrich o en vuelo directo. Los tramos Seúl → Tokio → Valencia quedan sin cubrir a propósito. «Archivo › Limpiar datos locales» empieza de cero.

1. **Configura el viaje** («Configurar»): nombre, viajeros, moneda, fechas, tipo de recorrido, origen y destinos obligatorios ordenados. El equipaje requerido, el margen mínimo de conexión y las estancias mínimas se fijan en el **Comparador**.
2. **Añade ubicaciones** al catálogo. Ciudad, país y zona horaria se guardan solo en la ubicación. Se avisa de posibles duplicados (nombre, ciudad y país normalizados) sin fusionarlos.
3. **Añade conexiones**: pulsa «+ Añadir conexión» y elige origen y destino sobre el grafo, o «Usar formulario». Si la conexión ya existe se selecciona para añadir una alternativa; si no, se abre su primera opción y no se guarda nada hasta aceptarla. El sentido inverso es otra conexión.
4. **Revisa la cobertura** en el panel superior: _Sin cubrir_, _Parcialmente cubierto_ (hay opciones que salen del origen o llegan al destino, pero no un camino), _Cubierto_ (camino dirigido) o _Verificado_ (además, un camino con horarios fijos comprobados, equipaje suficiente y precio completo). Horarios, equipaje y coste se indican por separado. Pulsa un tramo para enfocarlo.
5. **Compara viajes** completos.

### Editor gráfico

- Clic o Intro en un nodo, arista o indicador de oferta muestra sus datos en el panel derecho. Las tarjetas tienen ayuda personalizada. El fondo y las líneas se explican en la leyenda inferior.
- Los **nodos** (ubicaciones físicas) son verdosos y las **aristas** (conexiones de transporte: línea, flecha y tarjeta) azuladas. Origen y destinos obligatorios llevan borde verde reforzado; lo seleccionado refuerza su borde sin cambiar de color.
- Cada **tarjeta de nodo** muestra ciudad, desfase UTC, llegadas, salidas (primera y última hora; no implica disponibilidad continua) y «Desde origen»: el menor coste conocido del grupo sumando conexiones dirigidas. No es el precio de un itinerario verificado en el tiempo; si falta algún precio en todos los caminos aparece «Sin confirmar».
- Cada opción tiene su **tarjeta de arista** con precio del grupo, salida, llegada en hora local y duración real. Línea continua: horario fijo; discontinua: servicio regular o bajo demanda.
- Arrastra los nodos y las tarjetas de arista (o usa las flechas con un nodo enfocado). Las posiciones se guardan solas en el navegador y en el JSON, por id de ubicación (nodos) o de opción (tarjetas); se conservan al editar y no influyen en los cálculos; un nodo nuevo ocupa un hueco cercano a sus conexiones. Arrastra el fondo (o flechas) para desplazar; Ctrl/⌘ + rueda, pellizco o `+`/`-` para el zoom.
- «Centrar grafo» solo ajusta desplazamiento y zoom. La distribución inicial es circular y se respeta el modo guardado al volver a abrir un viaje. El selector «Distribución» (Automática, Horizontal, Vertical o Circular) fija cómo se reparte el grafo y «Reorganizar grafo» recalcula las posiciones del ámbito visible con ese modo; ambos piden confirmación si has movido nodos a mano y se pueden deshacer. La automática elige la mejor candidata por solapes, cruces, zoom y aprovechamiento del lienzo; en un viaje de ida y vuelta suele ser la circular (origen único, destinos en el perímetro por orden de visita). Cada ámbito (viaje completo o tramo) guarda sus posiciones. La distribución es solo visual: no crea conexiones ni cambia el optimizador.
- Las aristas se trazan en ortogonal, con carriles propios, esquivando nodos y tarjetas. En grafos muy densos puede quedar algún cruce o tramo corto compartido, y el trazado tarda más (unos 2 s con 160 aristas).
- Barra del grafo: «Vista lista», «Distribución», «Reorganizar grafo», «Centrar grafo» y zoom (auxiliares) y, juntos, «Añadir ubicación» y «Añadir conexión» (creación). El panel contextual solo ofrece acciones del elemento seleccionado. «Posiciones guardadas» es solo un indicador.
- «Vista lista» agrupa las mismas conexiones por ciudad de origen en urbanas, nacionales e internacionales.
- Eliminar una ubicación muestra las conexiones y opciones afectadas; si es obligatoria se conserva el destino (sin ubicación concreta asociada). Deshacer y rehacer (barra del grafo) revierten cualquier cambio guardado.

### Modal de edición de opciones

El editor tiene tres pestañas con un único guardado:

- **Transporte y horarios**: transporte, operador, servicio, tarifa, origen y destino, calendario propio en español y selectores separados de hora y minuto. Las horas son locales del extremo elegido. Escalas con ubicación, espera y alojamiento opcional. Duración total, en transporte y en espera calculadas.
- **Equipaje**: las cuatro categorías siempre visibles con su admisión (Permitido, No permitido, Sin confirmar); los detalles solo se piden si está permitido. Cantidades por persona y por grupo, máximos opcionales, peso, dimensiones y precio de cada bulto extra. Los importes se calculan automáticamente. Los campos se organizan por tipo de equipaje y muestran su cobertura.
- **Precio y condiciones**: **modalidad de contratación** (solo este trayecto o ida y vuelta; ver «Ofertas comerciales»), tarifa, cargos calculados de equipaje y alojamiento, otros gastos, total del grupo, media por persona, URL de la oferta y notas. En caso de desglosar trayectos, un único selector permite cambiar de trayecto en las tres pestañas. Guarda todos los cambios a la vez; cancelar no modifica el viaje.

### Modelo de grafo

- **Vértice**: ubicación concreta. Dos estaciones de una ciudad no están conectadas si no hay una opción entre ellas.
- **Conexión**: par dirigido origen → destino (sin bucles ni duplicados) que agrupa opciones. **Cada opción es una arista** e indivisible: sus trayectos internos y escalas no se combinan por separado ni visitan destinos obligatorios.
- El primer origen y el último destino de una opción proceden siempre de sus ubicaciones.
- Destinos obligatorios: por ubicación concreta o, si no, por ciudad y país. Sin ubicación concreta el origen es el domicilio de esa ciudad, si existe.
- Dentro de un tramo no se repite ubicación; entre tramos sí (ida y vuelta). No se reutiliza una misma opción en un itinerario.
- La búsqueda es exhaustiva hasta 20.000 combinaciones, 200.000 expansiones o 500.000 aristas evaluadas; si se supera, se avisa y no se presentan resultados parciales.

### Ofertas comerciales y optimizador

- Se separan **ubicaciones** (nodos), **conexiones dirigidas**, **opciones** (aristas concretas) y **ofertas**. Una oferta (`trip.offers`) vincula ids de opciones con un precio conjunto (por persona o del grupo), enlace y condiciones; no es una arista ni altera la conectividad.
- Cada opción tiene `standalone` («Se puede contratar por separado»). Si está marcada en una oferta, su precio individual es obligatorio; si no, solo puede usarse dentro de la oferta.
- En el formulario, «Ida y vuelta» permite elegir una opción de regreso existente o crearla con el mismo editor (extremos inversos por defecto, modificables, con alta de ubicaciones). Todo se guarda a la vez o se descarta. El formulario gestiona la oferta principal de la opción; ofertas solapadas se crean desde cada opción.
- El optimizador (`domain/offers.js`) elige para cada itinerario la mejor contratación: cada opción suelta (si puede) o dentro de una única oferta completa; el precio conjunto sustituye a las tarifas de las opciones cubiertas (equipaje, hoteles y otros gastos se mantienen), una opción solo entra en una oferta y los itinerarios sin contratación posible se descartan («por condiciones de contratación»). No se descarta ninguna ruta por coste parcial. El resultado incluye `commercial` (desglose individual/oferta, total por separado y ahorro; el ahorro solo existe si todos los precios individuales son comparables).
- «Desde origen» ignora las opciones que solo existen dentro de una oferta. Eliminar una opción vinculada elimina, tras confirmar, las ofertas afectadas.

### Horarios

- **Fijo**: fecha y hora local de salida y llegada.
- **Servicio regular**: días, franja local de la ubicación de origen, frecuencia y duración. La espera estimada es una frecuencia completa (caso peor).
- **Bajo demanda**: duración, espera y franja opcional.

Las horas de los servicios flexibles se **estiman**: entre dos conexiones salen en cuanto es posible; al inicio del viaje y tras un destino obligatorio se ajustan lo más tarde posible antes de la siguiente salida fija. El margen antes de embarcar es el mayor entre el global y el de la opción. Una cadena sin ningún horario fijo no tiene fechas y queda «sin comprobar».

### Fechas y zonas horarias

- No se permiten fechas pasadas al guardar trayectos, hoteles ni configurar el viaje. Los selectores de fecha toman como mínimo el mayor entre el día actual y el inicio del viaje, y como máximo el fin configurado. También se restringe la salida del hotel a partir del día siguiente a su entrada. Los datos históricos importados se conservan pero no participan en combinaciones válidas.
- Introduce siempre la **fecha y hora local de salida** en la zona del origen y la **fecha y hora local de llegada** en la zona del destino, tal como figuran en el billete. No se interpretan en la zona del dispositivo. Se conservan las cadenas locales y las zonas IANA; se convierten a instantes UTC para calcular duración, orden y transbordos. La llegada debe ser posterior a la salida en tiempo real UTC, aunque la fecha/hora local pueda parecer anterior al cruzar la línea internacional de cambio de fecha. Se valida antes de guardar y al optimizar.
- Los países y territorios se eligen de un catálogo IANA incluido localmente (`js/constants/geo.js`). En países con una sola zona se selecciona automáticamente. Para países multizona se utiliza un catálogo local de ciudades frecuentes y alias (por ejemplo Valencia, Las Palmas, Pekín, Los Ángeles, Nueva York). No es un nomenclátor mundial: si la ciudad no figura, se solicita la zona una vez y se reutiliza cuando esa misma ciudad y país tienen una zona inequívoca en el viaje guardado. No se asigna una zona por proximidad ni se reutiliza la del extremo opuesto.
- El desfase UTC se deriva de la fecha y zona horaria mediante `Intl.DateTimeFormat`, utilizando la base de zonas del navegador, incluido el horario de verano. Las zonas detectadas y desplazamientos son automáticos; se muestra la duración real al completar ambos horarios. Si faltan zonas no se deduce el tiempo a partir de las horas locales. No se escribe libremente. Una hora inexistente por un cambio de hora se rechaza; para una hora repetida se permite seleccionar uno de los dos desfases válidos.
- En la misma zona horaria, normalmente la diferencia de desfase es cero; puede variar cuando se atraviesa un cambio estacional. Dentro de un país con varias zonas horarias puede existir una diferencia real. Se muestra explícitamente la diferencia entre ambos desfases.
- Las fechas límite globales son opcionales e inclusivas: cada salida, llegada, trayecto desglosado y entrada o salida de hotel debe estar dentro de ese intervalo de días locales. Se valida en los datepicker, al guardar y en el comparador. Si se reduce el intervalo, las opciones anteriores que quedan fuera se conservan previa confirmación, se marcan como incompatibles y se excluyen del motor de búsqueda de combinaciones. Lo mismo se aplica a los datos importados que quedan fuera del rango. Si solo se configura uno de los dos límites, se aplica únicamente ese límite y la prohibición de fechas pasadas.

### Convenciones

- Registra la ciudad, país y estación, parada o aeropuerto en campos separados (por ejemplo ciudad «Tokio» y aeropuerto «HND — Haneda, terminal 3»). La ciudad permite comprobar que la opción cubra los destinos obligatorios; la estación sirve para detectar posibles cambios durante una conexión. Una conexión solo se da por confirmada si ambas estaciones coinciden; si falta alguna queda pendiente de verificar, y si difieren se indica que requiere un desplazamiento cuyo tiempo y coste no se calculan.
- Para un billete con escalas, registra el precio completo una sola vez (lo normal es un único trayecto agregado con las escalas dentro de la reserva). Si desglosas sus vuelos internos, anota su precio en uno de ellos y 0 en los restantes. No dupliques el precio de los billetes. La tarifa puede indicar importes por persona o por grupo; el suplemento de equipaje se calcula por cada pieza extra.
- El equipaje distingue incluidos por persona, extras por persona y extras exclusivos del grupo. Con N viajeros, la cantidad prevista es `N × (incluidos + extras por persona) + extras del grupo`; las piezas de pago son `N × extras por persona + extras del grupo`. Cada tipo permite registrar precio por pieza, o precios diferenciados para hasta 200 extras por tipo. El límite máximo por viajero se activa explícitamente; si se registra, se comprueba la capacidad total (se presupone que los extras de grupo pueden repartirse respetando el límite, pero hay que verificar la política real de la compañía). El máximo no indicado no equivale a ilimitado confirmado. Peso en kg y alto, ancho y largo en cm se introducen por separado, con un decimal. Vacío significa desconocido; 0 es un valor confirmado. El comparador comprueba cantidades, no certifica que las maletas reales cumplan los límites registrados. Los tipos no seleccionados se ocultan sin borrar cantidades ni costes ya planificados.
- Todos los precios se introducen en una misma moneda. No se realiza conversión de divisas ni búsqueda de precios reales. Se almacenan enlaces HTTP(S) de hasta 16.384 caracteres, tanto de la reserva conjunta como de cada trayecto y hotel; no se consultan automáticamente ni se garantiza que sigan vigentes.
- Una habitación por noche se multiplica por habitaciones y por diferencia de fechas de entrada y salida. Los importes se redondean a los decimales de la moneda (ninguno en JPY y KRW) y no pueden superar 1.000.000.000 por concepto. Las noches de viaje son diferencias de fechas locales de calendario, no necesariamente noches de hotel. El coste de hoteles se suma al transporte.
- El tiempo de transporte se calcula restando los instantes UTC de salida inicial y llegada final; por tanto incluye automáticamente todas las escalas de una misma reserva. En el caso de varias reservas, se suman las esperas entre ellas, excepto las estancias previstas en los destinos obligatorios. La duración de las esperas declaradas se resta de la duración total para mostrar el tiempo en transporte. Si alguna espera se desconoce, el tiempo en transporte queda pendiente. Los hoteles asociados a una escala se incluyen una sola vez en el coste, junto a los hoteles independientes. No se conocen las horas exactas de cada escala si solo se indica la duración de la espera; el hotel se valida dentro del intervalo de la reserva cuando se conoce la zona de la escala y dentro del intervalo global del viaje.
- El margen mínimo de conexión es configurable globalmente, antes de embarcar en cada opción y entre sus trayectos internos. No certifica una conexión aérea ni comprueba visados, cambios de aeropuerto, tiempos de seguridad, equipaje en tránsito o condiciones de reserva; estos deben contrastarse antes de comprar.
- Se muestran precios pendientes y horarios sin comprobar en vez de asumir precio cero o compatibilidad. Un total completo se refiere a los conceptos registrados, no garantiza que estén incluidas todas las necesidades del viaje.
- Los datos de ejemplo permanecen marcados como ficticios. «Limpiar datos locales» borra las claves del planificador (viaje anterior, tema y copias de recuperación), restaura el tema claro y guarda una configuración nueva vacía. No borra los JSON ya descargados ni datos de otras aplicaciones. Exporta una copia antes de reiniciar.

## Persistencia local

El viaje y el tema se guardan automáticamente en `localStorage` (claves `travel-planner-v1*`). Si el guardado falla (cuota agotada o almacenamiento bloqueado) se muestra un aviso. Antes de sobrescribir datos ilegibles o de un esquema anterior se conserva una copia `travel-planner-v1-recovery-<fecha>`. «Archivo › Limpiar datos locales» elimina, previa confirmación, solo las claves de la aplicación.

## Importación y exportación JSON

«Exportar» descarga el viaje completo, con catálogo y distribución gráfica. «Importar» valida el fichero entero y sustituye el viaje solo previa confirmación.

El **esquema JSON** actual es el 5 (independiente de la versión 1.0.0 de la aplicación): añade `filters` (ámbito, equipaje requerido, presupuesto, duración, transbordos, conexión mínima, estancias por destino, medios, horarios, orden) e `itinerary`; el 4 incorporó `offers`, `standalone` y `layout`; sin cambiar de esquema se añaden `layoutMode` y `legLayouts` (opcionales al importar). Los esquemas 1 a 4 se convierten al importar; el 4 mueve `requirements`, `groupRequirements`, `sort`, `route.minConnection` y los `minNights` de cada parada a `filters` (`js/domain/legacy-import.js`):

- Cada extremo con estación pasa a una ubicación; sin estación se crea una **provisional** («pendiente de confirmar»). Se conservan horarios, precios, equipaje, escalas, alojamientos, notas y enlaces.
- No se inventan desplazamientos. Si antes se enlazaban reservas en estaciones distintas de una ciudad (llegar a ICN y salir de GMP), ahora hay que añadir esa conexión: hasta entonces habrá menos combinaciones.
- Del esquema 1: `via` pasa a escalas, `dimensions` a alto, ancho y largo (o a una nota) y el suplemento global se conserva como `historicSurcharge`.

## Sistema de diseño y formularios

- Los colores son variables semánticas de `css/base.css` (nodos, aristas, acciones, campos y tooltip) con equivalentes en el tema oscuro. Los botones usan una sola categoría: `create` (crear/añadir), `edit`, `save`, `cancel`, `delete` y `aux`; el significado se expresa también con el texto.
- Campos: opcional vacío neutro; obligatorio vacío resaltado en rojo suave sin texto; con error, borde rojo y mensaje bajo el campo asociado con `aria-describedby`; calculado de solo lectura; deshabilitado atenuado con su motivo en el tooltip. Al guardar con errores se marcan todos y se enfoca el primero (`ui/components/validation.js`).
- Un único selector de países (`countrySelect`): «Países prioritarios» (Corea del Sur, España, Francia, Italia, Japón y Portugal) y «Resto de países», ambos ordenados en español y guardados por código ISO.

## Arquitectura y estructura

```
css/                 Hojas por zona; el orden de los <link> en index.html fija la cascada
js/
├── main.js          Punto de entrada
├── constants/       Valores fijos por ámbito; tooltips.js y messages.js centralizan ayudas y validaciones
├── domain/          Modelo, validaciones y algoritmos; no conoce el DOM
│   ├── graph.js     Multigrafo, cobertura y combinaciones
│   ├── offers.js    Ofertas comerciales y precio de un itinerario
│   ├── schedule.js  Estimación de horarios flexibles
│   ├── layout.js    Distribución horizontal, vertical, circular y automática, y hueco para nodos nuevos
│   ├── layout-metrics.js Solapes, cruces, zoom y aprovechamiento que puntúan cada distribución
│   ├── routing.js   Situación de tarjetas y trazado ortogonal de aristas
│   ├── graph-info.js Valores informativos de las tarjetas
│   └── index.js     Fachada pública del dominio
└── ui/              Interfaz
    ├── app.js       Arranque
    ├── state/       Estado compartido, cambios sobre el viaje y persistencia
    ├── components/  HTML reutilizable, diálogo, validación de campos, tooltip, calendario, avisos y tema
    ├── utils/       Acceso al DOM, formato, validaciones y límites de fechas
    ├── views/       Pintado de cada zona
    ├── forms/       Formularios del diálogo (option/ es el editor de opciones)
    └── events/      Enlace de eventos
tests/               Unitarias e integración; e2e/ con los recorridos de Playwright
```

Reglas para mantener la separación:

- `ui/` importa el dominio solo desde `domain/index.js`; `domain/` nunca importa de `ui/`.
- Los valores fijos que se repiten o son configurables van en `constants/`.
- Cada módulo exporta únicamente lo que otro necesita.

## Validación y pruebas

Las pruebas unitarias cubren fechas y zonas horarias, grafo, compatibilidad temporal, precios, equipaje, alojamientos, validación, migración e importación; las de integración usan un DOM simulado. Las cinco E2E (Playwright) recorren configuración y comparación, el editor gráfico, persistencia con exportación e importación y el alta de una oferta de ida y vuelta. No hay pruebas en otros navegadores ni regresión visual automatizada. Ver `CONTRIBUTING.md`.

## Privacidad y limitaciones conocidas

No se envían datos a ningún servidor. Los datos viven en el navegador, pueden perderse al limpiar el almacenamiento y no se sincronizan entre dispositivos (ni entre pestañas abiertas a la vez). No comprueba visados, tiempos de seguridad, cambios de aeropuerto ni condiciones de las compañías. Los enlaces guardados pueden contener datos de sesión; evita almacenar datos personales innecesarios. La licencia del proyecto está pendiente de elección por su propietario.

### Referencias funcionales

- Renfe: [condiciones generales y datos de los títulos de transporte](https://www.renfe.com/es/es/ayuda/informacion-legal-viajeros/condiciones-generales/condiciones-generales-renfe-viajeros.html).
- Korean Air: [franquicia de equipaje facturado](https://www.koreanair.com/contents/plan-your-travel/baggage/checked-baggage/free-baggage?hl=en).

Los campos son genéricos e independientes del operador. No se han importado tarifas ni condiciones reales.
