import { PRINT } from "../../constants/itinerary.js";
import { style } from "./print-style.js";
import { layout } from "./pages.js";
import { vectorPage } from "./vector.js";
import fontFiles from "../../vendor/pdfmake/fonts.min.js";
let loading;
function script(file) {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = new URL("../../vendor/pdfmake/" + file, import.meta.url).href;
    el.onload = resolve;
    el.onerror = () => reject(Error("No se pudo cargar el módulo de impresión."));
    document.head.append(el);
  });
}
async function load() {
  await script(PRINT.script);
  globalThis.pdfMake.addVirtualFileSystem(fontFiles);
  return globalThis.pdfMake;
}

export async function download(model) {
  loading ??= load().catch((error) => {
    loading = null;
    throw error;
  });
  const pdf = await loading;
  const frame = document.createElement("iframe");
  frame.style.cssText =
    "position:fixed;left:-200vw;top:0;width:210mm;height:297mm;visibility:hidden";
  frame.setAttribute("aria-hidden", "true");
  document.body.append(frame);
  try {
    const doc = frame.contentDocument;
    const sheet = doc.createElement("style");
    sheet.textContent = style;
    doc.head.append(sheet);
    for (const [weight, file] of [
      ["400", PRINT.regular],
      ["700", PRINT.bold],
    ]) {
      const font = new frame.contentWindow.FontFace(
        "Viaje",
        Uint8Array.from(atob(fontFiles[file]), (c) => c.charCodeAt(0)),
        { weight },
      );
      doc.fonts.add(await font.load());
    }
    const pages = layout(doc, model);
    const content = pages.flatMap((page, i) => {
      const items = vectorPage(page);
      if (i) items[0].pageBreak = "before";
      return items;
    });
    const def = {
      info: { title: model.route, author: "Planificador de viajes" },
      pageSize: PRINT.format,
      pageMargins: 0,
      defaultStyle: { font: "Viaje" },
      content,
    };
    const fonts = { Viaje: { normal: PRINT.regular, bold: PRINT.bold } };
    await new Promise((resolve) =>
      pdf.createPdf(def, null, fonts).download(PRINT.filename, resolve),
    );
  } finally {
    frame.remove();
  }
}
