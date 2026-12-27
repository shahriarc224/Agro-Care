import * as ImageManipulator from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import { Buffer } from 'buffer';
import * as UPNG from 'upng-js';

import { removeBackground } from './floodFill';

export async function processLeafImage(uri: string): Promise<string> {
  // Decode at a bounded size. The native manipulator renders the photo in its
  // displayed orientation before we read its pixels.
  const context = ImageManipulator.ImageManipulator.manipulate(uri, { maxWidth: 1200, maxHeight: 1200 });
  try {
    const rendered = await context.renderAsync();
    try {
      const png = await rendered.saveAsync({ format: ImageManipulator.SaveFormat.PNG, base64: true });
      if (!png.base64) throw new Error('Could not read the photo.');
      // Let the loading indicator render before the pixel loop.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const bytes = Buffer.from(png.base64, 'base64');
      const input = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const decoded = UPNG.decode(input);
      const pixels = removeBackground(UPNG.toRGBA8(decoded)[0], decoded.width, decoded.height);
      const output = UPNG.encode([pixels.buffer as ArrayBuffer], decoded.width, decoded.height, 0);
      const file = new File(Paths.cache, `leaf-processed-${Date.now()}.png`);
      file.create();
      file.write(new Uint8Array(output));
      return file.uri;
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}
