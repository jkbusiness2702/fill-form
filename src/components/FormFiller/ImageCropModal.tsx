import React, { useState, useRef, useEffect } from 'react';
import { ImageCropData, ImageField, ImageFitMode } from '../../types';
import { renderProcessedImage } from '../../utils/imageProcessor';
import { MM_PER_INCH } from '../../utils/units';
import { 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Move, 
  Check, 
  X, 
  Crop, 
  Maximize2,
  Sparkles
} from 'lucide-react';

interface ImageCropModalProps {
  field: ImageField;
  initialCropData?: Partial<ImageCropData>;
  onSave: (cropData: ImageCropData) => void;
  onClose: () => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  field,
  initialCropData,
  onSave,
  onClose
}) => {
  const [dataUrl] = useState<string>(initialCropData?.dataUrl || '');
  const [zoom, setZoom] = useState<number>(initialCropData?.zoom || 1.0);
  const [panX, setPanX] = useState<number>(initialCropData?.panX || 0); // -100 to 100
  const [panY, setPanY] = useState<number>(initialCropData?.panY || 0); // -100 to 100
  const [fitMode, setFitMode] = useState<ImageFitMode>(initialCropData?.fitMode || field.fitMode || 'crop');
  const [rotation, setRotation] = useState<number>(initialCropData?.rotation || 0);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number; initialPanX: number; initialPanY: number }>({
    x: 0,
    y: 0,
    initialPanX: 0,
    initialPanY: 0
  });

  // Calculate target aspect ratio
  const targetRatio = field.width / field.height;
  const targetDimensionsLabel = field.exactDimensionsLabel || `${field.width} mm × ${field.height} mm`;

  // Render preview canvas whenever controls change
  useEffect(() => {
    let active = true;
    if (!dataUrl) return;

    // Target preview resolution (e.g. 350x450 for 35x45mm)
    const previewW = Math.round(field.width * 10);
    const previewH = Math.round(field.height * 10);

    renderProcessedImage(dataUrl, previewW, previewH, {
      zoom,
      panX,
      panY,
      fitMode,
      rotation
    }).then(res => {
      if (active) setPreviewUrl(res);
    }).catch(err => {
      console.error('Failed to preview crop', err);
    });

    return () => {
      active = false;
    };
  }, [dataUrl, zoom, panX, panY, fitMode, rotation, field.width, field.height]);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({
      x: e.clientX,
      y: e.clientY,
      initialPanX: panX,
      initialPanY: panY
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const deltaX = e.clientX - dragStart.x;
    const deltaY = e.clientY - dragStart.y;

    // Sensible scaling: moving 200px shifts pan by 100%
    const sensitivity = 0.4;
    const newPanX = Math.max(-100, Math.min(100, dragStart.initialPanX + deltaX * sensitivity));
    const newPanY = Math.max(-100, Math.min(100, dragStart.initialPanY + deltaY * sensitivity));

    setPanX(Math.round(newPanX));
    setPanY(Math.round(newPanY));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleSave = () => {
    onSave({
      dataUrl,
      zoom,
      panX,
      panY,
      fitMode,
      rotation
    });
  };

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 select-none"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      <div className="bg-white dark:bg-slate-900 rounded-xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded bg-amber-500/20 text-amber-500 flex items-center justify-center">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Photo Position & Crop Editor
              </h2>
              <p className="text-[11px] text-slate-500">
                Target Physical Box: <strong className="text-amber-600 dark:text-amber-400">{targetDimensionsLabel}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Interactive Preview Box with strict aspect ratio */}
        <div className="p-6 bg-slate-950 flex flex-col items-center justify-center min-h-[300px] relative">
          <div 
            className="relative border-2 border-amber-500 shadow-2xl overflow-hidden cursor-move bg-slate-900 flex items-center justify-center"
            style={{
              width: targetRatio >= 1 ? '240px' : `${Math.round(260 * targetRatio)}px`,
              height: targetRatio >= 1 ? `${Math.round(240 / targetRatio)}px` : '260px'
            }}
            onMouseDown={handleMouseDown}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Processed Crop"
                className="w-full h-full object-contain pointer-events-none"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="text-xs text-slate-400">Loading preview...</div>
            )}

            {/* Crosshair guide overlay */}
            <div className="absolute inset-0 pointer-events-none opacity-20 border border-dashed border-white">
              <div className="absolute top-1/3 left-0 right-0 h-[1px] bg-white" />
              <div className="absolute top-2/3 left-0 right-0 h-[1px] bg-white" />
              <div className="absolute top-0 bottom-0 left-1/3 w-[1px] bg-white" />
              <div className="absolute top-0 bottom-0 left-2/3 w-[1px] bg-white" />
            </div>

            {/* Floating badge */}
            <div className="absolute bottom-1 right-1 bg-black/60 text-[9px] font-mono text-amber-300 px-1.5 py-0.5 rounded backdrop-blur-xs">
              {targetDimensionsLabel}
            </div>
          </div>

          <p className="text-[11px] text-slate-400 mt-3 flex items-center space-x-1">
            <Move className="w-3 h-3 text-amber-400" />
            <span>Click and drag inside the photo box to reposition</span>
          </p>
        </div>

        {/* Bottom Controls */}
        <div className="p-5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          {/* Fit Mode Selector */}
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Fit Mode:</span>
            <div className="flex items-center space-x-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setFitMode('crop')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  fitMode === 'crop'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-white'
                }`}
              >
                Crop & Fill (No distortion)
              </button>
              <button
                type="button"
                onClick={() => setFitMode('fit')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  fitMode === 'fit'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-white'
                }`}
              >
                Fit Inside (Letterbox)
              </button>
              <button
                type="button"
                onClick={() => setFitMode('fill')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  fitMode === 'fill'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-white'
                }`}
              >
                Stretch
              </button>
            </div>
          </div>

          {/* Zoom & Rotation controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="font-medium">Zoom Level:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-200">{Math.round(zoom * 100)}%</span>
              </div>
              <div className="flex items-center space-x-2">
                <ZoomOut className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="range"
                  min="0.8"
                  max="3.0"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="flex-1 accent-amber-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                />
                <ZoomIn className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 sm:pt-0">
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="flex items-center space-x-1 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate 90° ({rotation}°)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1.0);
                  setPanX(0);
                  setPanY(0);
                  setRotation(0);
                }}
                className="px-2.5 py-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-[11px]"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Action buttons */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              Pan: X: {panX}%, Y: {panY}%
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium"
              >
                Cancel
              </button>
              <button
                id="crop-modal-apply-btn"
                type="button"
                onClick={handleSave}
                className="flex items-center space-x-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-lg shadow-md transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Photo to Box</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
