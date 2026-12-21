# Planificador de viajes

Aplicación web estática (versión 1.0.0) para planificar viajes multidestino y comparar combinaciones de transporte y alojamiento. HTML, CSS y JavaScript nativos: sin backend, compilación, dependencias de ejecución ni servicios externos.

## Alcance y funcionalidades

- Ruta obligatoria ordenada, de solo ida o ida y vuelta, con noches mínimas, fechas límite y margen de conexión.
- Conexiones dirigidas entre ciudades con varias opciones (trayectos, escalas, hoteles, equipaje y enlaces).
- Comparador de itinerarios completos por coste, duración, equipaje o noches, con el motivo de los descartes.
- Guardado local, exportación e importación JSON y temas claro (predeterminado) y oscuro.

No busca ofertas, no consulta precios ni horarios reales y no convierte divisas.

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

Al entrar por primera vez se carga un **ejemplo ficticio** con dos viajeros y la ruta Valencia → Seúl → Tokio → Valencia. El ejemplo distingue una reserva Valencia → Seúl con escala en Estambul de una combinación de tren, bus y avión vía Madrid; no son ofertas ni horarios reales. Pulsa «Reiniciar · borrar datos locales» para empezar de cero y volver al tema claro.

1. **Configura el viaje** antes de crear conexiones: nombre, viajeros, moneda, origen (ciudad y país), destinos obligatorios ordenados (ciudad y país), tipo de viaje (solo ida o ida y vuelta), fechas límite opcionales, noches mínimas en cada destino, margen mínimo de conexión y equipaje por persona más extras necesarios para el grupo. Los tipos con necesidad individual o de grupo superior a cero se muestran en las opciones.
2. **Ruta obligatoria**: Valencia → Seúl → Tokio con ida y vuelta genera automáticamente Tokio → Valencia como último tramo. Con solo ida finaliza en Tokio. No añadas el origen de nuevo manualmente al definir la vuelta.
3. **Registra conexiones dirigidas**: pulsa «Añadir conexión». Registra cada reserva por su origen y su destino final: un vuelo Valencia → Seúl vía Zúrich es una única conexión Valencia → Seúl, no dos. Un vuelo Madrid → Seúl vía Pekín deja pendiente Valencia → Madrid, que sí necesita su propia conexión. Cada pareja de ciudades y países agrupa opciones alternativas; el sentido inverso necesita su propia conexión.
4. **Añade opciones a cada conexión**: pulsa «Nueva opción». Una opción representa una oferta indivisible. El formulario permite registrar un billete completo con su salida inicial, llegada final, precio, equipaje y escalas estructuradas (ciudad, país, estación, espera y hotel opcional). Si necesitas el detalle de cada vuelo, puedes desglosar sus trayectos internos, reordenarlos o retirarlos. La zona horaria se obtiene al indicar ciudad y país. Los cambios se aplican juntos al guardar.
5. **Comprueba la cobertura**: los tramos obligatorios se marcan como cubiertos si hay un camino dirigido de opciones registradas, aunque se necesiten varias reservas independientes. Las escalas internas de una misma reserva no constituyen conexiones reutilizables ni cubren destinos obligatorios. Si solo existe Madrid → Seúl, se muestra Valencia → Seúl sin cubrir y se sugiere Valencia → Madrid como posible enlace. La cobertura topológica no garantiza compatibilidad temporal.
6. **Añade hoteles y otros gastos**: hotel en destino o durante una escala, fechas de entrada y salida, habitaciones, precio total o por habitación y noche y enlace de la oferta.
7. **Compara viajes**: se enumeran caminos simples de opciones paralelas por cada tramo obligatorio y se combinan respetando el orden de los destinos. Se descartan fechas pasadas, colisiones, estancias mínimas incumplidas, enlaces incompatibles y reservas repetidas, y se indica cuántas combinaciones caen por cada motivo. Puedes ordenar por coste, tiempo, equipaje o noches; selecciona una combinación para desglosar su ruta física.
8. **Guarda o comparte**: ver «Persistencia e importación».

### Modal de edición de opciones

El editor tiene tres pestañas con un único guardado:

- **Transporte y horarios**: transporte, operador, servicio, tarifa, origen y destino, calendario propio en español y selectores separados de hora y minuto. Las horas son locales del extremo elegido. Escalas con ubicación, espera y alojamiento opcional. Duración total, en transporte y en espera calculadas.
- **Equipaje**: cantidades por persona y por grupo, máximos opcionales, peso, dimensiones y precio de cada bulto extra. Los importes se calculan automáticamente. Los campos se organizan por tipo de equipaje y muestran su cobertura.
- **Precio y condiciones**: tarifa, cargos calculados de equipaje y alojamiento, otros gastos, total del grupo, media por persona, URL de la oferta y notas. En caso de desglosar trayectos, un único selector permite cambiar de trayecto en las tres pestañas. Guarda todos los cambios a la vez; cancelar no modifica el viaje.

### Modelo de grafo

