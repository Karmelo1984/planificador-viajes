/* Estado mutable de la interfaz: único punto compartido entre vistas y formularios. */
const initialState = () => ({
  trip: null,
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
  page: 0,
  comparison: { results: [], potential: 0, rejected: 0 },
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
