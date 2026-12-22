const test = require("node:test");
const assert = require("node:assert/strict");
const layout = require("../src/label-layout");
test("shared centres retain their coordinates and get distinct labels", () => {
  const points = [
    { x: 32, y: 62 },
    { x: 32, y: 62 },
    { x: 40, y: 40 },
    { x: 40, y: 40 },
  ];
  for (const width of [240, 540, 960]) {
    const { labels } = layout(points, points, width, 64, 32);
    assert.equal(labels[0].x, labels[1].x);
    assert.equal(labels[0].y, labels[1].y);
    assert.equal(new Set(labels.map((l) => [l.cx, l.cy].join())).size, 4);
    assert.equal(
      layout(points, [points[0]], width, 64, 32).labels[0].x,
      labels[0].x,
    );
  }
});
test("dense and single-point layouts stay within the scroll surface", () => {
  for (const n of [1, 12, 1500]) {
    const points = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
    const { labels, width, height } = layout(points, points, 310, 70, 34);
    assert.equal(new Set(labels.map((l) => l.cx + "," + l.cy)).size, n);
    assert.ok(
      labels.every(
        (l) =>
          l.cx >= 35 && l.cx <= width - 35 && l.cy >= 17 && l.cy <= height - 17,
      ),
    );
  }
});
