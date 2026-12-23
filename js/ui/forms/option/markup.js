import { NAME_LIMIT } from "../../../constants/limits.js";
/** Editor de opción: HTML y cálculos en vivo. */
import { FARE_FIELDS } from "../../../constants/itinerary.js";
import * as M from "../../../domain/index.js";
import { $ } from "../../utils/dom.js";
import { state } from "../../state/state.js";
import { count, duration, esc, money } from "../../utils/format.js";
import {
  action,
  button,
  countrySelect,
  field,
  grid,
  inputNum,
  maxText,
  pill,
  rangeNotice,
  required,
  select,
  textArea,
  hotelName,
} from "../../components/html.js";
import { refreshDialogFields } from "../../components/dialog.js";
import { travelDateAttrs } from "../../utils/bounds.js";
import { captureOptionDraft, provisionalSegment } from "./draft-data.js";
import { offsetSelect, temporalControls, zoneOptions } from "../temporal.js";
import { calendarField, closeCalendar } from "../../components/calendar.js";
import { hotelUrlField, roomsField, stayFields } from "../../components/lodging.js";
import { NEW } from "../../../constants/forms.js";
import { MODALITY, offerPreview, partnerChoices } from "./session.js";
import { locationFields } from "../location.js";
import { bagCountText, bagIndicator, baggageMarkup, bagPriceText } from "./baggage.js";

function output(id, value, markup = false) {
  const el = $(id);
  if (el) {
    if (markup) el.innerHTML = value;
    else el.textContent = value;
  }
}

/** Repinta el cuerpo del editor conservando el borrador. */
export function redrawOption() {
  closeCalendar();
  $("dialog-body").innerHTML = optionDraftMarkup();
  refreshDialogFields();
  for (const entry of state.optionDraft.entries) temporalControls(entry.key);
  refreshLive(false);
}

export function refreshLive(capture = true) {
  if (!state.optionDraft) return;
  if (capture) captureOptionDraft(new FormData($("dialog-form")));
  const d = state.optionDraft,
    segments = d.entries.map(provisionalSegment),
    { currency, travelers } = state.trip;
  const sum = (values) => M.sumMoney(values, currency),
    lodging = (hotels) => sum(hotels.map((h) => M.hotelCost(h, currency))),
    stopHotels = (seg) => seg.stops.flatMap((x) => (x.hotel ? [x.hotel] : []));
  for (const [i, entry] of d.entries.entries()) {
    const seg = segments[i],
      c = M.segmentCost(seg, travelers, currency);
    output("elapsed-" + entry.key, "Duración total: " + duration(M.segmentDuration(seg)));
    output("moving-" + entry.key, "En transporte: " + duration(M.transportMinutes(seg)));
    output("waiting-" + entry.key, "En escalas: " + duration(M.waitMinutes(seg)));
    output("fee-" + entry.key, money(c.fee));
    output("scale-cost-" + entry.key, money(lodging(stopHotels(seg))));
    for (const k of Object.keys(M.BAGS)) {
      const p = entry.key + "-bag-" + k + "-",
        b = seg.bags[k],
        n = M.bagCounts(b, travelers);
      output("bag-status-" + p, pill(...bagIndicator(b, k)), true);
      output("bag-count-" + p, bagCountText(n));
      output("bag-price-" + p, bagPriceText(b, !!seg.historicSurcharge));
    }
  }
  const hotelTotal = lodging(d.opt.hotels),
    total = sum([
      ...segments.map((s) => M.segmentCost(s, travelers, currency).total),
      M.price(d.metadata.extraPrice),
      hotelTotal,
      lodging(segments.flatMap(stopHotels)),
    ]);
  output("separate-hotel-cost", money(hotelTotal));
  if (state.optionSession?.modality === "roundtrip" && d.role === "outbound") {
    const p = offerPreview(),
      shown = (v, why) => (v === null ? why : money(v));
    output("offer-out-fare", shown(p.outFare, "no disponible por separado o sin precio"));
    output("offer-back-fare", shown(p.backFare, "no disponible por separado o sin precio"));
    output("offer-individual", shown(p.individual, "No calculable"));
    output("offer-joint", shown(p.joint, "Pendiente"));
    output("offer-savings", shown(p.savings, "No calculable"));
  }
  output("option-cost-total", total === null ? "Pendiente" : money(total));
  output("option-cost-average", total === null ? "Pendiente" : money(total / travelers));
}

