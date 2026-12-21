/** Conexiones y sus opciones. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, date, duration, esc, money, time } from "../utils/format.js";
import { MODE_ICONS } from "../../constants/icons.js";
import { action, button, costs, empty, offerLink, pill, status } from "../components/html.js";
import { getStage } from "../state/state.js";

const CONNECTION_NOTES = {
  same: "",
  unknown: " · estación pendiente de verificar",
  transfer: " · estaciones distintas: requiere desplazamiento",
  incompatible: " · conexión incompatible",
};

function bagSummary(seg, k) {
  const b = seg.bags[k] || M.newBag(),
    qty = M.bagTotal(seg, k, state.trip.travelers);
  return (
    M.BAGS[k] +
    ": " +
    (b.included === null || b.included === undefined ? "?" : b.included) +
    " incluidos/persona + " +
    (b.added === null || b.added === undefined ? "?" : b.added) +
    " extras/persona" +
    (b.addedGroup ? " + " + b.addedGroup + " extra grupo" : "") +
    (qty === null ? " (sin confirmar)" : "") +
    (b.max !== null && b.max !== undefined ? ", máx. " + b.max : "") +
    (b.weightKg !== null && b.weightKg !== undefined ? ", " + b.weightKg + " kg/pieza" : "") +
    (b.dimensionsNote ? ", " + b.dimensionsNote : "") +
    ([b.heightCm, b.widthCm, b.lengthCm].some((v) => v != null)
      ? ", " + [b.heightCm, b.widthCm, b.lengthCm].map((v) => v ?? "?").join(" × ") + " cm"
      : "")
  );
}

export function renderStages() {
  $("add-stage").disabled = !M.routeReady(state.trip.route);
  $("stages").innerHTML = state.trip.stages
    .map(
      (s) =>
        '<div class="stage-item"><button class="stage-button ' +
        (s.id === state.trip.selectedId ? "selected" : "") +
        '" data-action="select-stage" data-stage="' +
        esc(s.id) +
        '" aria-pressed="' +
        (s.id === state.trip.selectedId) +
        '"><div class="stage-name">' +
        esc(s.origin) +
        " → " +
        esc(s.destination) +
        '</div><div class="stage-meta">' +
        esc(M.GEO.name(s.originCountry)) +
        " → " +
        esc(M.GEO.name(s.destinationCountry)) +
        " · " +
        count(s.options.length, "opción", "opciones") +
        "</div></button></div>",
    )
    .join("");
}

export function renderEditor() {
  const s = getStage(),
    target = $("editor");
  if (!s) {
    target.innerHTML = M.routeReady(state.trip.route)
      ? empty(
          "Registra las conexiones",
          "Añade cualquier conexión entre ciudades, directa o de enlace. El grafo encontrará las rutas que cubren tus destinos.",
        )
      : empty(
          "Define tu ruta",
          "Configura el origen, los destinos obligatorios, sus países y el tipo de viaje antes de añadir conexiones.",
        );
    return;
  }
  const ids = { stage: s.id };
  let html =
    '<div class="panel-header stage-editor-head"><div class="stage-editor-title"><h2 class="editor-title">' +
    esc(s.origin) +
    " → " +
    esc(s.destination) +
    "</h2><p>" +
    esc(M.GEO.name(s.originCountry)) +
    " → " +
    esc(M.GEO.name(s.destinationCountry)) +
    " · " +
    count(s.options.length, "opción de transporte", "opciones de transporte") +
    '</p></div><div class="actions">' +
    action("Editar", "edit-stage", ids) +
    action("Eliminar", "delete-stage", ids, "danger-text") +
    '</div><div class="stage-new-option">' +
    button("+ Nueva opción", "add-option", ids) +
    "</div></div>";
  if (!s.options.length)
    html += empty(
      "Aún no hay opciones",
      "Cada opción es una reserva o alternativa completa. Si incluye escalas, solo necesitas su origen y su destino final.",
    );
  else
    html +=
      '<div class="options-list">' + s.options.map((o) => renderOption(s, o)).join("") + "</div>";
  target.innerHTML = html;
}

function renderOption(s, o) {
  const c = M.calculateOption(o, state.trip),
    ids = { stage: s.id, option: o.id };
  let html =
    '<article class="option-card"><div class="option-header"><div class="option-title"><h3>' +
    esc(o.name) +
    '</h3><div class="subtle">' +
    count(c.segments, "trayecto registrado", "trayectos registrados") +
    " · " +
    count(Math.max(0, c.segments - 1) + c.layoverCount, "escala interna", "escalas internas") +
    (M.allHotels(o).length ? " · " + count(M.allHotels(o).length, "hotel", "hoteles") : "") +
    "</div>" +
    (o.notes ? '<p class="segment-note">' + esc(o.notes) + "</p>" : "") +
    '</div><div class="option-price"><strong>' +
    esc(costs(c)) +
    '</strong><div class="small muted">' +
    (c.total === null
      ? "Coste por completar"
      : esc(money(c.total / state.trip.travelers)) + " / persona de media") +
    "</div></div></div>";
  html +=
    '<div class="option-metrics">' +
    pill("Duración: " + duration(c.duration)) +
    (c.segments ? status(c) : "") +
    (c.segments && !M.coversStage(s, o) ? pill("No cubre origen/destino", "bad") : "") +
    (c.dateRangeError
      ? pill("Fuera de las fechas del viaje", "bad")
      : c.invalid
        ? pill("Fechas o conexión incompatibles", "bad")
        : c.timeUnverified && c.segments
          ? pill("Horarios sin verificar", "warn")
          : "") +
    M.selectedBags(state.trip)
      .map((k) =>
        pill(M.BAGS[k] + ": " + (c.minimums[k] === null ? "?" : c.minimums[k] + " grupo")),
      )
      .join("") +
    (M.allHotels(o).length ? pill("Hoteles: " + money(c.hotelTotal)) : "") +
    "</div>" +
    (c.dateRangeError ? '<p class="notice">' + esc(c.dateRangeError) + "</p>" : "") +
    '<div class="option-body">';
  if (!o.segments.length)
    html += '<div class="empty small">Todavía no hay trayectos en esta opción.</div>';
  for (const [i, t] of o.segments.entries()) {
    if (i) {
      const connection = c.connections[i - 1];
      html +=
        '<div class="connection ' +
        (connection.status === "incompatible" ? "bad" : "") +
        '">' +
        (connection.wait === null
          ? "Transbordo sin horario confirmado"
          : connection.wait < o.minConnection
            ? "Transbordo inferior al mínimo (" + esc(duration(connection.wait)) + ")"
            : "Transbordo · " + esc(duration(connection.wait))) +
        CONNECTION_NOTES[connection.status] +
        "</div>";
    }
    html += renderSegment(s, o, t);
  }
  if (o.hotels.length)
    html +=
      '<div class="hotel-section"><div class="hotel-heading"><span>ALOJAMIENTO</span><span>Coste del grupo</span></div>' +
      o.hotels.map((h) => renderHotel(s, o, h)).join("") +
      "</div>";
  if (o.extraPrice !== 0)
    html +=
      '<div class="hotel-row"><span>Otros gastos del grupo</span><strong>' +
      esc(money(o.extraPrice)) +
      "</strong></div>";
  html +=
    '</div><div class="option-footer"><div class="actions">' +
    action("Editar opción", "edit-option", ids) +
    action("+ Hotel", "add-hotel", ids) +
    offerLink(o.url, "Oferta conjunta") +
    '</div><div class="actions">' +
    action("Duplicar", "duplicate-option", ids) +
    action("Eliminar", "delete-option", ids, "danger-text") +
    "</div></div></article>";
  return html;
}

function renderSegment(s, o, t) {
  const c = M.segmentCost(t, state.trip.travelers, state.trip.currency);
  return (
    '<div class="segment-row"><div><div class="transport-label"><span class="mode-icon" aria-hidden="true">' +
    MODE_ICONS[t.mode] +
    "</span>" +
    esc(M.MODES[t.mode]) +
    (t.company ? " · " + esc(t.company) : "") +
    (t.reference ? " · " + esc(t.reference) : "") +
    (t.fare ? " · " + esc(t.fare) : "") +
    '</div><div class="segment-route">' +
    esc(t.origin || "Origen pendiente") +
    " → " +
    esc(t.destination || "Destino pendiente") +
    "</div>" +
    '<div class="station-route">' +
    esc(M.GEO.name(t.originCountry)) +
    " → " +
    esc(M.GEO.name(t.destinationCountry)) +
    "</div>" +
    (t.originStation || t.destinationStation
      ? '<div class="station-route">' +
        esc(t.originStation || "Estación sin indicar") +
        " → " +
        esc(t.destinationStation || "Estación sin indicar") +
        "</div>"
      : "") +
    (M.layovers(t).length
      ? '<div class="segment-note">Escalas incluidas: ' + esc(M.layovers(t).join(", ")) + "</div>"
      : "") +
    (t.stops || [])
      .map(
        (x) =>
          '<div class="segment-note">' +
          esc(x.city) +
          (x.country ? " · " + esc(M.GEO.name(x.country)) : "") +
          (x.station ? " · " + esc(x.station) : "") +
          " · " +
          esc(duration(x.minutes)) +
          (x.hotel
            ? " · Hotel: " +
              esc(x.hotel.name) +
              " · " +
              esc(money(M.hotelCost(x.hotel, state.trip.currency))) +
              " " +
              offerLink(x.hotel.url)
            : "") +
          "</div>",
      )
      .join("") +
    (M.selectedBags(state.trip).length
      ? '<div class="baggage-lines">' +
        M.selectedBags(state.trip)
          .map((k) => '<div class="segment-note">' + esc(bagSummary(t, k)) + "</div>")
          .join("") +
        "</div>"
      : "") +
    (t.notes ? '<p class="segment-note">' + esc(t.notes) + "</p>" : "") +
    offerLink(t.url) +
    '</div><div class="segment-dates"><div><strong>Sale (local)</strong> ' +
    esc(time(t.depart)) +
    (M.effectiveOffset(t, "depart")
      ? ' <span class="subtle">UTC' + esc(M.effectiveOffset(t, "depart")) + "</span>"
      : "") +
    "</div><div><strong>Llega (local)</strong> " +
    esc(time(t.arrive)) +
    (M.effectiveOffset(t, "arrive")
      ? ' <span class="subtle">UTC' + esc(M.effectiveOffset(t, "arrive")) + "</span>"
      : "") +
    '</div><span class="muted">' +
    esc(duration(M.segmentDuration(t))) +
    '</span></div><div><div class="segment-price">' +
    (c.total === null
      ? '<span class="muted">Precio pendiente</span>'
      : esc(money(c.total / state.trip.travelers)) +
        ' <span class="subtle">/ persona de media</span><div class="subtle">' +
        esc(money(c.total)) +
        " grupo</div>") +
    (c.fee > 0 ? '<div class="subtle">Equipaje: ' + esc(money(c.fee)) + " grupo</div>" : "") +
    "</div></div></div>"
  );
}

function renderHotel(s, o, h) {
  const n = M.nights(h.checkin, h.checkout),
    ids = { stage: s.id, option: o.id, hotel: h.id };
  return (
    '<div class="hotel-row"><div><strong>' +
    esc(h.name) +
    (h.city ? " · " + esc(h.city) : "") +
    '</strong><div class="subtle">' +
    esc(date(h.checkin)) +
    " — " +
    esc(date(h.checkout)) +
    " · " +
    (n === null ? "Noches pendientes" : count(n, "noche", "noches")) +
    " · " +
    count(h.rooms, "habitación", "habitaciones") +
    " · " +
    (h.location === "transit" ? "Durante el trayecto" : "En destino") +
    "</div>" +
    (h.notes ? '<div class="segment-note">' + esc(h.notes) + "</div>" : "") +
    offerLink(h.url) +
    '</div><div class="option-price"><strong class="hotel-price">' +
    esc(money(M.hotelCost(h, state.trip.currency))) +
    '</strong><div class="segment-actions">' +
    action("Editar", "edit-hotel", ids) +
    action("×", "delete-hotel", ids, "danger-text", "Eliminar hotel") +
    "</div></div></div>"
  );
}
