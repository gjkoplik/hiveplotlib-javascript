// Draws scenes as SVG, reusing elements so a scene can be drawn every frame.

import { angleOf, polar, radiusOf } from "./geometry.js";

const SVG = "http://www.w3.org/2000/svg";

// Room around the longest axis for its label, as a fraction of its length.
const MARGIN = 0.2;
const LABEL_GAP = 0.08;

const STYLES = `
.hiveplot { max-width: 100%; height: auto; overflow: visible; }
.hiveplot .edge { fill: none; }
.hiveplot .axis { stroke: black; stroke-opacity: 0.5; stroke-width: 1.5; }
.hiveplot .axis-label { font: 14px sans-serif; text-anchor: middle; dominant-baseline: central; }
.hiveplot.focused .node:not(.lit), .hiveplot.focused .edge:not(.lit) { opacity: var(--hiveplot-dim, 0.1); }
.hiveplot.focused .edge.lit { stroke-opacity: var(--hiveplot-lit, 0.9); }
`;

const round = (v) => Math.round(v * 1000) / 1000;

export class Renderer {
  constructor(container, { size, labels }) {
    const doc = container.ownerDocument;
    this.size = size;
    this.svg = doc.createElementNS(SVG, "svg");
    this.svg.setAttribute("class", "hiveplot");
    this.svg.setAttribute("width", size);
    this.svg.setAttribute("height", size);
    this.svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    const style = doc.createElementNS(SVG, "style");
    style.textContent = STYLES;
    this.svg.append(style);
    this.edges = this.#layer("path", "edge");
    this.axes = this.#layer("path", "axis");
    this.nodes = this.#layer("circle", "node");
    this.labels = labels ? this.#layer("text", "axis-label") : null;
    container.append(this.svg);
  }

  #layer(tag, className) {
    const group = this.svg.ownerDocument.createElementNS(SVG, "g");
    this.svg.append(group);
    return { group, tag, className, elements: new Map() };
  }

  /** Pixels per Hiveplotlib unit. */
  scale(scene) {
    return this.size / 2 / (scene.reach * (1 + MARGIN));
  }

  draw(scene) {
    const k = this.scale(scene);
    const half = this.size / 2;
    const px = ([x, y]) => [round(half + x * k), round(half - y * k)];

    this.#update(this.edges, scene.edges, (edge) => {
      const [start, control, end] = edge.curve.map(px);
      return {
        d: `M${start}Q${control} ${end}`,
        "data-source": edge.source,
        "data-target": edge.target,
        "data-source-axis": edge.sourceAxis,
        "data-target-axis": edge.targetAxis,
        "data-tag": edge.tag,
        ...edge.style,
      };
    });
    this.#update(this.axes, scene.axes, (axis) => ({
      d: `M${px(axis.start)}L${px(axis.end)}`,
      "data-axis": axis.name,
    }));
    this.#update(this.nodes, scene.nodes, (node) => {
      const [cx, cy] = px(node.at);
      return {
        cx,
        cy,
        "data-axis": node.axis,
        "data-node-id": node.id,
        ...node.style,
      };
    });
    if (this.labels) this.#drawLabels(scene, px);
  }

  #drawLabels(scene, px) {
    const place = (axis) => {
      const angle = angleOf(axis.end);
      const gap = scene.reach * LABEL_GAP;
      const [x, y] = px(polar(angle, radiusOf(axis.end) + gap));
      // push a label beside its axis out by half its width, so it stays clear
      // of the axis at any angle
      const label = this.labels.elements.get(axis.name)?.node;
      const width = label?.getComputedTextLength?.() ?? 0;
      const shift = (Math.cos((angle * Math.PI) / 180) * width) / 2;
      return { x: round(x + shift), y, "data-axis": axis.name };
    };
    const isNew = [...scene.axes.keys()].some(
      (name) => !this.labels.elements.has(name),
    );
    this.#update(this.labels, scene.axes, place, (axis) => axis.label);
    // a new label has no width until it is on the page
    if (isNew) this.#update(this.labels, scene.axes, place);
  }

  #update(layer, items, attributes, text) {
    for (const [key, element] of layer.elements) {
      if (!items.has(key)) {
        element.node.remove();
        layer.elements.delete(key);
      }
    }
    for (const [key, item] of items) {
      let element = layer.elements.get(key);
      if (!element) {
        const node = this.svg.ownerDocument.createElementNS(SVG, layer.tag);
        node.setAttribute("class", layer.className);
        layer.group.append(node);
        element = { node, last: {} };
        layer.elements.set(key, element);
      }
      const next = attributes(item);
      if (item.opacity !== 1) next.opacity = round(item.opacity);
      for (const name of Object.keys(element.last)) {
        if (!(name in next)) element.node.removeAttribute(name);
      }
      for (const [name, value] of Object.entries(next)) {
        if (element.last[name] !== value) {
          element.node.setAttribute(name, value);
        }
      }
      element.last = next;
      if (text) {
        const content = text(item);
        if (element.node.textContent !== content) {
          element.node.textContent = content;
        }
      }
    }
  }

  /** Emphasize some nodes and edges and dim the rest, or `null` for neither. */
  focus(keys) {
    this.svg.classList.toggle("focused", keys !== null);
    for (const layer of [this.nodes, this.edges]) {
      for (const [key, { node }] of layer.elements) {
        node.classList.toggle("lit", keys?.has(key) ?? false);
      }
    }
  }

  /** A mouse position in Hiveplotlib's units. */
  locate(event, scene) {
    const box = this.svg.getBoundingClientRect();
    const k = this.scale(scene);
    const zoom = this.size / box.width;
    return {
      point: [
        ((event.clientX - box.left) * zoom - this.size / 2) / k,
        -((event.clientY - box.top) * zoom - this.size / 2) / k,
      ],
      unitsPerPixel: zoom / k,
    };
  }
}
