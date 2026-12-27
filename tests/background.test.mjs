import test from 'node:test';
import assert from 'node:assert/strict';
import UPNG from 'upng-js';
import { removeBackground } from '../src/images/floodFill.ts';

test('removes connected background and preserves the center in a PNG', () => {
  const rgba = new Uint8Array(3 * 3 * 4);
  for (let i = 0; i < 9; i++) rgba.set([240, 240, 240, 255], i * 4);
  rgba.set([10, 130, 20, 255], 4 * 4);
  const cleaned = removeBackground(rgba.buffer, 3, 3);
  const png = UPNG.encode([cleaned.buffer], 3, 3, 0);
  const decoded = new Uint8Array(UPNG.toRGBA8(UPNG.decode(png))[0]);
  assert.equal(decoded[3], 0);
  assert.deepEqual([...decoded.slice(16, 20)], [10, 130, 20, 255]);
  assert.equal(rgba[3], 255, 'original is unchanged');
});

test('rejects an image with no separable foreground', () => {
  const rgba = new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255]);
  assert.throws(() => removeBackground(rgba.buffer, 2, 1), /Could not isolate/);
});

import { pickAndProcessPhoto } from '../src/images/pickPhoto.ts';

for (const source of ['camera', 'library']) {
  test(`${source} routes the selected photo to local processing`, async () => {
    const calls = [];
    const pickers = Object.fromEntries(['camera', 'library'].map((name) => [
      name, async () => {
        calls.push(name);
        return { canceled: false, assets: [{ uri: `${name}://original` }] };
      },
    ]));
    await pickAndProcessPhoto(source, pickers, async (uri) => { calls.push(uri); });
    assert.deepEqual(calls, [source, `${source}://original`]);
  });
}

test('canceling does not process or upload a photo', async () => {
  const cancel = async () => ({ canceled: true });
  await pickAndProcessPhoto('camera', { camera: cancel, library: cancel }, async () => {
    assert.fail('Canceled photos must not be processed');
  });
});
