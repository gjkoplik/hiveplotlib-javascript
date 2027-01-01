// Positions are in Hiveplotlib's units, with y pointing up. Angles are in degrees.

export const lerp = (a, b, t) => a + (b - a) * t;

export const lerpPoint = (p, q, t) => [
  lerp(p[0], q[0], t),
  lerp(p[1], q[1], t),
];

export const radiusOf = ([x, y]) => Math.hypot(x, y);

export const angleOf = ([x, y]) => (Math.atan2(y, x) * 180) / Math.PI;

export const polar = (angle, radius) => {
  const a = (angle * Math.PI) / 180;
  return [radius * Math.cos(a), radius * Math.sin(a)];
};

/** The signed turn from one angle to another, from -180 up to 180. */
export const turn = (from, to) =>
  ((((to - from + 180) % 360) + 360) % 360) - 180;

/** The point a fraction `t` of the way along a curve's parameter. */
export function curvePoint([start, control, end], t) {
  const a = (1 - t) ** 2;
  const b = 2 * (1 - t) * t;
  const c = t ** 2;
  return [
    a * start[0] + b * control[0] + c * end[0],
    a * start[1] + b * control[1] + c * end[1],
  ];
}

/**
 * Recover `[start, control, end]` from an exported edge.
 *
 * Hiveplotlib draws every edge as a quadratic Bézier curve and exports points
 * sampled evenly along it, so any point between the ends gives the control
 * point exactly. The one nearest the middle is the least sensitive to rounding.
 */
export function curveFromSamples(points) {
  const start = points[0];
  const end = points[points.length - 1];
  if (points.length < 3) return [start, lerpPoint(start, end, 0.5), end];
  const k = Math.floor(points.length / 2);
  const t = k / (points.length - 1);
  const solve = (i) =>
    (points[k][i] - (1 - t) ** 2 * start[i] - t ** 2 * end[i]) /
    (2 * (1 - t) * t);
  return [start, [solve(0), solve(1)], end];
}

/** The distance from a point to a curve, checked at evenly spaced steps. */
export function distanceToCurve(point, curve, steps = 24) {
  let best = Infinity;
  let previous = curve[0];
  for (let i = 1; i <= steps; i++) {
    const next = curvePoint(curve, i / steps);
    best = Math.min(best, distanceToSegment(point, previous, next));
    previous = next;
  }
  return best;
}

function distanceToSegment([x, y], [x0, y0], [x1, y1]) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length))
    : 0;
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
}
