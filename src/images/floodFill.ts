// Flood-fill only edge-connected pixels close to the top-left color.
// This is intended for photos with a fairly uniform background.
export function removeBackground(
  rgba: ArrayBuffer, width: number, height: number, tolerance = 45,
): Uint8Array {
  const pixels = new Uint8Array(rgba).slice();
  const total = width * height;
  if (!total || pixels.length !== total * 4) throw new Error('Invalid image dimensions.');
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const [bgR, bgG, bgB, bgA] = pixels;
  const limit = tolerance * tolerance;
  let head = 0;
  let tail = 0;

  function check(index: number) {
    if (visited[index]) return;
    visited[index] = 1;
    const p = index * 4;
    const r = pixels[p] - bgR;
    const g = pixels[p + 1] - bgG;
    const b = pixels[p + 2] - bgB;
    if (pixels[p + 3] === 0 || (bgA !== 0 && r * r + g * g + b * b <= limit)) {
      queue[tail++] = index;
    }
  }
  for (let x = 0; x < width; x++) {
    check(x);
    check((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    check(y * width);
    check(y * width + width - 1);
  }
  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = Math.floor(index / width);
    // Clear RGB too, so removed pixels cannot reappear when composited.
    pixels.fill(0, index * 4, index * 4 + 4);
    if (x > 0) check(index - 1);
    if (x + 1 < width) check(index + 1);
    if (y > 0) check(index - width);
    if (y + 1 < height) check(index + width);
  }
  if (tail === 0 || tail === total) {
    throw new Error('Could not isolate the leaf. Try a photo with a plain background.');
  }
  return pixels;
}

