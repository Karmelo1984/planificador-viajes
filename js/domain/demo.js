/** Viajes de ejemplo ficticios. */
import { GEO } from "./countries.js";
import { BAGS } from "../constants/baggage.js";
import {
  newBag,
  newHotel,
  newLayover,
  newOption,
  newSegment,
  newRoute,
  newStage,
  newTrip,
} from "./factories.js";
import { splitStation } from "./utils.js";
import { addDays, effectiveOffset, gapMinutes, nights, today } from "./time.js";
import { node } from "./places.js";

const COUNTRIES = {
  Valencia: "ES",
  Madrid: "ES",
  Seúl: "KR",
  Tokio: "JP",
  Estambul: "TR",
  Helsinki: "FI",
  París: "FR",
  Pekín: "CN",
  Zúrich: "CH",
};

function setOffsets(seg) {
  seg.departOffset = effectiveOffset(seg, "depart");
  seg.arriveOffset = effectiveOffset(seg, "arrive");
}

export function demoTrip(now = new Date()) {
  const t = newTrip();
  Object.assign(t, {
    title: "Valencia · Seúl · Tokio",
    travelers: 2,
    demo: true,
    notes:
      "Ejemplo de planificación multidestino. Los precios, horarios y compañías son simulados.",
  });
  const make = (from, to) => {
    const s = newStage(from, to, COUNTRIES[from], COUNTRIES[to]);
    t.stages.push(s);
    return s;
  };
  const stage1 = make("Valencia", "Seúl"),
    stage2 = make("Seúl", "Tokio"),
    stage3 = make("Tokio", "Valencia");
  function option(stage, name, segments, extra = 0) {
    const o = newOption(name);
    o.extraPrice = extra;
    o.segments = segments.map((x) =>
      Object.assign(
        newSegment(),
        {
          bags: {
            personal: { ...newBag(), included: 1 },
            cabin: { ...newBag(), included: 1 },
            checked: { ...newBag(), included: 1 },
            special: newBag(),
          },
        },
        x,
      ),
    );
    stage.options.push(o);
  }
  option(stage1, "Vía Estambul", [
    {
      company: "Aerolínea A",
      origin: "Valencia (VLC)",
      destination: "Estambul (IST)",
      depart: "2027-02-18T12:00",
      arrive: "2027-02-18T18:00",
      departOffset: "+01:00",
      arriveOffset: "+03:00",
      basePrice: 135,
    },
    {
      company: "Aerolínea A",
      origin: "Estambul (IST)",
      destination: "Seúl (ICN)",
      depart: "2027-02-18T21:00",
      arrive: "2027-02-19T13:00",
      departOffset: "+03:00",
      arriveOffset: "+09:00",
      basePrice: 375,
    },
  ]);
  option(stage1, "Vía Madrid", [
    {
      mode: "train",
      company: "Operador ferroviario",
      origin: "Valencia",
      destination: "Madrid Chamartín",
      depart: "2027-02-18T08:30",
      arrive: "2027-02-18T10:30",
      departOffset: "+01:00",
      arriveOffset: "+01:00",
      basePrice: 35,
    },
    {
      mode: "bus",
      company: "Bus aeropuerto",
      origin: "Madrid Chamartín",
      destination: "Madrid (MAD)",
      depart: "2027-02-18T11:00",
      arrive: "2027-02-18T11:45",
      departOffset: "+01:00",
      arriveOffset: "+01:00",
      basePrice: 5,
    },
    {
      company: "Aerolínea B",
      origin: "Madrid (MAD)",
      destination: "Seúl (ICN)",
      depart: "2027-02-18T15:00",
      arrive: "2027-02-19T12:00",
      departOffset: "+01:00",
      arriveOffset: "+09:00",
      basePrice: 455,
    },
  ]);
  option(stage2, "Vuelo directo, con maleta", [
    {
      company: "Aerolínea C",
      origin: "Seúl (ICN)",
      destination: "Tokio (NRT)",
      depart: "2027-02-22T09:00",
      arrive: "2027-02-22T11:30",
      departOffset: "+09:00",
      arriveOffset: "+09:00",
      basePrice: 130,
    },
  ]);
  option(stage2, "Tarifa básica + equipaje", [
    {
      company: "Aerolínea D",
      origin: "Seúl (GMP)",
      destination: "Tokio (HND)",
      depart: "2027-02-22T14:00",
      arrive: "2027-02-22T16:20",
      departOffset: "+09:00",
      arriveOffset: "+09:00",
      basePrice: 78,
      bags: {
        personal: { included: 1, added: 0 },
        cabin: { included: 0, added: 0 },
        checked: { included: 0, added: 1, extraPrice: 40 },
      },
    },
  ]);
  option(stage3, "Vía Helsinki", [
    {
      company: "Aerolínea E",
      origin: "Tokio (HND)",
      destination: "Helsinki (HEL)",
      depart: "2027-03-04T22:00",
      arrive: "2027-03-05T05:30",
      departOffset: "+09:00",
      arriveOffset: "+02:00",
      basePrice: 450,
    },
    {
      company: "Aerolínea E",
      origin: "Helsinki (HEL)",
      destination: "Valencia (VLC)",
      depart: "2027-03-05T09:00",
      arrive: "2027-03-05T12:40",
      departOffset: "+02:00",
      arriveOffset: "+01:00",
      basePrice: 135,
    },
  ]);
  option(stage3, "Vía París", [
    {
      company: "Aerolínea F",
      origin: "Tokio (HND)",
      destination: "París (CDG)",
      depart: "2027-03-04T09:00",
      arrive: "2027-03-04T16:00",
      departOffset: "+09:00",
      arriveOffset: "+01:00",
      basePrice: 475,
    },
    {
      company: "Aerolínea F",
      origin: "París (CDG)",
      destination: "Valencia (VLC)",
      depart: "2027-03-04T19:00",
      arrive: "2027-03-04T21:00",
      departOffset: "+01:00",
      arriveOffset: "+01:00",
      basePrice: 100,
    },
  ]);
  option(stage3, "Vía Pekín y Zúrich", [
    {
      company: "Aerolínea G",
      origin: "Tokio (NRT)",
      destination: "Pekín (PEK)",
      depart: "2027-03-04T10:00",
      arrive: "2027-03-04T13:30",
      departOffset: "+09:00",
      arriveOffset: "+08:00",
      basePrice: 108,
    },
    {
      company: "Aerolínea H",
      origin: "Pekín (PEK)",
      destination: "Zúrich (ZRH)",
      depart: "2027-03-04T23:30",
      arrive: "2027-03-05T05:30",
      departOffset: "+08:00",
      arriveOffset: "+01:00",
      basePrice: 350,
    },
    {
      company: "Aerolínea I",
      origin: "Zúrich (ZRH)",
      destination: "Valencia (VLC)",
      depart: "2027-03-05T10:00",
      arrive: "2027-03-05T12:15",
      departOffset: "+01:00",
      arriveOffset: "+01:00",
      basePrice: 84,
    },
  ]);
  for (const o of stage1.options)
    o.hotels.push(
      Object.assign(newHotel(), {
        name: "Hotel de ejemplo en Seúl",
        city: "Seúl",
        checkin: "2027-02-19",
        checkout: "2027-02-22",
        price: 75,
        basis: "night",
      }),
    );
  for (const o of stage2.options)
    o.hotels.push(
      Object.assign(newHotel(), {
        name: "Hotel de ejemplo en Tokio",
        city: "Tokio",
        checkin: "2027-02-22",
        checkout: "2027-03-04",
        price: 92,
        basis: "night",
      }),
    );
  for (const stage of t.stages)
    for (const option of stage.options)
      for (const seg of option.segments) {
        for (const [place, station] of [
          ["origin", "originStation"],
          ["destination", "destinationStation"],
        ]) {
          const parts = splitStation(seg[place]);
          if (parts) {
            seg[place] = parts.city;
            seg[station] = parts.station;
          } else if (seg[place] === "Madrid Chamartín") {
            seg[place] = "Madrid";
            seg[station] = "Chamartín";
          } else if (seg.mode === "train" && seg[place] === "Valencia")
            seg[station] = "Joaquín Sorolla";
        }
        for (const k of Object.keys(BAGS)) seg.bags[k] = { ...newBag(), ...seg.bags[k] };
        if (seg.mode === "flight") seg.fare = "Económica";
      }
  for (const stage of t.stages)
    for (const option of stage.options)
      for (const seg of option.segments) {
        seg.originCountry = COUNTRIES[seg.origin];
        seg.destinationCountry = COUNTRIES[seg.destination];
        seg.departZone = GEO.cityZone(seg.originCountry, seg.origin);
        seg.arriveZone = GEO.cityZone(seg.destinationCountry, seg.destination);
        setOffsets(seg);
      }
  t.route = {
    ...newRoute(),
    stops: [node("Valencia", "ES"), node("Seúl", "KR", 2), node("Tokio", "JP", 5)],
  };
  const currentDay = today("", now),
    first = t.stages[0].options[0].segments[0].depart.slice(0, 10);
  if (first < currentDay) {
    const shift = nights(first, currentDay) + 30;
    const move = (d) => (d ? addDays(d.slice(0, 10), shift) + d.slice(10) : "");
    for (const stage of t.stages)
      for (const o of stage.options) {
        for (const seg of o.segments) {
          seg.depart = move(seg.depart);
          seg.arrive = move(seg.arrive);
          setOffsets(seg);
        }
        for (const h of o.hotels) {
          h.checkin = move(h.checkin);
          h.checkout = move(h.checkout);
        }
      }
  }
  t.selectedId = stage1.id;
  return t;
}

