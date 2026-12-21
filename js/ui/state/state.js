/* Estado mutable de la interfaz: único punto compartido entre vistas y formularios. */
const initialState = () => ({
  trip: null,
  view: "plan",
  selectedCombination: null,
  page: 0,
  comparison: { results: [], potential: 0, rejected: 0 },
  modalSave: null,
  toastTimer: null,
  optionDraft: null,
  tripDraft: null,
  storageAvailable: true,
  unreadableBackup: null,
  previousVersionBackup: null,
  activeCalendar: null,
  calendarMonth: "",
});

export const state = initialState();

export const getStage = () => state.trip.stages.find((s) => s.id === state.trip.selectedId);

export const resetState = () => Object.assign(state, initialState());
