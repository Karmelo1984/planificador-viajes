/**
 * Textos de ayuda de toda la aplicación. Cada uno explica qué es el elemento, para qué sirve,
 * qué ocurre al usarlo y qué cálculos o validaciones afecta. Admiten parámetros {nombre}.
 * Los componentes solo referencian claves; nunca escriben aquí ni allí textos propios.
 */
export const TIPS = {
  /** Botones con data-action. */
  actions: {
    "link-add": "Añade otro enlace con nombre a esta opción y a su itinerario.",
    "link-remove": "Quita este enlace al guardar. Cancelar conserva los datos anteriores.",
    "export-pdf":
      "Descarga el itinerario con las horas mostradas, notas y enlaces. Revisa los datos privados antes de compartirlo.",
    "select-connection":
      "Abre la conexión en el panel contextual para ver y gestionar sus opciones.",
    "select-option": "Selecciona esta opción y resalta su arista en el grafo.",
    "select-node": "Selecciona la ubicación y muestra sus datos y conexiones.",
    "edit-connection":
      "Cambia el origen y el destino de la conexión. Las opciones se conservan y sus extremos se actualizan.",
    "delete-connection":
      "Elimina la conexión con todas sus opciones. Las ofertas que incluyan esas opciones también se eliminan.",
    "edit-location":
      "Modifica nombre, tipo, ciudad, país, zona horaria y notas. Los trayectos que parten o llegan aquí se actualizan.",
    "delete-location":
      "Elimina la ubicación y sus conexiones. Si es un destino obligatorio, pide otra que la sustituya.",
    "focus-leg":
      "Muestra en el grafo solo los elementos del tramo obligatorio elegido; volver a pulsar muestra el viaje completo.",
    "add-option":
      "Añade una alternativa de transporte (horarios, equipaje, precio) a esta conexión. Entra en la comparación de viajes.",
    "edit-option":
      "Modifica la opción. Los totales, el grafo y la comparación se recalculan al guardar.",
    "duplicate-option":
      "Crea una copia de la opción como punto de partida. No se copian las ofertas comerciales.",
    "delete-option":
      "Elimina la opción. Si forma parte de una oferta comercial, la oferta se elimina tras confirmarlo.",
    "draft-add":
      "Añade otro trayecto a la opción, por ejemplo para registrar una conexión intermedia.",
    "draft-move": "Cambia el orden de este trayecto dentro de la opción.",
    "draft-remove": "Quita este trayecto de la opción. Debe quedar al menos uno.",
    "draft-tab": "Cambia de apartado del formulario sin perder lo escrito.",
    "draft-modality":
      "Cambia entre contratar solo este trayecto o hacerlo junto con otro en una oferta de ida y vuelta.",
    "draft-pair": "Alterna entre la opción de ida y la opción de regreso de la oferta.",
    "stop-none": "Indica que el trayecto no tiene escalas y elimina las registradas.",
    "stop-enable": "Indica que el trayecto tiene escalas y permite registrarlas.",
    "stop-add": "Añade una escala: su ciudad, espera y, si procede, alojamiento.",
    "stop-remove": "Elimina la escala y su alojamiento.",
    "stop-hotel": "Añade o quita el hotel de esta escala. Su coste se suma al de la opción.",
    "bag-max": "Activa o desactiva un máximo de piezas por persona para este tipo de equipaje.",
    "bag-piece-prices":
      "Permite fijar un precio distinto para cada pieza extra en lugar de uno común.",
    "bag-split-surcharge":
      "Sustituye el suplemento global anterior por precios por bulto. El importe antiguo deja de sumarse.",
    "calendar-open": "Abre el calendario para elegir la fecha dentro del intervalo del viaje.",
    "calendar-month": "Cambia de mes en el calendario.",
    "calendar-day": "Elige este día. Se interpreta en la hora local del lugar del campo.",
    "calendar-clear": "Deja la fecha sin informar.",
    "calendar-close": "Cierra el calendario sin cambiar la fecha.",
    "route-add":
      "Añade un destino obligatorio. Los viajes comparados deben pasar por él en este orden.",
    "route-move": "Cambia el orden de visita del destino. El optimizador respeta ese orden.",
    "route-remove":
      "Elimina este destino obligatorio de la ruta. Sus ubicaciones, conexiones y opciones se conservan.",
    "close-panel": "Cierra el panel contextual. No modifica datos ni posiciones.",
    "go-compare": "Abre el comparador para elegir o cambiar la alternativa.",
    "choose-itinerary":
      "Guarda esta alternativa como itinerario del viaje y abre su consulta cronológica.",
    "add-hotel":
      "Añade un hotel a la opción. Su coste se suma al total y condiciona fechas y estancias.",
    "edit-hotel": "Modifica el hotel. Las estancias se validan con las fechas de los trayectos.",
    "delete-hotel": "Elimina el hotel y su coste de la opción.",
    "show-combo":
      "Muestra el detalle completo de este itinerario: trayectos, esperas, costes y contratación.",

    "select-offer":
      "Selecciona la oferta comercial y resalta en el grafo las opciones que vincula.",
    "edit-offer": "Modifica el precio conjunto, las condiciones o las opciones vinculadas.",
    "delete-offer":
      "Elimina la oferta. Las opciones se conservan; las que no se pueden contratar por separado quedarán sin vía de contratación.",
  },

  /** Controles con id fijo en la página. */
  ids: {
    "file-menu": "Nuevo viaje, importar, exportar, ejemplo y borrado de datos locales.",
    "new-trip":
      "Crea un viaje vacío y abre su configuración. Exporta antes el actual si quieres conservarlo.",
    "tab-itinerary": "Consulta cronológica de la alternativa elegida en el comparador.",
    undo: "Deshace el último cambio de datos o de posiciones.",
    redo: "Rehace el último cambio deshecho.",
    fullscreen: "Amplía el grafo a toda la pantalla. No modifica datos.",
    "route-line": "Recorrido previsto del viaje, incluido el regreso calculado.",
    "trip-summary": "Nombre, viajeros y fechas del viaje configurado.",
    theme:
      "Alterna entre tema claro y oscuro. Solo cambia el aspecto y se recuerda en este navegador.",
    import:
      "Sustituye el viaje actual por un archivo JSON exportado. Se valida por completo antes de cambiar nada.",
    export:
      "Descarga el viaje completo (incluidas ofertas y posiciones del grafo) como archivo JSON.",
    "edit-trip":
      "Configura el nombre, los viajeros, la moneda, las fechas y el recorrido. Los criterios de comparación están en el comparador.",
    "view-mode": "Alterna entre el grafo y una lista de las mismas ubicaciones y conexiones.",
    arrange:
      "Recalcula las posiciones del ámbito que ves con el modo de «Distribución» elegido. Pide confirmación si hay posiciones ajustadas a mano en ese ámbito; se puede deshacer.",
    "layout-mode":
      "Cómo se reparte el grafo en el lienzo; al cambiarlo se reorganiza el ámbito visible. Solo es visual: no cambia conexiones ni cálculos.\nAutomática: prueba las demás y elige la que ocupa mejor el lienzo con menos cruces y solapes.\nHorizontal: el recorrido de izquierda a derecha.\nVertical: el recorrido de arriba abajo.\nCircular: destinos obligatorios en el perímetro, en orden de visita, y alternativas en el interior; ideal para ida y vuelta.",
    fit: "Encuadra todo el grafo en pantalla. Solo cambia la vista: no mueve ningún elemento.",
    "zoom-in": "Acerca la vista del grafo. No altera las posiciones guardadas.",
    "zoom-out": "Aleja la vista del grafo. No altera las posiciones guardadas.",
    "zoom-level": "Nivel de zoom actual de la vista del grafo.",
    "add-location":
      "Crea una ubicación física (aeropuerto, estación, casa…) que se mostrará como nodo del grafo.",
    "add-connection":
      "Crea una conexión dirigida entre dos ubicaciones, que pueden crearse desde el propio formulario, con su primera opción de transporte.",
    "positions-status":
      "Las posiciones del grafo están guardadas en este navegador y se incluyen al exportar.",
    "tab-plan": "Muestra el grafo del viaje, donde se editan ubicaciones, conexiones y opciones.",
    "tab-compare":
      "Muestra los itinerarios completos que cumplen la ruta obligatoria, ordenados según el criterio elegido.",
    "combination-count": "Itinerarios completos válidos encontrados con los datos actuales.",
    demo: "Sustituye el viaje actual por un ejemplo ficticio. Exporta antes si quieres conservarlo.",
    reset:
      "Borra todos los datos locales de este planificador, incluidas preferencias y copias de recuperación.",
    "close-dialog": "Cierra el formulario y descarta lo que no se haya guardado.",
    "cancel-dialog":
      "Cancela y descarta los cambios del formulario, incluidas ubicaciones u opciones nuevas.",
    "dialog-submit":
      "Valida el formulario y guarda todo a la vez. Si hay errores, no se guarda y se enfoca el primero.",
    "decision-accept": "Aplica la acción descrita en el diálogo.",
    "decision-cancel": "Cierra la confirmación y mantiene los datos actuales.",
    "tab-guide": "Consulta ejemplos para configurar, planificar y comparar tu viaje.",
    "storage-warning":
      "El navegador no permite guardar: exporta el viaje para no perder los datos.",
    "save-status": "Indica si los datos se guardan en este navegador.",
    "form-error": "Resumen de los problemas que impiden guardar el formulario.",
  },

  /** Campos de formulario (nombre sin prefijos de trayecto, escala o lado). */
  fields: {
    name: "Nombre con el que se identifica el elemento en el grafo y en las listas.",
    type: "Clase de ubicación (aeropuerto, estación, casa…). Solo orienta; no cambia los cálculos.",
    city: "Ciudad de la ubicación. Se usa para localizar destinos obligatorios y detectar conexiones incompatibles.",
    country:
      "País por código estable. Determina las zonas horarias disponibles y la ordenación de destinos.",
    zone: "Zona horaria de la ubicación. Se usa para interpretar horas locales y calcular duraciones reales.",
    notes: "Notas libres. No influyen en ningún cálculo.",
    from: "Ubicación de origen de la conexión. Puedes elegir una existente o crear una nueva aquí mismo.",
    to: "Ubicación de destino de la conexión. Debe ser distinta del origen.",
    title: "Nombre del viaje, que se muestra en la cabecera y en las exportaciones.",
    travelers:
      "Número de viajeros. Multiplica los precios por persona y los equipajes por persona en todos los totales.",
    currency: "Moneda de los importes. Cambiarla no convierte las cantidades ya introducidas.",
    kind: "Solo ida termina en el último destino; ida y vuelta añade automáticamente el regreso al origen.",
    earliestDate:
      "Primera fecha local permitida. Todas las fechas de transporte y alojamiento deben quedar dentro del intervalo.",
    latestDate:
      "Última fecha local permitida. Las opciones fuera del intervalo se excluyen de la comparación.",
    minConnection:
      "Margen mínimo entre transportes independientes. Descarta conexiones que no llegan a tiempo.",
    requirement:
      "Piezas de este equipaje que necesita cada persona. Se contrasta con lo que incluye cada trayecto.",
    groupRequirement:
      "Piezas adicionales de este equipaje para todo el grupo, repartidas entre los viajeros.",
    locationId: "Fija el destino a una ubicación concreta; si no, vale cualquiera de la ciudad.",
    minNights:
      "Noches mínimas en este destino antes de continuar. Descarta itinerarios con una estancia más corta.",
    mode: "Medio de transporte del trayecto. Solo identifica el tipo de servicio.",
    company: "Compañía que opera el trayecto. Se muestra en las tarjetas del grafo.",
    reference: "Número de vuelo, tren o localizador. Es solo informativo.",
    fare: "Tarifa o clase contratada. Es solo informativa.",
    station:
      "Estación, terminal o punto concreto. Permite detectar transbordos que exigen desplazarse.",
    origin:
      "Ciudad de salida del trayecto; la del primer trayecto viene de la ubicación de origen.",
    destination:
      "Ciudad de llegada del trayecto; la del último trayecto viene de la ubicación de destino.",
    originCountry: "País de salida. Determina la zona horaria de la hora de salida.",
    destinationCountry: "País de llegada. Determina la zona horaria de la hora de llegada.",
    departZone:
      "Zona horaria de la salida. Se usa para convertir la hora local a un instante absoluto.",
    arriveZone:
      "Zona horaria de la llegada. Se usa para convertir la hora local a un instante absoluto.",
    depart:
      "Fecha y hora local de salida. Con la de llegada, fija la duración real y la cronología.",
    arrive: "Fecha y hora local de llegada. Debe ser posterior a la salida en instantes absolutos.",
    hour: "Hora local del campo de fecha.",
    minute: "Minutos de la hora local.",
    departOffset:
      "Desfase UTC de la salida; solo se elige en horas ambiguas por cambio de horario.",
    arriveOffset:
      "Desfase UTC de la llegada; solo se elige en horas ambiguas por cambio de horario.",
    duration: "Duración del trayecto en minutos. Si hay horas, se calcula con ellas.",
    basePrice:
      "Precio del billete. Si la unidad es por persona se multiplica por los viajeros. Es el precio individual de esta opción.",
    priceBasis:
      "Define si el importe es por persona o para todo el grupo. Cambia cómo se calcula el total.",
    url: "Enlace HTTP o HTTPS de la reserva. Se incluirá en el PDF.",
    linkName: "Texto que identifica el enlace en pantalla y en el PDF.",
    fareTerms: "Condición informativa de la tarifa. No modifica el coste calculado.",
    clockMode:
      "Convierte las horas de cada par de salida y llegada sin cambiar su duración ni los datos originales.",
    extraPrice: "Otros gastos de esta opción (traslados, tasas…). Se suman a su coste total.",
    boardingMargin: "Margen previo al embarque. Se exige antes de salir en este transporte.",
    minConnectionOption: "Tiempo mínimo entre trayectos de esta opción.",
    scheduleType:
      "Fijo tiene horas concretas; regular y bajo demanda se estiman con su duración y espera.",
    scheduleFrom: "Hora local a partir de la cual funciona el servicio.",
    scheduleTo: "Hora local hasta la que funciona el servicio.",
    frequency: "Intervalo estimado entre servicios; se usa como espera máxima.",
    scheduleDuration: "Duración estimada del servicio. Se usa para situarlo en el tiempo.",
    wait: "Espera estimada hasta que sale un servicio bajo demanda.",
    activeSegment: "Elige el trayecto que se muestra y edita.",
    day: "Día de la semana en el que funciona el servicio regular.",
    daysShown: "Días de la semana en los que funciona el servicio.",
    hours: "Horas de espera en la escala.",
    minutes: "Minutos de espera en la escala.",
    checkin:
      "Primer día de la estancia, en fecha local. Debe estar dentro del intervalo del viaje.",
    checkout: "Último día de la estancia, en fecha local. Fija las noches y el coste por noche.",
    rooms: "Número de habitaciones. Multiplica el precio cuando la tarifa es por noche.",
    basis: "Indica si el precio es de toda la reserva o de una habitación por noche.",
    location:
      "Si la estancia es en el destino o en un transbordo; condiciona qué fechas se comprueban.",
    price: "Importe del hotel en la moneda del viaje.",
    admission:
      "Si el trayecto admite esta categoría de equipaje. «Sin confirmar» no equivale a no permitido ni a gratis; solo «Permitido» pide cantidades y límites.",
    included: "Piezas incluidas por persona en la tarifa de este trayecto.",
    added: "Piezas extra por persona que se pueden añadir pagando.",
    addedGroup: "Piezas extra para todo el grupo, no por persona.",
    max: "Máximo de piezas permitidas por persona.",
    weightKg: "Peso máximo por pieza, en kilos.",
    dimensionsNote: "Descripción de las medidas permitidas, en texto libre.",
    heightCm: "Alto máximo permitido, en centímetros.",
    widthCm: "Ancho máximo permitido, en centímetros.",
    lengthCm: "Largo máximo permitido, en centímetros.",
    piece: "Precio de esta pieza extra concreta.",
    surchargeAmount: "Suplemento histórico global; sustituye a los precios por bulto.",
    modality:
      "Solo este trayecto se contrata aislado. Ida y vuelta vincula esta opción con otra mediante una oferta con precio conjunto.",
    standalone:
      "Marca si este trayecto se puede comprar sin la oferta. Si no, solo puede usarse dentro de ella. Exige precio individual.",
    returnOption:
      "Opción que se vincula con esta en la oferta: elige una existente o crea una nueva.",
    jointPrice:
      "Precio de la oferta para los dos trayectos. Sustituye a la suma de sus precios individuales, nunca se suma a ellos.",
    jointBasis: "Si el precio conjunto es por persona o para todo el grupo.",
    jointUrl: "Enlace de referencia de la oferta conjunta.",
    jointNotes:
      "Condiciones de la oferta (cambios, cancelación, validez…). No influyen en el cálculo.",
    savings:
      "Diferencia entre contratar los dos trayectos por separado y la oferta. Solo se muestra si ambos precios individuales existen.",
    replacement: "Ubicación que ocupará el lugar de la eliminada en la ruta obligatoria.",
  },

  /** Motivos por los que un campo aparece deshabilitado. */
  disabled: {
    zoneAuto: "La zona horaria se deduce de la ciudad y el país; cámbialos para modificarla.",
    locked: "Este extremo viene de la ubicación de la conexión; edita la ubicación para cambiarlo.",
    stopPlace: "Ciudad y país proceden de la ubicación concreta elegida.",
    offset: "Solo se elige el desfase cuando la hora local es ambigua por un cambio de horario.",
    unitPrice: "Con precios individuales o suplemento global no hay precio unitario común.",
    firstPage: "Ya estás en la primera página.",
    lastPage: "Ya estás en la última página.",
    outOfRange: "Día fuera del intervalo de fechas del viaje.",
    computed: "Valor calculado automáticamente; no se puede editar.",
  },

  /** Calendario, leyendas y estados. */
  ui: {
    scopeAll:
      "Muestra todas las ubicaciones, conexiones y alternativas. No modifica datos ni posiciones.",
    closePanel: "Cierra el panel; también con Escape o pulsando una zona vacía del lienzo.",
    routeReturn: "El regreso al origen es un dato calculado: no se registra como destino.",
    filterScope:
      "Compara el viaje completo o solo un tramo obligatorio, aunque el resto esté incompleto.",
    filterSort: "Ordena los resultados. No cambia cuáles son válidos.",
    resetFilters: "Devuelve los criterios a neutros sin modificar el viaje ni sus transportes.",
    filterRequirement: "Piezas de este equipaje que necesita cada persona. Con 0 no se exige.",
    filterGroup: "Piezas adicionales de este equipaje para todo el grupo.",
    filterBudget: "Descarta alternativas cuyo coste total supere este importe o no sea conocido.",
    filterDuration: "Descarta alternativas más largas o de duración desconocida.",
    filterTransfers: "Descarta alternativas con más transbordos (incluye escalas).",
    filterConnection: "Margen mínimo entre transportes independientes.",
    filterStay: "Noches mínimas en este destino antes de continuar.",
    filterModes: "Solo se admiten alternativas cuyos trayectos usen estos medios.",
    filterSchedule:
      "Confirmados exige horas fijas y comprobables; estimados admite horarios flexibles.",
    filterBaggage:
      "Requiere un equipaje compatible con lo indicado arriba, o al menos no incompatible.",
    calendar:
      "Calendario: los días atenuados están fuera del intervalo del viaje y no se pueden elegir.",
    legendFixed: "Línea continua: horario fijo, con hora de salida y llegada concretas.",
    legendFlexible:
      "Línea discontinua: horario flexible, regular o bajo demanda, con estimaciones.",
    legendNode: "Borde verde reforzado: origen o destino obligatorio de la ruta.",
    legendCost:
      "«Desde origen» es el menor coste acumulado confirmado; no incluye opciones que solo existen dentro de una oferta.",
    legendOffer: "Distintivo de oferta: la opción forma parte de un precio conjunto con otras.",
    pillTravelers: "Número de viajeros: multiplica los precios por persona.",
    pillCurrency: "Moneda de todos los importes del viaje.",
    pillKind: "Tipo de ruta obligatoria: solo ida o ida y vuelta.",
    pillDates: "Intervalo de fechas permitido para el transporte y el alojamiento.",
    pillOutOfDates:
      "Opciones fuera de las fechas del viaje: se conservan, pero no entran en la comparación.",
    pillBag: "Equipaje que necesita cada persona; se compara con lo que incluye cada trayecto.",
    pillDemo: "Los datos son ficticios y no representan servicios reales.",
    pillTravelersPanel: "Viajeros que se usan para calcular precios de grupo.",
    bagSufficient: "El equipaje incluido cubre lo necesario con los datos conocidos.",
    bagUnknown: "Falta información de equipaje para confirmar que sea suficiente.",
    bagInsufficient:
      "El equipaje incluido no cubre lo necesario: habría que pagarlo aparte o no cabe.",
    pillOfferOnly:
      "Esta opción no se puede contratar por separado: solo existe dentro de una oferta comercial.",
    pill: "Indicador informativo del estado del elemento.",
    metric:
      "Valor calculado con los datos actuales; cambia al editar opciones, precios o la configuración.",
    summary: "Resumen calculado de los itinerarios válidos.",
    row: "Itinerario completo; pulsa para ver su desglose.",
    offerLink: "Abre el enlace de referencia en una pestaña nueva.",
    coverage: "Estado de cobertura de cada tramo obligatorio con las conexiones del grafo.",
    coverageLeg: "Tramo obligatorio entre dos destinos consecutivos de la ruta.",
    computed: "Valor calculado de solo lectura.",
    positions: "Las posiciones se guardan con los identificadores de nodos y aristas.",
    genericLabel: "Etiqueta del campo; su ayuda está en el propio campo.",
    listRow: "Elemento del grafo: pulsa para seleccionarlo.",
    dateButton: "Abre el calendario para elegir la fecha local.",
  },

  /** Elementos del grafo con parámetros. */
  graph: {
    node: "Ubicación física «{nombre}» ({ciudad}). Llegadas: {llegadas}. Salidas: {salidas}. Desde origen: {coste}. Es un nodo del grafo: eliminarla elimina sus conexiones.",
    edge: "{nombres}: {opcion}\n{transporte}\n{horario}\nTotal del grupo: {total} · Duración: {duracion}\n{horas}\n{vinculo}\nArista dirigida: es una opción concreta de transporte y entra en la comparación de viajes.",
    edgeEmpty: "{nombres}: conexión sin opciones. Añade una opción para que pueda usarse.",
    offer: "Oferta «{opciones}»: precio conjunto {precio} ({unidad}). {ahorro} {condiciones}",
    offerAll:
      "{detalle}\nLa oferta no es una arista: solo fija cómo se pagan las opciones vinculadas.",
    savings: "Ahorro frente a contratar por separado: {importe}.",
    savingsNone:
      "Ahorro no calculable: falta un precio individual o algún trayecto no se vende por separado.",
    costPending:
      "Sin confirmar: depende de una oferta que aún no se puede completar con contratación individual.",
  },
};
