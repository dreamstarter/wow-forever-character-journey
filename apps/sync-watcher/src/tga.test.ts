import { describe, expect, it } from "vitest";
import { decodeTgaToRgba } from "./tga";

function buildTgaBuffer(opts: {
  width: number;
  height: number;
  bitsPerPixel: 24 | 32;
  imageType: 2 | 10;
  topOrigin?: boolean;
  payload: number[];
}): Buffer {
  const header = Buffer.alloc(18, 0);
  header[2] = opts.imageType;
  header.writeUInt16LE(opts.width, 12);
  header.writeUInt16LE(opts.height, 14);
  header[16] = opts.bitsPerPixel;
  header[17] = opts.topOrigin ? 0x20 : 0x00;
  return Buffer.concat([header, Buffer.from(opts.payload)]);
}

describe("decodeTgaToRgba", () => {
  it("decodes 24-bit uncompressed bottom-origin TGA and flips rows to top-down RGBA", () => {
    // 2x2 bottom-origin BGR: bottom row = Red, Blue; top row = Green, White
    const buf = buildTgaBuffer({
      width: 2,
      height: 2,
      bitsPerPixel: 24,
      imageType: 2,
      topOrigin: false,
      payload: [
        0, 0, 255, // bottom-left: Red
        255, 0, 0, // bottom-right: Blue
        0, 255, 0, // top-left: Green
        255, 255, 255, // top-right: White
      ],
    });

    const decoded = decodeTgaToRgba(buf);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect(Array.from(decoded.data)).toEqual([
      0, 255, 0, 255, // top-left: Green
      255, 255, 255, 255, // top-right: White
      255, 0, 0, 255, // bottom-left: Red
      0, 0, 255, 255, // bottom-right: Blue
    ]);
  });

  it("decodes 32-bit RLE top-origin TGA buffers", () => {
    // 2x1 top-origin BGRA RLE packet (run length 2 of cyan 50% alpha)
    const buf = buildTgaBuffer({
      width: 2,
      height: 1,
      bitsPerPixel: 32,
      imageType: 10,
      topOrigin: true,
      payload: [0x81, 200, 150, 10, 128],
    });

    const decoded = decodeTgaToRgba(buf);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(1);
    expect(Array.from(decoded.data)).toEqual([
      10, 150, 200, 128,
      10, 150, 200, 128,
    ]);
  });

  it("rejects truncated or unsupported TGA buffers", () => {
    expect(() => decodeTgaToRgba(Buffer.from([1, 2, 3]))).toThrow(/header/i);
    expect(() =>
      decodeTgaToRgba(
        buildTgaBuffer({
          width: 2,
          height: 2,
          bitsPerPixel: 24,
          imageType: 2,
          payload: [0, 0, 255],
        }),
      ),
    ).toThrow(/Truncated/i);
  });
});
