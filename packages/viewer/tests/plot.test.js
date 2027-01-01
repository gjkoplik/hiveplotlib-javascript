// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HivePlot } from "../src/index.js";
import { colormap } from "../src/style.js";
import { load, loadD3Fixture } from "./helpers.js";

const SIZE = 550;

// the mouse at a drawn node, or at an offset from it
function move(plot, x, y) {
  plot.svg.dispatchEvent(
    new MouseEvent("pointermove", { clientX: x, clientY: y, bubbles: true }),
  );
}
const at = (el) => [
  Number(el.getAttribute("cx")),
  Number(el.getAttribute("cy")),
];

function build(data, options) {
  const plot = new HivePlot("#plot", data, options);
  plot.svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE });
  return plot;
}

beforeEach(() => {
  document.body.innerHTML = '<div id="plot"></div>';
});
afterEach(() => vi.restoreAllMocks());

describe("input", () => {
  it("rejects anything that isn't a HivePlot export", () => {
    for (const data of [
      null,
      "data.json",
      {},
      { axes: {} },
      // a P2CP export has points instead of nodes
      { axes: { A: { start: [0, 1], end: [0, 5], points: {} } }, edges: {} },
    ]) {
      expect(() => new HivePlot("#plot", data)).toThrow(/to_json/);
    }
    expect(() => new HivePlot("#missing", load("plain"))).toThrow(/#missing/);
  });

  it("accepts an element, and draws without edges or labels", () => {
    const { axes } = load("plain");
    const plot = new HivePlot(
      document.getElementById("plot"),
      { axes },
      { labels: false, size: 300 },
    );
    expect(plot.svg.getAttribute("width")).toBe("300");
    expect(plot.svg.querySelectorAll(".node").length).toBeGreaterThan(0);
    expect(plot.svg.querySelectorAll(".edge, .axis-label")).toHaveLength(0);
  });

  it("keeps repeated edges apart", () => {
    const data = load("plain");
    const group = Object.values(Object.values(data.edges)[0])[0][0];
    const before = new HivePlot("#plot", data).svg.querySelectorAll(".edge");
    group.ids.push(group.ids[0]);
    group.curves.push(group.curves[0]);
    const after = new HivePlot("#plot", data).svg.querySelectorAll(".edge");
    expect(after.length).toBe(before.length + 1);
  });
});

describe("style", () => {
  it("uses per-item colors, widths, and sizes", () => {
    const data = loadD3Fixture("full_kwargs_hive_plot");
    const { svg } = new HivePlot("#plot", data);
    const colors = new Set(
      [...svg.querySelectorAll(".edge")].map((e) => e.getAttribute("stroke")),
    );
    expect(colors.size).toBeGreaterThan(1);
  });

  it("reads Matplotlib's short names and list values", () => {
    const data = load("plain");
    const [name, axis] = Object.entries(data.axes)[0];
    const n = axis.nodes.unique_id.length;
    data.node_viz_kwargs = {
      [name]: {
        c: Array.from({ length: n }, (_, i) => (i ? i : null)),
        s: 100,
      },
    };
    const group = Object.values(Object.values(data.edges)[0])[0][0];
    group.edge_kwargs = { c: "red", lw: 3, ls: "--", alpha: 0.2 };
    const { svg } = new HivePlot("#plot", data);
    const nodes = svg.querySelectorAll(`.node[data-axis="${name}"]`);
    expect(nodes[0].getAttribute("fill")).toBe("none");
    expect(nodes[1].getAttribute("fill")).not.toBe(
      nodes[2].getAttribute("fill"),
    );
    expect(Number(nodes[0].getAttribute("r"))).toBeCloseTo(5.642, 3);
    const edge = svg.querySelector(".edge");
    expect(edge.getAttribute("stroke")).toBe("red");
    expect(edge.getAttribute("stroke-width")).toBe("3");
    expect(edge.getAttribute("stroke-dasharray")).toBe("5,5");
    expect(edge.getAttribute("stroke-opacity")).toBe("0.2");
  });

  it("reverses colormaps and warns about unknown ones", () => {
    expect(colormap("viridis_r")(0)).toBe(colormap("viridis")(1));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(colormap("nope")(0.3)).toBe(colormap()(0.3));
    expect(warn).toHaveBeenCalledOnce();
  });

  it("colors every value the same when they are all equal", () => {
    const data = load("plain");
    const [name, axis] = Object.entries(data.axes)[0];
    data.node_viz_kwargs = { [name]: { c: axis.nodes.unique_id.map(() => 7) } };
    const { svg } = new HivePlot("#plot", data);
    expect(svg.querySelector(".node").getAttribute("fill")).toBe(colormap()(0));
  });
});

describe("hover", () => {
  it("lights a node, its edges, and its neighbors, on every axis", () => {
    const plot = build(load("by_low"));
    const seen = [];
    plot.on("nodehover", (detail) => seen.push(detail));
    const edge = plot.svg.querySelector(".edge");
    const id = edge.dataset.source;
    const node = plot.svg.querySelector(`.node[data-node-id="${id}"]`);
    move(plot, ...at(node));

    expect(String(seen[0].id)).toBe(id);
    expect(plot.svg.classList.contains("focused")).toBe(true);
    const lit = (selector) => [...plot.svg.querySelectorAll(`${selector}.lit`)];
    const edges = [...plot.svg.querySelectorAll(".edge")].filter(
      (e) => e.dataset.source === id || e.dataset.target === id,
    );
    expect(lit(".edge")).toEqual(edges);
    const ids = new Set(
      edges.flatMap((e) => [e.dataset.source, e.dataset.target]).concat(id),
    );
    expect(new Set(lit(".node").map((n) => n.dataset.nodeId))).toEqual(ids);
    expect(lit(`.node[data-node-id="${id}"]`)).toHaveLength(2);

    const tooltip = document.querySelector(".hiveplot-tooltip");
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.textContent).toBe(id);
  });

  it("names an edge's two ends", () => {
    const data = load("by_low");
    const plot = build(data);
    const seen = [];
    const stop = plot.on("edgehover", (detail) => seen.push(detail));
    // the first point along some edge that is clear of every node
    const nodes = [...plot.svg.querySelectorAll(".node")].map(at);
    const spots = [...plot.svg.querySelectorAll(".edge")].map((e) => {
      const [x0, y0, x1, y1, x2, y2] = e
        .getAttribute("d")
        .match(/-?[\d.]+/g)
        .map(Number);
      return [(x0 + 2 * x1 + x2) / 4, (y0 + 2 * y1 + y2) / 4];
    });
    const spot = spots.find((p) =>
      nodes.every((n) => Math.hypot(n[0] - p[0], n[1] - p[1]) > 15),
    );
    move(plot, ...spot);
    expect(seen).toHaveLength(1);
    const { source, target } = seen[0];
    expect(document.querySelector(".hiveplot-tooltip").textContent).toBe(
      `${source} → ${target}`,
    );
    expect(plot.svg.querySelectorAll(".edge.lit")).toHaveLength(1);

    // staying on the same edge is not a new event
    move(plot, ...spot);
    expect(seen).toHaveLength(1);
    stop();
    move(plot, 0, 0);
    move(plot, ...spot);
    expect(seen).toHaveLength(1);
  });

  it("clears when the mouse moves off or leaves", () => {
    const plot = build(load("by_low"));
    const left = vi.fn();
    plot.on("leave", left);
    const node = plot.svg.querySelector(".node");
    move(plot, 0, 0);
    expect(left).not.toHaveBeenCalled();
    move(plot, ...at(node));
    move(plot, 0, 0);
    move(plot, ...at(node));
    plot.svg.dispatchEvent(new MouseEvent("pointerleave"));
    expect(left).toHaveBeenCalledTimes(2);
    expect(plot.svg.classList.contains("focused")).toBe(false);
    expect(plot.svg.querySelectorAll(".lit")).toHaveLength(0);
    expect(document.querySelector(".hiveplot-tooltip").hidden).toBe(true);
  });

  it("can be turned off, with or without the tooltip", () => {
    const quiet = build(load("plain"), { tooltip: false });
    move(quiet, ...at(quiet.svg.querySelector(".node")));
    expect(quiet.svg.classList.contains("focused")).toBe(true);
    move(quiet, 0, 0);
    const still = build(load("plain"), { hover: false });
    move(still, ...at(still.svg.querySelector(".node")));
    expect(still.svg.classList.contains("focused")).toBe(false);
    expect(document.querySelector(".hiveplot-tooltip")).toBeNull();
  });

  it("rejects unknown events", () => {
    expect(() => build(load("plain")).on("click", () => {})).toThrow(/click/);
  });
});

