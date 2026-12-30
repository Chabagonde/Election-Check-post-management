import { useEffect, useRef, useState } from 'react';
import { Crop, ScanText, X, Crosshair } from 'lucide-react';
import { AUTO_PLATE_CROP } from '../../utils/documentOcr';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const buildRotatedPreviewUrl = async (file, rotation = 0) => {
  const deg = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = objUrl;
    });
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const drawW = Math.max(1, Math.round(img.naturalWidth * scale));
    const drawH = Math.max(1, Math.round(img.naturalHeight * scale));
    const swap = deg === 90 || deg === 270;

    const canvas = document.createElement('canvas');
    canvas.width = swap ? drawH : drawW;
    canvas.height = swap ? drawW : drawH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
};

export default function PlateCropEditor({
  file,
  rotation = 0,
  initialCrop = AUTO_PLATE_CROP,
  onApplyCrop,
  onCancel,
}) {
  const containerRef = useRef(null);
  const [rotatedSrc, setRotatedSrc] = useState('');
  const [crop, setCrop] = useState(initialCrop || AUTO_PLATE_CROP);
  const [dragStart, setDragStart] = useState(null);

  useEffect(() => {
    let active = true;
    buildRotatedPreviewUrl(file, rotation)
      .then((url) => {
        if (active) setRotatedSrc(url);
      })
      .catch(() => {
        if (active) setRotatedSrc('');
      });
    return () => {
      active = false;
    };
  }, [file, rotation]);

  const getRelativePoint = (clientX, clientY) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return null;
    return {
      x: clamp((clientX - rect.left) / rect.width, 0, 1),
      y: clamp((clientY - rect.top) / rect.height, 0, 1),
    };
  };

  const handlePointerDown = (e) => {
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragStart(pt);
    setCrop({ x: pt.x, y: pt.y, width: 0.02, height: 0.02 });
  };

  const handlePointerMove = (e) => {
    if (!dragStart) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    const x = Math.min(dragStart.x, pt.x);
    const y = Math.min(dragStart.y, pt.y);
    const width = Math.max(0.05, Math.abs(pt.x - dragStart.x));
    const height = Math.max(0.05, Math.abs(pt.y - dragStart.y));
    setCrop({
      x,
      y,
      width: Math.min(width, 1 - x),
      height: Math.min(height, 1 - y),
    });
  };

  const handlePointerUp = () => {
    if (!dragStart) return;
    setDragStart(null);
  };

  const handleAutoLowerCenter = () => {
    setCrop({ ...AUTO_PLATE_CROP });
  };

  return (
    <div className="space-y-2.5 rounded-sm border-2 border-[#4E342E] bg-[#FFFDF9] p-3 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D7C9BA] pb-2">
        <p className="flex items-center gap-1.5 text-xs font-bold text-[#3E2723]">
          <Crop className="h-4 w-4 text-[#4E342E]" />
          Drag a tight rectangle around the Number Plate
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]"
          aria-label="Close crop editor"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex justify-center bg-[#2E1E1A] p-1">
        {rotatedSrc ? (
          <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative inline-block max-h-[340px] cursor-crosshair select-none touch-none overflow-hidden"
          >
            <img
              src={rotatedSrc}
              alt="Drag around number plate"
              draggable={false}
              className="block max-h-[340px] w-auto max-w-full"
            />
            {/* Crisp Rectangular Selection Overlay */}
            <div
              className="pointer-events-none absolute border-2 border-[#F59E0B] bg-amber-300/20"
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.width * 100}%`,
                height: `${crop.height * 100}%`,
                boxShadow: '0 0 0 9999px rgba(30, 18, 12, 0.55)',
              }}
            >
              <span className="absolute -top-5 left-0 whitespace-nowrap bg-[#4E342E] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
                Plate Area
              </span>
            </div>
          </div>
        ) : (
          <div className="py-16 text-xs text-[#E6D5C3]">Preparing photo for cropping...</div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-[#6D4C41]">
          Box: {Math.round(crop.width * 100)}% W × {Math.round(crop.height * 100)}% H
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={handleAutoLowerCenter}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-sm border border-[#5D4037] bg-[#F5EFE6] px-2.5 text-[11px] font-bold text-[#3E2723] hover:bg-[#EFE6D8] sm:min-h-[38px]"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Auto-Crop Lower Center
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] items-center rounded-sm border border-[#D7C9BA] bg-white px-3 text-[11px] font-bold text-[#3E2723] hover:bg-[#EFE6D8] sm:min-h-[38px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApplyCrop(crop)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm bg-[#4E342E] px-3.5 text-[11px] font-bold text-white hover:bg-[#3E2723] sm:min-h-[38px]"
          >
            <ScanText className="h-3.5 w-3.5" />
            Scan Cropped Plate
          </button>
        </div>
      </div>
    </div>
  );
}
