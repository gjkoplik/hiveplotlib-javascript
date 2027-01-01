// @vitest-environment jsdom
//
// These compare the position of every node and edge the viewer draws with
// Hiveplotlib's own output.

import { beforeEach, describe, expect, it } from "vitest";
import { HivePlot } from "../src/index.js";
import {
  drawn,
  exportedEdges,
  exportedNodes,
  furthest,
  load,
  loadD3Fixture,
} from "./helpers.js";

// a hundredth of a pixel or so, in Hiveplotlib's units
const TOLERANCE = 1e-4;

function expectToMatch(plot, data) {
  const actual = drawn(plot.svg, data);
  const nodes = exportedNodes(data);
  const edges = exportedEdges(data);
  expect(nodes.length).toBeGreaterThan(0);
  expect(edges.length).toBeGreaterThan(0);

  const name = ({ id, axis }) => `${axis} ${id}`;
  expect(actual.nodes.map(name)).toEqual(nodes.map(name));
  expect(
    furthest(
      actual.nodes.map((n) => n.at),
      nodes.map((n) => n.at),
    ),
  ).toBeLessThan(TOLERANCE);

  expect(actual.edges).toHaveLength(edges.length);
  edges.forEach((edge, i) => {
    const got = actual.edges[i];
    expect([got.source, got.target, got.tag]).toEqual(
      [edge.source, edge.target, edge.tag].map(String),
    );
    expect(furthest(got.sample(edge.points.length), edge.points)).toBeLessThan(
      TOLERANCE,
    );
  });
}

beforeEach(() => {
  document.body.innerHTML = '<div id="plot"></div>';
});

describe("drawing an export", () => {
  it.each(["by_low", "by_high", "one_repeat", "plain", "halfway"])(
    "%s",
    (name) => {
      const data = load(name);
      expectToMatch(new HivePlot("#plot", data), data);
    },
  );

  it.each([
    "minimal_hive_plot",
    "multi_tag_hive_plot",
    "full_kwargs_hive_plot",
  ])("%s", (name) => {
    const data = loadD3Fixture(name);
    expectToMatch(new HivePlot("#plot", data), data);
  });
});

describe("re-sorting", () => {
  it("starts and ends on the two exports", () => {
    const plot = new HivePlot("#plot", load("by_low"));
    const move = plot.transition(load("by_high"));
    move.seek(1);
    expectToMatch(plot, load("by_high"));
    move.seek(0);
    expectToMatch(plot, load("by_low"));
  });

  it("matches Hiveplotlib's plot of the halfway positions", () => {
    const plot = new HivePlot("#plot", load("by_low"));
    plot.transition(load("by_high")).seek(0.5);
    expectToMatch(plot, load("halfway"));
  });
});

describe("splitting repeat axes", () => {
  it("ends on the export", () => {
    const plot = new HivePlot("#plot", load("by_low"));
    const split = plot.repeatTransition();
    split.seek(0.3);
    split.seek(1);
    expectToMatch(plot, load("by_low"));
  });

  it.each([
    ["every axis", "by_low"],
    ["one axis", "one_repeat"],
  ])("starts on the plot without repeat axes, with %s repeated", (_, name) => {
    const plain = load("plain");
    const plot = new HivePlot("#plot", load(name));
    plot.repeatTransition().seek(0);
    const actual = drawn(plot.svg, plain);

    const at = new Map(exportedNodes(plain).map((n) => [String(n.id), n.at]));
    for (const node of actual.nodes) {
      expect(furthest([node.at], [at.get(node.id)])).toBeLessThan(TOLERANCE);
    }

    const base = (axis) => axis.replace("_repeat", "");
    const within = actual.edges.filter(
      (e) => base(e.sourceAxis) === base(e.targetAxis),
    );
    const across = actual.edges.filter((e) => !within.includes(e));
    expect(within.length).toBeGreaterThan(0);

    const expected = exportedEdges(plain);
    expect(across).toHaveLength(expected.length);
    for (const edge of across) {
      const match = expected.find(
        (e) =>
          String(e.source) === edge.source && String(e.target) === edge.target,
      );
      expect(
        furthest(edge.sample(match.points.length), match.points),
      ).toBeLessThan(TOLERANCE);
    }

    // edges within a group are fully visible and lie flat along the axis
    for (const edge of within) {
      expect(edge.opacity).toBe(1);
      const [x, y] = plain.axes[base(edge.sourceAxis)].end;
      const length = Math.hypot(x, y);
      for (const [px, py] of edge.sample(20)) {
        expect(Math.abs(px * y - py * x) / length).toBeLessThan(TOLERANCE);
      }
    }
  });
});