export function optionDraftMarkup() {
  const d = state.optionDraft,
    m = d.metadata,
    labels = {
      transport: "Transporte y horarios",
      bags: "Equipaje",
      price: "Precio y condiciones",
    };
  const selector =
    d.entries.length > 1
      ? '<div class="segment-selector">' +
        select(
          "activeSegment",
          "Trayecto",
          d.openKey,
          Object.fromEntries(
            d.entries.map((e, i) => [
              e.key,
              i + 1 + ". " + e.raw.origin + " → " + e.raw.destination,
            ]),
          ),
        ) +
        '<div class="actions">' +
        d.entries
          .map((e, i) =>
            e.key === d.openKey
              ? (i > 0
                  ? action("↑", "draft-move", { key: e.key, delta: -1 }, "aux", "Subir trayecto")
                  : "") +
                (i < d.entries.length - 1
                  ? action("↓", "draft-move", { key: e.key, delta: 1 }, "aux", "Bajar trayecto")
                  : "") +
                action("Eliminar", "draft-remove", { key: e.key }, "delete")
              : "",
          )
          .join("") +
        "</div></div>"
      : "";
  return (
    '<div class="option-modal-head"><div class="option-context"><strong>' +
    esc(d.from.name) +
    " → " +
    esc(d.to.name) +
    "</strong><span>" +
    count(state.trip.travelers, "viajero", "viajeros") +
    "</span></div>" +
    rangeNotice() +
    pairTabs() +
    returnEndpoints() +
    field("name", "Nombre de la opción", m.name, "text", required) +
    '<div class="option-tabs" role="tablist" aria-label="Datos de la opción">' +
    Object.entries(labels)
      .map(
        ([k, label]) =>
          '<button type="button" id="option-tab-' +
          k +
          '" role="tab" tabindex="' +
          (d.tab === k ? 0 : -1) +
          '" aria-selected="' +
          (d.tab === k) +
          '" aria-controls="option-pane-' +
          k +
          '" class="option-tab ' +
          (d.tab === k ? "active" : "") +
          '" data-action="draft-tab" data-tab="' +
          k +
          '">' +
          label +
          "</button>",
      )
      .join("") +
    "</div>" +
    selector +
    "</div>" +
    '<div class="option-panes">' +
    Object.keys(labels)
      .map(
        (tab) =>
          '<section class="option-pane" id="option-pane-' +
          tab +
          '" role="tabpanel" aria-labelledby="option-tab-' +
          tab +
          '" ' +
          (d.tab === tab ? "" : "hidden") +
          ">" +
          (tab === "transport" ? scheduleMarkup() : "") +
          d.entries
            .map(
              (entry, i) =>
                '<div class="segment-pane" data-segment="' +
                entry.key +
                '" ' +
                (entry.key === d.openKey ? "" : "hidden") +
                ">" +
                (tab === "transport"
                  ? transportMarkup(entry)
                  : tab === "bags"
                    ? baggageMarkup(entry)
                    : priceMarkup(entry, i)) +
                "</div>",
            )
            .join("") +
          (tab === "transport"
            ? '<div class="draft-add">' +
              button("+ Desglosar otro trayecto", "draft-add") +
              "</div>"
            : tab === "price"
              ? optionPriceMarkup()
              : "") +
          "</section>",
      )
      .join("") +
    "</div>"
  );
}

