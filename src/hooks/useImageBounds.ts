import { useState, useEffect } from 'react';

interface ImageBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  loaded: boolean;
}

/**
 * Hook to detect the actual visible (non-transparent) bounds of an image
 * Returns the bounding box of non-transparent pixels
 */
export function useImageBounds(src: string): ImageBounds {
  const [bounds, setBounds] = useState<ImageBounds>({
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    originalWidth: 0,
    originalHeight: 0,
    loaded: false,
  });

  useEffect(() => {
    if (!src) return;

    const img = new Image();

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      if (!ctx) {
        // Fallback: use full image dimensions
        setBounds({
          left: 0,
          top: 0,
          right: img.width,
          bottom: img.height,
          width: img.width,
          height: img.height,
          originalWidth: img.width,
          originalHeight: img.height,
          loaded: true,
        });
        return;
      }

      canvas.width = img.width;
      canvas.height = img.height;

      try {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        let minX = canvas.width;
        let minY = canvas.height;
        let maxX = 0;
        let maxY = 0;

        // Scan all pixels to find non-transparent bounds
        for (let y = 0; y < canvas.height; y++) {
          for (let x = 0; x < canvas.width; x++) {
            const alpha = data[(y * canvas.width + x) * 4 + 3];
            // Consider pixel visible if alpha > 10 (allowing for slight transparency)
            if (alpha > 10) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        // Handle case where image is fully transparent or no pixels found
        if (maxX < minX || maxY < minY) {
          minX = 0;
          minY = 0;
          maxX = canvas.width;
          maxY = canvas.height;
        }

        const bounds = {
          left: minX,
          top: minY,
          right: maxX,
          bottom: maxY,
          width: maxX - minX + 1,
          height: maxY - minY + 1,
          originalWidth: canvas.width,
          originalHeight: canvas.height,
          loaded: true,
        };
        console.log('Image bounds detected:', src, bounds);
        setBounds(bounds);
      } catch (e) {
        // CORS or other error - fallback to full image
        console.log('Could not analyze image pixels, using full dimensions');
        setBounds({
          left: 0,
          top: 0,
          right: img.width,
          bottom: img.height,
          width: img.width,
          height: img.height,
          originalWidth: img.width,
          originalHeight: img.height,
          loaded: true,
        });
      }
    };

    img.onerror = () => {
      console.error('Failed to load image:', src);
    };

    img.src = src;
  }, [src]);

  return bounds;
}
