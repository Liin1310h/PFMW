import { Camera, X, Sparkles } from "lucide-react";
import ModalPortal from "../Base/ModalPortal";

interface AIInputMenuProps {
  isOpen: boolean;
  setIsOpen: (value: boolean) => void;
  onOpenCamera: () => void;
  onOpenVoice: () => void;
  position?: "left" | "right";
}

export default function AIInputMenu({
  isOpen,
  setIsOpen,
  onOpenCamera,
  position = "right",
}: AIInputMenuProps) {
  const positionClass =
    position === "right" ? "right-6 sm:right-8" : "left-6 sm:left-8";

  return (
    <ModalPortal>
      {/* Thay đổi quan trọng: dùng 'absolute' thay vì 'fixed' để nút neo gọn vào trong layout-main */}
      <div
        className={`absolute bottom-6 sm:bottom-8 ${positionClass} z-[1000] flex flex-col items-end gap-3 pointer-events-none`}
      >
        {isOpen && (
          <div className="flex flex-col gap-2 mb-2 duration-300 pointer-events-auto">
            {/* OCR */}
            <button
              type="button"
              onClick={() => {
                onOpenCamera();
                setIsOpen(false);
              }}
              className="group flex items-center gap-3 bg-surface border border-line rounded-lg p-2 pr-4 transition-all"
            >
              <div
                className="w-11 h-11 rounded-lg bg-primary text-on-primary flex items-center justify-center group-hover:bg-primary-strong transition-colors"
              >
                <Camera size={21} strokeWidth={2.5} />
              </div>

              <p className="text-sm font-medium text-ink whitespace-nowrap">
                Quét hóa đơn
              </p>
            </button>
          </div>
        )}

        {/* Main button */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`relative w-16 h-16 rounded-xl
          flex items-center justify-center
          
          transition-all duration-300  overflow-hidden
          pointer-events-auto
          ${
            isOpen
              ? "bg-primary text-on-primary rotate-45  "
              : "bg-primary text-on-primary hover:bg-primary-strong "
          }`}
        >
          <div className="absolute inset-0 bg-scrim" />

          <div className="relative z-10">
            {isOpen ? <X size={28} /> : <Sparkles size={28} />}
          </div>

          {!isOpen && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary-soft border-2 border-on-primary/20" />
          )}
        </button>
      </div>
    </ModalPortal>
  );
}
