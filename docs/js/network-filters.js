// Map display filters. They never alter the records used by the other charts or metrics.
export const DEFAULT_MAP_FILTERS = Object.freeze({ globalLimit: 60, partnerLimit: 8, minTrade: 0 });

// Filter before limiting, so an unmapped or below-threshold flow never uses a visible slot.
// Copy before sorting: the shared data must retain its original order and contents.
export function selectMapLinks(flows, limit, minTrade, hasPosition = () => true) {
  return flows
    .filter(f => Number.isFinite(f.v) && f.v > 0 && f.v >= minTrade && hasPosition(f.e) && hasPosition(f.i))
    .sort((a, b) => b.v - a.v)
    .slice(0, limit);
}

// A zoom must preserve the same brush emphasis as a redraw.
export function mapLinkOpacity(flow, country, brushed) {
  return !country && brushed.size > 0 && !brushed.has(flow.e) && !brushed.has(flow.i) ? 0.08 : 0.85;
}
