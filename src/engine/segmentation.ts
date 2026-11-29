export interface MagicTouchSeed {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  mode: 'add' | 'remove';
  radius: number; // normalized 0.02..0.2
}

/**
 * On-device interactive subject segmentation (color-distance + spatial flood + brush refine).
 * Produces an alpha mask Uint8ClampedArray (0..255) for the given RGBA ImageData.
 */
export function computeMagicTouchMask(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  seeds: MagicTouchSeed[],
  existingMask?: Uint8ClampedArray,
  threshold = 58
): Uint8ClampedArray {
  const total = width * height;
  const mask = existingMask && existingMask.length === total
    ? new Uint8ClampedArray(existingMask)
    : new Uint8ClampedArray(total);

  if (seeds.length === 0) return mask;

  // Sample average RGB at positive seeds
  const addSeeds = seeds.filter((s) => s.mode === 'add');
  if (addSeeds.length > 0 && !existingMask) {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    for (const s of addSeeds) {
      const px = Math.max(0, Math.min(width - 1, Math.round(s.x * (width - 1))));
      const py = Math.max(0, Math.min(height - 1, Math.round(s.y * (height - 1))));
      const idx = (py * width + px) * 4;
      rSum += rgba[idx];
      gSum += rgba[idx + 1];
      bSum += rgba[idx + 2];
      count++;
    }
    const avgR = rSum / count;
    const avgG = gSum / count;
    const avgB = bSum / count;

    // Region-growing BFS from add seeds using color similarity + spatial coherence
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    for (const s of addSeeds) {
      const px = Math.max(0, Math.min(width - 1, Math.round(s.x * (width - 1))));
      const py = Math.max(0, Math.min(height - 1, Math.round(s.y * (height - 1))));
      const pIdx = py * width + px;
      if (!visited[pIdx]) {
        visited[pIdx] = 1;
        queue[tail++] = pIdx;
      }
    }

    const threshSq = threshold * threshold * 3;
    while (head < tail) {
      const p = queue[head++];
      const cIdx = p * 4;
      const dr = rgba[cIdx] - avgR;
      const dg = rgba[cIdx + 1] - avgG;
      const db = rgba[cIdx + 2] - avgB;
      const distSq = dr * dr + dg * dg + db * db;

      if (distSq <= threshSq) {
        const soft = Math.max(0, Math.min(255, Math.round(255 * (1 - (distSq / threshSq) * 0.35))));
        mask[p] = Math.max(mask[p], soft);

        const x = p % width;
        const y = (p - x) / width;
        if (x > 0 && !visited[p - 1]) {
          visited[p - 1] = 1;
          queue[tail++] = p - 1;
        }
        if (x < width - 1 && !visited[p + 1]) {
          visited[p + 1] = 1;
          queue[tail++] = p + 1;
        }
        if (y > 0 && !visited[p - width]) {
          visited[p - width] = 1;
          queue[tail++] = p - width;
        }
        if (y < height - 1 && !visited[p + width]) {
          visited[p + width] = 1;
          queue[tail++] = p + width;
        }
      }
    }
  }

  // Apply explicit brush strokes (both add and remove refinements)
  for (const s of seeds) {
    const cx = s.x * width;
    const cy = s.y * height;
    const rad = Math.max(3, s.radius * Math.min(width, height));
    const minX = Math.max(0, Math.floor(cx - rad));
    const maxX = Math.min(width - 1, Math.ceil(cx + rad));
    const minY = Math.max(0, Math.floor(cy - rad));
    const maxY = Math.min(height - 1, Math.ceil(cy + rad));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= rad) {
          const falloff = Math.min(1, Math.max(0, 1 - (d / rad) * 0.25));
          const p = y * width + x;
          if (s.mode === 'add') {
            mask[p] = Math.max(mask[p], Math.round(255 * falloff));
          } else {
            mask[p] = Math.min(mask[p], Math.round(255 * (1 - falloff)));
          }
        }
      }
    }
  }

  return mask;
}