function scheduleMarkup() {
  const { metadata: m, days } = state.optionDraft,
    type = m.scheduleType,
    minutes = (name, label, value, min = 1) =>
      field(name, label, value, "number", 'min="' + min + '" max="600000" step="1" required');
  return (
    '<fieldset class="transport-fields"><legend>Horario</legend>' +
    grid(
      select("scheduleType", "Modalidad de horario", type, M.SCHEDULE_TYPES),
      field(
        "boardingMargin",
        "Margen antes de embarcar (min)",
        m.boardingMargin,
        "number",
        'required min="0" max="1440" step="1"',
      ),
    ) +
    (type === "fixed"
      ? ""
      : (type === "regular"
          ? '<input type="hidden" name="daysShown" value="1"><div class="weekdays" role="group" aria-label="Días de funcionamiento">' +
            Object.keys(M.WEEKDAYS)
              .map(Number)
              .sort((a, b) => (a || 7) - (b || 7))
              .map(
                (d) =>
                  '<label class="inline-check"><input type="checkbox" name="day-' +
                  d +
                  '" ' +
                  (days.includes(d) ? "checked" : "") +
                  "> " +
                  M.WEEKDAYS[d] +
                  "</label>",
              )
              .join("") +
            "</div>"
          : "") +
        grid(
          field("scheduleFrom", "Disponible desde (hora local)", m.scheduleFrom, "time"),
          field("scheduleTo", "Disponible hasta", m.scheduleTo, "time"),
        ) +
        grid(
          minutes("scheduleDuration", "Duración estimada (min)", m.scheduleDuration),
          type === "regular"
            ? minutes("frequency", "Frecuencia estimada (min)", m.frequency)
            : minutes("wait", "Espera estimada (min)", m.wait, 0),
        ) +
        '<p class="subtle">Las horas de salida y llegada se estiman según el transporte anterior y el siguiente.</p>') +
    "</fieldset>"
  );
}

function endpointMarkup(entry, departure) {
  const r = entry.raw,
    p = entry.key + "-",
    city = departure ? "origin" : "destination",
    country = departure ? "originCountry" : "destinationCountry",
    station = departure ? "originStation" : "destinationStation",
    side = departure ? "depart" : "arrive",
    zone = side + "Zone",
    off = side + "Offset",
    label = departure ? "salida" : "llegada",
    d = state.optionDraft,
    locked = entry === (departure ? d.entries[0] : d.entries.at(-1)),
    location = departure ? d.from : d.to,
    off_ = locked ? 'disabled data-disabled-tip="locked"' : "",
    fixed = d.metadata.scheduleType === "fixed";
  return (
    '<fieldset class="endpoint-card"><legend>' +
    (departure ? "Salida" : "Llegada") +
    "</legend>" +
    (locked
      ? '<p class="subtle">Definido por la ubicación «' + esc(location.name) + "».</p>"
      : "") +
    field(p + city, "Ciudad", r[city], "text", required + " " + off_) +
    countrySelect(p + country, "País", r[country], "required " + off_) +
    field(
      p + station,
      "Estación / aeropuerto / parada",
      r[station],
      "text",
      maxText + (locked && !location.provisional ? ' disabled data-disabled-tip="locked"' : ""),
    ) +
    (fixed
      ? calendarField(
          p + side,
          "Fecha y hora local de " + label,
          r[side],
          travelDateAttrs(r[zone], true),
          true,
          "Hora local del " +
            (departure ? "origen" : "destino") +
            ", tal como aparece en el billete.",
          { hour: r[side + "Hour"], minute: r[side + "Minute"] },
        )
      : "") +
    '<div class="timezone-fields">' +
    select(
      p + zone,
      "Zona horaria",
      r[zone],
      zoneOptions(r[country], r[city]),
      "required" +
        (locked
          ? ' disabled data-disabled-tip="locked"'
          : (M.GEO.cityZone(r[country], r[city]) ? " disabled" : "") +
            ' data-disabled-tip="zoneAuto"'),
    ) +
    (fixed
      ? offsetSelect(
          p + off,
          "Desfase UTC",
          M.zoneOffset(r[side], r[zone], r[off]),
          r[side],
          r[zone],
        )
      : "") +
    "</div></fieldset>"
  );
}

