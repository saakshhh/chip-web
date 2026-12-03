// Numbers and charts for the presentation pages: the headline numbers on the introduction
// (index.html) and the evidence chart for each finding (findings.html).
// Owner: Saksham.
//
// Every number on the page is computed here from the same data files the explorer uses, so the
// text and the charts can't drift apart. Charts are plain D3; each has a hover tooltip.
import { loadCore, getCore, years, countryName, regionColor, exportersInYear, importer,
         exporter, countryFlows, globalFlows, worldSeries, money } from "./data.js";
import { regionKey } from "./region-key.js";

const P = "8542";
const FIRST = 1995, LAST = 2024;
const fmtPct = d3.format(".0%");
const fmtPct1 = d3.format(".1%");

// Highlight colors for the countries the story follows (checked for color-blind separation).
// Other countries are drawn in grey and labeled directly.
const FOCUS = { TWN: "#257de0", USA: "#008a17", JPN: "#ec4647" };
const CONTEXT = "#9aa4b1";
const EXPORTS = "var(--exports)";   // Taiwan's customers, matching the map's orange lines

const tip = document.querySelector("#story-tip");

async function start() {
  await loadCore();
  fillNumbers();
  // Each page has only some of the charts; draw the ones that are on this page.
  const el = id => document.getElementById(id);
  if (el("chart-treemap")) {
    drawTreemap(el("chart-treemap"), LAST);
    el("treemap-key").append(regionKey());
    document.querySelectorAll(".segmented button").forEach(b => b.addEventListener("click", () => {
      document.querySelectorAll(".segmented button").forEach(o => o.setAttribute("aria-pressed", String(o === b)));
      drawTreemap(el("chart-treemap"), +b.dataset.year);
    }));
  }
  if (el("chart-value")) drawValueShare();
  if (el("chart-concentration")) drawConcentration(el("chart-concentration"));
  if (el("chart-shocks")) drawShocks(el("chart-shocks"));
  if (el("chart-japan")) drawJapan(el("chart-japan"));
  if (el("chart-taiwan")) drawTaiwan(el("chart-taiwan"));
  document.body.classList.remove("loading");
}

// ---------- shared helpers ----------

const share = (c, y) => exporter(P, y, c)?.world_share ?? 0;

function showTip(event, html) {
  tip.innerHTML = html;
  tip.hidden = false;
  const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
  let x = event.clientX + pad, y = event.clientY + pad;
  if (x + w > window.innerWidth - 8) x = event.clientX - w - pad;
  if (y + h > window.innerHeight - 8) y = event.clientY - h - pad;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}
const hideTip = () => { tip.hidden = true; };

function svgIn(el, W, H, label) {
  el.replaceChildren();
  return d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-label", label);
}

function legend(el, items) {
  el.replaceChildren(...items.map(([color, text]) => {
    const s = document.createElement("span");
    s.className = "legend-item";
    s.innerHTML = `<span class="legend-swatch" style="background:${color}"></span>${text}`;
    return s;
  }));
}

// A crosshair and tooltip for line charts: snaps to the nearest year.
function hoverYears(svg, x, top, bottom, left, right, html) {
  const rule = svg.append("line").attr("class", "hover-rule").attr("y1", top).attr("y2", bottom).style("opacity", 0);
  svg.append("rect").attr("x", left).attr("y", top).attr("width", right - left).attr("height", bottom - top)
    .attr("fill", "transparent")
    .on("pointermove", event => {
      const yr = Math.max(FIRST, Math.min(LAST, Math.round(x.invert(d3.pointer(event)[0]))));
      rule.attr("x1", x(yr)).attr("x2", x(yr)).style("opacity", 1);
      showTip(event, html(yr));
    })
    .on("pointerleave", () => { rule.style("opacity", 0); hideTip(); });
}

// ---------- headline numbers ----------

