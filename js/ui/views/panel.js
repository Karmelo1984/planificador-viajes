/** Panel contextual: ubicación o conexión seleccionada. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, date, duration, esc, money, time } from "../utils/format.js";
import { optionSummary } from "./summary.js";
import { connectionKind } from "./list.js";
import { MODE_ICONS } from "../../constants/icons.js";
import { offerPanel, offerPills } from "./offers.js";
import { action, button, costs, empty, offerLink, pill, status } from "../components/html.js";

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

const incidents = (location, key) => state.trip.connections.filter((c) => c[key] === location.id);

function connectionLinks(title, list, otherKey) {
  if (!list.length) return "<h4>" + title + '</h4><p class="subtle">Ninguna.</p>';
  return (
    "<h4>" +
    title +
    "</h4>" +
    list
      .map(
        (c) =>
          '<button type="button" class="list-row" data-action="select-connection" data-connection="' +
          esc(c.id) +
          '"><strong>' +
          esc(M.locationById(state.trip, c[otherKey]).name) +
          '</strong><span class="subtle">' +
          count(c.options.length, "alternativa", "alternativas") +
          "</span></button>",
      )
      .join("")
  );
}

function nodePanel(l) {
  const ids = { location: l.id },
    facts = {
      Tipo: M.LOCATION_TYPES[l.type],
      Ciudad: l.city || "Pendiente",
      País: M.GEO.name(l.country),
      "Zona horaria": l.zone || "Pendiente",
    };
  return (
    '<div class="panel-header"><div><p class="subtle">Ubicación seleccionada</p><h2>' +
    esc(l.name) +
    "</h2></div></div>" +
    '<div class="panel-body">' +
    (l.provisional
      ? '<p class="notice warning">Ubicación provisional: edítala para confirmar la estación o dirección real.</p>'
      : "") +
    "<dl>" +
    Object.entries(facts)
      .map(([k, v]) => "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>")
      .join("") +
    "</dl>" +
    (l.notes ? '<p class="segment-note">' + esc(l.notes) + "</p>" : "") +
    connectionLinks("Conexiones salientes", incidents(l, "fromId"), "toId") +
    connectionLinks("Conexiones entrantes", incidents(l, "toId"), "fromId") +
    '<div class="actions">' +
    action("Editar", "edit-location", ids, "edit") +
    action("Eliminar", "delete-location", ids, "delete") +
    "</div></div>"
  );
}

function connectionPanel(c) {
  const from = M.locationById(state.trip, c.fromId),
    to = M.locationById(state.trip, c.toId),
    ids = { connection: c.id },
    place = (l) => l.city + ", " + M.GEO.name(l.country);
  return (
    '<div class="panel-header"><div><p class="subtle">Conexión seleccionada</p><h2>' +
    esc(from.name) +
    " → " +
    esc(to.name) +
    '</h2><p class="subtle">' +
    esc(place(from) === place(to) ? place(from) : place(from) + " → " + place(to)) +
    " · " +
    connectionKind(from, to) +
    "</p></div></div>" +
    '<div class="panel-body"><div class="alternatives-head"><h3>' +
    count(c.options.length, "alternativa", "alternativas") +
    "</h3>" +
    pill(count(state.trip.travelers, "viajero", "viajeros")) +
    "</div>" +
    (c.options.length
      ? c.options.map((o) => renderOption(c, o)).join("")
      : empty(
          "Aún no hay opciones",
          "Cada opción es una reserva o alternativa completa entre estas dos ubicaciones.",
        )) +
    button("+ Nueva alternativa", "add-option", ids) +
    '<div class="actions">' +
    action("Cambiar extremos", "edit-connection", ids, "edit") +
    action("Eliminar conexión", "delete-connection", ids, "delete") +
    "</div>" +
    (c.options.some(M.isFlexible)
      ? '<div class="notice"><strong>Horarios flexibles</strong><br>La salida dependerá de la conexión anterior y de la siguiente.</div>'
      : "") +
    "</div>"
  );
}

export function renderPanel() {
  const { selection, trip } = state,
    el = $("panel");
  const list = { node: trip.locations, offer: trip.offers, connection: trip.connections },
    item = selection && list[selection.type].find((x) => x.id === selection.id),
    panels = { node: nodePanel, offer: offerPanel, connection: connectionPanel };
  if (item) el.innerHTML = panels[selection.type](item);
  else
    el.innerHTML = M.routeReady(trip.route)
      ? empty(
          "Selecciona un elemento",
          "Pulsa una ubicación o una arista del grafo para ver sus datos, o añade ubicaciones y conexiones.",
        )
      : empty(
          "Define tu ruta",
          "Configura el origen, los destinos obligatorios, sus países y el tipo de viaje.",
        );
}

function renderOption(connection, o) {
  const c = optionSummary(o),
    ids = { connection: connection.id, option: o.id },
    company = [...new Set(o.segments.map((t) => t.company).filter(Boolean))].join(" + "),
    current = state.selection.optionId === o.id;
  return (
    '<article class="option-card' +
    (current ? " current" : "") +
    '"><div class="option-header"><div class="option-title"><h3><button type="button" class="card-title" data-action="select-option" data-connection="' +
    esc(connection.id) +
    '" data-option="' +
    esc(o.id) +
    '">' +
    esc(o.name) +
    '</button></h3><div class="subtle">' +
    esc(
      [company, c.segments > 1 ? c.segments + " trayectos" : "", c.schedule]
        .filter(Boolean)
        .join(" · "),
    ) +
    '</div></div><div class="option-price"><strong>' +
    esc(costs(c)) +
    '</strong><div class="small muted">' +
    (c.total === null
      ? "Coste por completar"
      : c.perPerson === null
        ? "Precio del grupo"
        : esc(money(c.perPerson)) + " por persona") +
    "</div></div></div>" +
    '<div class="option-metrics">' +
    pill((c.estimated ? "≈ " : "") + duration(c.duration)) +
    pill(c.transfers ? count(c.transfers, "transbordo", "transbordos") : "Directo") +
    (c.segments ? status(c) : "") +
    offerPills(o) +
    (c.dateRangeError
      ? pill("Fuera de las fechas del viaje", "bad")
      : c.invalid
        ? pill("Fechas o conexión incompatibles", "bad")
        : c.estimated
          ? pill("Horario estimado", "warn")
          : c.timeUnverified
            ? pill("Horarios sin verificar", "warn")
            : pill("Horario confirmado", "good")) +
    (c.times ? '<div class="subtle option-times">' + esc(c.times) + "</div>" : "") +
    "</div>" +
    (c.dateRangeError ? '<p class="notice">' + esc(c.dateRangeError) + "</p>" : "") +
    "<details" +
    (current ? " open" : "") +
    "><summary>Ver detalles</summary>" +
    optionDetails(connection, o, c) +
    "</details>" +
    '<div class="option-footer">' +
    action("Editar", "edit-option", ids, "edit") +
    action("Duplicar", "duplicate-option", ids) +
    action("Eliminar", "delete-option", ids, "delete") +
    "</div></article>"
  );
}

function optionDetails(connection, o, c) {
  const ids = { connection: connection.id, option: o.id };
  let html =
    '<div class="option-body">' +
    (o.notes ? '<p class="segment-note">' + esc(o.notes) + "</p>" : "") +
    (o.boardingMargin
      ? '<p class="segment-note">Margen antes de embarcar: ' +
        esc(duration(o.boardingMargin)) +
        "</p>"
      : "") +
    M.selectedBags(state.trip)
      .map((k) =>
        pill(M.BAGS[k] + ": " + (c.minimums[k] === null ? "?" : c.minimums[k] + " grupo")),
      )
      .join("");
  for (const [i, t] of o.segments.entries()) {
    if (i) {
      const link = c.connections[i - 1];
      html +=
        '<div class="connection ' +
        (link.status === "incompatible" ? "bad" : "") +
        '">' +
        (link.wait === null
          ? "Transbordo sin horario confirmado"
          : link.wait < o.minConnection
            ? "Transbordo inferior al mínimo (" + esc(duration(link.wait)) + ")"
            : "Transbordo · " + esc(duration(link.wait))) +
        CONNECTION_NOTES[link.status] +
        "</div>";
    }
    html += renderSegment(o, t);
  }
  if (o.hotels.length)
    html +=
      '<div class="hotel-section"><div class="hotel-heading"><span>ALOJAMIENTO</span><span>Coste del grupo</span></div>' +
      o.hotels.map((h) => renderHotel(connection, o, h)).join("") +
      "</div>";
  if (o.extraPrice !== 0)
    html +=
      '<div class="hotel-row"><span>Otros gastos del grupo</span><strong>' +
      esc(money(o.extraPrice)) +
      "</strong></div>";
  return (
    html +
    '<div class="actions">' +
    action("+ Hotel", "add-hotel", ids) +
    offerLink(o.url, "Oferta conjunta") +
    "</div></div>"
  );
}

function renderSegment(o, t) {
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
    '</div><div class="segment-dates"' +
    (M.isFlexible(o) ? " hidden" : "") +
    "><div><strong>Sale (local)</strong> " +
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
    ids = { connection: s.id, option: o.id, hotel: h.id };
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
    action("×", "delete-hotel", ids, "delete", "Eliminar hotel") +
    "</div></div></div>"
  );
}
