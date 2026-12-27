import {
  X,
  Camera as CameraIcon,
  Image as ImageIcon,
  AlertCircle,
  Sparkles,
  ScanLine,
} from "lucide-react";
import { useRef, useState, useEffect } from "react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFileSelect: (file: File) => void;
  isProcessing: boolean;
}

export default function CameraModal({
  isOpen,
  onClose,
  onFileSelect,
  isProcessing,
}: ModalProps) {
  const [hasCamera, setHasCamera] = useState<boolean>(true);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [isDesktopCameraOpen, setIsDesktopCameraOpen] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  useEffect(() => {
    if (isOpen) {
      checkCameraSupport();
    }
  }, [isOpen]);

  const checkCameraSupport = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        setHasCamera(false);
        return;
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(
        (device) => device.kind === "videoinput",
      );

      setHasCamera(videoDevices.length > 0);
    } catch (err) {
      console.error(err);
      setHasCamera(false);
    }
  };

  const openDesktopCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
      });

      setStream(mediaStream);
      setIsDesktopCameraOpen(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      }, 0);
    } catch (err) {
      console.error(err);
      alert("Không thể truy cập camera");
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);

    canvas.toBlob((blob) => {
      if (!blob) return;

      const file = new File([blob], "receipt.jpg", {
        type: "image/jpeg",
      });

      onFileSelect(file);
      closeDesktopCamera();
    }, "image/jpeg");
  };

  const closeDesktopCamera = () => {
    stream?.getTracks().forEach((track) => track.stop());

    setStream(null);
    setIsDesktopCameraOpen(false);
  };

  const handleClose = () => {
    closeDesktopCamera();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelect(e.target.files[0]);
      e.target.value = "";
    }
  };

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stream]);

  if (!isOpen) return null;

  if (isProcessing) {
    return (
      <div
        className="fixed inset-0 z-[300] flex items-center justify-center bg-scrim p-4"
      >
        <div
          className="relative w-full max-w-md overflow-hidden rounded-xl bg-surface border border-line shadow-overlay p-8 text-center"
        >

          <div className="relative z-10">
            <div
              className="mx-auto mb-5 h-16 w-16 rounded-lg bg-primary text-on-primary flex items-center justify-center"
            >
              <Sparkles size={30} className="animate-pulse" />
            </div>


            <h2 className="mt-2 text-xl font-semibold text-ink">
              AI đang phân tích hóa đơn
            </h2>

            <p className="mt-2 text-sm font-normal text-muted">
              Hệ thống đang nhận diện nội dung, ngày tháng, tổng tiền và các
              dòng giao dịch.
            </p>

            <div className="mt-6 h-2 overflow-hidden rounded-full bg-subtle">
              <div className="h-full w-1/2 rounded-full bg-primary animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-scrim p-4"
    >
      <div
        className="relative flex w-full max-w-lg max-h-[92vh] flex-col overflow-hidden rounded-xl bg-surface border border-line shadow-overlay"
      >

        {/* Header */}
        <div
          className="relative z-10 flex items-center justify-between gap-4 border-b border-line px-5 py-4"
        >
          <div className="flex items-center gap-3">
            <div
              className="h-11 w-11 rounded-lg bg-primary text-on-primary flex items-center justify-center"
            >
              <ScanLine size={22} />
            </div>

            <div>
              <h2 className="text-base font-semibold text-ink">
                Quét hóa đơn
              </h2>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="h-10 w-10 rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all flex items-center justify-center"
          >
            <X size={21} />
          </button>
        </div>

        {/* Body */}
        <div className="relative z-10 flex-1 overflow-y-auto p-5">
          {isDesktopCameraOpen ? (
            <div className="space-y-4">
              <div
                className="relative overflow-hidden rounded-xl border border-line bg-primary"
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="w-full rounded-xl"
                />

                <div className="pointer-events-none absolute inset-4 rounded-xl border border-on-primary/20" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={capturePhoto}
                  className="rounded-lg bg-primary py-4 text-sm font-medium text-on-primary hover:bg-primary-strong transition-all"
                >
                  Chụp ảnh
                </button>

                <button
                  onClick={closeDesktopCamera}
                  className="rounded-lg bg-subtle py-4 text-sm font-medium text-primary border border-line hover:bg-subtle transition-all"
                >
                  Hủy
                </button>
              </div>

              <canvas ref={canvasRef} className="hidden" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-3">
                <div>
                  <button
                    disabled={!hasCamera}
                    onClick={() => {
                      if (isMobile) {
                        cameraInputRef.current?.click();
                      } else {
                        openDesktopCamera();
                      }
                    }}
                    className={`w-full flex items-center justify-center gap-3
                    rounded-lg py-4 text-sm font-medium  
                    transition-all 
                    ${
                      hasCamera
                        ? "bg-primary text-on-primary hover:bg-primary-strong "
                        : "bg-primary-soft text-muted cursor-not-allowed opacity-60"
                    }`}
                  >
                    <CameraIcon size={22} />
                    Chụp ảnh mới
                  </button>

                  {!hasCamera && (
                    <div className="mt-3 flex items-center justify-center gap-1 text-primary">
                      <AlertCircle size={14} />
                      <span className="text-sm font-medium">
                        Thiết bị không hỗ trợ chụp ảnh!
                      </span>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-3 rounded-lg py-4 bg-primary text-on-primary text-sm font-medium hover:bg-primary-strong transition-all"
                >
                  <ImageIcon size={22} />
                  Chọn từ thư viện / máy tính
                </button>
              </div>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileChange}
              />

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
