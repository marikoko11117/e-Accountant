import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  RotateCw,
  Zap,
  ZapOff,
  Check,
  X,
  RefreshCw,
  AlertCircle,
  Upload,
} from 'lucide-react';
import { Modal } from '../common/Modal';

interface ReceiptCameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string, fileName: string) => void;
}

export const ReceiptCameraCaptureModal: React.FC<ReceiptCameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileFallbackRef = useRef<HTMLInputElement | null>(null);

  // Stop camera tracks cleanly
  const stopStream = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
  }, [stream]);

  // Start camera stream
  const startCamera = useCallback(async () => {
    stopStream();
    setError(null);
    setIsInitializing(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Camera access is not supported by this browser environment. You can upload an image file instead.');
      setIsInitializing(false);
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(mediaStream);

      // Check for torch capability
      const track = mediaStream.getVideoTracks()[0];
      const capabilities = track.getCapabilities ? (track.getCapabilities() as any) : null;
      if (capabilities && 'torch' in capabilities) {
        setHasTorch(true);
      } else {
        setHasTorch(false);
      }

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err: any) {
      console.warn('Camera getUserMedia error:', err);
      // Fallback: try basic video without facingMode constraint
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        setStream(fallbackStream);
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
        }
      } catch (fallbackErr: any) {
        setError(
          fallbackErr.name === 'NotAllowedError' || fallbackErr.name === 'PermissionDeniedError'
            ? 'Camera permission was denied. Please allow camera permissions in your browser or select an image file.'
            : 'Unable to access camera on this device. You can upload a photo file directly.'
        );
      }
    } finally {
      setIsInitializing(false);
    }
  }, [facingMode, stopStream]);

  useEffect(() => {
    if (isOpen && !capturedImage) {
      startCamera();
    }
    return () => {
      stopStream();
    };
  }, [isOpen, startCamera, stopStream]);

  // Flip Front / Rear Camera
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Toggle Torch/Flash
  const toggleTorch = async () => {
    if (!stream) return;
    const track = stream.getVideoTracks()[0];
    try {
      await (track as any).applyConstraints({
        advanced: [{ torch: !torchOn }],
      });
      setTorchOn(!torchOn);
    } catch (err) {
      console.error('Torch toggle failed:', err);
    }
  };

  // Capture frame to canvas
  const handleCaptureSnapshot = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current || document.createElement('canvas');

    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw the current video frame
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Export high quality JPEG data URL
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setCapturedImage(dataUrl);
    stopStream();
  };

  // Confirm and attach photo
  const handleConfirmAttachment = () => {
    if (!capturedImage) return;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `receipt_camera_${timestamp}.jpg`;
    onCapture(capturedImage, fileName);
    onClose();
  };

  // Retake photo
  const handleRetake = () => {
    setCapturedImage(null);
    startCamera();
  };

  // File fallback handler
  const handleFileFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      onCapture(dataUrl, file.name);
      onClose();
    };
    reader.readAsDataURL(file);
  };

  const handleModalClose = () => {
    stopStream();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      titleId="receipt-camera-modal-title"
      zIndexClass="z-popover"
      backdropClassName="bg-black/90 backdrop-blur-md"
      panelClassName="w-full max-w-xl"
    >
      <div className="w-full bg-slate-950 rounded-3xl border border-white/20 shadow-2xl flex flex-col overflow-hidden relative text-white">
        {/* Hidden Canvas for capture processing */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Hidden Fallback Input */}
        <input
          type="file"
          ref={fileFallbackRef}
          accept="image/*"
          capture="environment"
          onChange={handleFileFallback}
          className="hidden"
        />

        {/* Header */}
        <div className="p-4 flex items-center justify-between border-b border-white/10 shrink-0 bg-slate-900/80">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-brand-500/20 text-brand-400 flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 id="receipt-camera-modal-title" className="font-bold text-sm">Receipt &amp; Invoice Scanner</h3>
              <p className="text-[11px] text-slate-400">Direct camera photo capture &amp; attachment</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {!capturedImage && hasTorch && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`p-2 rounded-xl transition-colors ${
                  torchOn ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
                title="Toggle Torch/Flash"
              >
                {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
              </button>
            )}

            {!capturedImage && (
              <button
                type="button"
                onClick={toggleFacingMode}
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white transition-colors"
                title="Flip Camera (Front / Rear)"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleModalClose}
              aria-label="Close camera scanner"
              className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewfinder / Captured Image Display */}
        <div className="relative aspect-[4/3] sm:aspect-[16/11] bg-black flex items-center justify-center overflow-hidden">
          {error ? (
            <div className="p-6 text-center space-y-3 max-w-sm">
              <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
              <p className="text-xs text-slate-300">{error}</p>
              <button
                type="button"
                onClick={() => fileFallbackRef.current?.click()}
                className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md bubble-btn"
              >
                <Upload className="w-4 h-4" />
                <span>Choose Photo File</span>
              </button>
            </div>
          ) : isInitializing ? (
            <div className="text-center space-y-2 text-slate-400">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-brand-500" />
              <p className="text-xs font-semibold">Opening device camera...</p>
            </div>
          ) : capturedImage ? (
            <div className="relative w-full h-full flex items-center justify-center bg-black">
              <img
                src={capturedImage}
                alt="Captured Receipt"
                className="max-h-full max-w-full object-contain shadow-2xl"
              />
              <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold text-emerald-400 border border-emerald-500/30 flex items-center space-x-1">
                <Check className="w-3.5 h-3.5" />
                <span>Photo Snapped</span>
              </div>
            </div>
          ) : (
            <div className="relative w-full h-full">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />

              {/* Viewfinder Receipt Bounding Guide */}
              <div className="absolute inset-4 sm:inset-8 border-2 border-dashed border-white/60 rounded-2xl pointer-events-none flex flex-col justify-between p-3">
                <div className="flex justify-between text-[10px] uppercase tracking-widest font-mono text-white/80">
                  <span>Align Receipt Here</span>
                  <span>1080p Optical</span>
                </div>

                {/* Laser scanline pulse animation - flat solid accent */}
                <div className="w-full h-0.5 bg-brand-500 shadow-sm animate-pulse my-auto" />

                <div className="text-center text-[10px] text-white/60 font-mono">
                  Hold camera steady over invoice
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-slate-900/90 border-t border-white/10 flex items-center justify-between shrink-0">
          {capturedImage ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center space-x-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retake Photo</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmAttachment}
                className="inline-flex items-center space-x-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-500/30 transition-all bubble-btn"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Attach to Journal Entry</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => fileFallbackRef.current?.click()}
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 text-xs font-semibold transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload File Instead</span>
              </button>

              {/* Circular Shutter Button */}
              <button
                type="button"
                onClick={handleCaptureSnapshot}
                disabled={isInitializing || !!error}
                className="w-14 h-14 rounded-full border-4 border-white bg-white/20 hover:bg-white/40 active:scale-95 transition-all flex items-center justify-center shadow-xl group cursor-pointer disabled:opacity-40"
                title="Capture Receipt Photo"
              >
                <div className="w-10 h-10 rounded-full bg-white group-hover:scale-90 transition-transform" />
              </button>

              <div className="w-24 text-right">
                <span className="text-[11px] text-slate-400 font-mono">
                  {facingMode === 'environment' ? 'Back' : 'Front'} Camera
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};
