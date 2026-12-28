// Works out what is under the mouse, and what belongs with it.

import { distanceToCurve } from "./geometry.js";

// How close the mouse has to be, in pixels on screen.
const REACH = 5;

/** The item at a point, or `null`. Nodes win over edges, as they sit on top. */
export function itemAt(scene, point, unitsPerPixel) {
  const reach = REACH * unitsPerPixel;
  let best = null;
  const consider = (type, key, item, distance) => {
    if (distance <= (best?.distance ?? reach)) {
      best = { type, key, item, distance };
    }
  };
  for (const [key, node] of scene.nodes) {
    const distance = Math.hypot(node.at[0] - point[0], node.at[1] - point[1]);
    consider("node", key, node, distance - node.style.r * unitsPerPixel);
  }
  if (best) return best;
  for (const [key, edge] of scene.edges) {
    consider("edge", key, edge, distanceToCurve(point, edge.curve));
  }
  return best;
}

/** The keys of a node with its edges and neighbors, or an edge with its ends. */
export function related(scene, { type, key, item }) {
  const edges = new Set();
  const ids = new Set(type === "node" ? [item.id] : [item.source, item.target]);
  if (type === "edge") {
    edges.add(key);
  } else {
    for (const [edgeKey, edge] of scene.edges) {
      if (edge.source !== item.id && edge.target !== item.id) continue;
      edges.add(edgeKey);
      ids.add(edge.source).add(edge.target);
    }
  }
  const keys = new Set(edges);
  for (const [nodeKey, node] of scene.nodes) {
    if (ids.has(node.id)) keys.add(nodeKey);
  }
  return keys;
}
