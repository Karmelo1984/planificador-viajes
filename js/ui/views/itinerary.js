/** Itinerario: vista cronológica del resultado elegido en el comparador. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, date, duration, esc, money, place } from "../utils/format.js";
import { costs, empty, offerLink, pill, summaryCard } from "../components/html.js";
import { legName } from "./route.js";

const hour = (d) => (d && d.length > 10 ? d.slice(11, 16) : "—");

function bagLines(seg) {
  return Object.entries(M.BAGS)
    .map(([k, label]) => {
      const b = seg.bags[k],
        n = b?.included;
      return (
        esc(label) +
        ": " +
        (n === null || n === undefined
          ? "sin confirmar"
          : n === 0
            ? "no incluido" + (b.added ? ", ampliable" : "")
            : n + " incluido(s) por persona")
      );
    })
    .join(" · ");
}

/** Los trayectos flexibles muestran el horario estimado calculado para este itinerario. */
function segment(seg) {
  const cost = M.segmentCost(seg, state.trip.travelers, state.trip.currency),
    minutes = M.segmentDuration(seg),
    stops = M.layovers(seg);
  return (
    '<li class="leg-segment"><div class="when"><strong>' +
    esc(hour(seg.depart)) +
    '</strong><span class="subtle">' +
    esc(date(seg.depart)) +
    '</span></div><div class="what"><strong>' +
    esc(M.MODES[seg.mode]) +
    (seg.company ? " · " + esc(seg.company) : "") +
    "</strong><div>" +
    esc(place(seg.origin, seg.originStation)) +
    " → " +
    esc(place(seg.destination, seg.destinationStation)) +
    '</div><div class="subtle">Llegada ' +
    esc(hour(seg.arrive)) +
    " (" +
    esc(date(seg.arrive)) +
    ") · " +
    esc(duration(minutes)) +
    " · " +
    esc(money(cost.total)) +
    (stops.length ? " · escalas: " + esc(stops.join(", ")) : "") +
    '</div><div class="subtle">' +
    bagLines(seg) +
    "</div>" +
    offerLink(seg.url, "Enlace de referencia") +
    "</div></li>"
  );
}

function legCard(r, c, i) {
  const t = r.transfers[i - 1],
    link = r.commercial.breakdown[i];
  return (
    (t
      ? '<div class="wait">' +
        pill(
          t.mandatory
            ? t.nights === null
              ? "Estancia sin determinar en " + c.origin.city
              : count(t.nights, "noche", "noches") + " en " + c.origin.city
            : "Transbordo en " + c.origin.name + (t.wait === null ? "" : ": " + duration(t.wait)),
        ) +
        "</div>"
      : "") +
    '<article class="leg-card"><h3>' +
    esc(c.origin.name) +
    " → " +
    esc(c.target.name) +
    '</h3><div class="subtle">' +
    esc(c.option.name) +
    (c.estimated
      ? " · horario estimado"
      : c.timeUnverified
        ? " · horario pendiente"
        : " · horario confirmado") +
    (link.mode === "offer" ? " · dentro de una oferta" : "") +
    "</div><ul>" +
    c.option.segments
      .map((seg, i, all) =>
        segment({
          ...seg,
          depart: i ? seg.depart : c.first.depart,
          arrive: i < all.length - 1 ? seg.arrive : c.last.arrive,
        }),
      )
      .join("") +
    "</ul>" +
    M.allHotels(c.option)
      .map(
        (h) =>
          '<p class="subtle">Alojamiento · ' +
          esc(h.name) +
          " · " +
          esc(date(h.checkin)) +
          " – " +
          esc(date(h.checkout)) +
          " · " +
          esc(money(M.hotelCost(h, state.trip.currency))) +
          "</p>",
      )
      .join("") +
    offerLink(c.option.url, "Oferta conjunta") +
    "</article>"
  );
}

export function renderItinerary() {
  const el = $("itinerary-view"),
    sel = state.itinerary,
    selected = state.trip.itinerary;
  if (!selected) {
    el.innerHTML =
      empty(
        "Sin itinerario seleccionado",
        "Elige una alternativa en el comparador para consultarla aquí.",
      ) +
      '<button type="button" class="button aux" data-action="go-compare">Ir al comparador</button>';
    return;
  }
  if (!sel?.valid) {
    el.innerHTML =
      '<div class="notice warning" role="alert">El itinerario elegido ya no es compatible: se modificó o eliminó alguna de sus opciones, o dejó de cumplir las condiciones del viaje. Elige otra alternativa en el comparador.</div>' +
      '<button type="button" class="button aux" data-action="go-compare">Ir al comparador</button>';
    return;
  }
  const r = sel.combination,
    first = r.choices[0].first,
    last = r.choices.at(-1).last,
    span = M.spanMinutes(first, last),
    moving = r.choices.reduce(
      (sum, c) => (sum === null || c.travelOnly === null ? null : sum + c.travelOnly),
      0,
    ),
    travelers = state.trip.travelers;
  el.innerHTML =
    '<div class="itinerary-head"><div><h2>' +
    esc(sel.partial ? "Itinerario parcial: " + legName(r.legs[0]) : "Itinerario completo") +
    "</h2>" +
    (sel.partial
      ? '<p class="notice">Itinerario parcial: cubre un solo tramo y sus costes de oferta posteriores son condicionales.</p>'
      : "") +
    '</div><button type="button" class="button aux" data-action="go-compare">Cambiar alternativa</button></div>' +
    '<div class="summary-grid">' +
    summaryCard(
      "Coste total del grupo",
      r.total === null ? costs(r) : money(r.total),
      r.total === null ? "Precio incompleto" : count(travelers, "viajero", "viajeros"),
    ) +
    summaryCard("Coste por persona", r.total === null ? "—" : money(r.total / travelers), "Media") +
    summaryCard("Duración total", duration(span), "De la primera salida a la última llegada") +
    summaryCard("Tiempo en transporte", duration(moving), "Sin esperas ni estancias") +
    summaryCard("Transbordos", String(M.transferCount(r)), "Incluye escalas") +
    "</div>" +
    '<div class="timeline">' +
    r.choices.map((c, i) => legCard(r, c, i)).join("") +
    "</div>";
}
