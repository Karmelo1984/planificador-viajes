/** Creación de las entidades del modelo con sus valores por defecto. */
import { BAGS } from "../constants/baggage.js";
import { uid } from "./utils.js";

/** Versión del esquema JSON, independiente de la versión de la aplicación. */
export const SCHEMA_VERSION = 2;

export const newBag = () => ({
  included: null,
  added: 0,
  addedGroup: 0,
  max: null,
  weightKg: null,
  dimensionsNote: "",
  heightCm: null,
  widthCm: null,
  lengthCm: null,
  extraPrice: null,
  piecePrices: null,
});

const emptyBag = () => Object.fromEntries(Object.keys(BAGS).map((k) => [k, newBag()]));

export const selectedBags = (trip) =>
  Object.keys(BAGS).filter(
    (k) => trip.requirements[k] > 0 || (trip.groupRequirements?.[k] || 0) > 0,
  );

export const newRoute = () => ({
  kind: "roundtrip",
  stops: [],
  earliestDate: "",
  latestDate: "",
  minConnection: 0,
});

export const newTrip = () => ({
  schemaVersion: SCHEMA_VERSION,
  route: newRoute(),
  title: "Mi próximo viaje",
  travelers: 1,
  currency: "EUR",
  requirements: { personal: 1, cabin: 0, checked: 1, special: 0 },
  groupRequirements: { personal: 0, cabin: 0, checked: 0, special: 0 },
  notes: "",
  demo: false,
  stages: [],
  selectedId: null,
  sort: "price",
});

export const newStage = (
  origin = "",
  destination = "",
  originCountry = "",
  destinationCountry = "",
) => ({
  id: uid(),
  origin,
  destination,
  originCountry,
  destinationCountry,
  options: [],
});

export const newOption = (name = "Nueva opción") => ({
  id: uid(),
  name,
  notes: "",
  url: "",
  segments: [],
  hotels: [],
  extraPrice: 0,
  minConnection: 0,
});

export const newHotel = () => ({
  id: uid(),
  name: "",
  city: "",
  checkin: "",
  checkout: "",
  rooms: 1,
  basis: "total",
  price: null,
  location: "destination",
  notes: "",
  url: "",
});

export const newLayover = () => ({
  id: uid(),
  city: "",
  country: "",
  station: "",
  minutes: null,
  hotel: null,
});

export const newSegment = () => ({
  id: uid(),
  mode: "flight",
  company: "",
  reference: "",
  fare: "",
  stops: [],
  origin: "",
  originCountry: "",
  departZone: "",
  originStation: "",
  destination: "",
  destinationCountry: "",
  arriveZone: "",
  destinationStation: "",
  depart: "",
  arrive: "",
  departOffset: "",
  arriveOffset: "",
  duration: null,
  basePrice: null,
  priceBasis: "person",
  bags: emptyBag(),
  historicSurcharge: null,
  notes: "",
  url: "",
});
