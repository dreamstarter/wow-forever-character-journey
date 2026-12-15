export interface DecodedTgaImage {
  width: number;
  height: number;
  data: Buffer;
}

/**
 * Decodes uncompressed (type 2) or RLE (type 10) 24-bit/32-bit Truevision TGA
 * buffers into top-down 4-channel RGBA buffers suitable for `sharp({ raw })`.
 */
export function decodeTgaToRgba(buffer: Buffer): DecodedTgaImage {
  if (buffer.length < 18) {
    throw new Error("Invalid TGA buffer: header shorter than 18 bytes.");
  }

  const idLength = buffer[0]!;
  const colorMapType = buffer[1]!;
  const imageType = buffer[2]!;
  const colorMapLength = buffer.readUInt16LE(5);
  const colorMapEntrySize = buffer[7]!;
  const width = buffer.readUInt16LE(12);
  const height = buffer.readUInt16LE(14);
  const bitsPerPixel = buffer[16]!;
  const descriptor = buffer[17]!;

  if (colorMapType !== 0 && colorMapLength > 0) {
    throw new Error("Unsupported TGA format: color-mapped images are not supported.");
  }
  if (imageType !== 2 && imageType !== 10) {
    throw new Error(`Unsupported TGA image type ${imageType} (expected 2 or 10).`);
  }
  if (width === 0 || height === 0) {
    throw new Error("Invalid TGA dimensions (width and height must be positive).");
  }
  if (bitsPerPixel !== 24 && bitsPerPixel !== 32) {
    throw new Error(`Unsupported TGA bit depth ${bitsPerPixel} (expected 24 or 32).`);
  }

  const bytesPerPixel = bitsPerPixel / 8;
  const colorMapBytes =
    colorMapType === 1 ? Math.ceil((colorMapLength * colorMapEntrySize) / 8) : 0;
  let offset = 18 + idLength + colorMapBytes;

  const pixelCount = width * height;
  const rgba = Buffer.alloc(pixelCount * 4);
  const isTopOrigin = (descriptor & 0x20) !== 0;

  const writePixel = (pixelIndex: number, srcOffset: number) => {
    const row = Math.floor(pixelIndex / width);
    const col = pixelIndex % width;
    const targetRow = isTopOrigin ? row : height - 1 - row;
    const dstOffset = (targetRow * width + col) * 4;

    rgba[dstOffset] = buffer[srcOffset + 2]!;
    rgba[dstOffset + 1] = buffer[srcOffset + 1]!;
    rgba[dstOffset + 2] = buffer[srcOffset]!;
    rgba[dstOffset + 3] = bytesPerPixel === 4 ? buffer[srcOffset + 3]! : 255;
  };

  if (imageType === 2) {
    const requiredBytes = pixelCount * bytesPerPixel;
    if (offset + requiredBytes > buffer.length) {
      throw new Error("Truncated uncompressed TGA pixel payload.");
    }
    for (let i = 0; i < pixelCount; i += 1) {
      writePixel(i, offset);
      offset += bytesPerPixel;
    }
  } else {
    let pixelIndex = 0;
    while (pixelIndex < pixelCount) {
      if (offset >= buffer.length) {
        throw new Error("Truncated RLE TGA packet header.");
      }
      const headerByte = buffer[offset]!;
      offset += 1;
      const runLength = (headerByte & 0x7f) + 1;
      if (pixelIndex + runLength > pixelCount) {
        throw new Error("Malformed RLE TGA packet exceeds image bounds.");
      }

      if ((headerByte & 0x80) !== 0) {
        if (offset + bytesPerPixel > buffer.length) {
          throw new Error("Truncated RLE TGA run pixel.");
        }
        for (let r = 0; r < runLength; r += 1) {
          writePixel(pixelIndex, offset);
          pixelIndex += 1;
        }
        offset += bytesPerPixel;
      } else {
        const rawBytes = runLength * bytesPerPixel;
        if (offset + rawBytes > buffer.length) {
          throw new Error("Truncated RLE TGA raw packet.");
        }
        for (let r = 0; r < runLength; r += 1) {
          writePixel(pixelIndex, offset);
          offset += bytesPerPixel;
          pixelIndex += 1;
        }
      }
    }
  }

  return { width, height, data: rgba };
}
