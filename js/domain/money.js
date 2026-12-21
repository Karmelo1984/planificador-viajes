/** Operaciones monetarias: se opera en unidades mínimas para no acumular errores de coma flotante. */
import { MAX_AMOUNT } from "../constants/limits.js";
import { ZERO_DECIMAL_CURRENCIES } from "../constants/money.js";
import { number } from "./utils.js";

export const decimals = (currency) => (ZERO_DECIMAL_CURRENCIES.includes(currency) ? 0 : 2);

/** Importe válido (finito, no negativo y acotado) o null si es desconocido o no admisible. */
export const price = (v) => {
  const n = number(v);
  return n !== null && n <= MAX_AMOUNT ? n : null;
};

/** Suma importes; un solo importe desconocido (null) hace desconocido el total. */
export function sumMoney(values, currency = "EUR") {
  if (values.includes(null)) return null;
  const factor = 10 ** decimals(currency);
  return values.reduce((n, v) => n + Math.round((v + Number.EPSILON) * factor), 0) / factor;
}

/** Suma solo los importes conocidos. */
export const sumKnown = (values, currency) =>
  sumMoney(
    values.filter((v) => v !== null),
    currency,
  );

export function multiply(unit, quantity, currency) {
  const n = price(unit);
  return n === null ? null : sumMoney([n * quantity], currency);
}
