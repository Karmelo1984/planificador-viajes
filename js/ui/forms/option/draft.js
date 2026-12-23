import { RESERVATION } from "../../../constants/itinerary.js";
import { ask } from "../../components/confirm.js";
/** Editor de opción: apertura y cambios del borrador. */
import {
  MAX_PIECE_PRICES,
  MAX_SEGMENTS_PER_OPTION,
  MAX_STOPS_PER_SEGMENT,
} from "../../../constants/limits.js";
import * as M from "../../../domain/index.js";
import { $ } from "../../utils/dom.js";
import { state } from "../../state/state.js";
import { notify } from "../../components/notify.js";
import { openDialog } from "../../components/dialog.js";
import { SEGMENT_FIELDS } from "../../../constants/forms.js";
import { optionDraftMarkup, redrawOption, refreshLive } from "./markup.js";
import { bagFromRaw } from "./baggage.js";
import { optionCheck, saveOptionDraft } from "./save.js";
import { endpointDraft, endpointLocation, findLocation, newSession } from "./session.js";
import { captureOptionDraft, resolveZone } from "./draft-data.js";
import { temporalControls } from "../temporal.js";

function makeDraftEntry(segment, key) {
  const raw = Object.fromEntries(SEGMENT_FIELDS.map((k) => [k, segment[k] ?? ""]));
  raw.departZone = resolveZone(raw.originCountry, raw.origin, raw.departZone);
  raw.arriveZone = resolveZone(raw.destinationCountry, raw.destination, raw.arriveZone);
  for (const side of ["depart", "arrive"]) {
    raw[side + "Hour"] = raw[side].slice(11, 13) || "00";
    raw[side + "Minute"] = raw[side].slice(14, 16) || "00";
  }
  for (const k of Object.keys(M.BAGS)) {
    for (const field of Object.keys(M.newBag()))
      raw["bag-" + k + "-" + field] =
        field === "piecePrices"
          ? segment.bags[k]?.piecePrices || null
          : (segment.bags[k]?.[field] ?? (field === "addedGroup" ? 0 : ""));
    raw["bag-" + k + "-admission"] = M.bagAdmission(segment.bags[k] ?? M.newBag());
    raw["bag-" + k + "-maxEnabled"] =
      segment.bags[k]?.max !== null && segment.bags[k]?.max !== undefined;
  }
  const stops = (segment.stops || []).map((x) => ({
    ...x,
    hours: x.minutes === null ? "" : Math.floor(x.minutes / 60),
    minutes: x.minutes === null ? "" : x.minutes % 60,
    hotel: x.hotel ? { ...x.hotel } : null,
  }));
  return { key, segment, raw, stops, historicSurcharge: segment.historicSurcharge };
}

function newDraftSegment(d, previous = null) {
  const { from, to } = d,
    origin = previous
      ? {
          city: previous.destination,
          country: previous.destinationCountry,
          zone: previous.arriveZone,
          station: previous.destinationStation,
        }
      : { city: from.city, country: from.country, zone: from.zone, station: "" };
  return Object.assign(M.newSegment(), {
    origin: origin.city,
    originCountry: origin.country,
    departZone: origin.zone || resolveZone(origin.country, origin.city),
    originStation: origin.station,
    destination: to.city,
    destinationCountry: to.country,
    arriveZone: to.zone || resolveZone(to.country, to.city),
  });
}

/** El primer origen y el último destino son siempre los de las ubicaciones de la conexión. */
export function lockEndpoints(d = state.optionDraft) {
  const first = d.entries[0].raw,
    last = d.entries.at(-1).raw,
    set = (raw, location, keys) => {
      const [city, country, station, zone] = keys;
      raw[city] = location.city;
      raw[country] = location.country;
      if (location.zone) raw[zone] = location.zone;
      if (!location.provisional) raw[station] = location.name;
    };
  set(first, d.from, ["origin", "originCountry", "originStation", "departZone"]);
  set(last, d.to, ["destination", "destinationCountry", "destinationStation", "arriveZone"]);
}

