import { ImageOff } from 'lucide-react';
import { useState } from 'react';

export default function ImageEvidence({ imageUrl, evidence }) {
  const heatmapUrl = evidence?.heatmap_url;
  const [show, setShow] = useState(true);
  const [opacity, setOpacity] = useState(0.7);
  const [broken, setBroken] = useState(false);

  if (!imageUrl || broken) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 py-12 text-sm text-slate-500">
        <ImageOff className="h-6 w-6" />
        The image is no longer available (media is deleted after the retention period).
      </div>
    );
  }

  return (
    <div>
      {heatmapUrl && (
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={show} onChange={(e) => setShow(e.target.checked)} />
            Grad-CAM overlay
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Opacity
            <input type="range" min="0" max="1" step="0.05" value={opacity} disabled={!show} onChange={(e) => setOpacity(Number(e.target.value))} className="w-28 accent-brand-600" />
          </label>
        </div>
      )}
      <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg border border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#fff_0%_50%)] bg-[length:16px_16px]">
        <img src={imageUrl} alt="Submitted content" className="block max-h-[32rem] max-w-full" onError={() => setBroken(true)} />
        {heatmapUrl && show && (
          <img src={heatmapUrl} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" style={{ opacity }} />
        )}
      </div>
      {heatmapUrl && (
        <p className="mt-3 text-xs text-slate-500">
          Highlighted regions most increased the {evidence?.source_model === 'effnet' ? 'EfficientNet' : 'detector'}'s AI score. Red marks the strongest evidence.
        </p>
      )}
    </div>
  );
}