export function graphDemoTrip(now = new Date()) {
  const t = demoTrip(now),
    original = t.stages[0],
    edges = [];
  for (const o of original.options) {
    if (o.segments.every((s) => s.mode === "flight")) {
      const a = newStage(
        original.origin,
        original.destination,
        original.originCountry,
        original.destinationCountry,
      );
      const first = o.segments[0],
        last = o.segments.at(-1);
      // Fictitious single-ticket price; no separate purchase at the stopover.
      o.segments = [
        {
          ...first,
          destination: last.destination,
          destinationCountry: last.destinationCountry,
          destinationStation: last.destinationStation,
          arrive: last.arrive,
          arriveZone: last.arriveZone,
          arriveOffset: last.arriveOffset,
          basePrice: o.segments.reduce((sum, s) => sum + s.basePrice, 0),
          stops: o.segments.slice(0, -1).map((s, i) => ({
            ...newLayover(),
            city: s.destination,
            country: s.destinationCountry,
            station: s.destinationStation,
            minutes: gapMinutes(s, o.segments[i + 1]),
          })),
        },
      ];
      a.options.push(o);
      edges.push(a);
      continue;
    }
    const cut = o.segments.length - 1,
      early = o.segments.slice(0, cut),
      late = o.segments.slice(cut),
      mid = early.at(-1);
    const a = newStage(
      original.origin,
      mid.destination,
      original.originCountry,
      mid.destinationCountry,
    );
    const b = newStage(
      mid.destination,
      original.destination,
      mid.destinationCountry,
      original.destinationCountry,
    );
    const first = newOption(o.name + " · primer enlace"),
      last = newOption(o.name + " · llegada a Seúl");
    first.segments = early;
    last.segments = late;
    last.hotels = o.hotels;
    last.extraPrice = o.extraPrice;
    last.notes = o.notes;
    last.url = o.url;
    a.options.push(first);
    b.options.push(last);
    edges.push(a, b);
  }
  t.stages = [...edges, ...t.stages.slice(1)];
  t.selectedId = edges[0].id;
  return t;
}