/** Borrador de una opción de la sesión (la de ida o la de regreso). */
function buildDraft(connection, from, to, original, role) {
  const opt = original || M.newOption(""),
    s = opt.schedule,
    d = {
      role,
      connection,
      from,
      to,
      original,
      opt,
      terms: { ...opt.terms },
      links: [
        ...(opt.url ? [{ label: opt.linkName || RESERVATION, url: opt.url }] : []),
        ...(opt.links || []).map((l) => ({ ...l })),
      ],
      metadata: {
        name: opt.name,
        extraPrice: opt.extraPrice ?? "",
        minConnection: opt.minConnection,
        boardingMargin: opt.boardingMargin,
        scheduleType: s.type,
        scheduleFrom: s.from,
        scheduleTo: s.to,
        frequency: s.frequency ?? "",
        scheduleDuration: s.duration ?? "",
        wait: s.wait ?? "",
        notes: opt.notes,
        url: opt.url || "",
        standalone: opt.standalone,
      },
      days: s.days.length ? [...s.days] : Object.keys(M.WEEKDAYS).map(Number),
      next: 0,
      openKey: "t0",
      tab: "transport",
    },
    segments = opt.segments.length ? opt.segments : [newDraftSegment({ from, to })];
  d.entries = segments.map((t, i) => makeDraftEntry(t, "t" + i));
  d.next = segments.length;
  lockEndpoints(d);
  return d;
}

/** Conexión nueva con la ubicación de origen y de destino ya existentes o creadas en la sesión. */
export function editOption(connection, original = null, created = []) {
  const session = newSession(created, original);
  state.optionSession = session;
  session.primary = buildDraft(
    connection,
    findLocation(connection.fromId),
    findLocation(connection.toId),
    original,
    "outbound",
  );
  state.optionDraft = session.primary;
  openDialog(
    original ? "Editar opción" : "Nueva opción",
    optionDraftMarkup(),
    saveOptionDraft,
    true,
    optionCheck,
  );
  for (const entry of session.primary.entries) temporalControls(entry.key);
  refreshLive(false);
}

/** Pasa de la opción de ida a la de regreso (que se crea al primer uso) y viceversa. */
function switchDraft(role) {
  const s = state.optionSession;
  if (role === "return" && !s.ret) {
    const { to: from, from: to } = s.primary;
    s.ret = buildDraft(M.newConnection(from.id, to.id), from, to, null, "return");
    s.ret.endpoint = endpointDraft(s.primary);
  }
  state.optionDraft = role === "return" ? s.ret : s.primary;
  redrawOption();
  $("dialog-body").scrollTop = 0;
}

/** Extremos elegidos del regreso: se reflejan en su conexión y en sus trayectos. */
function applyReturnEndpoints(d) {
  d.from = endpointLocation(d.endpoint, "from");
  d.to = endpointLocation(d.endpoint, "to");
  d.connection = { ...d.connection, fromId: d.from.id, toId: d.to.id };
  lockEndpoints(d);
}

