import { useTranslation } from "../../hook/useTranslation";
import type { ChangeEvent } from "react";

interface Props {
  existingImages: string[];
  newPreviews: string[];
  onSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemoveExisting: (index: number) => void;
  onRemoveNew: (index: number) => void;
}

export default function TransactionImagePicker({
  existingImages,
  newPreviews,
  onSelect,
  onRemoveExisting,
  onRemoveNew,
}: Props) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted flex items-center gap-2 ml-2">
          {t.transaction.photos2}
        </label>

        <label
          className="w-full bg-surface border border-dashed border-line p-5 rounded-xl text-sm font-medium outline-none focus-within:ring-2 focus-within:ring-primary/30 cursor-pointer flex flex-col items-center justify-center gap-2 hover:bg-subtle transition-all"
        >
          <span className="text-primary text-sm font-medium">
            {t.transaction.chooseOrDropPhotos}
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            onChange={onSelect}
            className="hidden"
          />
        </label>
      </div>

      {(existingImages.length > 0 || newPreviews.length > 0) && (
        <div className="grid grid-cols-3 gap-3">
          {existingImages.map((src, index) => (
            <div
              key={`old-${index}`}
              className="relative group overflow-hidden rounded-lg border border-line"
            >
              <img src={src} className="w-full h-24 object-cover" />

              <button
                type="button"
                onClick={() => onRemoveExisting(index)}
                className="absolute top-2 right-2 bg-primary text-on-primary px-2 py-1 rounded-xl text-sm font-medium opacity-90 hover:bg-primary transition-all"
              >
                ✕
              </button>
            </div>
          ))}

          {newPreviews.map((src, index) => (
            <div
              key={`new-${index}`}
              className="relative group overflow-hidden rounded-lg border border-line"
            >
              <img src={src} className="w-full h-24 object-cover" />

              <button
                type="button"
                onClick={() => onRemoveNew(index)}
                className="absolute top-2 right-2 bg-primary text-on-primary px-2 py-1 rounded-xl text-sm font-medium opacity-90 hover:bg-primary transition-all"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
