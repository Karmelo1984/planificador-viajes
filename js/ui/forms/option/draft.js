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
import { saveOptionDraft } from "./save.js";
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

function newDraftSegment(stage, previous = null) {
  return Object.assign(M.newSegment(), {
    origin: previous?.destination || stage.origin,
    originCountry: previous?.destinationCountry || stage.originCountry,
    departZone:
      previous?.arriveZone ||
      resolveZone(
        previous?.destinationCountry || stage.originCountry,
        previous?.destination || stage.origin,
      ),
    originStation: previous?.destinationStation || "",
    destination: stage.destination,
    destinationCountry: stage.destinationCountry,
    arriveZone: resolveZone(stage.destinationCountry, stage.destination),
  });
}

export function editOption(stage, original = null) {
  const fresh = !original,
    opt = original || M.newOption("");
  const segments = opt.segments.length ? opt.segments : [newDraftSegment(stage)];
  state.optionDraft = {
    stage,
    original,
    opt,
    metadata: {
      name: opt.name,
      extraPrice: opt.extraPrice ?? "",
      minConnection: opt.minConnection,
      notes: opt.notes,
      url: opt.url || "",
    },
    entries: segments.map((t, i) => makeDraftEntry(t, "t" + i)),
    next: segments.length,
    openKey: "t0",
    tab: "transport",
  };
  openDialog(fresh ? "Nueva opción" : "Editar opción", optionDraftMarkup(), saveOptionDraft, true);
  for (const entry of state.optionDraft.entries) temporalControls(entry.key);
  refreshLive(false);
}

export function refreshDraft(action, ids = {}) {
  const d = state.optionDraft;
  if (!d) return;
  captureOptionDraft(new FormData($("dialog-form")));
  const i = d.entries.findIndex((e) => e.key === ids.key),
    entry = d.entries[i],
    stop = entry?.stops[Number(ids.index)];
  if (action === "draft-tab") {
    d.tab = ids.tab;
  } else if (action === "draft-select") {
    d.openKey = ids.key;
  } else if (action === "draft-add") {
    if (d.entries.length >= MAX_SEGMENTS_PER_OPTION) {
      notify("Máximo 100 trayectos por opción.");
      return;
    }
    const added = makeDraftEntry(newDraftSegment(d.stage, d.entries.at(-1)?.raw), "t" + d.next++);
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
    if (entry.stops.length && !confirm("¿Eliminar las escalas registradas y sus hoteles?")) return;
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
    if (stop.hotel && !confirm("¿Eliminar esta escala y su alojamiento?")) return;
    entry.stops.splice(Number(ids.index), 1);
  } else if (entry && action === "stop-hotel" && stop) {
    if (stop.hotel) {
      if (!confirm("¿Eliminar el alojamiento de esta escala?")) {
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
      !confirm(
        "Sustituir el suplemento anterior por los precios por bulto. El importe anterior no se sumará. ¿Continuar?",
      )
    )
      return;
    entry.historicSurcharge = null;
  }
  redrawOption();
  $("form-error").hidden = true;
  if (action === "draft-tab") $("option-tab-" + d.tab)?.focus?.();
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
