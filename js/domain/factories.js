/** Creación de las entidades del modelo con sus valores por defecto. */
import { BAGS } from "../constants/baggage.js";
import { uid } from "./utils.js";

/** Versión del esquema JSON, independiente de la versión de la aplicación. */
export const SCHEMA_VERSION = 5;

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

const zeroBags = () => Object.fromEntries(Object.keys(BAGS).map((k) => [k, 0]));

/** Criterios del comparador: neutros por defecto; no forman parte de la definición del viaje. */
export const newFilters = () => ({
  /** "all" (viaje completo) o índice del tramo obligatorio. */
  scope: "all",
  requirements: zeroBags(),
  groupRequirements: zeroBags(),
  maxBudget: null,
  maxDuration: null,
  maxTransfers: null,
  minConnection: 0,
  /** Estancia mínima por destino, por clave de parada (ver stayKey). */
  stays: {},
  /** Medios admitidos; vacío = todos. */
  modes: [],
  /** "any" o "confirmed" (solo horarios confirmados). */
  schedule: "any",
  /** "any", "noconflict" (sin incompatibles) o "compatible" (solo compatibles confirmados). */
  baggage: "any",
  sort: "price",
});

export const selectedBags = (trip) =>
  Object.keys(BAGS).filter(
    (k) => trip.filters.requirements[k] > 0 || trip.filters.groupRequirements[k] > 0,
  );

export const newRoute = () => ({
  kind: "roundtrip",
  stops: [],
  earliestDate: "",
  latestDate: "",
});

export const newTrip = () => ({
  schemaVersion: SCHEMA_VERSION,
  route: newRoute(),
  title: "Mi próximo viaje",
  travelers: 1,
  currency: "EUR",
  notes: "",
  demo: false,
  locations: [],
  connections: [],
  /** Ofertas comerciales: restricciones de contratación sobre opciones concretas. */
  offers: [],
  /** Posiciones del grafo por id de ubicación (nodos) o de opción (tarjetas). No influyen en los cálculos. */
  layout: {},
  /** Posiciones de cada tramo obligatorio (por índice), independientes de las del viaje completo. */
  legLayouts: {},
  /** Distribución visual: "auto", "horizontal", "vertical" o "circular". */
  layoutMode: "circular",
  filters: newFilters(),
  /** Itinerario elegido en el comparador: {id (ids de opción unidos por "|"), scope} o null. */
  itinerary: null,
});

export const newLocation = (name = "", city = "", country = "", type = "other", zone = "") => ({
  id: uid(),
  name,
  city,
  country,
  zone,
  type,
  notes: "",
  provisional: false,
});

export const newConnection = (fromId = "", toId = "") => ({
  id: uid(),
  fromId,
  toId,
  options: [],
});

export const newSchedule = () => ({
  type: "fixed",
  days: [],
  from: "",
  to: "",
  frequency: null,
  duration: null,
  wait: null,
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
  schedule: newSchedule(),
  boardingMargin: 0,
  /** ¿Se puede contratar sola, sin la oferta que la vincule? */
  standalone: true,
});

/** Oferta que vincula opciones concretas con un precio conjunto. */
export const newOffer = (optionIds = []) => ({
  id: uid(),
  optionIds,
  price: null,
  priceBasis: "person",
  url: "",
  notes: "",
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
