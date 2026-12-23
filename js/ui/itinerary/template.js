import { PRINT, SITE_URL } from "../../constants/itinerary.js";
import { esc as e } from "../utils/format.js";

const badge = (s) => "<i>" + String(s.index).padStart(PRINT.numberWidth, "0") + "</i>";
const warning = (text, risk = false) =>
  '<div class="wait ' + (risk ? "warn" : "") + '">' + e(text) + "</div>";
export function footer(m, n, total) {
  return `<footer><span>Creado con <a href="${SITE_URL}">${SITE_URL}</a></span><span>${m.demo ? "Ejemplo ficticio · " : ""}Sin validez como billete</span><b>${n} / ${total}</b></footer>`;
}
export function header(m) {
  return `<header><b>Planificador de viajes &nbsp; / &nbsp; Itinerario ${m.partial ? "parcial" : "completo"}</b><span>${e(m.travelers)} · ${e(m.local ? "Horas locales" : m.clock)} · Precios del grupo</span></header>`;
}
function range(from, to) {
  const parse = (day) => new Date(day.split("/").reverse().join("-") + "T12:00:00Z");
  const a = parse(from.day),
    b = parse(to.day);
  if (isNaN(a) || isNaN(b)) return "Fechas pendientes";
  const fmt = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "UTC" });
  return fmt.format(a) === fmt.format(b)
    ? fmt.format(a)
    : "Del " + fmt.format(a) + " al " + fmt.format(b);
}
const start = (s) => s.services[0].out;
const end = (s) => s.services.at(-1).into;
export function overview(m) {
  return `<h1>${e(m.route)}</h1>${range(start(m.stages[0]), end(m.stages.at(-1)))} · ${m.partial ? "Tramo seleccionado" : m.roundtrip ? "Ida y vuelta" : "Solo ida"}
 <summary><div>Duración total<b>${e(m.span)}</b></div><div>Coste del grupo<b>${e(m.total)}</b></div><div>Por persona<b>${e(m.per)}</b></div></summary>`;
}
export function stops(rows) {
  const body = rows.map(([city, place, a, b, stay]) => {
    const zones = new Set();
    const short = (t) =>
      t
        .replace(/ · UTC(.+)$/, (_, z) => {
          zones.add(z);
          return "";
        })
        .replace(/^(\d+\/\d+)\/\d{4}/, "$1");
    return (
      "<tr>" +
      [city, place, short(a), short(b), [...zones].join(" / "), stay]
        .map((x) => "<td>" + e(x) + "</td>")
        .join("") +
      "</tr>"
    );
  });
  return `<article class="overview"><h2>Recorrido del viaje</h2><table><thead><tr>${PRINT.headings.map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${body.join("")}</tbody></table></article>`;
}
export function indexRow(s) {
  return `<div class="trip">${badge(s)}<div><b>${e(s.name)}</b><br><small>${e(start(s).day)} · ${e(s.subtitle)}</small></div><span>${e(s.duration)}</span><b>${e(s.price)}</b><small data-page="${s.index}"></small></div>`;
}
export function chapter(first, last) {
  const cities = [first.city, first.destination, last.destination].filter(
    (c, i, a) => c !== a[i - 1],
  );
  return `<h1>${e(cities.length > 1 ? cities.join(" → ") : first.name)}</h1>${range(start(first), end(last))}`;
}
const point = (label, location, t) =>
  `<div><small>${label} · ${e(t.day)}</small><strong>${e(t.hour)} <em>${e(t.zone)}</em></strong>${e(location)}</div>`;
export function card(s) {
  const notes = [s.notes, ...s.hotels, s.extras].filter(Boolean).join("\n");
  const terms = s.terms.map(([label, value]) => label + " · " + value).join("\n");
  const services = s.services
    .map(
      (
        v,
      ) => `${v.wait ? warning("Conexión · " + v.wait) : ""}<section>${point("Salida", v.from, v.out)}<b>${e(v.duration)}</b>${point("Llegada", v.to, v.into)}</section>
 ${v.stops.length ? "<p>Escalas · " + e(v.stops.join(" / ")) + "</p>" : ""}
 <p><b>Equipaje</b> · ${e(v.bags.map((pair) => pair.join(" ")).join(". "))}</p>`,
    )
    .join("");
  return `<article><div class="row"><h2>${badge(s)}${e(s.name)}</h2><b>${e(s.price)}</b></div><div class="row sub">${e([...new Set(s.services.map((v) => v.name))].join(" / "))} · ${e(s.subtitle)}<span>${s.perPerson ? e(s.perPerson) + " / persona" : ""}</span></div>
 ${services}<div class="cols">${notes ? "<aside><b>Notas del viaje</b><br>" + e(notes) + "</aside>" : ""}<div><b>Condiciones de la tarifa</b><br>${e(terms)}</div></div>
 ${s.links.length ? "<nav>" + s.links.map((l) => '<a href="' + e(l.url) + '">' + e(l.label) + " →</a>").join("") + "</nav>" : ""}</article>${warning(s.wait || "Fin del itinerario · " + s.services.at(-1).to, s.warning)}`;
}
export { warning };
