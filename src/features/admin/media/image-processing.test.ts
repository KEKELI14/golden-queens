import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ImageRejectedError, MAX_IMAGE_EDGE, processImage, sniffImageType } from "./image-processing";

async function jpegWithGps(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 160, b: 40 } } })
    .jpeg()
    .withExif({ IFD0: { Make: "PhoneMaker", Model: "Camera" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "5/1 36/1 0/1" } })
    .toBuffer();
}

describe("sniffImageType", () => {
  it("recognises formats by their first bytes", async () => {
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#fff" } }).png().toBuffer();
    const webp = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#fff" } }).webp().toBuffer();
    expect(sniffImageType(await jpegWithGps(2, 2))).toBe("jpeg");
    expect(sniffImageType(png)).toBe("png");
    expect(sniffImageType(webp)).toBe("webp");
  });

  it("refuses anything else, whatever its name", () => {
    expect(sniffImageType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(sniffImageType(Buffer.from("%PDF-1.7"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("processImage", () => {
  it("removes camera and location metadata", async () => {
    const input = await jpegWithGps(40, 30);
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const result = await processImage(input);
    const metadata = await sharp(result.data).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.exif).toBeUndefined();
    expect(result.mimeType).toBe("image/webp");
  });

  it("scales large photos down to the maximum edge, keeping the shape", async () => {
    const input = await sharp({ create: { width: 4000, height: 2000, channels: 3, background: "#123" } }).jpeg().toBuffer();
    const result = await processImage(input);
    expect(result).toMatchObject({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE / 2 });
  });

  it("leaves small photos at their own size and makes a tiny blur preview", async () => {
    const result = await processImage(await jpegWithGps(120, 80));
    expect(result).toMatchObject({ width: 120, height: 80 });
    expect(result.blurDataUrl).toMatch(/^data:image\/webp;base64,/);
    expect(result.blurDataUrl.length).toBeLessThan(1000);
  });

  it("refuses a file that only pretends to be an image", async () => {
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from("not really a jpeg")]);
    await expect(processImage(fake)).rejects.toBeInstanceOf(ImageRejectedError);
    await expect(processImage(Buffer.from("<script>alert(1)</script>"))).rejects.toThrow(/JPEG, PNG, WebP or AVIF/);
  });
});
