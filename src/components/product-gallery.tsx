"use client";

import { useState } from "react";

export interface ProductImageItem {
  id: string;
  image_path: string;
  alt_text: string | null;
  caption: string | null;
}

export function ProductGallery({
  images,
  productName,
}: {
  images: ProductImageItem[];
  productName: string;
}) {
  const [active, setActive] = useState(0);
  if (!images.length) return null;
  const current = images[Math.min(active, images.length - 1)];
  return (
    <div>
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-line bg-paper">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={current.image_path}
          alt={current.alt_text ?? `Foto ${productName}`}
          className="h-full w-full object-cover"
        />
      </div>
      {current.caption ? (
        <p className="mt-2 text-[11px] leading-relaxed text-muted">{current.caption}</p>
      ) : null}
      {images.length > 1 ? (
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Tampilkan foto ${index + 1} dari ${productName}`}
              aria-current={index === active}
              className={`overflow-hidden rounded-lg border transition-colors ${
                index === active ? "border-primary-700 ring-1 ring-primary-700" : "border-line hover:border-primary-700/50"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.image_path}
                alt={image.alt_text ?? `Foto ${index + 1} ${productName}`}
                className="aspect-square w-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
