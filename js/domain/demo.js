/** Viaje de ejemplo ficticio: ninguna compañía, precio ni horario es un servicio confirmado. */
import {
  newBag,
  newConnection,
  newLocation,
  newOffer,
  newOption,
  newRoute,
  newSchedule,
  newSegment,
  newTrip,
} from "./factories.js";
import { GEO } from "./countries.js";
import { addDays, today } from "./time.js";
import { node } from "./places.js";
import { syncTrip } from "./sync.js";

export function demoTrip(now = new Date()) {
  const t = newTrip();
  Object.assign(t, {
    title: "Valencia · Seúl · Tokio",
    travelers: 2,
    demo: true,
    notes: "Escenario ficticio de demostración: compañías, precios y horarios son simulados.",
  });
  const place = (name, city, country, type) => {
    const l = newLocation(name, city, country, type, GEO.cityZone(country, city));
    t.locations.push(l);
    return l;
  };
  const home = place("Casa", "Valencia", "ES", "home"),
    sorolla = place("Joaquín Sorolla", "Valencia", "ES", "train"),
    atocha = place("Atocha", "Madrid", "ES", "train"),
    barajas = place("Barajas T4", "Madrid", "ES", "airport"),
    vlc = place("Aeropuerto VLC", "Valencia", "ES", "airport"),
    zrh = place("Aeropuerto ZRH", "Zúrich", "CH", "airport"),
    icn = place("Incheon", "Seúl", "KR", "airport"),
    nrt = place("Narita", "Tokio", "JP", "airport");
  const start = addDays(today("", now), 60);
  const bags = () => ({
    personal: { ...newBag(), included: 1 },
    cabin: { ...newBag(), included: 1 },
    checked: { ...newBag(), included: 1 },
    special: newBag(),
  });
  function connect(from, to, ...options) {
    const c = newConnection(from.id, to.id);
    c.options = options;
    t.connections.push(c);
  }
  function option(name, segments, schedule, extra = {}) {
    return Object.assign(newOption(name), extra, {
      segments: segments.map((s) => Object.assign(newSegment(), { bags: bags() }, s)),
      schedule: { ...newSchedule(), ...schedule },
    });
  }
  const regular = (duration, frequency, from = "05:30", to = "23:30") => ({
    type: "regular",
    days: [1, 2, 3, 4, 5, 6, 0],
    from,
    to,
    frequency,
    duration,
  });
  const demand = (duration, wait = 10) => ({ type: "demand", duration, wait });
  const ride = (mode, company, basePrice, priceBasis = "person", more = {}) => ({
    mode,
    company,
    basePrice,
    priceBasis,
    ...more,
  });
  const unknownBags = () => ({ ...bags(), checked: newBag() });
  const taxi = (price, duration) =>
    option("Taxi", [ride("taxi", "", price, "group", { bags: unknownBags() })], demand(duration));
  const timed = (day, depart, arrive) => ({
    depart: addDays(start, day) + "T" + depart,
    arrive: addDays(start, day + (arrive < depart ? 1 : 0)) + "T" + arrive,
  });
  const flight = (name, company, price, times, extra) =>
    option(
      name,
      [ride("flight", company, price, "person", times)],
      {},
      {
        boardingMargin: 60,
        ...extra,
      },
    );

  connect(
    home,
    sorolla,
    taxi(12, 15),
    option("Metro", [ride("metro", "Metrovalencia", 1.5)], regular(25, 10)),
  );
  connect(
    home,
    vlc,
    taxi(22, 25),
    option("Metro", [ride("metro", "Metrovalencia", 3.9)], regular(30, 12)),
  );
  connect(
    sorolla,
    atocha,
    option("AVE", [ride("train", "Renfe", 45, "person", timed(0, "07:00", "08:55"))]),
    option("OUIGO", [ride("train", "OUIGO", 29, "person", timed(0, "08:10", "10:05"))]),
  );
  connect(
    atocha,
    barajas,
    option("Cercanías", [ride("train", "Renfe", 3)], regular(40, 20)),
    taxi(33, 25),
    option(
      "Metro + Autobús",
      [
        ride("metro", "Metro de Madrid", 5, "person", {
          destination: "Madrid",
          destinationCountry: "ES",
          arriveZone: "Europe/Madrid",
          destinationStation: "Avenida de América",
        }),
        ride("bus", "EMT", 0, "person", {
          origin: "Madrid",
          originCountry: "ES",
          departZone: "Europe/Madrid",
          originStation: "Avenida de América",
        }),
      ],
      regular(55, 10),
    ),
  );
  connect(barajas, icn, flight("Avión", "Aerolínea B", 455, timed(0, "14:00", "10:30")));
  connect(vlc, zrh, flight("Avión", "Aerolínea H", 85, timed(0, "09:00", "11:10")));
  connect(zrh, icn, flight("Avión", "Aerolínea H", 390, timed(0, "13:30", "08:30")));
  // El vuelo nocturno llega al día siguiente en hora local de Seúl.
  for (const c of t.connections.filter((x) => x.toId === icn.id))
    for (const o of c.options)
      o.segments[0].arrive = addDays(start, 1) + o.segments[0].arrive.slice(10);
  connect(vlc, icn, flight("Vuelo directo", "Aerolínea A", 610, timed(0, "12:00", "13:00")));
  t.connections.at(-1).options[0].segments[0].arrive = addDays(start, 1) + "T08:00";
  const outbound = t.connections.at(-1).options[0];
  // Seúl → Tokio: un vuelo con maleta facturada incluida y otro barato sin ella.
  const lowCost = flight("Low cost", "Aerolínea L", 140, timed(4, "09:30", "11:45"));
  for (const seg of lowCost.segments) {
    seg.bags.checked = { ...newBag(), included: 0, added: 1, extraPrice: 45 };
    seg.bags.cabin = { ...newBag(), included: 0 };
  }
  connect(icn, nrt, flight("Directo", "Aerolínea C", 180, timed(4, "10:00", "12:15")), lowCost);
  // Tokio → Valencia: la maleta facturada de la segunda opción está sin confirmar.
  const inbound = flight("Directo", "Aerolínea A", 640, timed(9, "12:00", "18:00"));
  const cheaper = flight("Con escala", "Aerolínea H", 590, timed(9, "10:00", "19:30"));
  cheaper.segments[0].bags.checked = newBag();
  connect(nrt, vlc, inbound, cheaper);
  // Oferta de ida y vuelta: el vuelo de ida y el de regreso, más baratos juntos.
  const offer = newOffer([outbound.id, inbound.id]);
  Object.assign(offer, {
    price: 1150,
    notes: "Oferta ficticia: solo válida si se contratan ambos vuelos.",
  });
  t.offers.push(offer);
  t.route = {
    ...newRoute(),
    stops: [node("Valencia", "ES"), node("Seúl", "KR"), node("Tokio", "JP")],
  };
  // Criterios de ejemplo: una maleta facturada y un bulto personal por persona, y estancias mínimas.
  Object.assign(t.filters, {
    requirements: { personal: 1, cabin: 0, checked: 1, special: 0 },
    stays: { "KR|seul": 2, "JP|tokio": 5 },
  });
  return syncTrip(t);
}