export async function refreshDraft(action, ids = {}) {
  const d = state.optionDraft;
  if (!d) return;
  captureOptionDraft(new FormData($("dialog-form")));
  const i = d.entries.findIndex((e) => e.key === ids.key),
    entry = d.entries[i],
    stop = entry?.stops[Number(ids.index)];
  if (action === "link-add") {
    d.links.push({ label: "", url: "" });
  } else if (action === "link-remove") {
    d.links.splice(Number(ids.index), 1);
    d.metadata.url = d.links[0]?.url || "";
  } else if (action === "draft-tab") {
    d.tab = ids.tab;
  } else if (action === "draft-select") {
    d.openKey = ids.key;
  } else if (action === "draft-pair") {
    switchDraft(ids.role);
    $("form-error").hidden = true;
    return;
  } else if (action === "draft-bag") {
    // La admisión ya se ha leído del formulario: solo hay que redibujar la categoría.
  } else if (action === "draft-modality") {
    // La modalidad, el regreso o su disponibilidad ya se han leído del formulario.
  } else if (action === "draft-endpoint") {
    applyReturnEndpoints(d);
  } else if (action === "draft-add") {
    if (d.entries.length >= MAX_SEGMENTS_PER_OPTION) {
      notify("Máximo 100 trayectos por opción.");
      return;
    }
    const added = makeDraftEntry(newDraftSegment(d, d.entries.at(-1)?.raw), "t" + d.next++);
    d.entries.push(added);
    d.openKey = added.key;
  } else if (action === "draft-remove" && i >= 0 && d.entries.length > 1) {
    d.entries.splice(i, 1);
    d.openKey = d.entries[Math.min(i, d.entries.length - 1)].key;
  } else if (action === "draft-move" && i >= 0) {
    const j = i + Number(ids.delta);
    if (j < 0 || j >= d.entries.length) return;
    [d.entries[i], d.entries[j]] = [d.entries[j], d.entries[i]];
    d.openKey = d.entries[j].key;
  } else if (entry && action === "stop-none") {
    if (
      entry.stops.length &&
      !(await ask("¿Eliminar las escalas registradas y sus hoteles?", "Eliminar"))
    )
      return;
    entry.stops = [];
  } else if (
    entry &&
    (action === "stop-add" || (action === "stop-enable" && !entry.stops.length))
  ) {
    if (entry.stops.length >= MAX_STOPS_PER_SEGMENT) {
      notify("Máximo 100 escalas por trayecto.");
      return;
    }
    entry.stops.push({ ...M.newLayover(), hours: "", minutes: "" });
  } else if (entry && action === "stop-remove" && stop) {
    if (stop.hotel && !(await ask("¿Eliminar esta escala y su alojamiento?", "Eliminar"))) return;
    entry.stops.splice(Number(ids.index), 1);
  } else if (entry && action === "stop-hotel" && stop) {
    if (stop.hotel) {
      if (!(await ask("¿Eliminar el alojamiento de esta escala?", "Eliminar"))) {
        redrawOption();
        return;
      }
      stop.hotel = null;
    } else stop.hotel = { ...M.newHotel(), city: stop.city, location: "transit" };
  } else if (entry && action === "bag-max") {
    const p = "bag-" + ids.bag + "-";
    entry.raw[p + "maxEnabled"] = !entry.raw[p + "maxEnabled"];
    if (!entry.raw[p + "maxEnabled"]) entry.raw[p + "max"] = "";
  } else if (entry && action === "bag-piece-prices") {
    const p = "bag-" + ids.bag + "-",
      b = bagFromRaw(entry.raw, ids.bag),
      n = M.bagCounts(b, state.trip.travelers).extras;
    entry.raw[p + "piecePrices"] = Array.isArray(b.piecePrices)
      ? null
      : Array.from(
          { length: Math.min(n || 0, MAX_PIECE_PRICES) },
          () => entry.raw[p + "extraPrice"],
        );
  } else if (entry && action === "bag-split-surcharge") {
    if (
      !(await ask(
        "Sustituir el suplemento anterior por los precios por bulto. El importe anterior no se sumará. ¿Continuar?",
      ))
    )
      return;
    entry.historicSurcharge = null;
  }
  lockEndpoints();
  redrawOption();
  $("form-error").hidden = true;
  if (ids.focus) $("f-" + ids.focus)?.focus?.();
  if (action === "draft-tab") $("option-tab-" + d.tab)?.focus?.();
  else if (action === "draft-schedule") $("f-scheduleType")?.focus?.();
  else if (action === "bag-max" || action === "bag-piece-prices" || action === "stop-hotel")
    $("dialog-body")
      .querySelector?.(
        '[data-action="' +
          action +
          '"][data-key="' +
          ids.key +
          '"]' +
          (ids.bag ? '[data-bag="' + ids.bag + '"]' : '[data-index="' + ids.index + '"]'),
      )
      ?.focus();
}
