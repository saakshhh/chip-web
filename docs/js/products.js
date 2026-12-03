// Product wording shared by every view. Owner: Alex.
//
// HS 8542 is integrated circuits, so "chips" is accurate. HS 8541 is other semiconductor
// devices (diodes, transistors, solar cells, LEDs), which are not chips. Views build their
// labels from these words so the text always matches the selected product:
//
//   import { productText, capitalize } from "./products.js";
//   const t = productText(state.product);
//   `Where Japan buys its ${t.noun}`     // "...its chips" or "...its semiconductor devices"
//   `${capitalize(t.adj)} imports`        // "Chip imports" or "Semiconductor device imports"

const PRODUCTS = {
  "8542": {
    name: "integrated circuits",            // the product's name in messages
    noun: "chips",                          // plural noun in sentences
    adj: "chip",                            // before another word: "chip imports"
    short: "chip",                          // same as adj, for tight spaces
    detail: "integrated circuits (HS 8542)",
  },
  "8541": {
    name: "semiconductor devices",
    noun: "semiconductor devices",
    adj: "semiconductor device",
    short: "device",
    detail: "diodes, transistors, solar cells, LEDs and other semiconductor devices (HS 8541)",
  },
};

// The words for a product code ("8542" or "8541").
export const productText = product => PRODUCTS[String(product)];

// "chip imports" -> "Chip imports", for text that starts a label.
export const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);
