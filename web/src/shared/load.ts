/* Reads the packed files made by the pipeline folder. */

import type { Meta } from "./model.ts";
import { asset } from "./motion.ts";

export async function json<T>(path: string): Promise<T> {
  const response = await fetch(asset(`data/${path}`));
  if (!response.ok) throw new Error(`Could not load ${path}`);
  return response.json() as Promise<T>;
}

export async function binary(path: string, step = () => {}): Promise<ArrayBuffer> {
  const response = await fetch(asset(`data/${path}`));
  if (!response.ok) throw new Error(`Could not load ${path}`);
  const packed = new Uint8Array(await response.arrayBuffer());
  step();
  /* Some servers unzip .gz files on their own, so look at the first bytes. */
  if (packed[0] !== 31 || packed[1] !== 139) return packed.buffer;
  return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

function picture(path: string, step: () => void) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    /* Unpacked here, so the first frame does not have to wait for it. */
    image.onload = () => void image.decode().catch(() => {}).then(() => { step(); resolve(image); });
    image.onerror = () => reject(new Error(`Could not load ${path}`));
    image.src = asset(path);
  });
}

/** A photo for the graphics card, unpacked away from the page so nothing has to wait for it. */
export type Photo = ImageBitmap | HTMLImageElement;
async function photo(path: string, step: () => void): Promise<Photo> {
  const response = await fetch(asset(path));
  if (!response.ok) throw new Error(`Could not load ${path}`);
  try {
    const image = await createImageBitmap(await response.blob(), { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
    step();
    return image;
  } catch { return picture(path, step); }
}

export interface CityData {
  meta: Meta; roads: ArrayBuffer; boxes: ArrayBuffer; outlines: ArrayBuffer; trees: ArrayBuffer; terrain: ArrayBuffer;
  water: HTMLImageElement;
  /** Aerial photos: the whole view, the middle 8 km, and for Blue Island the blocks around the hospital. */
  wide: Photo; core: Photo; near: Photo | null;
}
export interface Surfaces { detail: HTMLImageElement; leaf: HTMLImageElement; day: HTMLImageElement; dusk: HTMLImageElement }

export const loadMeta = (key: string) => json<Meta>(`${key}/city.json`);
export const loadClinics = (key: string) => binary(`${key}/clinics.bin.gz`);

/** The sharpest photo there is of the blocks around one hospital. */
export const loadSpot = (key: string, id: string, sharp: boolean) => photo(`data/${key}/spots/${id}${sharp ? "" : "-small"}.avif`, () => {});

/** `sharp` asks for the full photos. Phones get smaller ones. */
export async function loadCity(key: string, progress: (share: number) => void = () => {}, sharp = true): Promise<CityData> {
  let done = 0;
  const near = key === "chicago", step = () => progress(++done / (near ? 10 : 9)), size = sharp ? "" : "-small";
  const meta = await loadMeta(key);
  step();
  const sized = (name: string) => photo(`data/${key}/${name}${size}.avif`, step);
  const [[roads, boxes, outlines, trees, terrain], [water, wide, core], close] = await Promise.all([
    Promise.all((["roads", "boxes", "outlines", "trees", "terrain"] as const).map((n) => binary(`${key}/${n}.bin.gz`, step))),
    Promise.all([picture(`data/${key}/water.png`, step), sized("wide"), sized("core")]),
    near ? sized("near") : null,
  ]);
  return { meta, roads, boxes, outlines, trees, terrain, water, wide, core, near: close };
}

export async function loadSurfaces(sharp = true): Promise<Surfaces> {
  const size = sharp ? "" : "-small", [detail, leaf, day, dusk] = await Promise.all(["detail", "leaf", `sky-day${size}`, `sky-dusk${size}`].map((n) => picture(`surfaces/${n}.webp`, () => {})));
  return { detail, leaf, day, dusk };
}
