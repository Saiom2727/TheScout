/**
 * Geometry for the photo/logo cropper. The crop frame is `aspect` wide and 1
 * high ("frame units"; a square frame is 1×1), its centre is (0, 0). `x`/`y`
 * is where the image's centre sits relative to the frame centre; `zoom`
 * multiplies the fit's base scale (1 = cover fills the frame / contain fits
 * inside it).
 */
export type Fit = 'cover' | 'contain'
export type Crop = { zoom: number; x: number; y: number }

export const INITIAL_CROP: Crop = { zoom: 1, x: 0, y: 0 }

/** Allowed zoom for an image of w×h. Contain can shrink a logo (more padding) or zoom in to fill. */
export function zoomRange(w: number, h: number, fit: Fit): { min: number; max: number } {
  const aspect = Math.max(w, h) / Math.min(w, h)
  return fit === 'cover' ? { min: 1, max: 4 } : { min: 0.3, max: 4 * aspect }
}

/** Image size in frame units at this zoom. */
export function imageSize(
  w: number,
  h: number,
  fit: Fit,
  zoom: number,
  aspect = 1,
): { width: number; height: number } {
  const base = fit === 'cover' ? Math.max(aspect / w, 1 / h) : Math.min(aspect / w, 1 / h)
  return { width: w * base * zoom, height: h * base * zoom }
}

/** Image rectangle (top-left + size) as fractions of the frame, which spans 0..1 on each axis. */
export function layout(w: number, h: number, fit: Fit, crop: Crop, aspect = 1) {
  const { width, height } = imageSize(w, h, fit, crop.zoom, aspect)
  return {
    left: 0.5 + (crop.x - width / 2) / aspect,
    top: 0.5 + crop.y - height / 2,
    width: width / aspect,
    height,
  }
}

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Keep the crop sensible: zoom within range; a cover photo always fills the
 * frame (no empty edges); a contained logo keeps its centre inside the frame.
 */
export function clampCrop(w: number, h: number, fit: Fit, crop: Crop, aspect = 1): Crop {
  const { min, max } = zoomRange(w, h, fit)
  const zoom = clampTo(crop.zoom, min, max)
  const { width, height } = imageSize(w, h, fit, zoom, aspect)
  const mx = fit === 'cover' ? Math.max(0, (width - aspect) / 2) : aspect / 2
  const my = fit === 'cover' ? Math.max(0, (height - 1) / 2) : 0.5
  return { zoom, x: clampTo(crop.x, -mx, mx), y: clampTo(crop.y, -my, my) }
}

/**
 * Zoom to `zoom` keeping the image point under (px, py) — frame units from
 * the frame centre — in place. Pass (0, 0) to zoom about the centre.
 */
export function zoomAt(
  w: number,
  h: number,
  fit: Fit,
  crop: Crop,
  zoom: number,
  px = 0,
  py = 0,
  aspect = 1,
): Crop {
  const { min, max } = zoomRange(w, h, fit)
  const z = clampTo(zoom, min, max)
  const k = z / crop.zoom
  return clampCrop(w, h, fit, { zoom: z, x: px - (px - crop.x) * k, y: py - (py - crop.y) * k }, aspect)
}
