// A transition is a function from 0..1 to the scene at that moment.

import { interpolateRgb } from "d3-interpolate";
import { angleOf, lerp, lerpPoint, polar, radiusOf, turn } from "./geometry.js";

/**
 * Move from one scene to another of the same network.
 *
 * Items in both scenes move in a straight line. An edge's shape follows from
 * its three points, so halfway through it is the curve Hiveplotlib would draw
 * for nodes halfway between. Items in only one scene fade.
 */
export function between(from, to) {
  const axes = blendAll(from.axes, to.axes, (a, b, t) => ({
    ...b,
    start: lerpPoint(a.start, b.start, t),
    end: lerpPoint(a.end, b.end, t),
  }));
  const nodes = blendAll(from.nodes, to.nodes, (a, b, t) => ({
    ...b,
    at: lerpPoint(a.at, b.at, t),
    style: blendStyle(a.style, b.style, t),
  }));
  const edges = blendAll(from.edges, to.edges, (a, b, t) => ({
    ...b,
    curve: a.curve.map((p, i) => lerpPoint(p, b.curve[i], t)),
    style: blendStyle(a.style, b.style, t),
  }));
  return (t) => {
    if (t <= 0) return from;
    if (t >= 1) return to;
    return {
      axes: axes(t),
      nodes: nodes(t),
      edges: edges(t),
      reach: lerp(from.reach, to.reach, t),
    };
  };
}

/**
 * Split each axis into itself and its repeat.
 *
 * At 0 both copies lie midway between their final places, which is where
 * Hiveplotlib draws the axis when it isn't repeated. Edges within a group lie
 * flat along the axis there and open into curves as the copies turn apart.
 */
export function splitRepeats(scene) {
  const turns = new Map();
  for (const name of scene.axes.keys()) {
    const repeat = scene.axes.get(`${name}_repeat`);
    if (!repeat) continue;
    const half =
      turn(angleOf(scene.axes.get(name).end), angleOf(repeat.end)) / 2;
    turns.set(name, half);
    turns.set(`${name}_repeat`, -half);
  }
  if (!turns.size) {
    throw new Error("This hive plot has no repeat axes to split.");
  }
  const back = (axis, t) => (1 - t) * (turns.get(axis) ?? 0);
  const rotate = (point, degrees) =>
    degrees ? polar(angleOf(point) + degrees, radiusOf(point)) : point;

  return (t) => {
    if (t >= 1) return scene;
    return {
      ...scene,
      axes: mapValues(scene.axes, (axis) => ({
        ...axis,
        start: rotate(axis.start, back(axis.name, t)),
        end: rotate(axis.end, back(axis.name, t)),
      })),
      nodes: mapValues(scene.nodes, (node) => ({
        ...node,
        at: rotate(node.at, back(node.axis, t)),
      })),
      edges: mapValues(scene.edges, (edge) => {
        const [start, control, end] = edge.curve;
        const a = back(edge.sourceAxis, t);
        const b = back(edge.targetAxis, t);
        // the control point sits midway between the ends' angles, so it turns
        // by the average of what they do
        return {
          ...edge,
          curve: [
            rotate(start, a),
            rotate(control, (a + b) / 2),
            rotate(end, b),
          ],
        };
      }),
    };
  };
}

function mapValues(map, fn) {
  return new Map([...map].map(([key, value]) => [key, fn(value)]));
}

function blendAll(from, to, blend) {
  const keys = new Set([...from.keys(), ...to.keys()]);
  return (t) => {
    const out = new Map();
    for (const key of keys) {
      const a = from.get(key);
      const b = to.get(key);
      if (a && b) {
        out.set(key, {
          ...blend(a, b, t),
          opacity: lerp(a.opacity, b.opacity, t),
        });
      } else if (a) {
        out.set(key, { ...a, opacity: a.opacity * (1 - t) });
      } else {
        out.set(key, { ...b, opacity: b.opacity * t });
      }
    }
    return out;
  };
}

function blendStyle(a, b, t) {
  const out = { ...b };
  for (const key of Object.keys(b)) {
    if (a[key] === b[key]) continue;
    if (typeof a[key] === "number" && typeof b[key] === "number") {
      out[key] = lerp(a[key], b[key], t);
    } else if (
      (key === "stroke" || key === "fill") &&
      a[key] !== "none" &&
      b[key] !== "none"
    ) {
      out[key] = interpolateRgb(a[key], b[key])(t);
    } else if (t < 0.5) {
      out[key] = a[key];
    }
  }
  return out;
}
