import sharp from "sharp";

/**
 * Longest edge (px) a stored image is resized down to. Storefront layouts never
 * render wider than this, so anything larger is bytes the customer pays for and
 * never sees.
 */
const MAX_DIMENSION = 1600;

/** WebP quality. 82 is visually lossless for product photography. */
const WEBP_QUALITY = 82;

/** True when the bytes are a WebP file (RIFF container with a WEBP marker). */
function isWebp(bytes: Buffer): boolean {
  return (
    bytes.length > 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  );
}

/**
 * Re-encodes an uploaded image as a size-capped WebP.
 *
 * Uploads currently store camera-resolution PNGs, which are the single largest
 * contributor to storefront load time — a 4MB PNG typically lands under 200KB
 * as WebP with no visible difference. Doing this once at upload costs nothing
 * per request, unlike optimizing on read.
 *
 * @param input Raw bytes of the uploaded file
 * @returns WebP-encoded bytes, resized so neither edge exceeds MAX_DIMENSION
 */
export async function optimizeImage(
  input: ArrayBuffer | Uint8Array,
): Promise<Buffer> {
  const buffer =
    input instanceof Uint8Array
      ? Buffer.from(input)
      : Buffer.from(new Uint8Array(input));

  const encode = (image: sharp.Sharp) =>
    image
      // Apply EXIF orientation before metadata is stripped, or phone photos
      // come out rotated.
      .rotate()
      .resize(MAX_DIMENSION, MAX_DIMENSION, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();

  try {
    return await encode(sharp(buffer));
  } catch {
    // Some files carry colour data libvips refuses to read ("colourspace:
    // parameter space not set"). Retry once, tolerating damaged parts of the
    // file and forcing plain sRGB, before giving up.
    try {
      return await encode(sharp(buffer, { failOn: "none" }).toColourspace("srgb"));
    } catch {
      // The file is already a WebP, which is exactly what gets stored, so keep
      // it as uploaded (unresized) rather than turning a valid file away.
      if (isWebp(buffer)) return buffer;
      throw new Error(
        "This image could not be processed. Save it again as a standard JPG, PNG or WebP image, then upload it again.",
      );
    }
  }
}