function stopMarkup(entry, stop, i) {
  const p = entry.key + "-stop-" + i + "-",
    h = stop.hotel,
    zone = M.GEO.cityZone(stop.country, stop.city);
  return (
    '<div class="stop-card"><div class="stop-header"><h4>Escala ' +
    (i + 1) +
    "</h4>" +
    action("Eliminar", "stop-remove", { key: entry.key, index: i }, "delete") +
    "</div>" +
    '<div class="stop-fields">' +
    field(p + "city", "Ciudad", stop.city, "text", 'maxlength="150"') +
    countrySelect(p + "country", "País", stop.country, "") +
    field(p + "station", "Estación / aeropuerto", stop.station, "text", maxText) +
    '</div><div class="stop-wait"><div class="optional-fields">' +
    field(p + "hours", "Espera (h)", stop.hours, "number", 'min="0" max="9999" step="1"') +
    field(p + "minutes", "Minutos", stop.minutes, "number", 'min="0" max="59" step="1"') +
    '</div><label class="inline-check"><input type="checkbox" data-action="stop-hotel" data-key="' +
    entry.key +
    '" data-index="' +
    i +
    '" ' +
    (h ? "checked" : "") +
    "> Añadir hotel durante la escala</label></div>" +
    (h
      ? '<div class="scale-hotel"><div class="stop-fields">' +
        field(p + "hotel-name", "Nombre del hotel", h.name, "text", hotelName) +
        roomsField(p + "hotel-", h.rooms) +
        "</div>" +
        grid(...stayFields(p + "hotel-", h, zone, calendarField)) +
        '<div class="price-fields">' +
        inputNum(p + "hotel-price", "Precio (" + state.trip.currency + ")", h.price) +
        select(p + "hotel-basis", "Precio por", h.basis, {
          total: "Reserva completa",
          night: "Habitación / noche",
        }) +
        "</div>" +
        hotelUrlField(p + "hotel-", h.url) +
        textArea(p + "hotel-notes", "Notas del alojamiento", h.notes) +
        "</div>"
      : "") +
    "</div>"
  );
}

function transportMarkup(entry) {
  const r = entry.raw,
    p = entry.key + "-",
    f = (k, label) => field(p + k, label, r[k], "text", maxText);
  return (
    '<fieldset class="transport-fields"><legend>Transporte</legend><div class="transport-grid">' +
    select(p + "mode", "Medio de transporte", r.mode, M.MODES) +
    f("company", "Compañía / operador") +
    f("reference", "N.º de servicio") +
    f("fare", "Tarifa / clase") +
    "</div></fieldset>" +
    '<div class="endpoint-grid">' +
    endpointMarkup(entry, true) +
    endpointMarkup(entry, false) +
    "</div>" +
    '<div class="time-summary"' +
    (state.optionDraft.metadata.scheduleType === "fixed" ? "" : " hidden") +
    '><span id="f-' +
    p +
    'offsetDifference"></span><strong id="elapsed-' +
    entry.key +
    '"></strong><span id="moving-' +
    entry.key +
    '"></span><span id="waiting-' +
    entry.key +
    '"></span></div>' +
    '<fieldset class="stops-section"><legend>Escalas incluidas en este billete</legend><div class="stop-switch"><div class="segmented-choice">' +
    button("Sin escalas", "stop-none", { key: entry.key }, entry.stops.length ? "aux" : "save") +
    button("Con escalas", "stop-enable", { key: entry.key }, entry.stops.length ? "save" : "aux") +
    "</div><strong>" +
    count(entry.stops.length, "escala", "escalas") +
    "</strong></div>" +
    entry.stops.map((x, i) => stopMarkup(entry, x, i)).join("") +
    (entry.stops.length ? button("+ Añadir escala", "stop-add", { key: entry.key }) : "") +
    "</fieldset>" +
    (state.optionDraft.metadata.scheduleType === "fixed"
      ? '<details class="manual-duration"><summary>Duración manual (solo si falta el horario)</summary>' +
        field(p + "duration", "Duración total (min)", r.duration, "number", 'min="1" step="1"') +
        "</details>"
      : "")
  );
}

