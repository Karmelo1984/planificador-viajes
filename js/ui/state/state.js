import { DEFAULT_CLOCK } from "../../constants/itinerary.js";
/* Estado mutable de la interfaz: único punto compartido entre vistas y formularios. */
import { layoutFor } from "../../domain/layout.js";

const initialState = () => ({
  trip: null,
  /** Espacio de trabajo: "plan", "compare" o "itinerary". */
  view: "plan",
  /** "graph" o "list": dos vistas del mismo modelo. */
  graphMode: "graph",
  /** null | {type:"node", id} | {type:"connection", id, optionId?} */
  selection: null,
  /** Modo de creación de conexión: {fromId: string|null} o null. */
  /** Índice del tramo obligatorio enfocado, o null para el viaje completo. */
  focusLeg: null,
  viewport: { x: 0, y: 0, k: 1 },
  fitPending: true,
  /** La distribución del grafo está guardada en este navegador. */
  positionsSaved: false,
  selectedCombination: null,

  comparison: { results: [], potential: 0, rejected: 0 },
  /** Cobertura del viaje completo, independiente del ámbito del comparador. */
  coverage: null,
  /** Resolución del itinerario elegido: {combination, partial, valid} o null. */
  itinerary: null,
  clockMode: DEFAULT_CLOCK,
  modalSave: null,
  /** Reglas de dominio del diálogo abierto y si ya se intentó guardar. */
  dialogCheck: null,
  dialogAttempted: false,
  toastTimer: null,
  optionDraft: null,
  /** Opción en edición con su oferta de ida y vuelta (ver forms/option/session.js). */
  optionSession: null,
  tripDraft: null,
  storageAvailable: true,
  unreadableBackup: null,
  previousVersionBackup: null,
  activeCalendar: null,
  calendarMonth: "",
});

export const state = initialState();

export const resetState = () => Object.assign(state, initialState());

/** Posiciones del ámbito que se está viendo (viaje completo o tramo enfocado). */
export const activeLayout = () => layoutFor(state.trip, state.focusLeg);
