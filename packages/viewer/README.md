# @hiveplotlib/viewer

Interactive, animated hive plots for the web, drawn from [Hiveplotlib](https://gitlab.com/hiveplotlib/hiveplotlib)'s JSON export.

> `@hiveplotlib/viewer` is written mostly by AI, on purpose. I maintain Hiveplotlib, and I want to support a much richer front end for hive plots than I have time to write by hand. I'm also using it to find out how far AI coding can go when the person directing it knows the subject well.
>
> I decide what gets built, and I review the user API and how the plots look. Tests compare the position of every node and edge with Hiveplotlib's own output. I have not read every line. For a smaller package that changes slowly, use [`@hiveplotlib/d3`](https://github.com/gjkoplik/hiveplotlib-javascript/tree/main/packages/d3).

It is not on npm yet.

## Draw a hive plot

Export a hive plot from Python:

```python
with open("by_degree.json", "w") as f:
    f.write(hp.to_json())
```

Then draw it:

```javascript
import { HivePlot } from "@hiveplotlib/viewer";

const byDegree = await (await fetch("by_degree.json")).json();
const plot = new HivePlot("#plot", byDegree);
```

Hovering a node highlights its edges and neighbors. Hovering an edge names its two ends.

| Option    | Default | Description                                |
| --------- | ------- | ------------------------------------------ |
| `size`    | `550`   | Width and height in pixels                 |
| `labels`  | `true`  | Whether to label the axes                  |
| `hover`   | `true`  | Whether to respond to the mouse            |
| `tooltip` | `true`  | Whether hovering shows a name in a tooltip |

## Animate it

Export the same network twice, sorted by different variables, and move between them:

```javascript
await plot.transitionTo(byExports, { duration: 1100 });
```

Or split each axis into itself and its repeat, for a hive plot exported with repeat axes:

```javascript
await plot.splitRepeatAxes({ duration: 2800 });
```

Both take `duration` in milliseconds and an `easing` function. Both resolve to `true` when they finish, or `false` if another animation takes over. For people whose system asks for reduced motion, they skip to the end.

To draw one moment of an animation, such as for recording video, prepare it and choose a point from 0 to 1:

```javascript
plot.transition(byExports).seek(0.4);
plot.repeatTransition().seek(0.4);
```

## Respond to hover

```javascript
const stop = plot.on("nodehover", ({ id, axis }) => showDetails(id));
```

| Event       | Details                                               |
| ----------- | ----------------------------------------------------- |
| `nodehover` | `id`, `axis`                                          |
| `edgehover` | `source`, `target`, `sourceAxis`, `targetAxis`, `tag` |
| `leave`     | None                                                  |

## Style it

Colors, sizes, widths, opacity, and colormaps come from the export. CSS overrides them:

```css
.hiveplot .node[data-axis="A"] {
  fill: steelblue;
}
.hiveplot {
  --hiveplot-dim: 0.2; /* opacity of everything not highlighted */
  --hiveplot-lit: 1; /* opacity of highlighted edges */
}
```

Nodes also carry `data-node-id`. Edges carry `data-source`, `data-target`, `data-source-axis`, `data-target-axis`, and `data-tag`.

## Limits

- It reads `HivePlot.to_json()` from hive plots built with the Matplotlib backend, which is Hiveplotlib's default.
- The export doesn't include your own data columns yet, so tooltips show only IDs.
- Every edge is drawn as its own SVG element, so very large networks will be slow.