function fillNumbers() {
  const w = worldSeries(P);
  const at = y => w.find(d => d.y === y);
  const set = (id, text) => { const e = document.getElementById(id); if (e) e.textContent = text; };
  set("stat-trade", money(at(LAST).v));
  set("stat-growth", `${d3.format(".1f")(at(LAST).v / at(FIRST).v)}×`);
  set("stat-real", `${d3.format(".1f")(at(LAST).v_real / at(FIRST).v_real)}×`);
  const regionShare = y => d3.sum(exportersInYear(P, y).filter(e => getCore().countryById.get(e.c)?.region === "East Asia & Pacific"), e => e.world_share);
  set("stat-asia", fmtPct1(regionShare(LAST)));
  set("stat-asia-1995", fmtPct(regionShare(FIRST)));

  // Finding 2: the three big drops and how long trade took to pass its old peak again.
  for (const yr of [2001, 2009, 2023]) {
    set(`shock-${yr}`, fmtPct(1 - at(yr).v / at(yr - 1).v));
    const back = w.find(d => d.y > yr && d.v >= at(yr - 1).v);
    const n = back ? back.y - yr : null;
    set(`recover-${yr}`, n === null ? "not yet" : `${["", "one", "two", "three", "four"][n] ?? n} year${n === 1 ? "" : "s"}`);
  }

  if (!document.getElementById("india-growth")) return;
  const ind15 = importer(P, 2015, "IND"), ind24 = importer(P, LAST, "IND");
  set("india-growth", `${Math.round(ind24.imports / ind15.imports)}×`);
  set("india-imports", money(ind24.imports));
  set("india-china", fmtPct(ind24.suppliers.find(s => s.c === "CHN")?.s ?? 0));
  set("india-top3", fmtPct(ind24.top3_share));
}

// ---------- Finding 1: treemap of exporters ----------

function drawTreemap(el, year) {
  const W = 960, H = 420, TOP_N = 10;
  const all = exportersInYear(P, year).filter(e => e.exports > 0).sort((a, b) => b.exports - a.exports);
  const top = all.slice(0, TOP_N);
  const rest = d3.sum(all.slice(TOP_N), e => e.exports);
  // Shares use the pipeline's world_share, so they match the explorer exactly.
  const leaves = [...top.map(e => ({ c: e.c, value: e.exports, share: e.world_share })),
                  { c: "REST", value: rest, share: d3.sum(all.slice(TOP_N), e => e.world_share) }];

  const root = d3.treemap().size([W, H]).paddingInner(2).round(true)
    .tile(d3.treemapSquarify.ratio(1.3))(d3.hierarchy({ children: leaves }).sum(d => d.value));

  const svg = svgIn(el, W, H, `Treemap of chip exporters in ${year}`);
  const g = svg.selectAll("g").data(root.leaves()).join("g")
    .attr("transform", d => `translate(${d.x0},${d.y0})`);
  g.append("rect")
    .attr("width", d => d.x1 - d.x0).attr("height", d => d.y1 - d.y0).attr("rx", 4)
    .attr("fill", d => d.data.c === "REST" ? "#d5dae1" : regionColor(d.data.c))
    .on("pointermove", (event, d) => showTip(event,
      `<b>${d.data.c === "REST" ? `All other countries (${all.length - TOP_N})` : countryName(d.data.c)}</b><br>` +
      `${money(d.data.value)} · ${fmtPct1(d.data.share)} of world chip exports, ${year}`))
    .on("pointerleave", hideTip);
  g.filter(d => d.x1 - d.x0 > 64 && d.y1 - d.y0 > 36).append("text")
    .attr("class", d => d.data.c === "REST" ? "tm-label dark" : "tm-label")
    .attr("x", 8).attr("y", 20)
    .call(t => t.append("tspan").attr("class", "tm-name")
      .text(d => d.data.c === "REST" ? "All others" : countryName(d.data.c)))
    .call(t => t.append("tspan").attr("x", 8).attr("dy", 18)
      .text(d => fmtPct1(d.data.share)));
  // A name too long for its rectangle falls back to the 3-letter code (e.g. GBR).
  g.selectAll(".tm-name").each(function(d) {
    if (this.getComputedTextLength() > d.x1 - d.x0 - 14) this.textContent = d.data.c;
  });
}

// ---------- Finding 1: exports in dollars vs share ----------

