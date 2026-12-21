/* API pública del dominio: la interfaz y las pruebas solo importan desde aquí. */
export { GEO } from "./countries.js";
export { MODES } from "../constants/transport.js";
export { BAGS } from "../constants/baggage.js";
export { CURRENCIES } from "../constants/money.js";
export { MAX_URL_LENGTH } from "../constants/limits.js";
export { routeReady, requiredStops, nodeKey, coversStage, knownCountry } from "./places.js";
export { coverage, combine, rank, DISCARD_REASONS } from "./graph.js";
export { decimals, price, sumMoney } from "./money.js";
export {
  zoneCandidates,
  zoneOffset,
  zoneFor,
  partsAt as localAt,
  effectiveZone,
  effectiveOffset,
  today,
  offsetMinutes,
  utcMillis,
  addDays,
  nights,
  segmentDuration,
  formatDay,
} from "./time.js";
export { layovers, allHotels, waitMinutes, transportMinutes } from "./stops.js";
export {
  newLayover,
  selectedBags,
  newBag,
  newTrip,
  SCHEMA_VERSION,
  newStage,
  newOption,
  newHotel,
  newSegment,
} from "./factories.js";
export {
  requiredBagTotal,
  bagCounts,
  bagExtraCost,
  bagCoverage,
  bagValid,
  bagTotal,
  bagStatus,
} from "./baggage.js";
export {
  scaleHotelError,
  segmentDateError,
  hotelDateError,
  dateBounds,
  rangeDateError,
  optionRangeError,
} from "./dates.js";
export { uid, number, integer, isHttpUrl } from "./utils.js";
export { hotelCost, segmentCost, calculateOption } from "./costs.js";
export { validateTrip } from "./validation.js";
export { importTrip } from "./legacy-import.js";
export { demoTrip, graphDemoTrip } from "./demo.js";
