/** Mensajes de validación de formularios. Los parámetros se indican como {nombre}. */
export const VALIDATION = {
  // Reglas nativas de los campos
  valueMissing: "Falta este dato. Complétalo para poder guardar.",
  typeMismatch: "El formato no es válido. Revisa el valor e inténtalo de nuevo.",
  tooShort: "Es demasiado corto: escribe al menos {min} caracteres.",
  tooLong: "Es demasiado largo: el máximo son {max} caracteres.",
  rangeUnderflow: "El valor mínimo es {min}. Introduce un valor igual o mayor.",
  rangeOverflow: "El valor máximo es {max}. Introduce un valor igual o menor.",
  stepMismatch: "El valor no es admisible. Usa un número entero o con los decimales de la moneda.",
  badInput: "Introduce un número válido.",
  // Reglas del dominio
  amount: "{campo}: introduce un importe no negativo con los decimales de la moneda.",
  link: "{campo}: introduce un enlace que empiece por http:// o https://.",
  integer: "{campo}: introduce un número entero no negativo.",
  zone: "Selecciona la zona horaria de la ubicación.",
  country: "Selecciona un país de la lista.",
  duplicateLocation:
    "Ya existe «{nombre}» en {ciudad}. Selecciónala en la lista en lugar de crearla de nuevo.",
  sameLocation: "El origen y el destino deben ser ubicaciones distintas. Elige otra ubicación.",
  endpoints: "Selecciona el origen y el destino de la conexión.",
  duplicateConnection: "Ya existe esa conexión. Añade allí la alternativa en lugar de repetirla.",
  maxLocations: "Se ha alcanzado el máximo de {max} ubicaciones.",
  maxConnections: "Se ha alcanzado el máximo de {max} conexiones.",
  maxOptions: "Se ha alcanzado el máximo de {max} opciones por conexión.",
  optionName: "Dale un nombre a la opción para poder reconocerla.",
  scheduleDuration: "Indica la duración estimada en minutos.",
  scheduleWait: "Indica la espera estimada en minutos.",
  scheduleFrequency: "Indica la frecuencia estimada en minutos.",
  scheduleDays: "Elige al menos un día de funcionamiento.",
  standalonePrice: "Esta opción se contrata por separado: indica su precio individual.",
  jointPrice: "Indica el precio conjunto de la oferta.",
  returnMissing: "Elige la opción de regreso o crea una nueva.",
  returnSame: "La opción de regreso debe ser distinta de la de ida.",
  returnEndpoints: "La opción de regreso debe ir entre dos ubicaciones distintas.",
  routeDuplicate:
    "No repitas destinos consecutivos. En ida y vuelta no añadas el origen como último destino: la vuelta se crea sola.",
  pastDates: "Las fechas del viaje no pueden estar en el pasado.",
  dateOrder: "La fecha límite de llegada no puede ser anterior a la de salida.",
  stopCity: "Selecciona ciudad y país para el origen y todos los destinos.",
  title: "Dale un nombre al viaje.",
  hotelCity: "Introduce el nombre y la ciudad del hotel.",
  maxHotels: "Se ha alcanzado el máximo de {max} hoteles por opción.",
  replacement: "Elige la ubicación que sustituirá a la eliminada.",
  replacementRoute: "La sustitución repetiría destinos consecutivos en la ruta.",
};

/** Resumen general cuando el formulario no se puede confirmar. */
export const FORM = {
  invalid: "Revisa los campos marcados en rojo antes de guardar.",
  invalidCount: "Hay {n} campos por corregir. Revisa los marcados en rojo.",
};

/** Sustituye {clave} por su valor; las claves ausentes se dejan como están. */
export const fill = (text, params = {}) =>
  text.replace(/\{(\w+)\}/g, (all, key) => (key in params ? String(params[key]) : all));

export const message = (key, params) => fill(VALIDATION[key] ?? key, params);