function drawValueShare() {
  const order = ["TWN", "CHN", "KOR", "JPN", "USA"];
  const color = c => FOCUS[c] || CONTEXT;
  legend(document.querySelector("#lines-legend"), [
    [FOCUS.TWN, "Taiwan"], [FOCUS.USA, "United States"], [FOCUS.JPN, "Japan"],
    [CONTEXT, "China and South Korea"]]);

  const yrs = years();
  const series = order.map(c => ({ c, values: yrs.map(y => ({ y, ex: exporter(P, y, c)?.exports ?? 0, s: share(c, y) })) }));
  const panel = (el, key, fmt, label) => {
    const W = 470, H = 300, M = { top: 12, right: 96, bottom: 28, left: 46 };
    const svg = svgIn(el, W, H, label);
    const x = d3.scaleLinear([FIRST, LAST], [M.left, W - M.right]);
    const y = d3.scaleLinear().domain([0, d3.max(series, s => d3.max(s.values, v => v[key]))]).nice().range([H - M.bottom, M.top]);
    svg.append("g").attr("class", "st-axis").attr("transform", `translate(0,${H - M.bottom})`)
      .call(d3.axisBottom(x).ticks(6).tickFormat(d3.format("d")));
    svg.append("g").attr("class", "st-axis st-grid").attr("transform", `translate(${M.left},0)`)
      .call(d3.axisLeft(y).ticks(5).tickFormat(fmt).tickSize(-(W - M.left - M.right)))
      .call(g => g.select(".domain").remove());
    const line = d3.line().x(d => x(d.y)).y(d => y(d[key]));
    // Grey context lines first, highlighted countries on top.
    const drawOrder = [...series].sort((a, b) => (FOCUS[a.c] ? 1 : 0) - (FOCUS[b.c] ? 1 : 0));
    svg.append("g").selectAll("path").data(drawOrder).join("path")
      .attr("class", "st-line").attr("stroke", s => color(s.c)).attr("d", s => line(s.values));
    // Direct labels at the line ends, nudged apart so they don't overlap.
    const ends = series.map(s => ({ c: s.c, y: y(s.values.at(-1)[key]) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
    svg.append("g").selectAll("text").data(ends).join("text").attr("class", "st-end")
      .attr("x", W - M.right + 6).attr("y", d => d.y + 4).text(d => countryName(d.c));
    hoverYears(svg, x, M.top, H - M.bottom, M.left, W - M.right, yr =>
      `<b>${yr}</b><br>` + series.map(s => {
        const v = s.values.find(d => d.y === yr);
        return `<span class="tip-swatch" style="background:${color(s.c)}"></span>${countryName(s.c)}: ` +
          `${money(v.ex)} · ${fmtPct1(v.s)}`;
      }).join("<br>"));
  };
  panel(document.querySelector("#chart-value"), "ex", v => `$${v / 1000}B`, "Chip exports in US dollars, 1995 to 2024");
  panel(document.querySelector("#chart-share"), "s", d3.format(".0%"), "Share of world chip exports, 1995 to 2024");
}

// ---------- Finding 2: top-three share over time ----------

function drawConcentration(el) {
  const W = 960, H = 320, M = { top: 28, right: 24, bottom: 30, left: 48 };
  const rows = years().map(y => {
    const top3 = exportersInYear(P, y).slice().sort((a, b) => b.exports - a.exports).slice(0, 3);
    return { y, s: d3.sum(top3, e => e.world_share), who: top3.map(e => countryName(e.c)) };
  });
  const svg = svgIn(el, W, H, "Top three exporters' share of world chip exports, 1995 to 2024");
  const x = d3.scaleLinear([FIRST, LAST], [M.left, W - M.right]);
  const y = d3.scaleLinear([0, 0.7], [H - M.bottom, M.top]);
  svg.append("g").attr("class", "st-axis").attr("transform", `translate(0,${H - M.bottom})`)
    .call(d3.axisBottom(x).ticks(15).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "st-axis st-grid").attr("transform", `translate(${M.left},0)`)
    .call(d3.axisLeft(y).ticks(7).tickFormat(d3.format(".0%")).tickSize(-(W - M.left - M.right)))
    .call(g => g.select(".domain").remove());

  // Trade-code revisions, which can cause jumps that aren't real.
  const revisions = getCore().events.filter(e => e.kind === "data").map(e => e.year);
  svg.append("g").selectAll("g").data(revisions).join("g").attr("class", "st-revision")
    .call(g => g.append("line").attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", M.top).attr("y2", H - M.bottom))
    .call(g => g.append("text").attr("x", d => x(d) + 4).attr("y", H - M.bottom - 6).text("code revision"));

  svg.append("path").datum(rows).attr("class", "st-line st-main").attr("d", d3.line().x(d => x(d.y)).y(d => y(d.s)));

  // Annotate the start, the low point and the end.
  const low = rows.reduce((a, b) => (b.s < a.s ? b : a));
  const marks = [rows[0], low, rows.at(-1)];
  const notes = svg.append("g").selectAll("g").data(marks).join("g")
    .attr("transform", d => `translate(${x(d.y)},${y(d.s)})`);
  notes.append("circle").attr("r", 5).attr("class", "st-dot");
  notes.append("text").attr("class", "st-note").attr("text-anchor", (d, i) => ["start", "middle", "end"][i])
    .attr("x", (d, i) => [8, 0, -8][i]).attr("y", (d, i) => (i === 1 ? 22 : -10))
    .text((d, i) => `${["", "Low: ", ""][i]}${d.y}: ${fmtPct(d.s)}`);

  hoverYears(svg, x, M.top, H - M.bottom, M.left, W - M.right, yr => {
    const r = rows.find(d => d.y === yr);
    return `<b>${yr}</b>: top three supply ${fmtPct1(r.s)}<br>${r.who.join(", ")}`;
  });
}

// ---------- Finding 2: year-over-year change, with the big drops labeled ----------

// Where each big drop hit hardest (read from the flows that fell most; the tooltip lists them).
const SHOCK_NOTES = {
  2001: "flows to and from the U.S.",
  2009: "flows within Asia",
  2023: "flows into China and Hong Kong",
};

function drawShocks(el) {
  const W = 960, H = 330, M = { top: 20, right: 24, bottom: 30, left: 52 };
  const w = worldSeries(P), at = y => w.find(d => d.y === y);
  const rows = years().slice(1).map(y => ({ y, v: at(y).v, ch: at(y).v / at(y - 1).v - 1 }));
  const revisions = new Set(getCore().events.filter(e => e.kind === "data").map(e => e.year));
  const shocks = rows.filter(d => SHOCK_NOTES[d.y]);

  const svg = svgIn(el, W, H, "Year-over-year change in world chip trade, 1996 to 2024, with drops in 2001, 2009 and 2023 labeled");
  const x = d3.scaleBand(rows.map(d => d.y), [M.left, W - M.right]).padding(0.25);
  const y = d3.scaleLinear([-0.35, 0.5], [H - M.bottom, M.top]);

  svg.append("g").attr("class", "st-axis st-grid").attr("transform", `translate(${M.left},0)`)
    .call(d3.axisLeft(y).ticks(8).tickFormat(d3.format("+.0%")).tickSize(-(W - M.left - M.right)))
    .call(g => g.select(".domain").remove());
  svg.append("g").attr("class", "st-axis").attr("transform", `translate(0,${H - M.bottom})`)
    .call(d3.axisBottom(x).tickValues(rows.map(d => d.y).filter(yr => yr % 4 === 0)).tickSize(0))
    .call(g => g.select(".domain").remove());

  // Bars grow from zero; drops are dark so they stand out, growth stays quiet.
  svg.append("g").selectAll("path").data(rows).join("path")
    .attr("class", d => `st-bar ${d.ch < 0 ? "down" : "up"}${revisions.has(d.y) ? " revision" : ""}`)
    .attr("d", d => {
      const x0 = x(d.y), bw = x.bandwidth(), y0 = y(0), y1 = y(d.ch), r = Math.min(4, Math.abs(y1 - y0));
      const s = d.ch < 0 ? -1 : 1;   // rounded end away from the zero line
      return `M${x0},${y0}V${y1 + s * r}Q${x0},${y1} ${x0 + r},${y1}H${x0 + bw - r}Q${x0 + bw},${y1} ${x0 + bw},${y1 + s * r}V${y0}Z`;
    });
  svg.append("line").attr("class", "st-zero").attr("x1", M.left).attr("x2", W - M.right).attr("y1", y(0)).attr("y2", y(0));

  // The 2017 jump is mostly a trade-code change, not real growth.
  const big = rows.filter(d => revisions.has(d.y)).reduce((a, b) => (b.ch > a.ch ? b : a), { ch: -1 });
  if (big.y) svg.append("text").attr("class", "st-revision-note").attr("x", x(big.y) + x.bandwidth() + 6)
    .attr("y", y(big.ch) + 12).text("mostly a trade-code revision");

  // Label each big drop under its bar: the size, then where it hit.
  const last = shocks.at(-1)?.y;
  const lab = svg.append("g").selectAll("text").data(shocks).join("text").attr("class", "st-note")
    .attr("text-anchor", d => (d.y === last ? "end" : "middle"))
    .attr("transform", d => `translate(${x(d.y) + (d.y === last ? x.bandwidth() : x.bandwidth() / 2)},${y(d.ch) + 20})`);
  lab.append("tspan").attr("x", 0).text(d => `${d.y}: ${d3.format("+.0%")(d.ch)}`);
  lab.append("tspan").attr("x", 0).attr("dy", 17).attr("class", "st-subnote").text(d => SHOCK_NOTES[d.y]);

  // Hover anywhere in a year's column.
  const rule = svg.append("rect").attr("class", "st-col-hover").attr("y", M.top).attr("height", H - M.bottom - M.top)
    .attr("width", x.step()).style("opacity", 0);
  svg.append("g").selectAll("rect").data(rows).join("rect")
    .attr("x", d => x(d.y) - (x.step() - x.bandwidth()) / 2).attr("width", x.step())
    .attr("y", M.top).attr("height", H - M.bottom - M.top).attr("fill", "transparent")
    .on("pointermove", (event, d) => {
      rule.attr("x", x(d.y) - (x.step() - x.bandwidth()) / 2).style("opacity", 1);
      showTip(event, shockTip(d, revisions.has(d.y)));
    })
    .on("pointerleave", () => { rule.style("opacity", 0); hideTip(); });

  legend(document.getElementById("shocks-legend"), [["#475569", "Trade fell"], [CONTEXT, "Trade grew"], ["#cbd5e1", "Year with a trade-code revision"]]);
}

function shockTip(d, revision) {
  let html = `<b>${d.y}</b>: ${d3.format("+.1%")(d.ch)} vs ${d.y - 1}<br>World chip trade ${money(d.v)}`;
  if (d.ch <= -0.1) {
    // The strongest flows in both years whose value fell the most.
    const before = new Map(globalFlows(P, d.y - 1).map(f => [`${f.e}|${f.i}`, f.v]));
    const falls = globalFlows(P, d.y).filter(f => before.has(`${f.e}|${f.i}`))
      .map(f => ({ f, drop: f.v - before.get(`${f.e}|${f.i}`), ch: f.v / before.get(`${f.e}|${f.i}`) - 1 }))
      .sort((a, b) => a.drop - b.drop).slice(0, 3);
    html += `<br><span class="quiet">Biggest falls:</span>` + falls.map(({ f, ch }) =>
      `<br>${countryName(f.e)} → ${countryName(f.i)} ${fmtPct(ch)}`).join("");
  }
  if (revision) html += `<br><span class="quiet">Trade codes were revised this year; part of the change may be reclassification.</span>`;
  return html;
}

// ---------- Finding 3: Japan's suppliers over time ----------

function drawJapan(el) {
  const W = 620, H = 300, M = { top: 12, right: 130, bottom: 28, left: 46 };
  const sup = ["USA", "TWN"];
  legend(document.querySelector("#japan-legend"), [[FOCUS.USA, "From the United States"], [FOCUS.TWN, "From Taiwan"]]);
  // The flows file has each country's top suppliers every year, so shares come from it.
  const rows = years().map(yr => {
    const total = importer(P, yr, "JPN")?.imports || 0;
    const flows = countryFlows(P, yr, "JPN").imports;
    const o = { y: yr };
    for (const c of sup) {
      const f = flows.find(fl => fl.e === c);
      o[c] = f && total ? f.v / total : null;   // null: not among Japan's listed suppliers that year
    }
    return o;
  });
  const svg = svgIn(el, W, H, "Share of Japan's chip imports from the United States and Taiwan, 1995 to 2024");
  const x = d3.scaleLinear([FIRST, LAST], [M.left, W - M.right]);
  const y = d3.scaleLinear([0, 0.7], [H - M.bottom, M.top]);
  svg.append("g").attr("class", "st-axis").attr("transform", `translate(0,${H - M.bottom})`)
    .call(d3.axisBottom(x).ticks(6).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "st-axis st-grid").attr("transform", `translate(${M.left},0)`)
    .call(d3.axisLeft(y).ticks(7).tickFormat(d3.format(".0%")).tickSize(-(W - M.left - M.right)))
    .call(g => g.select(".domain").remove());
  for (const c of sup) {
    svg.append("path").datum(rows).attr("class", "st-line").attr("stroke", FOCUS[c])
      .attr("d", d3.line().defined(d => d[c] != null).x(d => x(d.y)).y(d => y(d[c])));
    const last = rows.filter(d => d[c] != null).at(-1);
    svg.append("text").attr("class", "st-end").attr("x", W - M.right + 6).attr("y", y(last[c]) + 4)
      .text(`${countryName(c)} ${fmtPct(last[c])}`);
  }
  hoverYears(svg, x, M.top, H - M.bottom, M.left, W - M.right, yr => {
    const r = rows.find(d => d.y === yr);
    return `<b>${yr}</b>, share of Japan's chip imports<br>` + sup.map(c =>
      `<span class="tip-swatch" style="background:${FOCUS[c]}"></span>${countryName(c)}: ${r[c] == null ? "not a top supplier" : fmtPct1(r[c])}`).join("<br>");
  });
}

// ---------- Finding 4: where Taiwan's exports go ----------

function drawTaiwan(el) {
  const total = exporter(P, LAST, "TWN").exports;
  const flows = countryFlows(P, LAST, "TWN").exports.slice(0, 6);
  const rows = [...flows.map(f => ({ c: f.i, v: f.v })), { c: "REST", v: total - d3.sum(flows, f => f.v) }];
  const W = 960, rowH = 34, M = { top: 4, right: 120, bottom: 4, left: 150 };
  const H = M.top + M.bottom + rows.length * rowH;
  const svg = svgIn(el, W, H, `Destinations of Taiwan's chip exports in ${LAST}`);
  const x = d3.scaleLinear([0, d3.max(rows, r => r.v)], [M.left, W - M.right]);
  const g = svg.selectAll("g").data(rows).join("g").attr("transform", (d, i) => `translate(0,${M.top + i * rowH})`);
  g.append("text").attr("class", "st-bar-label").attr("x", M.left - 10).attr("y", rowH / 2 + 5).attr("text-anchor", "end")
    .text(d => (d.c === "REST" ? "All others" : countryName(d.c)));
  g.append("rect").attr("x", M.left).attr("y", 6).attr("height", rowH - 12).attr("rx", 4)
    .attr("width", d => x(d.v) - M.left).attr("fill", d => (d.c === "REST" ? "#d5dae1" : EXPORTS))
    .on("pointermove", (event, d) => showTip(event,
      `<b>${d.c === "REST" ? "All other destinations" : countryName(d.c)}</b><br>${money(d.v)} · ${fmtPct1(d.v / total)} of Taiwan's chip exports, ${LAST}`))
    .on("pointerleave", hideTip);
  g.append("text").attr("class", "st-bar-value").attr("x", d => x(d.v) + 8).attr("y", rowH / 2 + 5)
    .text(d => `${fmtPct(d.v / total)} · ${money(d.v)}`);
}

start().catch(err => {
  console.error(err);
  document.querySelector("#loading-message").innerHTML =
    `<p class="error">Couldn't load the data: ${err.message}.<br>
     If you opened the file directly, run <code>python3 -m http.server 8000 --directory docs</code> instead.</p>`;
});
