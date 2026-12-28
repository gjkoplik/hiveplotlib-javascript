// A scene is everything on screen at one moment: axes, nodes, and edges, each
// a Map from a key to an item. The key is the same in every export of a
// network, which is how items are matched between two of them.

import { curveFromSamples, radiusOf } from "./geometry.js";
import { edgeStyler, nodeStyler } from "./style.js";

/** Read the parsed output of Hiveplotlib's `HivePlot.to_json()`. */
export function readScene(data) {
  const axisData = data?.axes && Object.values(data.axes);
  if (!axisData?.length || !axisData[0].nodes) {
    throw new TypeError(
      "Expected the parsed JSON from Hiveplotlib's HivePlot.to_json().",
    );
  }

  const axes = new Map();
  const nodes = new Map();
  const edges = new Map();

  for (const [name, axis] of Object.entries(data.axes)) {
    axes.set(name, {
      name,
      label: axis.long_name ?? name,
      start: axis.start,
      end: axis.end,
      opacity: 1,
    });
    const style = nodeStyler(data.node_viz_kwargs?.[name]);
    const { unique_id: ids, x, y } = axis.nodes;
    ids.forEach((id, i) => {
      nodes.set(JSON.stringify([name, id]), {
        id,
        axis: name,
        at: [x[i], y[i]],
        style: style(i),
        opacity: 1,
      });
    });
  }

  for (const [sourceAxis, targets] of Object.entries(data.edges ?? {})) {
    for (const [targetAxis, tags] of Object.entries(targets)) {
      for (const [tag, group] of Object.entries(tags)) {
        if (!group.ids) continue;
        const style = edgeStyler(group.edge_kwargs);
        const seen = new Map();
        group.ids.forEach(([source, target], i) => {
          // repeated edges are told apart by their order
          const pair = JSON.stringify([
            sourceAxis,
            targetAxis,
            tag,
            source,
            target,
          ]);
          const copy = seen.get(pair) ?? 0;
          seen.set(pair, copy + 1);
          edges.set(`${pair}#${copy}`, {
            source,
            target,
            sourceAxis,
            targetAxis,
            tag,
            curve: curveFromSamples(group.curves[i]),
            style: style(i),
            opacity: 1,
          });
        });
      }
    }
  }

  const reach = Math.max(...[...axes.values()].map((a) => radiusOf(a.end)));
  return { axes, nodes, edges, reach };
}
