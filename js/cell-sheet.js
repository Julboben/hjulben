// @ts-check
// A sheet of 2-unit cells for painting a prop's art shape by shape. Used by the
// prop modules whose art is drawn once into a sprite.

const snap = (value) => Math.round(value / 2) * 2;

/** Cells to paint shapes onto, each over the last, before `flush` draws what is left showing. */
export function cellSheet() {
  /** @type {Map<number, Map<number, string>>} */
  const rows = new Map();
  const put = (x, y, color) => {
    const row = snap(y);
    if (!rows.has(row)) rows.set(row, new Map());
    rows.get(row)?.set(snap(x), color);
  };
  const has = (x, y) => Boolean(rows.get(snap(y))?.has(snap(x)));
  return {
    put,
    has,
    /** The painted cells with nothing painted over them, as [x, y]: where snow would settle. */
    tops() {
      /** @type {[number, number][]} */
      const open = [];
      for (const [y, row] of rows) for (const x of row.keys()) if (!has(x, y - 2)) open.push([x, y]);
      return open;
    },
    /** Fills a polygon; `color` is a colour, or picks one from a cell's middle. */
    poly(points, color) {
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      for (let y = snap(Math.min(...ys)) - 2; y <= Math.max(...ys); y += 2)
        for (let x = snap(Math.min(...xs)) - 2; x <= Math.max(...xs); x += 2) {
          const cx = x + 1;
          const cy = y + 1;
          let inside = false;
          points.forEach(([ax, ay], i) => {
            const [bx, by] = points[(i || points.length) - 1];
            if (ay > cy !== by > cy && cx < ((bx - ax) * (cy - ay)) / (by - ay) + ax) inside = !inside;
          });
          if (inside) put(x, y, typeof color === "function" ? color(cx, cy) : color);
        }
    },
    /** A line through `points`, `width` wide to the right of them. */
    line(points, color, width = 2) {
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1];
        const [bx, by] = points[i];
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 2));
        for (let k = 0; k <= steps; k++)
          for (let across = 0; across < width; across += 2)
            put(ax + ((bx - ax) * k) / steps + across, ay + ((by - ay) * k) / steps, color);
      }
    },
    /**
     * A limb through `points`, centred on them and tapering from `thick` to
     * `thin`. `color` is a colour, or picks one from how far across the limb a
     * cell is, the width there, and whether the limb runs `steep` or level.
     */
    limb(points, color, thick, thin = thick) {
      const segments = points.length - 1;
      for (let i = 1; i <= segments; i++) {
        const [ax, ay] = points[i - 1];
        const [bx, by] = points[i];
        const steep = Math.abs(by - ay) > Math.abs(bx - ax);
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 2));
        for (let k = 0; k <= steps; k++) {
          const width = Math.max(2, snap(thick + ((thin - thick) * (i - 1 + k / steps)) / segments));
          for (let across = 0; across < width; across += 2) {
            const off = across - width / 2;
            put(
              ax + ((bx - ax) * k) / steps + (steep ? off : 0),
              ay + ((by - ay) * k) / steps + (steep ? 0 : off),
              typeof color === "function" ? color(across, width, steep) : color,
            );
          }
        }
      }
    },
    flush({ pixelRect }) {
      for (const [y, row] of rows) for (const [x, color] of row) pixelRect(x, y, 2, 2, color, 2);
    },
  };
}
