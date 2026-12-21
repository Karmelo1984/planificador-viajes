/** Países, zonas horarias y zona asociada a cada ciudad. */
import { CITY_GROUPS, COUNTRY_ZONES } from "../constants/geo.js";
import { normalize } from "./utils.js";

const display = new Intl.DisplayNames(["es"], { type: "region" });
const name = (code) => (code ? display.of(code) || code : "País pendiente");
const countries = Object.fromEntries(
  Object.keys(COUNTRY_ZONES)
    .map((code) => [code, name(code)])
    .sort((a, b) => a[1].localeCompare(b[1], "es")),
);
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
export const GEO = { countries, zones, name, cityZone };