function priceMarkup(entry, i) {
  const r = entry.raw,
    p = entry.key + "-",
    surcharge = entry.historicSurcharge;
  const label = state.optionDraft.entries.length > 1 ? "Tarifa del trayecto " + (i + 1) : "Tarifa";
  return (
    '<fieldset class="price-conditions"><legend>' +
    label +
    '</legend><div class="price-table"><div class="price-table-heading"><span>Concepto</span><span>Importe (' +
    esc(state.trip.currency) +
    ")</span><span>Tipo de precio</span></div>" +
    '<div class="price-table-row"><span>Tarifa de transporte</span>' +
    inputNum(p + "basePrice", "Importe", r.basePrice, needsPrice() ? "required" : "") +
    select(p + "priceBasis", "Tipo", r.priceBasis, {
      person: "Por persona",
      group: "Grupo completo",
    }) +
    "</div>" +
    (surcharge
      ? '<div class="price-table-row"><span>Suplemento histórico de equipaje</span><output class="calculated-value">' +
        money(surcharge.amount) +
        '</output><span class="calculated-basis">' +
        (surcharge.basis === "person" ? "Por persona" : "Grupo completo") +
        "</span></div>"
      : '<div class="price-table-row"><span>Equipaje extra</span><output id="fee-' +
        entry.key +
        '" class="calculated-value">—</output><span class="calculated-basis">Grupo completo</span></div>') +
    '<div class="price-table-row"><span>Hoteles en escalas</span><output id="scale-cost-' +
    entry.key +
    '" class="calculated-value">—</output><span class="calculated-basis">Grupo completo</span></div></div></fieldset>' +
    (state.optionDraft.entries.length > 1 || r.url || r.notes
      ? '<fieldset class="price-conditions"><legend>Condiciones del trayecto</legend>' +
        (state.optionDraft.entries.length > 1 || r.url
          ? field(
              p + "url",
              "URL del trayecto",
              r.url,
              "url",
              'maxlength="' + M.MAX_URL_LENGTH + '"',
            )
          : "") +
        (state.optionDraft.entries.length > 1 || r.notes
          ? textArea(p + "notes", "Notas del trayecto", r.notes)
          : "") +
        "</fieldset>"
      : "")
  );
}

/** ¿Hace falta el precio individual? Si la opción se contrata por separado dentro de una oferta. */
const needsPrice = () =>
  state.optionSession?.modality === "roundtrip" && state.optionDraft.metadata.standalone;

const standaloneCheck = (checked) =>
  '<input type="hidden" name="standaloneShown" value="1"><label class="inline-check"><input id="f-standalone" type="checkbox" name="standalone" ' +
  (checked ? "checked" : "") +
  "> Se puede contratar por separado</label>";

/** Botones para pasar de la opción de ida a la de regreso cuando esta se crea aquí. */
function pairTabs() {
  const s = state.optionSession,
    d = state.optionDraft;
  if (s.modality !== "roundtrip" || s.partner !== NEW) return "";
  return (
    '<div class="segmented-choice pair-tabs" role="group" aria-label="Opciones de la oferta">' +
    button(
      "Opción de ida",
      "draft-pair",
      { role: "outbound" },
      d.role === "return" ? "aux" : "save",
    ) +
    button(
      "Opción de regreso",
      "draft-pair",
      { role: "return" },
      d.role === "return" ? "save" : "aux",
    ) +
    "</div>"
  );
}

/** Origen y destino del regreso: los inversos de la ida, modificables y con alta de ubicaciones. */
function returnEndpoints() {
  const d = state.optionDraft;
  if (d.role !== "return") return "";
  const s = state.optionSession,
    places = Object.fromEntries(
      [...state.trip.locations, ...s.created].map((l) => [l.id, l.name + " · " + l.city]),
    ),
    side = (name, legend, key, fresh) =>
      '<fieldset class="route-config"><legend>' +
      legend +
      "</legend>" +
      select(
        name,
        "Ubicación",
        d.endpoint[key],
        { "": "Selecciona una ubicación", ...places, [NEW]: "+ Crear nueva ubicación" },
        "required",
      ) +
      '<div id="new-' +
      name +
      '">' +
      (d.endpoint[key] === NEW ? locationFields("ret-" + key + "-", fresh) : "") +
      "</div></fieldset>";
  return (
    '<div class="return-endpoints">' +
    side("retFrom", "Origen del regreso", "from", d.endpoint.newFrom) +
    side("retTo", "Destino del regreso", "to", d.endpoint.newTo) +
    "</div>"
  );
}

