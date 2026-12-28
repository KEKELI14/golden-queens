import sharp from "sharp";

/*
 * Every uploaded photo is re-encoded before it is stored. Re-encoding drops
 * all metadata (EXIF, including GPS positions that phones record), applies
 * the camera's rotation, caps the size and converts to WebP. The original
 * file is never kept, so a photo of a young player cannot leak where it was
 * taken.
 */

/** Largest file accepted: phone photos are usually 2 to 8 MB. */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
/** Longest edge of the stored image; larger photos are scaled down. */
export const MAX_IMAGE_EDGE = 2560;
/** Refuse images over about 50 megapixels before decoding them (decompression bombs). */
const MAX_INPUT_PIXELS = 50_000_000;
const WEBP_QUALITY = 82;
const BLUR_WIDTH = 16;

export type SniffedImage = "jpeg" | "png" | "webp" | "avif";

/** The image format from the file's first bytes, whatever its name or declared type claims. */
export function sniffImageType(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte)) return "png";
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (bytes.length >= 12 && ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "avif";
  return null;
}

export const UNSUPPORTED_IMAGE_MESSAGE =
  "Upload a JPEG, PNG, WebP or AVIF photo. iPhone HEIC photos need converting first: share them as JPEG, or set the camera to Most Compatible.";

export interface ProcessedImage {
  data: Buffer;
  mimeType: "image/webp";
  width: number;
  height: number;
  byteSize: number;
  blurDataUrl: string;
}

/** A file refused for a reason the uploader can act on; the message is safe to show. */
export class ImageRejectedError extends Error {}

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new ImageRejectedError("That file is larger than 15 MB. Export a smaller copy and try again.");
  if (!sniffImageType(input)) throw new ImageRejectedError(UNSUPPORTED_IMAGE_MESSAGE);

  try {
    const pipeline = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
      .rotate()
      .resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: "inside", withoutEnlargement: true });

    const { data, info } = await pipeline.clone().webp({ quality: WEBP_QUALITY }).toBuffer({ resolveWithObject: true });
    const blur = await pipeline.clone().resize({ width: BLUR_WIDTH }).webp({ quality: 40 }).toBuffer();

    return {
      data,
      mimeType: "image/webp",
      width: info.width,
      height: info.height,
      byteSize: data.byteLength,
      blurDataUrl: `data:image/webp;base64,${blur.toString("base64")}`,
    };
  } catch {
    throw new ImageRejectedError("That image could not be read. It may be damaged or too large; try exporting it again.");
  }
}
