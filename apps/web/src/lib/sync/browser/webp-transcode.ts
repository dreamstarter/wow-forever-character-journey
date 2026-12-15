"use client";

export interface TranscodedScreenshot {
  blob: Blob;
  width: number;
  height: number;
  contentType: "image/webp" | "image/jpeg" | "image/png";
}

function loadHtmlImage(file: File): Promise<{
  image: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        image: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Unable to decode image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Resizes a screenshot to `maxWidth` (default 1920px) and transcodes it client-side to WebP (`quality: 0.84`).
 */
export async function transcodeScreenshotForUpload(
  file: File,
  options?: { maxWidth?: number; quality?: number },
): Promise<TranscodedScreenshot> {
  const maxWidth = options?.maxWidth ?? 1920;
  const quality = options?.quality ?? 0.84;

  let source: CanvasImageSource;
  let origWidth: number;
  let origHeight: number;
  let cleanup = () => {};

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    source = bitmap;
    origWidth = bitmap.width;
    origHeight = bitmap.height;
    cleanup = () => bitmap.close();
  } else {
    const loaded = await loadHtmlImage(file);
    source = loaded.image;
    origWidth = loaded.width;
    origHeight = loaded.height;
    cleanup = loaded.cleanup;
  }

  try {
    const scale = origWidth > maxWidth ? maxWidth / origWidth : 1;
    const width = Math.max(1, Math.round(origWidth * scale));
    const height = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("2D canvas context is unavailable.");
    }
    ctx.drawImage(source, 0, 0, width, height);

    const webpBlob = await canvasToBlob(canvas, "image/webp", quality);
    if (webpBlob && webpBlob.type === "image/webp") {
      return { blob: webpBlob, width, height, contentType: "image/webp" };
    }

    const jpegBlob = await canvasToBlob(canvas, "image/jpeg", quality);
    if (jpegBlob) {
      return { blob: jpegBlob, width, height, contentType: "image/jpeg" };
    }

    return {
      blob: file,
      width: origWidth,
      height: origHeight,
      contentType: file.type === "image/png" ? "image/png" : "image/jpeg",
    };
  } finally {
    cleanup();
  }
}
