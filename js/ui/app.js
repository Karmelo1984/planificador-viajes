/** Arranque: carga el estado, enlaza los eventos y pinta. */
import { bindClicks } from "./events/clicks.js";
import { bindGraph } from "./events/graph.js";
import { bindDataActions } from "./events/data.js";
import { bindDialog } from "./events/dialog.js";
import { bindToolbar } from "./events/toolbar.js";
import { bindTooltips } from "./components/tooltip.js";
import { resetState } from "./state/state.js";
import { loadTrip, save } from "./state/storage.js";
import { loadTheme } from "./components/theme.js";
import { render } from "./views/render.js";

export function startApp() {
  resetState();
  loadTrip();
  loadTheme();
  bindClicks();
  bindToolbar();
  bindDialog();
  bindDataActions();
  bindGraph();
  bindTooltips();
  save();
  render();
}