describe("playing", () => {
  it("runs to the end", async () => {
    const plot = build(load("by_low"));
    const frames = vi.spyOn(globalThis, "requestAnimationFrame");
    const done = plot.transitionTo(load("by_high"), { duration: 60 });
    // the mouse is ignored while things move
    move(plot, ...at(plot.svg.querySelector(".node")));
    expect(plot.svg.classList.contains("focused")).toBe(false);
    expect(await done).toBe(true);
    expect(frames.mock.calls.length).toBeGreaterThan(1);
    const end = build(load("by_high")).svg.querySelector(".node");
    expect(at(plot.svg.querySelector(".node"))).toEqual(at(end));
  });

  it("stops when something else takes over", async () => {
    const plot = build(load("by_low"));
    const first = plot.transitionTo(load("by_high"));
    const second = plot.splitRepeatAxes({ duration: 20 });
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    const third = plot.splitRepeatAxes();
    plot.destroy();
    expect(await third).toBe(false);
    expect(document.getElementById("plot").children).toHaveLength(0);
  });

  it("skips to the end when the viewer prefers reduced motion", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const plot = build(load("by_low"));
    const frames = vi.spyOn(globalThis, "requestAnimationFrame");
    expect(await plot.transitionTo(load("by_high"))).toBe(true);
    expect(frames).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("fades what only one export has, and blends style", () => {
    const from = load("by_low");
    const to = load("by_high");
    const cut = (data) => {
      const axis = Object.values(data.axes)[0].nodes;
      return [axis.unique_id.pop(), axis.x.pop(), axis.y.pop()];
    };
    cut(to);
    const extra = Object.values(from.axes)[1].nodes;
    const gone = extra.unique_id.pop();
    extra.x.pop();
    extra.y.pop();
    for (const [data, color, ls, width] of [
      [from, "#ff0000", "-", 1],
      [to, "#0000ff", "--", 3],
    ]) {
      for (const targets of Object.values(data.edges))
        for (const tags of Object.values(targets))
          for (const group of Object.values(tags))
            group.edge_kwargs = { color, ls, linewidth: width };
    }
    const plot = build(from);
    const move = plot.transition(to);
    move.seek(0.25);
    const edge = plot.svg.querySelector(".edge");
    expect(edge.getAttribute("stroke")).toBe("rgb(191, 0, 64)");
    expect(edge.getAttribute("stroke-width")).toBe("1.5");
    expect(edge.getAttribute("stroke-dasharray")).toBe("none");
    const faded = [...plot.svg.querySelectorAll(".node[opacity]")];
    expect(faded.map((n) => n.getAttribute("opacity")).sort()).toEqual([
      "0.25",
      "0.75",
    ]);
    expect(
      faded.find((n) => n.getAttribute("opacity") === "0.25").dataset.nodeId,
    ).toBe(String(gone));
    move.seek(1);
    expect(plot.svg.querySelectorAll(".node[opacity]")).toHaveLength(0);
  });

  it("explains when there are no repeat axes", () => {
    expect(() => build(load("plain")).repeatTransition()).toThrow(/repeat/);
  });
});
