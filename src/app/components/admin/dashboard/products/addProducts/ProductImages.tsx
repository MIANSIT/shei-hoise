// File: components/product/ProductImages.tsx
"use client";

import React from "react";
import ImageUploader from "./ImageUploader";
import PicturesWallUploader from "./PicturesWallUploader";
import { FrontendImage } from "@/lib/types/frontendImage";
import { usePlanLimit } from "@/lib/hook/usePlanLimit";

/** The most photos one product ever keeps, whatever the plan. */
const MAX_PRODUCT_IMAGES = 5;

interface ProductImagesProps {
  images: FrontendImage[];
  setImages: (files: FrontendImage[]) => void;
  error?: string;
}

const ProductImages: React.FC<ProductImagesProps> = ({
  images = [],
  setImages,
  error,
}) => {
  const { limit } = usePlanLimit("max_images_per_product");
  // The plan's number when it is lower than the app-wide cap.
  const limitedByPlan = limit !== null && limit < MAX_PRODUCT_IMAGES;
  const maxImages = limitedByPlan ? limit : MAX_PRODUCT_IMAGES;

  return (
    <div className="col-span-full w-full">
      {images.length === 0 ? (
        <ImageUploader images={images} setImages={setImages} error={error} maxImages={maxImages} />
      ) : (
        <PicturesWallUploader
          images={images}
          setImages={setImages}
          error={error}
          maxImages={maxImages}
          limitedByPlan={limitedByPlan}
        />
      )}

      {images.length > maxImages && (
        <p className="text-yellow-500 text-sm mt-1">
          Only the first {maxImages} images will be saved.
        </p>
      )}

      {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
    </div>
  );
};

export default ProductImages;
