// Starts the app: loads data, creates every view, wires the page-level controls.
// Owner: Alex.
//
// Each view module exports init(element). A view draws itself from `state` and the data
// helpers, then subscribes to the state events it cares about (see state.js).
import { loadCore, ensureProduct, countryName, country, years } from "./data.js";
import { state, on, setProduct, setCountry, setBrushed, setPlaying, setYear } from "./state.js";
import { productText } from "./products.js";
import * as network from "./network.js";
import * as timeline from "./timeline.js";
import * as dependency from "./dependency.js";
import * as scatter from "./scatter.js";

// Load a product's files if needed, then switch every view to it.
// While the files load, the current product stays on screen. If loading fails, it stays on
// screen and an error with a "Try again" button appears. Load errors never escape this
// function: it returns true if the requested product is now shown, false if not.
export async function requestProduct(product) {
  product = String(product);
  const select = document.querySelector("#product");
  const main = document.querySelector("main");
  if (product === state.product) {
    select.value = state.product;
    return true;
  }

  setPlaying(false);                        // a product change is a manual action: pause now
  showStatus("loading", `Loading ${productText(product).name}…`);
  const hadFocus = document.activeElement === select;
  select.disabled = true;                   // one product switch at a time
  main.setAttribute("aria-busy", "true");   // tells screen readers the charts are updating

  try {
    await ensureProduct(product);
  } catch (err) {
    console.error(err);
    // Nothing has changed yet: same product, country, year and brush. Put the dropdown back.
    select.value = state.product;
    showStatus("error",
      `Couldn't load ${productText(product).name}. Still showing ${productText(state.product).name}.`,
      product);
    return false;
  } finally {
    select.disabled = false;
    main.removeAttribute("aria-busy");
    if (hadFocus) select.focus();           // disabling the dropdown took keyboard focus away
  }

  showStatus(null);
  setProduct(product);                      // views redraw; the brush clears; country and year stay
  return true;
}

// The message next to the Product dropdown: "loading", "error" (with a Try again button that
// requests `retryProduct`), or null to hide it.
function showStatus(kind, message = "", retryProduct = null) {
  const box = document.querySelector("#product-status");
  box.hidden = !kind;
  box.dataset.kind = kind ?? "";
  box.textContent = message;
  if (retryProduct) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Try again";
    button.addEventListener("click", () => requestProduct(retryProduct));
    box.append(" ", button);
  }
}

// Esc and the Clear button: drop the clicked country and the brushed group, keep the year and
// product. This is a manual action, so it also pauses playback (team rule).
function clearSelection() {
  setPlaying(false);
  setCountry(null);
  if (state.brushed.size) setBrushed([]);
}

// The page subtitle names the displayed product (chips for HS 8542, devices for HS 8541).
function updateSubtitle(s) {
  const t = productText(s.product);
  document.querySelector("#subtitle").textContent =
    `Who supplies the world's ${t.noun}, and who depends on whom? Global trade in ${t.detail}, 1995 to 2024.`;
}

function wireControls() {
  updateSubtitle(state);
  on("productChanged", updateSubtitle);

  const select = document.querySelector("#product");
  select.value = state.product;
  select.addEventListener("change", e => requestProduct(e.target.value));
  // Whatever switches the product (this dropdown now, story mode later), the dropdown follows.
  on("productChanged", s => { select.value = s.product; });

  // The badge shows the clicked country and/or how many countries are brushed, so the Clear
  // button is visible whenever there is something to clear.
  const chip = document.querySelector("#selection");
  const name = document.querySelector("#selection-name");

  function updateBadge(s) {
    const parts = [];

    if (s.country) parts.push(countryName(s.country) +
      (s.compareCountry ? ` vs ${countryName(s.compareCountry)}` : ""));

    // Name the highlighted countries: all of them if there are three or fewer, otherwise the
    // first two and a count. Hovering the badge shows the full list.
    const brushedNames = [...s.brushed].map(countryName).sort();

    if (brushedNames.length) {
      parts.push("Highlighted: " + (brushedNames.length <= 3 ? brushedNames.join(", ")
        : `${brushedNames.slice(0, 2).join(", ")} +${brushedNames.length - 2} more`));
    }

    chip.hidden = parts.length === 0;
    name.textContent = parts.join(" · ");
    name.title = brushedNames.length > 3 ? `Highlighted: ${brushedNames.join(", ")}` : "";
  }

  ["countrySelected", "brushChanged", "comparisonChanged"].forEach(e => on(e, updateBadge));

  document.querySelector("#clear-selection").addEventListener("click", clearSelection);
  window.addEventListener("keydown", e => { if (e.key === "Escape") clearSelection(); });
}

async function start() {
  await loadCore();
  network.init(document.querySelector("#network"));
  timeline.init(document.querySelector("#timeline"));
  dependency.init(document.querySelector("#dependency"));
  scatter.init(document.querySelector("#scatter"));
  wireControls();
  openFromLink();
  document.body.classList.remove("loading");
}

// Links from the findings page open a country directly, e.g. explore.html?country=JPN&year=2010.
function openFromLink() {
  const params = new URLSearchParams(location.search);
  const year = Number(params.get("year"));
  if (years().includes(year)) setYear(year);
  const iso3 = params.get("country")?.toUpperCase();
  if (iso3 && country(iso3)) setCountry(iso3);
}

start().catch(err => {
  console.error(err);
  document.querySelector("#loading-message").innerHTML =
    `<p class="error">Couldn't load the data: ${err.message}.<br>
     If you opened the file directly, run <code>python3 -m http.server 8000 --directory docs</code> instead.</p>`;
});