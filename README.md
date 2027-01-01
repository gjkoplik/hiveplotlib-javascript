# hiveplotlib-javascript

JavaScript packages for visualizing hive plots from [Hiveplotlib](https://gitlab.com/hiveplotlib/hiveplotlib).

Hiveplotlib computes the hive plot in Python and exports it as JSON. The packages here display that JSON in a browser.

| Package                                   | What it does                                                       |
| ----------------------------------------- | ------------------------------------------------------------------ |
| [`@hiveplotlib/d3`](packages/d3/)         | Draws a hive plot with D3, as a web component or through a D3 API. |
| [`@hiveplotlib/viewer`](packages/viewer/) | Draws interactive, animated hive plots. Not on npm yet.            |

They are looked after differently:

- `@hiveplotlib/d3`: stable, and I review every change.
- `@hiveplotlib/viewer`: experimental and mostly written by AI. See [its README](packages/viewer/README.md) for what that means.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and how each package is released.
