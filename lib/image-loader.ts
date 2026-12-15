"use client";
// Custom next/image loader: gallery photos come from pre-sized static files (scripts/gallery-variants.mjs).
// The on-demand optimizer on the shared VPS stalled for 60s+ on cold images, leaving cards empty.
import variants from "./gallery-variants.json";

const sized = variants as Record<string, number[]>;

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }) {
  const m = src.match(/^\/images\/gallery\/([^/?#]+\.webp)$/);
  const w = m ? sized[m[1]]?.find((x) => x >= width) : undefined;
  return w ? `/images/gallery/w/${w}/${m![1]}` : src;
}
