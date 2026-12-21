/** Utilidades numéricas y de texto. */
export const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);

export const number = (v) =>
  v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0
    ? Number(v)
    : null;

export const integer = (v) => {
  const n = number(v);
  return n !== null && Number.isInteger(n) ? n : null;
};

export const normalize = (v) =>
  String(v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

export function isHttpUrl(v) {
  if (!/^https?:\/\//i.test(v)) return false;
  try {
    return ["http:", "https:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
}

/** Separa «Ciudad (estación)». */
export const splitStation = (v) => {
  const match = typeof v === "string" && v.match(/^(.+?)\s*\(([^()]+)\)$/);
  return match ? { city: match[1].trim(), station: match[2] } : null;
};
