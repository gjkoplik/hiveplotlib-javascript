import { itemAt, related } from "./hover.js";
import { Renderer } from "./render.js";
import { readScene } from "./scene.js";
import { between, splitRepeats } from "./transitions.js";

/** Starts slowly, speeds up, and slows down again. */
export const easeInOut = (t) =>
  t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

const EVENTS = ["nodehover", "edgehover", "leave"];

/** An interactive hive plot, drawn from Hiveplotlib's JSON export. */
export class HivePlot {
  #renderer;
  #container;
  #tooltip = null;
  #scene;
  #hovered = null;
  #running = null;
  #listeners = new Map(EVENTS.map((name) => [name, new Set()]));

  /**
   * @param {Element|string} target The element to draw in, or a selector for it.
   * @param {Object} data Parsed output of Hiveplotlib's `HivePlot.to_json()`.
   * @param {Object} [options]
   * @param {number} [options.size=550] Width and height in pixels.
   * @param {boolean} [options.labels=true] Whether to label the axes.
   * @param {boolean} [options.hover=true] Whether to respond to the mouse.
   * @param {boolean} [options.tooltip=true] Whether hovering names the node or edge.
   */
  constructor(target, data, options = {}) {
    const { size = 550, labels = true, hover = true, tooltip = true } = options;
    this.#container =
      typeof target === "string" ? document.querySelector(target) : target;
    if (!this.#container)
      throw new Error(`Nothing on the page matches ${target}.`);
    this.#scene = readScene(data);
    this.#renderer = new Renderer(this.#container, { size, labels });
    this.#renderer.draw(this.#scene);
    if (hover) {
      const { svg } = this.#renderer;
      svg.addEventListener("pointermove", (event) => this.#onMove(event));
      svg.addEventListener("pointerleave", () => this.#setHover(null));
      if (tooltip) this.#tooltip = createTooltip(this.#container);
    }
  }

  /** The SVG element, for styling or saving. */
  get svg() {
    return this.#renderer.svg;
  }

  /**
   * Listen for `"nodehover"`, `"edgehover"`, or `"leave"`.
   *
   * @returns {Function} Call it to stop listening.
   */
  on(name, listener) {
    const listeners = this.#listeners.get(name);
    if (!listeners) {
      throw new Error(`No "${name}" event. Choose from ${EVENTS.join(", ")}.`);
    }
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  /** Prepare a move to another export of the same network. */
  transition(data) {
    return this.#animation(() => between(this.#scene, readScene(data)));
  }

  /** Prepare to split each axis into itself and its repeat. */
  repeatTransition() {
    return this.#animation(() => splitRepeats(this.#scene));
  }

  /** Animate to another export of the same network. */
  transitionTo(data, options) {
    return this.transition(data).play(options);
  }

  /** Animate each axis splitting into itself and its repeat. */
  splitRepeatAxes(options) {
    return this.repeatTransition().play(options);
  }

  /** Remove the plot from the page. */
  destroy() {
    this.#stop();
    this.#renderer.svg.remove();
    this.#tooltip?.remove();
  }

  #animation(prepare) {
    const sceneAt = prepare();
    const seek = (t) => {
      this.#stop();
      this.#show(sceneAt(Math.max(0, Math.min(1, t))));
    };
    return {
      /** Draw one moment, from 0 to 1, with no easing. */
      seek,
      /**
       * Play it through. Resolves to `true` at the end, or `false` if something
       * else took over first.
       */
      play: ({ duration = 1000, easing = easeInOut } = {}) => {
        seek(0);
        if (duration <= 0 || prefersReducedMotion()) {
          seek(1);
          return Promise.resolve(true);
        }
        return new Promise((resolve) => {
          const started = performance.now();
          const run = { resolve, frame: 0 };
          const step = () => {
            const t = Math.min(1, (performance.now() - started) / duration);
            this.#show(sceneAt(t < 1 ? easing(t) : 1));
            if (t < 1) {
              run.frame = requestAnimationFrame(step);
            } else {
              this.#running = null;
              resolve(true);
            }
          };
          this.#running = run;
          run.frame = requestAnimationFrame(step);
        });
      },
    };
  }

  #stop() {
    if (!this.#running) return;
    cancelAnimationFrame(this.#running.frame);
    this.#running.resolve(false);
    this.#running = null;
  }

  #show(scene) {
    this.#setHover(null);
    this.#scene = scene;
    this.#renderer.draw(scene);
  }

  #onMove(event) {
    if (this.#running) return;
    const { point, unitsPerPixel } = this.#renderer.locate(event, this.#scene);
    this.#setHover(itemAt(this.#scene, point, unitsPerPixel), event);
  }

  #setHover(found, event) {
    if (found && this.#tooltip) this.#placeTooltip(found, event);
    if (found?.key === this.#hovered) return;
    if (!found && this.#hovered === null) return;
    this.#hovered = found?.key ?? null;
    this.#renderer.focus(found && related(this.#scene, found));
    if (!found) {
      if (this.#tooltip) this.#tooltip.hidden = true;
      this.#emit("leave", {});
    } else if (found.type === "node") {
      const { id, axis } = found.item;
      this.#emit("nodehover", { id, axis, event });
    } else {
      const { source, target, sourceAxis, targetAxis, tag } = found.item;
      this.#emit("edgehover", {
        source,
        target,
        sourceAxis,
        targetAxis,
        tag,
        event,
      });
    }
  }

  #emit(name, detail) {
    for (const listener of this.#listeners.get(name)) listener(detail);
  }

  #placeTooltip({ type, item }, event) {
    this.#tooltip.textContent =
      type === "node" ? `${item.id}` : `${item.source} → ${item.target}`;
    this.#tooltip.hidden = false;
    this.#tooltip.style.left = `${event.clientX + 12}px`;
    this.#tooltip.style.top = `${event.clientY + 12}px`;
  }
}

function createTooltip(container) {
  const tooltip = container.ownerDocument.createElement("div");
  tooltip.className = "hiveplot-tooltip";
  tooltip.hidden = true;
  // fixed, so the container needs no positioning of its own
  Object.assign(tooltip.style, {
    position: "fixed",
    zIndex: 1000,
    padding: "4px 8px",
    borderRadius: "4px",
    background: "rgba(255, 255, 255, 0.95)",
    boxShadow: "0 1px 4px rgba(0, 0, 0, 0.3)",
    font: "13px sans-serif",
    pointerEvents: "none",
  });
  container.append(tooltip);
  return tooltip;
}

const prefersReducedMotion = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
