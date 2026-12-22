// Project every side into one coordinate system. Only the callouts move.
module.exports = function labelLayout(
  points,
  visible,
  available,
  w,
  h,
  minHeight = 0,
) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.max(...ys),
    bottom = Math.min(...ys);
  const cols = Math.max(
    1,
    Math.floor(available / w),
    Math.ceil(Math.sqrt((points.length * h) / w)),
  );
  const width = Math.max(available, cols * w);
  const rows = Math.max(
    Math.ceil(minHeight / h),
    Math.ceil(points.length / cols),
    Math.ceil(Math.max(280, Math.min(480, width * 0.62)) / h),
  );
  const height = rows * h;
  const scale = Math.min(
    (width - 36) / Math.max(1, right - left),
    (height - 36) / Math.max(1, top - bottom),
  );
  const project = (p) => ({
    x: width / 2 + (p.x - (left + right) / 2) * scale,
    y: height / 2 - (p.y - (top + bottom) / 2) * scale,
  });
  const anchors = visible.map(project);
  const slots = Array.from({ length: cols * rows }, (_, i) => {
    const cx = (((i % cols) + 0.5) * width) / cols,
      cy = (Math.floor(i / cols) + 0.5) * h;
    const covered = anchors.some(
      (a) => Math.abs(a.x - cx) < w / 2 - 2 && Math.abs(a.y - cy) < h / 2 - 3,
    );
    return { cx, cy, covered };
  });
  const labels = anchors.map(({ x, y }) => {
    let best = 0,
      min = Infinity;
    for (let i = 0; i < slots.length; i++) {
      const { cx, cy, covered } = slots[i];
      const cost = (cx - x) ** 2 + (cy - y) ** 2 + (covered ? w * w : 0);
      if (cost < min) {
        best = i;
        min = cost;
      }
    }
    const { cx, cy } = slots.splice(best, 1)[0];
    return { x, y, cx, cy };
  });
  return { width, height, labels };
};
