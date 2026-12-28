"""
Regenerate the viewer's test fixtures with Hiveplotlib (last run with 0.28.1).

    python packages/viewer/tests/make_fixtures.py

Every file is an unmodified ``HivePlot.to_json()`` export of the same small network:

- ``by_low.json`` and ``by_high.json``: sorted by two different variables, with repeat axes.
- ``halfway.json``: every node halfway between its radius in those two plots.
- ``one_repeat.json`` and ``plain.json``: ``by_low.json`` with one repeat axis and with none.
"""

from pathlib import Path

import numpy as np
from hiveplotlib import Edges, HivePlot, NodeCollection
from hiveplotlib.datasets import example_hive_plot

OUT = Path(__file__).parent / "fixtures"
source = example_hive_plot(num_nodes=30, num_edges=40, repeat_axes=True)
nodes = source.nodes.data.copy()
partition = source.partition_variable
edges = source.edges.data[["from", "to"]].to_numpy()


def build(data, sort, repeat_axes=True, limits=None):
    hp = HivePlot(
        nodes=NodeCollection(data, unique_id_column="unique_id"),
        edges=Edges(edges),
        partition_variable=partition,
        sorting_variables=sort,
        repeat_axes=repeat_axes,
    )
    if limits is not None:
        for axis in hp.axes:
            hp.update_axis(axis, vmin=limits[0], vmax=limits[1], build_hive_plot=False)
        hp.build_hive_plot()
    return hp


def radius(hp):
    """Each node's distance from the center."""
    placed = {}
    for axis in hp.axes.values():
        for _, row in axis.node_placements.iterrows():
            placed[row["unique_id"]] = np.hypot(row["x"], row["y"])
    return nodes["unique_id"].map(placed)


by_low, by_high = build(nodes, "low"), build(nodes, "high")
axis = next(iter(by_low.axes.values()))
halfway = nodes.assign(rho=(radius(by_low) + radius(by_high)) / 2)

exports = {
    "by_low": by_low,
    "by_high": by_high,
    "one_repeat": build(nodes, "low", repeat_axes=next(iter(by_low.axes)).removesuffix("_repeat")),
    "plain": build(nodes, "low", repeat_axes=False),
    # with the limits set to the axis's own ends, the sorting value is the radius
    "halfway": build(halfway, "rho", limits=(axis.polar_start, axis.polar_end)),
}
for name, hp in exports.items():
    (OUT / f"{name}.json").write_text(hp.to_json() + "\n")
