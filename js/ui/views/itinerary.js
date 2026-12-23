import { CLOCKS } from "../../constants/itinerary.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { esc } from "../utils/format.js";
import { empty, offerLink, summaryCard, options } from "../components/html.js";
import { itineraryModel } from "../itinerary/model.js";
import { notify } from "../components/notify.js";

const endpoint = (name, at, location) =>
  `<div class="when"><span class="subtle">${name} · ${esc(at.day)}</span><div><strong>${esc(at.hour)}</strong> <span class="subtle">${esc(at.zone)}</span></div>${esc(location)}</div>`;
const note = (text) =>
  text ? `<aside class="journey-note"><b>Notas</b><div>${esc(text)}</div></aside>` : "";
function service(s) {
  return `${s.wait ? `<li class="wait">Conexión · ${esc(s.wait)}</li>` : ""}<li class="leg-segment">
${endpoint("Salida", s.out, s.from)}
<div class="journey-line"><strong>${esc(s.name)}</strong>${esc(s.duration)}</div>
${endpoint("Llegada", s.into, s.to)}
<div class="fare"><span class="subtle">Grupo</span><strong>${esc(s.price)}</strong></div>
${s.stops.length ? `<p>Escalas · ${esc(s.stops.join(" / "))}</p>` : ""}
<div class="bag-overview"><b>Equipaje por viajero</b><div>${s.bags.map(([k, v]) => `<div><b>${esc(k)}</b><br>${esc(v)}</div>`).join("")}</div></div></li>`;
}
function stage(c) {
  return `<article class="leg-card"><h3><span class="leg-index">${c.index}</span>${esc(c.name)}</h3><div class="subtle">${esc(c.subtitle)}</div>
<ul>${c.services.map(service).join("")}</ul>
${c.extras ? `<p>${esc(c.extras)}</p>` : ""}
${c.hotels.map((h) => `<p class="stay"><b>Alojamiento</b> · ${esc(h)}</p>`).join("")}
<div class="journey-info">${note(c.notes)}<div><b>Condiciones de la tarifa</b><dl>${c.terms.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join("")}</dl></div></div>
${c.links.length ? `<div class="saved-links"><b>Enlaces guardados</b>${c.links.map((l) => offerLink(l.url, l.label)).join("")}</div>` : ""}</article>
${c.wait ? `<div class="wait ${c.warning ? "risk" : ""}">${esc(c.wait)}</div>` : ""}`;
}
export function renderItinerary() {
  $("itinerary-view").onclick = null;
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
  const m = itineraryModel(state.trip, sel, state.clockMode);
  el.innerHTML = `<div class="itinerary-head"><div><h2>${m.partial ? "Itinerario parcial" : "Itinerario completo"}</h2><p class="subtle">${esc(m.route)} · ${esc(m.clock)}</p></div>
<div class="actions"><button type="button" class="button aux" data-action="go-compare">Cambiar alternativa</button><button type="button" class="button create" data-action="export-pdf"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5"/></svg> Exportar PDF</button></div></div>
${m.partial ? '<p class="notice">Solo se muestra el tramo elegido. Los precios condicionales dependen de completar la oferta.</p>' : ""}
<div class="itinerary-layout"><div class="summary-grid">
<div class="summary-card duration-summary"><div class="metric-label">Duración total</div><div class="metric">${esc(m.span)}</div>
${m.endpoints.map(([label, where, time]) => `<div class="trip-end"><b>${label}</b> ${esc(where)}<br>${esc(time)}</div>`).join("")}
<select aria-label="Referencia horaria" name="clockMode">${options(CLOCKS, state.clockMode)}</select></div>
${summaryCard("Coste total del grupo", m.total, m.travelers)}
${summaryCard("Coste por persona", m.per, "Media")}
${summaryCard("Tiempo en transporte", m.moving, m.estimated ? "Incluye estimaciones" : "Sin esperas ni estancias")}
${summaryCard("Transbordos", String(m.transfers), "Incluye escalas")}</div>
<div class="timeline">${note(m.notes)}${m.stages.map(stage).join("")}</div></div>`;
  el.onchange = (e) => {
    if (e.target.name === "clockMode") {
      state.clockMode = e.target.value;
      renderItinerary();
      el.querySelector('[name="clockMode"]').focus({ preventScroll: true });
    }
  };
  el.onclick = async (e) => {
    const button = e.target.closest('[data-action="export-pdf"]');
    if (!button || button.disabled) return;
    button.disabled = true;
    try {
      const { download } = await import("../itinerary/pdf.js");
      await download(m);
    } catch (error) {
      notify("No se pudo generar el PDF. " + error.message);
    } finally {
      button.disabled = false;
    }
  };
}
