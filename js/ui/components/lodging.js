/** Campos de alojamiento comunes al formulario de hotel y a los hoteles de escala. */
import * as M from "../../domain/index.js";
import { checkoutAttrs, travelDateAttrs } from "../utils/bounds.js";
import { field } from "./html.js";

export const roomsField = (prefix, value) =>
  field(prefix + "rooms", "Habitaciones", value, "number", 'min="1" max="100" step="1" required');

export const stayFields = (prefix, hotel, zone, dateField) => [
  dateField(prefix + "checkin", "Entrada", hotel.checkin, travelDateAttrs(zone)),
  dateField(prefix + "checkout", "Salida", hotel.checkout, checkoutAttrs(hotel.checkin, zone)),
];

export const hotelUrlField = (prefix, value) =>
  field(
    prefix + "url",
    "URL del alojamiento",
    value,
    "url",
    'maxlength="' + M.MAX_URL_LENGTH + '"',
  );
