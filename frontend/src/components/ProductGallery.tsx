'use client';

import { useEffect, useState } from 'react';

interface ProductGalleryProps {
  images?: string[];
}

export default function ProductGallery({ images = [] }: ProductGalleryProps) {
  const [selected, setSelected] = useState(images[0] || '');

  useEffect(() => {
    setSelected(images[0] || '');
  }, [images]);

  // If no images, show placeholder
  if (images.length === 0) {
    return (
      <div className="w-full">
        <div className="rounded-lg overflow-hidden shadow-md flex justify-center items-center bg-gray-50 aspect-square max-w-[600px] sm:max-w-[800px] lg:max-w-[1024px] mx-auto">
          <div className="text-gray-400">No images available</div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Main Image */}
      <div className="rounded-lg overflow-hidden shadow-md flex justify-center items-center bg-gray-50 aspect-square max-w-[600px] sm:max-w-[800px] lg:max-w-[1024px] mx-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={selected || images[0]}
          alt="product"
          className="w-full h-full object-contain"
          onError={(e) => {
            (e.target as HTMLImageElement).src = 'https://via.placeholder.com/400?text=Image+Not+Found';
          }}
        />
      </div>

      {/* Thumbnails (Scrollable on Mobile, Centered on Desktop) */}
      {images.length > 1 && (
        <div className="flex items-center justify-start sm:justify-center gap-2.5 sm:gap-3 mt-4 overflow-x-auto pb-1">
          {images.map((img, index) => (
            <button
              type="button"
              key={`${img}-${index}`}
              onClick={() => setSelected(img)}
              aria-label={`View image ${index + 1}`}
              className={`shrink-0 cursor-pointer rounded-xl overflow-hidden border-2 transition-colors ${
                (selected || images[0]) === img
                  ? 'border-green-600'
                  : 'border-transparent hover:border-gray-300'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img}
                alt={`thumb-${index}`}
                className="w-16 h-16 sm:w-20 sm:h-20 object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://via.placeholder.com/80?text=No+Image';
                }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
