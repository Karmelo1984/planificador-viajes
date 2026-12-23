import { PRINT } from "../../constants/itinerary.js";
import { header, footer, overview, stops, chapter, indexRow, card, warning } from "./template.js";
import { esc } from "../utils/format.js";

export function layout(doc, m) {
  let page;
  const pages = [],
    details = new Map();
  function create(detail = false) {
    page = doc.createElement("main");
    if (detail) page.className = "detail";
    doc.body.append(page);
    pages.push(page);
    page.innerHTML = header(m) + footer(m, pages.length, pages.length);
  }
  function push(html) {
    const box = doc.createElement("div");
    box.innerHTML = html;
    page.lastElementChild.before(box);
    if (
      box.getBoundingClientRect().bottom + PRINT.footerGap <=
      page.lastElementChild.getBoundingClientRect().top
    )
      return true;
    box.remove();
    return false;
  }
  function add(html, detail = false) {
    if (push(html)) return;
    create(detail);
    if (!push(html)) throw Error("La tarjeta supera el área de impresión A4.");
  }
  function memo(title, text) {
    let rest = Array.from(text);
    const html = (n) =>
      '<aside class="memo"><b>' +
      esc(title) +
      "</b><br>" +
      esc(rest.slice(0, n).join("")) +
      "</aside>";
    while (rest.length) {
      if (push(html(rest.length))) return;
      let low = 0,
        high = rest.length;
      while (high - low > 1) {
        const n = Math.floor((high + low) / 2);
        if (push(html(n))) {
          low = n;
          page.lastElementChild.previousElementSibling.remove();
        } else high = n;
      }
      if (low) {
        push(html(low));
        rest = rest.slice(low);
      } else if (page.children.length === 2) throw Error("No se pudo ajustar el texto al papel.");
      create(true);
    }
  }
  create();
  add(overview(m));
  let rows = [];
  for (const row of m.rows) {
    const next = [...rows, row];
    if (push(stops(next))) {
      page.lastElementChild.previousElementSibling.remove();
      rows = next;
    } else {
      if (rows.length) add(stops(rows));
      create();
      rows = [row];
    }
  }
  add(stops(rows));
  if (m.partial)
    add(
      warning(
        "Itinerario parcial. Los precios condicionales dependen de completar la oferta.",
        true,
      ),
    );
  for (const s of m.stages) if (s.warning) add(warning(s.wait, true));
  const heading = '<h2 style="margin:26px 0 0">Trayectos y traslados</h2>';
  for (const [i, s] of m.stages.entries()) {
    const row = indexRow(s);
    if (!push((i ? "" : heading) + row)) {
      create();
      add(heading + row);
    }
  }
  for (let i = 0; i < m.stages.length;) {
    create(true);
    const first = m.stages[i],
      second = m.stages[i + 1];
    if (
      second &&
      PRINT.maxCards >= 2 &&
      push(chapter(first, second) + card(first) + card(second))
    ) {
      details.set(first.index, pages.length);
      details.set(second.index, pages.length);
      i += 2;
      continue;
    }
    details.set(first.index, pages.length);
    if (!push(chapter(first, first) + card(first))) {
      push(chapter(first, first));
      const box = doc.createElement("div");
      box.innerHTML = card(first);
      const article = box.querySelector("article");
      const title = article.firstElementChild.outerHTML;
      let part = "";
      for (const child of article.children) {
        const wrap = (body) => "<article>" + body + "</article>";
        if (push(wrap(part + child.outerHTML))) {
          page.lastElementChild.previousElementSibling.remove();
          part += child.outerHTML;
          continue;
        }
        if (part) add(wrap(part), true);
        part = "";
        if (child.tagName === "NAV") {
          for (const link of child.children)
            add(wrap(title + "<nav>" + link.outerHTML + "</nav>"), true);
        } else if (child.classList.contains("cols")) {
          for (const column of child.children)
            memo(first.name + " · " + column.firstChild.textContent, column.lastChild.textContent);
        } else if (child.tagName === "P") memo(first.name, child.textContent);
        else add(wrap(title + child.outerHTML), true);
      }
      if (part) add("<article>" + part + "</article>", true);
      add(box.lastElementChild.outerHTML, true);
    }
    i++;
  }
  if (m.notes) memo("Notas del viaje", m.notes);
  for (const [i, p] of pages.entries()) {
    p.lastElementChild.outerHTML = footer(m, i + 1, pages.length);
    for (const ref of p.querySelectorAll("[data-page]"))
      ref.textContent = "Pág. " + details.get(Number(ref.dataset.page));
  }
  return pages;
}
