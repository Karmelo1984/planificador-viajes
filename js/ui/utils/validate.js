/** Validaciones compartidas por los formularios. */
import * as M from "../../domain/index.js";

export function validateLink(raw, label) {
  const url = String(raw || "").trim();
  if (url && (!M.isHttpUrl(url) || url.length > M.MAX_URL_LENGTH))
    throw Error(label + ": introduce una URL http:// o https:// válida.");
  return url;
}

/** Un importe vacío es desconocido; uno escrito pero no admisible es un error. */
export function assertAmount(raw, label) {
  if (String(raw ?? "") !== "" && M.price(raw) === null)
    throw Error(label + ": importe no válido.");
}

/** Normaliza y valida los datos comunes de cualquier alojamiento. */
export function cleanHotel(hotel, label = "") {
  const name = String(hotel.name).trim(),
    rooms = M.integer(hotel.rooms);
  if (!name) throw Error(label + "indica el nombre del hotel.");
  if (rooms === null || rooms < 1 || rooms > 100)
    throw Error(label + "número de habitaciones no válido.");
  return {
    ...hotel,
    name,
    rooms,
    notes: String(hotel.notes).trim(),
    url: validateLink(hotel.url, label + "URL del hotel"),
  };
}
