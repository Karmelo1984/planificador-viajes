/* API pública del dominio: la interfaz y las pruebas solo importan desde aquí. */
export { GEO } from "./countries.js";
export { MODES, LOCATION_TYPES, SCHEDULE_TYPES, WEEKDAYS } from "../constants/transport.js";
export { BAGS, BAG_ADMISSION } from "../constants/baggage.js";
export { CURRENCIES } from "../constants/money.js";
export { MAX_URL_LENGTH } from "../constants/limits.js";
export {
  routeReady,
  requiredStops,
  nodeKey,
  locationKey,
  locationById,
  matchesStop,
  knownCountry,
  stayKey,
} from "./places.js";
export { syncTrip, applyEndpoints } from "./sync.js";
export { isFlexible, waitEstimate } from "./schedule.js";
export { LAYOUT_MODES, autoLayout, layoutCandidates, layoutFor, placeMissing } from "./layout.js";
export { routeEdges, overlaps, CELL } from "./routing.js";
export { nodeInfo, edgeInfo, shortDay } from "./graph-info.js";
export { analysisTrip } from "./scope.js";
export {
  compare,
  applyFilters,
  sortResults,
  highlights,
  emptyReasons,
  resolveItinerary,
  transferCount,
  bagState,
} from "./analysis.js";
export {
  startIds,
  routeSequence,
  coverage,
  combine,
  rank,
  DISCARD_REASONS,
  LEG_STATUS,
} from "./graph.js";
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
  gapMinutes,
  spanMinutes,
  segmentDuration,
  formatDay,
} from "./time.js";
export { layovers, allHotels, waitMinutes, transportMinutes } from "./stops.js";
export {
  newLayover,
  selectedBags,
  newBag,
  newFilters,
  newTrip,
  SCHEMA_VERSION,
  newLocation,
  newConnection,
  newSchedule,
  newOption,
  newOffer,
  newHotel,
  newSegment,
} from "./factories.js";
export {
  requiredBagTotal,
  bagAdmission,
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
export {
  offerOptions,
  findOption,
  offersOf,
  offersTouching,
  dropOffers,
  offerPrice,
  offerSavings,
  priceItinerary,
} from "./offers.js";
export { hotelCost, segmentCost, calculateOption } from "./costs.js";
export { validateTrip } from "./validation.js";
export { importTrip } from "./legacy-import.js";
export { demoTrip } from "./demo.js";
