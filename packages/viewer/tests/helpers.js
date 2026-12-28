import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (...path) =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, ...path), "utf8"));

export const load = (name) => read("fixtures", `${name}.json`);

export const loadD3Fixture = (name) =>
  read("../../d3/tests/fixtures", `${name}.json`);

/** Every exported edge, in the order the viewer reads them. */
export function exportedEdges(data) {
  return Object.entries(data.edges).flatMap(([sourceAxis, targets]) =>
    Object.entries(targets).flatMap(([targetAxis, tags]) =>
      Object.entries(tags).flatMap(([tag, group]) =>
        (group.ids ?? []).map(([source, target], i) => ({
          source,
          target,
          sourceAxis,
          targetAxis,
          tag,
          points: group.curves[i],
        })),
      ),
    ),
  );
}

/** Every exported node placement, in the order the viewer reads them. */
export function exportedNodes(data) {
  return Object.entries(data.axes).flatMap(([axis, { nodes }]) =>
    nodes.unique_id.map((id, i) => ({
      id,
      axis,
      at: [nodes.x[i], nodes.y[i]],
    })),
  );
}

/**
 * Read back what was drawn, converted from pixels to Hiveplotlib's units.
 *
 * It works from the SVG alone, so it doesn't share the viewer's arithmetic.
 */
export function drawn(svg, data) {
  const reach = Math.max(
    ...Object.values(data.axes).map(({ end }) => Math.hypot(...end)),
  );
  const size = Number(svg.getAttribute("width"));
  const unit = (x, y) => {
    const k = (reach * 1.2) / (size / 2);
    return [(x - size / 2) * k, (size / 2 - y) * k];
  };
  const sample = (d, steps) => {
    const [x0, y0, x1, y1, x2, y2] = d.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
    return Array.from({ length: steps }, (_, i) => {
      const t = i / (steps - 1);
      const w = [(1 - t) ** 2, 2 * (1 - t) * t, t ** 2];
      return unit(
        w[0] * x0 + w[1] * x1 + w[2] * x2,
        w[0] * y0 + w[1] * y1 + w[2] * y2,
      );
    });
  };
  return {
    nodes: [...svg.querySelectorAll(".node")].map((el) => ({
      id: el.dataset.nodeId,
      axis: el.dataset.axis,
      at: unit(Number(el.getAttribute("cx")), Number(el.getAttribute("cy"))),
    })),
    edges: [...svg.querySelectorAll(".edge")].map((el) => ({
      source: el.dataset.source,
      target: el.dataset.target,
      sourceAxis: el.dataset.sourceAxis,
      targetAxis: el.dataset.targetAxis,
      tag: el.dataset.tag,
      opacity: Number(el.getAttribute("opacity") ?? 1),
      sample: (steps) => sample(el.getAttribute("d"), steps),
    })),
  };
}

/** The largest distance between matching points of two lists. */
export const furthest = (a, b) =>
  Math.max(...a.map(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1])));
