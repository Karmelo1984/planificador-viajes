/** Formulario de hotel. */
import { MAX_HOTELS_PER_OPTION } from "../../constants/limits.js";
import * as M from "../../domain/index.js";
import { state } from "../state/state.js";
import {
  field,
  grid,
  inputNum,
  rangeNotice,
  required,
  select,
  textArea,
  hotelName,
} from "../components/html.js";
import { openDialog } from "../components/dialog.js";
import { hotelUrlField, roomsField, stayFields } from "../components/lodging.js";
import { assertAmount, cleanHotel } from "../utils/validate.js";

export function editHotel(s, o, h = null) {
  const fresh = !h,
    hotel =
      h ||
      Object.assign(M.newHotel(), {
        city: M.locationById(state.trip, s.toId).city,
        checkin: o.segments.at(-1)?.arrive?.slice(0, 10) || "",
      });
  openDialog(
    fresh ? "Añadir hotel" : "Editar hotel",
    rangeNotice() +
      grid(
        field("name", "Nombre del hotel", hotel.name, "text", hotelName),
        field("city", "Ciudad", hotel.city, "text", required),
      ) +
      select("location", "Ubicación dentro de la opción", hotel.location, {
        destination: "Estancia en el destino de la conexión",
        transit: "Hotel durante un transbordo",
      }) +
      grid(
        ...stayFields("", hotel, "", (name, label, value, attrs) =>
          field(name, label, value, "date", attrs),
        ),
      ) +
      grid(
        roomsField("", hotel.rooms),
        select("basis", "La tarifa corresponde a", hotel.basis, {
          total: "Toda la reserva",
          night: "Una habitación por noche",
        }),
      ) +
      inputNum("price", "Precio (" + state.trip.currency + ")", hotel.price) +
      hotelUrlField("", hotel.url) +
      textArea("notes", "Notas", hotel.notes),
    (f) => {
      const city = f.get("city").trim(),
        checkin = f.get("checkin"),
        checkout = f.get("checkout");
      if (!city) throw Error("Introduce nombre y ciudad.");
      assertAmount(f.get("price"), "Precio del hotel");
      const next = cleanHotel({
        name: f.get("name"),
        city,
        checkin,
        checkout,
        rooms: f.get("rooms"),
        basis: f.get("basis"),
        price: M.price(f.get("price")),
        location: f.get("location"),
        notes: f.get("notes"),
        url: f.get("url"),
      });
      const error = M.hotelDateError({ checkin, checkout }, undefined, state.trip.route);
      if (error) throw Error(error);
      if (fresh && o.hotels.length >= MAX_HOTELS_PER_OPTION)
        throw Error("Máximo 100 hoteles por opción.");
      Object.assign(hotel, next);
      if (fresh) o.hotels.push(hotel);
      return true;
    },
  );
}
