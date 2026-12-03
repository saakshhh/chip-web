// Region color key, shared by the map and the scatterplot. Owner: Alex.
//
// Both views color each country by its region with data.js's regionColor. This key reads the
// same color scale, so it always matches the charts and there is no second list of colors.
//
//   import { regionKey } from "./region-key.js";
//   el.append(regionKey());   // adds the key at the end of a view's panel

import { getCore } from "./data.js";

export function regionKey() {
  const { regions, regionColor } = getCore();
  // Alphabetical like the color scale, but with the catch-all "Other" last.
  const ordered = [...regions.filter(r => r !== "Other"), ...regions.filter(r => r === "Other")];

  const key = document.createElement("p");
  key.className = "region-key";
  const title = document.createElement("span");
  title.className = "region-key-title";
  title.textContent = "Color = region:";
  key.append(title);

  for (const region of ordered) {
    const item = document.createElement("span");
    item.className = "region-key-item";
    item.dataset.region = region;   // lets a view highlight one region (see network.js)
    const swatch = document.createElement("span");
    swatch.className = "region-key-swatch";
    swatch.style.background = regionColor(region);
    item.append(swatch, region);
    key.append(item);
  }
  return key;
}
