/** Países, zonas horarias y zona asociada a cada ciudad. */
import { COUNTRY_GROUPS, PRIORITY_COUNTRIES } from "../constants/countries.js";
import { CITY_GROUPS, COUNTRY_ZONES } from "../constants/geo.js";
import { normalize } from "./utils.js";

const display = new Intl.DisplayNames(["es"], { type: "region" });
const name = (code) => (code ? display.of(code) || code : "País pendiente");
const collator = new Intl.Collator("es");
const byName = (a, b) => collator.compare(name(a), name(b));
const countries = Object.fromEntries(
  Object.keys(COUNTRY_ZONES)
    .sort(byName)
    .map((code) => [code, name(code)]),
);

/** Grupos del selector: los prioritarios y el resto, cada uno ordenado alfabéticamente. */
const priority = PRIORITY_COUNTRIES.filter((code) => code in countries).sort(byName);
const groups = [
  { label: COUNTRY_GROUPS.priority, codes: priority },
  {
    label: COUNTRY_GROUPS.rest,
    codes: Object.keys(countries).filter((code) => !priority.includes(code)),
  },
];
const zones = (code) => COUNTRY_ZONES[code] || [];
const CITY_ZONES = new Map();
for (const [code, groups] of Object.entries(CITY_GROUPS))
  for (const [zone, names] of Object.entries(groups)) {
    if (zones(code).includes(zone))
      for (const city of names.split("|")) CITY_ZONES.set(code + "|" + normalize(city), zone);
  }
const cityZone = (code, city) =>
  normalize(city)
    ? zones(code).length === 1
      ? zones(code)[0]
      : CITY_ZONES.get(code + "|" + normalize(city)) || ""
    : "";
export const GEO = { countries, groups, zones, name, cityZone };
