/** Panel contextual de una oferta comercial y sus indicadores en las opciones. */
import * as M from "../../domain/index.js";
import { state } from "../state/state.js";
import { esc, money } from "../utils/format.js";
import { action, offerLink, pill } from "../components/html.js";

const fareOf = (option) => M.calculateOption(option, state.trip).fare;

const placeOf = (trip, option) => {
  const c = trip.connections.find((x) => x.options.includes(option));
  return M.locationById(trip, c.fromId).name + " → " + M.locationById(trip, c.toId).name;
};

/** Etiquetas de las ofertas de una opción, para su tarjeta del panel. */
export function offerPills(option) {
  const { trip } = state;
  return (
    (option.standalone ? "" : pill("Solo en oferta", "warn", "ui.pillOfferOnly")) +
    M.offersOf(trip, option.id)
      .map(
        (offer) =>
          '<button type="button" class="pill offer-pill" data-action="select-offer" data-offer="' +
          esc(offer.id) +
          '">⇄ Oferta ida y vuelta</button>',
      )
      .join("")
  );
}

export function offerPanel(offer) {
  const { trip } = state,
    ids = { offer: offer.id },
    options = M.offerOptions(trip, offer),
    joint = M.offerPrice(offer, trip.travelers, trip.currency),
    savings = M.offerSavings(trip, offer, fareOf);
  return (
    '<div class="panel-header"><div><p class="subtle">Oferta comercial seleccionada</p><h2>' +
    esc(options.map((o) => o.name).join(" + ")) +
    "</h2></div></div>" +
    '<div class="panel-body"><p class="subtle">Una oferta no es una arista del grafo: vincula opciones concretas y fija su precio conjunto.</p>' +
    options
      .map((o) => {
        const fare = fareOf(o);
        return (
          '<button type="button" class="list-row" data-action="select-option" data-connection="' +
          esc(trip.connections.find((c) => c.options.includes(o)).id) +
          '" data-option="' +
          esc(o.id) +
          '"><strong>' +
          esc(placeOf(trip, o) + " · " + o.name) +
          '</strong><span class="subtle">' +
          (o.standalone
            ? "Por separado: " + (fare === null ? "sin precio" : money(fare))
            : "Solo dentro de la oferta") +
          "</span></button>"
        );
      })
      .join("") +
    "<dl><dt>Precio conjunto</dt><dd>" +
    esc(joint === null ? "Pendiente" : money(joint)) +
    "</dd><dt>Unidad</dt><dd>" +
    (offer.priceBasis === "person"
      ? esc(money(offer.price)) + " por persona × " + trip.travelers
      : "Grupo completo") +
    "</dd><dt>Ahorro</dt><dd>" +
    esc(
      savings === null
        ? "No calculable (falta un precio individual o un trayecto no se vende por separado)"
        : money(savings),
    ) +
    "</dd></dl>" +
    (offer.notes ? '<p class="segment-note">' + esc(offer.notes) + "</p>" : "") +
    offerLink(offer.url, "Abrir oferta conjunta") +
    '<div class="actions">' +
    action("Editar", "edit-offer", ids, "edit") +
    action("Eliminar oferta", "delete-offer", ids, "delete") +
    "</div></div>"
  );
}
