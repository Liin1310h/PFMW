import { useTranslation } from "../../hook/useTranslation";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import ModalPortal from "./ModalPortal"; // Đảm bảo import đúng đường dẫn của bạn

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "primary";
  closeOnConfirm?: boolean;
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText,
  cancelText,
  variant = "danger",
  closeOnConfirm = true,
}: ConfirmModalProps) {
  const { t } = useTranslation();
  if (!isOpen) return null;

  const isDanger = variant === "danger";

  return (
    <ModalPortal onClose={onClose}>
      <div className="absolute inset-0 z-[1000] flex items-center justify-center p-4">
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-scrim duration-300"
          onClick={onClose}
        />

        {/* Modal */}
        <div
          className="relative w-full max-w-[450px] overflow-hidden rounded-xl bg-surface border border-line shadow-overlay p-7 sm:p-8 duration-300"
        >
          {/* Close */}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="absolute right-4 top-4 z-20 h-11 w-11 rounded-lg text-muted hover:bg-subtle hover:text-ink transition-all flex items-center justify-center"
          >
            <X size={19} />
          </button>

          <div className="relative z-10">
            {/* Icon */}
            <div
              className={`mx-auto mb-3 size-12 rounded-xl flex items-center justify-center
              
              ${
                isDanger
                  ? "bg-danger-soft text-danger"
                  : "bg-primary-soft text-muted"
              }`}
            >
              {isDanger ? (
                <AlertCircle size={24} />
              ) : (
                <CheckCircle2 size={24} />
              )}
            </div>

            {/* Text */}
            <div className="text-center space-y-2 mb-4">
              <h3 className="text-base font-semibold text-ink">
                {title}
              </h3>

              <p className="text-sm text-muted font-normal leading-relaxed px-2">
                {description}
              </p>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  onConfirm();
                  if (closeOnConfirm) {
                    onClose();
                  }
                }}
                className={`w-full py-3 rounded-lg
                text-sm font-medium  
                
                transition-all  text-on-primary
                ${
                  isDanger
                    ? "bg-danger hover:opacity-90"
                    : "bg-primary hover:bg-primary-strong"
                }`}
              >
                {confirmText ?? t.common.ok}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-lg text-sm font-medium text-muted hover:text-ink hover:bg-subtle transition-all"
              >
                {cancelText ?? t.common.cancel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
