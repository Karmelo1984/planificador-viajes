/** Datos compartidos por el itinerario en pantalla y en el PDF. */
import * as M from "../../domain/index.js";
import { CLOCKS, FARE_FIELDS, RESERVATION } from "../../constants/itinerary.js";
import { MINUTES_PER_DAY, MINUTE_MS } from "../../constants/time.js";
import { count, date, duration, money, place, safeUrl } from "../utils/format.js";
import { costs } from "../components/html.js";

function stamp(segment, side, reference) {
  let value = segment[side],
    offset = M.effectiveOffset(segment, side);
  const instant = M.utcMillis(value, offset);
  if (reference && instant !== null) {
    const [target, key] = reference,
      zone = M.effectiveZone(target, key);
    if (zone) {
      value = M.localAt(instant, zone);
      offset = M.zoneCandidates(value, zone).find((c) => c.utc === instant)?.offset;
    } else {
      const fixed = M.effectiveOffset(target, key),
        minutes = M.offsetMinutes(fixed);
      if (minutes !== null) {
        offset = fixed;
        value = new Date(instant + minutes * MINUTE_MS).toISOString().split(".")[0].slice(0, -3);
      }
    }
  }
  const [day, hour] = value?.split("T") || [];
  return {
    day: day ? date(day) : "Sin fecha",
    hour: hour || "—",
    zone: offset ? "UTC" + offset : "UTC pendiente",
  };
}
export function clockPair(first, last, mode) {
  const ref = mode === "depart" ? [first, "depart"] : mode === "arrive" ? [last, "arrive"] : null;
  return [stamp(first, "depart", ref), stamp(last, "arrive", ref)];
}
export const when = (x) => [x.day, x.hour, x.zone].join(" · ");
function bagText(b) {
  if (!b || M.bagAdmission(b) !== "allowed")
    return b ? M.BAG_ADMISSION[M.bagAdmission(b)] : "Sin confirmar";
  const size = [b.heightCm, b.widthCm, b.lengthCm];
  return [
    b.included + " incl. por persona",
    b.added && "+" + b.added + " por persona",
    b.addedGroup && "+" + b.addedGroup + " para el grupo",
    b.max != null && "Máx. " + b.max,
    b.weightKg != null && b.weightKg + " kg",
    size.some((n) => n != null) && size.map((n) => n ?? "—").join(" × ") + " cm",
    b.dimensionsNote,
    b.piecePrices?.length
      ? "Extras por pieza " + b.piecePrices.map(money).join(", ")
      : b.extraPrice != null && "Extra " + money(b.extraPrice),
  ]
    .filter(Boolean)
    .join(" · ");
}
function elapsed(span) {
  if (span === null || span < MINUTES_PER_DAY) return duration(span);
  const rest = span % MINUTES_PER_DAY;
  return (
    count(Math.floor(span / MINUTES_PER_DAY), "día", "días") + (rest ? " " + duration(rest) : "")
  );
}
function movement(c) {
  if (c.travelOnly != null) return c.travelOnly;
  return c.estimated && c.option.segments.length === 1 && !c.first.stops?.length
    ? c.duration
    : null;
}
export function itineraryModel(trip, selection, mode) {
  const r = selection.combination,
    first = r.choices[0],
    last = r.choices.at(-1),
    [start, end] = clockPair(first.first, last.last, mode);
  const moving = r.choices.map(movement),
    stages = r.choices.map((c, i) => {
      const o = c.option,
        purchase = r.commercial.breakdown[i],
        offer = trip.offers.find((x) => x.id === purchase.offerId);
      const links = [],
        add = (url, label) => {
          const href = safeUrl(url);
          if (href && !links.some((l) => l.url === href && l.label === label))
            links.push({ url: href, label });
        };
      add(o.url, o.linkName || RESERVATION);
      for (const l of o.links || []) add(l.url, l.label);
      if (offer) add(offer.url, "Oferta conjunta");
      const notes = [o.notes],
        terms = Object.entries(FARE_FIELDS)
          .filter(([k]) => o.terms?.[k])
          .map(([k, label]) => [label, o.terms[k]]);
      terms.push([
        "Compra",
        offer
          ? "Oferta conjunta · " +
            money(r.commercial.offers.find((a) => a.id === offer.id)?.price ?? null) +
            " en total"
          : "Billete independiente",
      ]);
      if (offer?.notes) terms.push(["Oferta", offer.notes]);
      const services = o.segments.map((s, j, all) => {
        const seg = {
          ...s,
          ...(!j ? { depart: c.first.depart, departOffset: c.first.departOffset } : {}),
          ...(j === all.length - 1
            ? { arrive: c.last.arrive, arriveOffset: c.last.arriveOffset }
            : {}),
        };
        const [out, into] = clockPair(seg, seg, mode);
        add(s.url, "Trayecto " + (j + 1) + " · " + (s.company || M.MODES[s.mode]));
        if (s.notes) notes.push("Trayecto " + (j + 1) + " · " + s.notes);
        return {
          out,
          into,
          from: place(s.origin, s.originStation),
          to: place(s.destination, s.destinationStation),
          name: [M.MODES[s.mode], s.company, s.reference, s.fare].filter(Boolean).join(" · "),
          duration: duration(M.segmentDuration(seg) ?? (all.length === 1 ? c.duration : null)),
          price: offer ? "En oferta" : money(M.segmentCost(s, trip.travelers, trip.currency).total),
          bags: Object.entries(M.BAGS).map(([k, label]) => [label, bagText(s.bags[k])]),
          stops: (s.stops || []).map((x) =>
            [x.city, x.station, x.country && M.GEO.name(x.country), duration(x.minutes)]
              .filter(Boolean)
              .join(" · "),
          ),
          wait: j ? duration(M.gapMinutes(all[j - 1], s)) : null,
        };
      });
      const hotels = M.allHotels(o).map((h) => {
        add(h.url, h.name || "Alojamiento");
        return [
          h.name,
          h.city,
          date(h.checkin) + " – " + date(h.checkout),
          count(h.rooms, "habitación", "habitaciones"),
          money(M.hotelCost(h, trip.currency)),
          h.notes,
        ]
          .filter(Boolean)
          .join(" · ");
      });
      const t = r.transfers[i],
        next = r.choices[i + 1];
      const wait = !t
        ? null
        : t.mandatory
          ? (t.nights === null ? "Estancia pendiente" : count(t.nights, "noche", "noches")) +
            " en " +
            c.target.city +
            " · " +
            date(c.last.arrive) +
            " – " +
            date(next.first.depart)
          : "Transbordo en " +
            c.target.name +
            " · " +
            (t.wait === 0 ? "0 min de margen. Revisa la conexión." : duration(t.wait));
      return {
        name: c.origin.name + " → " + c.target.name,
        city: c.origin.city,
        destination: c.target.city,
        index: i + 1,
        subtitle:
          o.name +
          " · " +
          (c.estimated
            ? "Horario estimado"
            : c.timeUnverified
              ? "Horario pendiente"
              : "Horario confirmado"),
        price: offer ? "Oferta conjunta" : costs(c),
        perPerson: !offer && c.total != null ? money(c.total / trip.travelers) : "",
        duration: duration(c.duration),
        services,
        notes: notes.filter(Boolean).join("\n\n"),
        terms,
        hotels,
        links,
        wait,
        warning: !!t && !t.mandatory && (t.wait === 0 || t.wait === null),
        extras: [
          o.extraPrice && "Otros gastos " + money(o.extraPrice),
          c.baggageCost && "Equipaje " + money(c.baggageCost),
        ]
          .filter(Boolean)
          .join(" · "),
      };
    });
  const rows = [];
  const stop = (prev, next, stay) => {
    const a = prev?.target,
      b = next?.origin;
    rows.push([
      a?.city || b.city,
      [...new Set([a?.name, b?.name].filter(Boolean))].join(" / "),
      prev ? when(clockPair(prev.first, prev.last, mode)[1]) : "—",
      next ? when(clockPair(next.first, next.last, mode)[0]) : "—",
      stay,
    ]);
  };
  stop(null, first, "Origen");
  r.transfers.forEach((t, i) => {
    if (t.mandatory)
      stop(
        r.choices[i],
        r.choices[i + 1],
        t.nights === null ? "Pendiente" : count(t.nights, "noche", "noches"),
      );
  });
  stop(last, null, trip.route.kind === "roundtrip" && !selection.partial ? "Regreso" : "Destino");
  const total = costs(r),
    per = r.total === null ? "—" : money(r.total / trip.travelers),
    span = elapsed(M.spanMinutes(first.first, last.last));
  return {
    rows,
    stages,
    total,
    per,
    span,
    clock: CLOCKS[mode],
    local: mode === "local",
    roundtrip: trip.route.kind === "roundtrip" && !selection.partial,
    route: rows.map((x) => x[0]).join(" → "),
    travelers: count(trip.travelers, "viajero", "viajeros"),
    notes: trip.notes,
    partial: selection.partial,
    conditional: r.conditional,
    demo: trip.demo,
    endpoints: [
      ["Salida", place(first.origin.city, first.origin.name), when(start)],
      ["Llegada", place(last.target.city, last.target.name), when(end)],
    ],
    moving: moving.includes(null) ? "Sin calcular" : duration(moving.reduce((a, b) => a + b, 0)),
    estimated: r.estimated,
    transfers: M.transferCount(r),
  };
}
