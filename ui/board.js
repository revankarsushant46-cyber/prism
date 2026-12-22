export function board(changed) {
  let s =
    '<svg viewBox="0 0 480 258" role="img" aria-label="Illustrative demo PCB with U1 on the left"><rect x="48" y="30" width="384" height="209" rx="13" fill="#16183b" opacity=".17"/><rect x="48" y="23" width="384" height="209" rx="13" fill="#741b39" stroke="#bc587b" stroke-width="3"/>';
  function rect(x, y, w, h, color, r = 1) {
    s +=
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      w +
      '" height="' +
      h +
      '" rx="' +
      r +
      '" fill="' +
      color +
      '"/>';
  }
  function label(x, y, t) {
    s +=
      '<text x="' +
      x +
      '" y="' +
      y +
      '" fill="#e8eafa" font-size="11" font-family="monospace">' +
      t +
      "</text>";
  }
  for (let i = 0; i < 13; i++) {
    const y = 38 + i * 5;
    s +=
      '<path d="M88 ' +
      y +
      "h" +
      (77 + i * 2) +
      "l45 45h75l42 -42h62 M98 " +
      (213 - i * 5) +
      "h" +
      (93 - i * 2) +
      'l38 -38h80l39 39h37" stroke="#d77391" stroke-width="1.6" fill="none"/>';
  }
  for (let x of [66, 414])
    for (let y of [41, 214])
      s +=
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="8" fill="#edefff" stroke="#eaba71" stroke-width="4"/>';
  for (let i = 0; i < 8; i++)
    for (let x of [52, 391]) {
      rect(x, 65 + i * 16, 37, 14, "#161c39");
      rect(x + 7, 69 + i * 16, 20, 6, "#ebbd74");
    }
  function chip(x, y, n, id) {
    const d = n * 6 + 6;
    if (changed.includes(id)) {
      rect(x - 12, y - 12, d + 24, d + 24, "#ffad69", 6);
      rect(x - 9, y - 9, d + 18, d + 18, "#753f55", 4);
    }
    for (let i = 0; i < n; i++)
      for (let k of [-6, d]) {
        rect(x + k, y + 4 + i * 6, 6, 3, "#c2c6d7");
        rect(x + 4 + i * 6, y + k, 3, 6, "#c2c6d7");
      }
    rect(x, y, d, d, "#0c1026", 4);
    rect(x + 3, y + 3, d - 6, d - 6, "#191e35", 3);
    rect(x + 6, y + 6, 4, 4, "#aab1c5", 2);
    label(x + d / 2 - 6, y + d / 2 + 4, id);
  }
  chip(127, 101, 7, "U1");
  chip(226, 88, 11, "U2");
  chip(338, 66, 4, "U3");
  chip(338, 161, 4, "U4");
  for (let x of [112, 139, 166, 234, 261, 288])
    for (let y of [51, 190]) {
      rect(x, y, 19, 11, "#cdd2e0");
      rect(x + 4, y, 11, 11, "#b48a62");
    }
  for (let i = 0; i < 10; i++) {
    rect(197, 74 + i * 11, 6, 6, "#caae74", 3);
    rect(198, 75 + i * 11, 4, 4, "#161c39", 2);
  }
  rect(341, 121, 24, 12, "#eee");
  rect(345, 121, 16, 12, "#ffd5e2");
  label(322, 131, "D1");
  label(96, 222, "PRISM  /  PWR-01");
  label(308, 222, "REV B");
  return s + "</svg>";
}
