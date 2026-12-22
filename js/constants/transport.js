/** Medios de transporte. */
export const MODES = {
  flight: "Avión",
  train: "Tren",
  metro: "Metro",
  tram: "Tranvía",
  bus: "Autobús",
  trolleybus: "Trolebús",
  ferry: "Ferry / barco",
  car: "Coche / taxi",
  taxi: "Taxi / VTC",
  cablecar: "Teleférico",
  funicular: "Funicular",
  walk: "A pie",
  other: "Otro",
};

/** Tipos de ubicación del catálogo. */
export const LOCATION_TYPES = {
  home: "Domicilio",
  airport: "Aeropuerto",
  train: "Estación de tren",
  metro: "Estación de metro",
  bus: "Parada de autobús",
  port: "Puerto",
  lodging: "Hotel o alojamiento",
  other: "Otra ubicación",
};

/** Modalidades de horario de una opción. */
export const SCHEDULE_TYPES = {
  fixed: "Horario fijo",
  regular: "Servicio regular",
  demand: "Bajo demanda",
};

/** Días de la semana, indexados como Date#getUTCDay. */
export const WEEKDAYS = { 1: "L", 2: "M", 3: "X", 4: "J", 5: "V", 6: "S", 0: "D" };
