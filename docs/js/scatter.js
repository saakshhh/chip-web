// Concentration scatterplot: chip imports vs. supplier concentration. Owner: Kyungmin.
//
// Starter version: one dot per importer with at least MIN_IMPORTS of chip imports.
// Drag to brush countries (they light up on the map); click a dot to select a country.
//
// TODO (Kyungmin):
//   1. Option to swap the x axis to export centrality (exporters_*.json weighted_degree).
//   2. Labels for the most extreme countries.
//   3. Animate dots between years while the timeline plays.
//
// ADDED:
//   Task 1 is implemented below.
//   weighted_degree is imports + exports, so the UI calls it "Total trade".

import { state, on, setCountry, setBrushed } from "./state.js";
import * as data from "./data.js";
import { productText, capitalize } from "./products.js";
import { regionKey } from "./region-key.js";

// M.top leaves a row above the plot for the "HHI (supplier concentration)" label, so it no
// longer overlaps the 1.0 tick; H grew by the same 14 units so the plot keeps its height.
const W = 336, H = 274, M = { top: 26, right: 22, bottom: 34, left: 40 };
const MIN_IMPORTS = 100;   // US$ millions; smaller importers add noise
let svg, x, y, dots, brush, labels;
let heading, options;   // text that names the product; updateWording() fills it in

// ADDED: The x-axis choice belongs to this view.
let xMetric = "imports";

export function init(el) {
  el.innerHTML = `<h2></h2>
    <p class="hint">Each dot is a country, colored by region. Higher dots rely on fewer suppliers:
    HHI (supplier concentration) runs from near 0, imports spread across many suppliers, to 1, all
    from one supplier. Drag to highlight countries on the map.</p>`;
  heading = d3.select(el).select("h2");

  // ADDED: A labeled dropdown for selecting the horizontal measure.
  const control = d3.select(el).append("label")
    .style("display", "block")
    .style("margin-bottom", "12px")
    .style("font-size", "13px");

  control.append("span").text("Horizontal axis");

  const select = control.append("select")
    .style("display", "block")
    .style("width", "100%")
    .style("margin-top", "4px");

  // The option text names the product, so updateWording() fills it in.
  options = select.selectAll("option")
    .data(["imports", "totalTrade"])
    .join("option")
    .attr("value", d => d);

  select.property("value", xMetric)
    .on("change", event => {
      xMetric = event.currentTarget.value;

      // The old brush rectangle refers to the previous x-axis measure.
      setBrushed([]);
      draw();
    });

  svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img");   // draw() sets the aria-label
  x = d3.scaleLog().range([M.left, W - M.right]);
  y = d3.scaleLinear([0, 1], [H - M.bottom, M.top]);

  svg.append("g")
    .attr("class", "sc-axis sc-x")
    .attr("transform", `translate(0,${H - M.bottom})`);

  svg.append("g")
    .attr("class", "sc-axis sc-y")
    .attr("transform", `translate(${M.left},0)`)
    .call(d3.axisLeft(y).ticks(5));

  // CHANGED: Add sc-x-label so draw() can update this label.
  svg.append("text").attr("class", "sc-label sc-x-label").attr("x", W - M.right).attr("y", H - 4)
    .attr("text-anchor", "end");   // draw() sets the text

  svg.append("text").attr("class", "sc-label").attr("x", 4).attr("y", 12).text("HHI (supplier concentration)");

  brush = d3.brush()
    .extent([[M.left, M.top], [W - M.right, H - M.bottom]])
    .on("end", brushed);

  svg.append("g")
    .attr("class", "sc-brush")
    .call(brush);

  dots = svg.append("g");
  labels = svg.append("g").attr("aria-hidden", "true");

  // Dot colors: the same region key as under the map.
  el.append(regionKey());

  updateWording();
  draw();

  ["yearChanged", "productChanged"].forEach(e => on(e, draw));
  ["countrySelected", "brushChanged", "comparisonChanged"].forEach(e => on(e, highlight));
  on("productChanged", updateWording);
}

// Words for each horizontal-axis measure. They follow the selected product:
// "Chip imports" for HS 8542, "Semiconductor device imports" for HS 8541.
// The dropdown and the axis label use the short word ("device") because their space is
// narrow (the axis label also carries the unit); tooltips use the full words.
function measureText(metric) {
  const t = productText(state.product);
  return metric === "imports"
    ? { option: `${capitalize(t.adj)} imports`, axis: `${capitalize(t.short)} imports`, tip: `${capitalize(t.adj)} imports` }
    : { option: `Total ${t.short} trade (imports + exports)`, axis: `Total ${t.short} trade`, tip: `Total ${t.adj} trade` };
}

// The heading and dropdown options name the product.
function updateWording() {
  heading.text(`How concentrated are ${productText(state.product).adj} suppliers?`);
  options.text(d => measureText(d).option);
}

function points() {
  // CHANGED: Keep the existing importer filter, then attach the x-axis value.
  return data.importersInYear(state.product, state.year)
    .filter(d => d.imports >= MIN_IMPORTS)
    .map(d => ({
      ...d,
      xValue: xMetric === "imports"
        ? d.imports
        : data.exporter(state.product, state.year, d.c)?.weighted_degree,
    }))
    .filter(d => Number.isFinite(d.xValue) && d.xValue > 0);
}