/** Modalidad de contratación: solo este trayecto, o ida y vuelta vinculada por una oferta. */
function modalityMarkup() {
  const s = state.optionSession,
    d = state.optionDraft,
    box = (legend, body) =>
      '<fieldset class="price-conditions offer-box"><legend>' +
      legend +
      "</legend>" +
      body +
      "</fieldset>";
  if (d.role === "return")
    return box(
      "Modalidad de contratación",
      '<p class="subtle">Opción de regreso de la oferta de ida y vuelta.</p>' +
        standaloneCheck(d.metadata.standalone),
    );
  const roundtrip = s.modality === "roundtrip",
    own = d.from.name + " → " + d.to.name;
  return box(
    "Modalidad de contratación",
    select("modality", "Modalidad de contratación", s.modality, MODALITY) +
      (roundtrip
        ? '<p class="subtle">Opción de ida: <strong>' +
          esc(own) +
          '</strong> · precio individual <output id="offer-out-fare"></output></p>' +
          standaloneCheck(d.metadata.standalone) +
          select("returnOption", "Opción de regreso", s.partner, partnerChoices(), "required") +
          (s.partner && s.partner !== NEW
            ? '<input type="hidden" name="partnerShown" value="1"><label class="inline-check"><input id="f-partnerStandalone" type="checkbox" name="partnerStandalone" ' +
              (s.partnerStandalone ? "checked" : "") +
              "> Se puede contratar por separado (regreso)</label>"
            : "") +
          '<p class="subtle">Precio individual del regreso <output id="offer-back-fare"></output></p>' +
          inputNum(
            "jointPrice",
            "Precio conjunto (" + state.trip.currency + ")",
            s.offer.price,
            "required",
          ) +
          select("jointBasis", "Unidad del precio conjunto", s.offer.priceBasis, {
            person: "Por persona",
            group: "Grupo completo",
          }) +
          field(
            "jointUrl",
            "URL de la oferta conjunta",
            s.offer.url,
            "url",
            'maxlength="' + M.MAX_URL_LENGTH + '"',
          ) +
          textArea("jointNotes", "Condiciones de la oferta", s.offer.notes) +
          '<div class="price-table"><div class="price-table-row"><span>Contratación por separado</span><output id="offer-individual" class="calculated-value">—</output><span class="calculated-basis">Grupo completo</span></div>' +
          '<div class="price-table-row"><span>Precio conjunto</span><output id="offer-joint" class="calculated-value">—</output><span class="calculated-basis">Grupo completo</span></div>' +
          '<div class="price-table-row"><span>Ahorro</span><output id="offer-savings" class="calculated-value">—</output><span class="calculated-basis">Grupo completo</span></div></div>'
        : ""),
  );
}

function conditionsMarkup(d) {
  const fields = Object.entries(FARE_FIELDS).map(([k, label]) =>
    textArea("term-" + k, label, d.terms[k]),
  );
  return (
    '<fieldset class="price-conditions"><legend>Condiciones de la tarifa</legend>' +
    grid(...fields) +
    textArea("notes", "Notas de la opción", d.metadata.notes) +
    '</fieldset><fieldset class="price-conditions"><legend>Enlaces guardados</legend>' +
    d.links
      .map(
        (link, i) =>
          '<div class="link-row">' +
          field(
            "linkLabel-" + i,
            "Nombre del enlace",
            link.label,
            "text",
            'required maxlength="' + NAME_LIMIT + '" placeholder="Ver oferta"',
          ) +
          field(
            i ? "linkUrl-" + i : "url",
            "Dirección web",
            link.url,
            "url",
            'required maxlength="' + M.MAX_URL_LENGTH + '" placeholder="https://…"',
          ) +
          action("Eliminar", "link-remove", { index: i }, "delete") +
          "</div>",
      )
      .join("") +
    button("+ Añadir enlace", "link-add") +
    "</fieldset>"
  );
}
function optionPriceMarkup() {
  const m = state.optionDraft.metadata;
  return (
    modalityMarkup() +
    '<fieldset class="price-conditions"><legend>Reserva y condiciones</legend><div class="price-table"><div class="price-table-row"><span>Otros gastos</span>' +
    inputNum("extraPrice", "Importe", m.extraPrice) +
    '<span class="calculated-basis">Grupo completo</span></div>' +
    '<div class="price-table-row"><span>Hoteles independientes de la opción</span><output class="calculated-value" id="separate-hotel-cost">—</output><span class="calculated-basis">Grupo completo</span></div></div>' +
    '<div class="connection-min">' +
    field(
      "minConnection",
      "Tiempo mínimo entre trayectos (min)",
      m.minConnection,
      "number",
      'required min="0" max="1440" step="1"',
    ) +
    "</div>" +
    "</fieldset>" +
    conditionsMarkup(state.optionDraft) +
    '<div class="option-cost-total"><div><span>Total del grupo</span><strong id="option-cost-total">—</strong></div><div><span>Media por persona</span><strong id="option-cost-average">—</strong></div></div>'
  );
}
