/** Viaje tal como lo ve el motor: criterios del comparador y ámbito (viaje completo o un tramo). */
import { requiredStops, stayKey } from "./places.js";

/** Viaje que consume el motor: criterios del comparador aplicados y, si procede, un solo tramo. */
export function analysisTrip(trip, scope = "all") {
  const f = trip.filters,
    stops = trip.route.stops.map((s, i) => ({
      ...s,
      minNights: i ? f.stays[stayKey(s)] || 0 : 0,
    })),
    full = { ...trip, route: { ...trip.route, stops, minConnection: f.minConnection } },
    leg = scope === "all" ? null : Number(scope),
    all = requiredStops(full.route),
    partial = leg !== null && !!all[leg + 1];
  if (!partial) return full;
  return {
    ...full,
    partial: true,
    route: { ...full.route, kind: "oneway", stops: [all[leg], all[leg + 1]] },
    // Una opción que solo se vende dentro de una oferta posterior cuenta como condicional.
    connections: trip.connections.map((c) => ({
      ...c,
      options: c.options.map((o) =>
        o.standalone ? o : { ...o, standalone: true, conditional: true },
      ),
    })),
  };
}
