// Turns Matplotlib keyword arguments, which Hiveplotlib exports, into SVG ones.

import * as chromatic from "d3-scale-chromatic";

const COLORMAPS = [
  "viridis plasma inferno magma cividis turbo",
  "Blues Greens Greys Oranges Purples Reds BuGn BuPu GnBu OrRd PuBu PuBuGn",
  "PuRd RdPu YlGn YlGnBu YlOrBr YlOrRd",
  "BrBG PRGn PiYG PuOr RdBu RdGy RdYlBu RdYlGn Spectral",
]
  .join(" ")
  .split(" ");

const DASHES = {
  "--": "5,5",
  dashed: "5,5",
  ":": "2,2",
  dotted: "2,2",
  "-.": "5,2,2,2",
  dashdot: "5,2,2,2",
};

/** A function from 0..1 to a color, for a Matplotlib colormap name. */
export function colormap(name = "viridis") {
  const reversed = name.endsWith("_r");
  const base = reversed ? name.slice(0, -2) : name;
  if (!COLORMAPS.includes(base)) {
    console.warn(
      `@hiveplotlib/viewer has no "${name}" colormap, so it is using viridis.`,
    );
    return chromatic.interpolateViridis;
  }
  const ramp = chromatic[`interpolate${base[0].toUpperCase()}${base.slice(1)}`];
  return reversed ? (t) => ramp(1 - t) : ramp;
}

function colorizer(values, cmap, low, high) {
  const known = values.filter((v) => v !== null);
  const min = low ?? known.reduce((a, b) => Math.min(a, b), Infinity);
  const max = high ?? known.reduce((a, b) => Math.max(a, b), -Infinity);
  const ramp = colormap(cmap);
  const clamp = (t) => Math.max(0, Math.min(1, t));
  return (i) =>
    values[i] === null
      ? "none"
      : ramp(max > min ? clamp((values[i] - min) / (max - min)) : 0);
}

// a setting is either one value for everything or a list with one per item
const pick = (value, i, fallback) =>
  (Array.isArray(value) ? value[i] : value) ?? fallback;

/** A function giving the style of the i-th edge. */
export function edgeStyler(kwargs = {}) {
  const color = kwargs.array
    ? colorizer(kwargs.array, kwargs.cmap, ...(kwargs.clim ?? []))
    : (i) => pick(kwargs.color ?? kwargs.c, i, "black");
  return (i) => ({
    stroke: color(i),
    "stroke-opacity": pick(kwargs.alpha, i, 0.5),
    "stroke-width": pick(kwargs.linewidth ?? kwargs.lw, i, 1.5),
    "stroke-dasharray":
      DASHES[pick(kwargs.linestyle ?? kwargs.ls, i, "-")] ?? "none",
  });
}

/** A function giving the style of the i-th node on an axis. */
export function nodeStyler(kwargs = {}) {
  const fill = kwargs.facecolor ?? kwargs.color ?? kwargs.c;
  const color =
    Array.isArray(fill) && fill.some((v) => typeof v === "number")
      ? colorizer(fill, kwargs.cmap, kwargs.vmin, kwargs.vmax)
      : (i) => pick(fill, i, "black");
  return (i) => ({
    // Matplotlib's size is an area
    r: Math.sqrt(pick(kwargs.s ?? kwargs.size, i, 20) / Math.PI),
    fill: color(i),
    "fill-opacity": pick(kwargs.alpha, i, 0.8),
    stroke: pick(kwargs.edgecolor ?? kwargs.edgecolors, i, "none"),
  });
}