- **Vértice**: ciudad + código de país; los nombres se normalizan sin acentos ni mayúsculas. Usa el mismo nombre de ciudad de manera consistente.
- **Arista dirigida**: un grupo de conexión origen → destino con una o varias ofertas paralelas. Cada oferta es una arista indivisible. Su lista `stops` contiene las escalas de la reserva. Ninguna escala crea vértices ni aristas. Los trayectos internos detallados tampoco se utilizan por separado.
- **Pesos y restricciones**: precio, tiempo real en transporte y conexión, equipaje, alojamiento, fecha de salida y llegada, márgenes y estancias. La lista ordenada de destinos previstos se define en la configuración del viaje y no se modifica al registrar ofertas. Una escala no es una visita; solo cuentan los extremos que cumplen cada tramo obligatorio. Los vértices adicionales son enlaces entre reservas independientes. Los trayectos urbanos se registran dentro de una opción, no como bucles de una ciudad sobre sí misma.
- No se utilizan los vuelos o trenes de una opción conjunta por separado de su reserva. Dentro de cada tramo obligatorio se descartan caminos que repitan una ciudad; tampoco se reutiliza una misma oferta concreta durante un itinerario.
- El coste total es la suma de las ofertas elegidas, incluidos suplementos y hoteles. La duración incluye esperas entre conexiones intermedias; excluye las estancias deliberadas en los destinos obligatorios.
- Una opción incompleta (por ejemplo sin fechas) puede aparecer como provisional; activa el filtro de horarios comprobables para excluirla. La cobertura de una ruta con conexiones registradas puede ser completa aun cuando no exista ninguna combinación compatible en el tiempo.
- La búsqueda es exhaustiva hasta 20.000 combinaciones, 200.000 expansiones de búsqueda o 500.000 aristas evaluadas. Si se supera un límite, exige reducir las opciones; nunca presenta una muestra parcial como óptimo.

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
- El margen mínimo de conexión es configurable globalmente entre reservas independientes y por opción para sus trayectos internos. No certifica una conexión aérea ni comprueba visados, cambios de aeropuerto, tiempos de seguridad, equipaje en tránsito o condiciones de reserva; estos deben contrastarse antes de comprar.
- Se muestran precios pendientes y horarios sin comprobar en vez de asumir precio cero o compatibilidad. Un total completo se refiere a los conceptos registrados, no garantiza que estén incluidas todas las necesidades del viaje.
- Los datos de ejemplo permanecen marcados como ficticios. «Reiniciar · borrar datos locales» borra las claves del planificador (viaje anterior, tema y copias de recuperación), restaura el tema claro y guarda una configuración nueva vacía. No borra los JSON ya descargados ni datos de otras aplicaciones. Exporta una copia antes de reiniciar.

## Persistencia local

El viaje y el tema se guardan automáticamente en `localStorage` (claves `travel-planner-v1*`). Si el guardado falla (cuota agotada o almacenamiento bloqueado) se muestra un aviso. Antes de sobrescribir datos ilegibles o de un esquema anterior se conserva una copia `travel-planner-v1-recovery-<fecha>`. «Reiniciar · borrar datos locales» elimina, previa confirmación, solo las claves de la aplicación.

## Importación y exportación JSON

«Exportar» descarga el viaje completo. «Importar» valida el fichero entero y sustituye el viaje solo previa confirmación; un fichero no válido no modifica nada.

El **esquema JSON** actual es el 2 (independiente de la versión 1.0.0 de la aplicación). Las copias del esquema 1 se convierten al importar (`js/domain/legacy-import.js`):

- `via` pasa a escalas; `dimensions` a alto, ancho y largo, o a `dimensionsNote` si no se puede interpretar.
- El suplemento global de equipaje se conserva como `historicSurcharge`, sin repartirlo ni sumarlo a precios por bulto; en el editor se puede sustituir por precios por bulto.
- Las noches mínimas quedan solo en los destinos de `route.stops`; si no había ruta, se deduce cuando las conexiones forman una cadena.
- Se completan países de algunas ciudades conocidas; el resto queda pendiente de selección manual.

## Arquitectura y estructura

```
css/                 Hojas por zona; el orden de los <link> en index.html fija la cascada
js/
├── main.js          Punto de entrada
├── constants/       Valores fijos por ámbito
├── domain/          Modelo, validaciones y algoritmos; no conoce el DOM
│   └── index.js     Fachada pública del dominio
└── ui/              Interfaz
    ├── app.js       Arranque
    ├── state/       Estado compartido, cambios sobre el viaje y persistencia
    ├── components/  HTML reutilizable, diálogo, calendario, avisos y tema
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

Las pruebas unitarias cubren fechas y zonas horarias, grafo, compatibilidad temporal, precios, equipaje, alojamientos, validación, migración e importación; las de integración usan un DOM simulado. Las tres E2E recorren configuración y comparación, edición con escalas y equipaje, y persistencia con exportación e importación. No hay pruebas en otros navegadores ni regresión visual automatizada. Ver `CONTRIBUTING.md`.

## Privacidad y limitaciones conocidas

No se envían datos a ningún servidor. Los datos viven en el navegador, pueden perderse al limpiar el almacenamiento y no se sincronizan entre dispositivos (ni entre pestañas abiertas a la vez). No comprueba visados, tiempos de seguridad, cambios de aeropuerto ni condiciones de las compañías. Los enlaces guardados pueden contener datos de sesión; evita almacenar datos personales innecesarios. La licencia del proyecto está pendiente de elección por su propietario.

### Referencias funcionales

- Renfe: [condiciones generales y datos de los títulos de transporte](https://www.renfe.com/es/es/ayuda/informacion-legal-viajeros/condiciones-generales/condiciones-generales-renfe-viajeros.html).
- Korean Air: [franquicia de equipaje facturado](https://www.koreanair.com/contents/plan-your-travel/baggage/checked-baggage/free-baggage?hl=en).

Los campos son genéricos e independientes del operador. No se han importado tarifas ni condiciones reales.
