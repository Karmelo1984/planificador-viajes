/* Viajes de prueba construidos a partir de exportaciones reales del esquema 2. */
import fs from "node:fs";
import * as M from "../js/domain/index.js";

export const v2 = (name = "v2-demo") =>
  JSON.parse(fs.readFileSync(new URL("fixtures/" + name + ".json", import.meta.url), "utf8"));

/** Sin estaciones en los extremos, la migración produce una ubicación por ciudad. */
export function cityTrip(name = "v2-demo") {
  const data = v2(name);
  for (const stage of data.stages)
    for (const o of stage.options) {
      o.segments[0].originStation = "";
      o.segments.at(-1).destinationStation = "";
    }
  return M.importTrip(data);
}
