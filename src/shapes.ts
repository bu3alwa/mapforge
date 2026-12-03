// Room shapes for the room tool. Each shape fills the tiles whose centres fall inside it,
// fitted to the dragged rectangle (world units, 1 = one 5 ft square).
import type { Rect } from './map';

export type RoomShape = 'rect' | 'rounded' | 'ellipse' | 'octagon' | 'hexagon' | 'diamond' | 'triangle' | 'cross';

export const ROOM_SHAPES: { id: RoomShape; name: string; icon: string }[] = [
  { id: 'rect', name: 'Rectangle', icon: '<rect x="4" y="6" width="16" height="12"/>' },
  { id: 'rounded', name: 'Rounded rectangle', icon: '<rect x="4" y="6" width="16" height="12" rx="4"/>' },
  { id: 'ellipse', name: 'Circle / oval', icon: '<circle cx="12" cy="12" r="8"/>' },
  { id: 'octagon', name: 'Octagon', icon: '<path d="M9 4h6l5 5v6l-5 5H9l-5-5V9z"/>' },
  { id: 'hexagon', name: 'Hexagon', icon: '<path d="M3 12l4.5-8h9L21 12l-4.5 8h-9z"/>' },
  { id: 'diamond', name: 'Diamond', icon: '<path d="M12 3l9 9-9 9-9-9z"/>' },
  { id: 'triangle', name: 'Triangle', icon: '<path d="M12 4l9 16H3z"/>' },
  { id: 'cross', name: 'Cross', icon: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>' },
];

/** Polygon corners in normalised coordinates (-1..1 across the rect), or null for curved shapes. */
function polygon(shape: RoomShape, r: Rect): number[] | null {
  const a = r.w / 2, b = r.h / 2;
  switch (shape) {
    case 'rect': return [-1, -1, 1, -1, 1, 1, -1, 1];
    case 'diamond': return [0, -1, 1, 0, 0, 1, -1, 0];
    case 'triangle': return [0, -1, 1, 1, -1, 1];
    case 'hexagon': return r.w >= r.h ? [-1, 0, -0.5, -1, 0.5, -1, 1, 0, 0.5, 1, -0.5, 1] : [0, -1, 1, -0.5, 1, 0.5, 0, 1, -1, 0.5, -1, -0.5];
    case 'octagon': {
      // Regular-looking chamfer: cut the same length off every corner.
      const c = Math.min(a, b) * 0.586, cx = c / a, cy = c / b;
      return [-1 + cx, -1, 1 - cx, -1, 1, -1 + cy, 1, 1 - cy, 1 - cx, 1, -1 + cx, 1, -1, 1 - cy, -1, -1 + cy];
    }
    case 'cross': {
      const m = Math.max(0.5, Math.round(Math.min(r.w, r.h) / 3) / 2), mx = m / a, my = m / b;
      return [-mx, -1, mx, -1, mx, -my, 1, -my, 1, my, mx, my, mx, 1, -mx, 1, -mx, my, -1, my, -1, -my, -mx, -my];
    }
    default: return null;
  }
}

function inPolygon(p: number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Corner radius of the rounded rectangle, as a share of its shorter half-side. */
const ROUND = 0.6;

/** Which tiles of the rect the shape covers, row by row. */
export function shapeMask(shape: RoomShape, r: Rect): Uint8Array {
  const mask = new Uint8Array(r.w * r.h);
  const a = r.w / 2, b = r.h / 2;
  const sa = a, sb = b;
  const poly = polygon(shape, { x: 0, y: 0, w: sa * 2, h: sb * 2 });
  const k = Math.min(a, b) * ROUND;
  for (let ty = 0; ty < r.h; ty++)
    for (let tx = 0; tx < r.w; tx++) {
      const x = tx + 0.5 - a, y = ty + 0.5 - b;
      let inside: boolean;
      if (shape === 'rect') inside = true;
      else if (shape === 'ellipse') inside = (x * x) / (sa * sa) + (y * y) / (sb * sb) <= 1;
      else if (shape === 'rounded') {
        const dx = Math.max(0, Math.abs(x) - (sa - k)), dy = Math.max(0, Math.abs(y) - (sb - k));
        inside = dx * dx + dy * dy <= k * k;
      } else inside = inPolygon(poly!, (x / sa) * 0.999, (y / sb) * 0.999); // nudge inward so edge tiles fall the same way on both sides
      if (inside) mask[ty * r.w + tx] = 1;
    }
  return mask;
}

/** The exact outline of the shape, for the drag preview. */
export function addShapePath(c: CanvasRenderingContext2D, shape: RoomShape, r: Rect) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, a = r.w / 2, b = r.h / 2;
  if (shape === 'ellipse') { c.ellipse(cx, cy, a, b, 0, 0, Math.PI * 2); return; }
  if (shape === 'rounded') { c.roundRect(r.x, r.y, r.w, r.h, Math.min(a, b) * ROUND); return; }
  const p = polygon(shape, r)!;
  c.moveTo(cx + p[0] * a, cy + p[1] * b);
  for (let i = 2; i < p.length; i += 2) c.lineTo(cx + p[i] * a, cy + p[i + 1] * b);
  c.closePath();
}
