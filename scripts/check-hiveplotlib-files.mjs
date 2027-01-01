// Fail if our copies of Hiveplotlib's example JSON files differ from the
// originals, in the data/ folder of Hiveplotlib's master branch.
//
// Hiveplotlib's own tests check that folder against what to_json() returns.

import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";

const SOURCE = "https://gitlab.com/hiveplotlib/hiveplotlib/-/raw/53-scale-hiveplotlib-to-larger-networks/data/";
const COPIES = [
  "example_hive_plot.json",
  "packages/d3/tests/fixtures/full_kwargs_hive_plot.json",
  "packages/d3/tests/fixtures/minimal_hive_plot.json",
  "packages/d3/tests/fixtures/multi_tag_hive_plot.json",
];
const TRIES = 4;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === TRIES) {
        throw new Error(`Could not download ${url}: ${error.message}`, {
          cause: error,
        });
      }
      await wait(2_000 * 2 ** attempt);
    }
  }
}

const different = [];
for (const copy of COPIES) {
  const ours = JSON.parse(await readFile(copy, "utf8"));
  const theirs = await download(SOURCE + copy.split("/").pop());
  const same = isDeepStrictEqual(ours, theirs);
  console.log(`${same ? "same     " : "DIFFERENT"} ${copy}`);
  if (!same) different.push(copy);
}

if (different.length) {
  console.error(
    "\nThese files no longer match Hiveplotlib's. Copy them again from\n" +
      "https://gitlab.com/hiveplotlib/hiveplotlib/-/tree/master/data\n" +
      "CONTRIBUTING.md has the steps, under Test Fixtures.",
  );
  process.exitCode = 1;
}
