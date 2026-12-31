/* Close-up surfaces, leaves and skies, ready for the graphics card. */

import * as THREE from "three";
import type { CityData, Surfaces } from "../shared/load.ts";
import { shared } from "./shared.ts";

const LAYERS = 11;

/** One tall picture, cut into a stack of repeating tiles. */
function stack(image: HTMLImageElement, anisotropy: number) {
  const n = image.naturalWidth, canvas = document.createElement("canvas");
  canvas.width = n;
  canvas.height = n * LAYERS;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0);
  const texture = new THREE.DataArrayTexture(new Uint8Array(pen.getImageData(0, 0, n, n * LAYERS).data.buffer), n, n, LAYERS);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function photograph(image: HTMLImageElement, anisotropy = 1) {
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function setSurfaces(from: Surfaces, anisotropy: number) {
  shared.uDetail.value = stack(from.detail, anisotropy);
  shared.uLeaf.value = photograph(from.leaf, 4);
  const sky = (image: HTMLImageElement) => {
    const texture = photograph(image);
    texture.wrapS = THREE.RepeatWrapping;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    return texture;
  };
  return { day: sky(from.day), dusk: sky(from.dusk) };
}

/** The aerial photos of one city. Without a close one, the middle one is used again. */
export function setPhotos({ meta, wide, core, near }: CityData, anisotropy: number) {
  const w = photograph(wide, anisotropy), c = photograph(core, anisotropy), n = near ? photograph(near, anisotropy) : null;
  shared.uWide.value = w;
  shared.uCore.value = c;
  shared.uNear.value = n ?? c;
  shared.uReaches.value.set(meta.half, meta.core, n ? 700 : meta.core);
  return n ? [w, c, n] : [w, c];
}

/** What windows and water mirror: the sky above, the town's own colour below. */
export function reflection(sky: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#6d7168";
  pen.fillRect(0, 0, 512, 256);
  pen.drawImage(sky, 0, 0, 512, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}