function draw() {
  const pts = points();

  // CHANGED: The domain follows the selected measure.
  // Keep two distinct positive endpoints, including when no points exist.
  const maxValue = d3.max(pts, d => d.xValue) ?? MIN_IMPORTS * 10;
  const upperBound = maxValue > MIN_IMPORTS ? maxValue : MIN_IMPORTS * 10;
  x.domain([MIN_IMPORTS, upperBound]).nice();

  // ADDED: Update the visible and accessible descriptions.
  const measure = measureText(xMetric);

  svg.select(".sc-x-label").text(`${measure.axis} (current US$, log scale)`);
  svg.attr(
    "aria-label",
    `Scatterplot of ${measure.tip.toLowerCase()} in current US dollars against supplier concentration (HHI)`
  );

  // One tick per power of ten keeps the log axis readable.
  const [lo, hi] = x.domain();

  const ticks = d3.range(
    Math.ceil(Math.log10(lo)),
    Math.floor(Math.log10(hi)) + 1
  ).map(k => 10 ** k);

  svg.select(".sc-x")
    .call(
      d3.axisBottom(x)
        .tickValues(ticks)
        .tickFormat(v => data.money(v))
    );

  dots.selectAll("circle").data(pts, d => d.c)
    .join(enter => enter.append("circle").attr("r", 0)
      .on("click", (e, d) => setCountry(state.country === d.c ? null : d.c)))
    .attr("class", "sc-dot")
    .attr("fill", d => data.regionColor(d.c))
    .call(s => s.selectAll("title").data(d => [d]).join("title")
      // CHANGED: The tooltip reports the selected measure.
      .text(d => `${data.countryName(d.c)}: ${measure.tip} ${data.money(d.xValue)}, HHI ${d.hhi.toFixed(2)}, top supplier ${data.countryName(d.top1)}`))
    .transition().duration(state.playing ? 300 : 500)
    // CHANGED: Position points using the selected measure.
    .attr("cx", d => x(d.xValue))
    .attr("cy", d => y(d.hhi))
    .attr("r", 4);

  highlight();
}

function highlight() {
  const b = state.brushed;

  dots.selectAll("circle")
    .classed("selected", d => d.c === state.country)
    .classed("compared", d => d.c === state.compareCountry)
    .classed("dim", d => b.size > 0 && !b.has(d.c));

  drawLabels();

  if (b.size === 0) {
    svg.select(".sc-brush").call(brush.move, null);
  }
}

function brushed({ selection, sourceEvent }) {
  if (!sourceEvent) return;                 // ignore programmatic brush.move calls
  if (!selection) return setBrushed([]);

  const [[x0, y0], [x1, y1]] = selection;

  // CHANGED: Use the visible point positions for either x-axis measure.
  // This also handles points that are still moving during a transition.
  const selected = dots.selectAll("circle").filter(function () {
    const cx = this.cx.baseVal.value;
    const cy = this.cy.baseVal.value;
    return cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
  });

  setBrushed(selected.data().map(d => d.c));
}

// ADDED: Label selected countries first, then maximum x-value and highest HHI.
// Try multiple positions, rejecting overlaps and keeping labels inside the plot.
function drawLabels() {
  const pts = points();

  const candidates = [
    pts.find(d => d.c === state.country),
    pts.find(d => d.c === state.compareCountry),
    d3.greatest(pts, d => d.xValue),
    d3.greatest(pts, d => d.hhi),
  ].filter(Boolean);

  const seen = new Set();
  const boxes = [];
  const placed = [];

  for (const d of candidates) {
    if (
      seen.has(d.c) ||
      (state.brushed.size && !state.brushed.has(d.c))
    ) {
      continue;
    }

    seen.add(d.c);

    const text = d.c; // ISO3 labels stay compact; hover on a dot gives the full name.
    const w = text.length * 6 + 4;
    const h = 12;
    const cx = x(d.xValue);
    const cy = y(d.hhi);

    const positions = [
      [7, -5],
      [-w - 7, -5],
      [7, 15],
      [-w - 7, 15],
    ];

    for (const [dx, dy] of positions) {
      const left = cx + dx;
      const top = cy + dy - h;

      const box = {
        left,
        top,
        right: left + w,
        bottom: top + h,
      };

      if (
        box.left < M.left ||
        box.right > W - M.right ||
        box.top < M.top ||
        box.bottom > H - M.bottom
      ) {
        continue;
      }

      if (
        boxes.some(b =>
          box.left < b.right &&
          box.right > b.left &&
          box.top < b.bottom &&
          box.bottom > b.top
        )
      ) {
        continue;
      }

      boxes.push(box);
      placed.push({ ...d, text, dx, dy });
      break;
    }
  }

  labels.selectAll("text")
    .data(placed, d => d.c)
    .join("text")
    .attr("class", "sc-country-label")
    .text(d => d.text)
    .transition()
    .duration(state.playing ? 300 : 500)
    .attr("x", d => x(d.xValue) + d.dx)
    .attr("y", d => y(d.hhi) + d.dy);
}