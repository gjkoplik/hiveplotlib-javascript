// Hover and animation in Chrome, on a page built with each bundler.
// Needs Chrome installed, which GitHub's runners have.

import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { build as viteBuild } from "vite";
import webpack from "webpack";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HTML = `<!doctype html><div id="plot"></div><script type="module" src="./main.js"></script>`;
const MAIN = `
  import { HivePlot } from "@hiveplotlib/viewer";
  const load = async (name) => (await fetch(name + ".json")).json();
  window.data = { low: await load("by_low"), high: await load("by_high") };
  window.plot = new HivePlot("#plot", window.data.low);
  window.ready = true;
`;
const TYPES = {
  html: "text/html",
  js: "text/javascript",
  json: "application/json",
};

const bundlers = {
  webpack: (root, out) =>
    new Promise((done, fail) =>
      webpack(
        {
          mode: "production",
          context: root,
          entry: "./main.js",
          output: { path: out, filename: "main.js" },
          performance: { hints: false },
        },
        (error, stats) =>
          error || stats.hasErrors()
            ? fail(error ?? new Error(stats.toString()))
            : done(),
      ),
    ).then(() => writeFile(join(out, "index.html"), HTML)),
  vite: (root, out) =>
    viteBuild({
      root,
      base: "./", // served from a subfolder
      logLevel: "error",
      build: { outDir: out, target: "esnext" },
    }),
};

let root, browser, server;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "viewer-"));
  await writeFile(join(root, "index.html"), HTML);
  await writeFile(join(root, "main.js"), MAIN);
  await writeFile(join(root, "package.json"), '{ "type": "module" }');
  // a copy of the package, so the bundlers find it the way an install would
  const installed = join(root, "node_modules/@hiveplotlib/viewer");
  await mkdir(installed, { recursive: true });
  const source = resolve(import.meta.dirname, "..");
  for (const name of ["package.json", "src"]) {
    await cp(join(source, name), join(installed, name), { recursive: true });
  }
  for (const name of ["d3-interpolate", "d3-scale-chromatic", "d3-color"]) {
    await cp(
      resolve(source, "../../node_modules", name),
      join(root, "node_modules", name),
      { recursive: true },
    );
  }
  await Promise.all(
    Object.entries(bundlers).map(async ([name, build]) => {
      const out = join(root, `out-${name}`);
      await mkdir(out);
      await build(root, out);
      for (const fixture of ["by_low", "by_high"]) {
        await cp(
          resolve(import.meta.dirname, `fixtures/${fixture}.json`),
          join(out, `${fixture}.json`),
        );
      }
    }),
  );
  server = createServer(async (request, response) => {
    const path = request.url.endsWith("/")
      ? `${request.url}index.html`
      : request.url;
    try {
      const body = await readFile(join(root, path));
      response.setHeader("content-type", TYPES[path.split(".").pop()]);
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, done));
  browser = await chromium.launch({ channel: "chrome" });
}, 60_000);

afterAll(async () => {
  await browser?.close();
  server?.close();
  await rm(root, { recursive: true, force: true });
});

describe.each(Object.keys(bundlers))("built with %s", (name) => {
  let page;
  const errors = [];

  beforeAll(async () => {
    page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://localhost:${server.address().port}/out-${name}/`);
    await page.waitForFunction(() => window.ready);
  });

  it("dims everything unrelated to the hovered node", async () => {
    const node = page.locator(".node").first();
    const box = await node.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const id = await node.getAttribute("data-node-id");
    expect(await page.locator(".hiveplot-tooltip").textContent()).toBe(id);
    expect(await page.locator(".hiveplot-tooltip").isVisible()).toBe(true);
    const opacities = await page
      .locator(".node, .edge")
      .evaluateAll((all) =>
        all.map((el) => [
          el.classList.contains("lit"),
          getComputedStyle(el).opacity,
        ]),
      );
    expect(new Set(opacities.map(String))).toEqual(
      new Set(["true,1", "false,0.1"]),
    );
    const edge = page.locator(".edge.lit").first();
    expect(
      await edge.evaluate((el) => getComputedStyle(el).strokeOpacity),
    ).toBe("0.9");
    await page.mouse.move(1, 1);
    expect(await page.locator(".hiveplot-tooltip").isVisible()).toBe(false);
  });

  it("animates through positions in between, and arrives", async () => {
    const result = await page.evaluate(async () => {
      const node = document.querySelector(".node");
      const place = () =>
        [node.getAttribute("cx"), node.getAttribute("cy")].join();
      const seen = new Set([place()]);
      const watcher = new MutationObserver(() => seen.add(place()));
      watcher.observe(node, { attributes: true });
      const finished = await window.plot.transitionTo(window.data.high, {
        duration: 300,
      });
      await window.plot.splitRepeatAxes({ duration: 100 });
      watcher.disconnect();
      return { finished, places: seen.size };
    });
    expect(result.finished).toBe(true);
    expect(result.places).toBeGreaterThan(5);
    expect(errors).toEqual([]);
  });
});
