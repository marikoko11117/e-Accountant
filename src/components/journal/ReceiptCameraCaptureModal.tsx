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

type FacingMode = 'environment' | 'user';

// Largest side of the saved photo. Keeps receipts readable while staying small enough for
// device storage and cloud sync.
const MAX_CAPTURE_EDGE = 1600;

export const ReceiptCameraCaptureModal: React.FC<ReceiptCameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileFallbackRef = useRef<HTMLInputElement | null>(null);

  // The live stream is kept in a ref so stopStream/startCamera keep a stable identity. (They used to
  // depend on the `stream` state, so every new stream re-ran the open effect, which restarted the
  // camera again and again.)
  const streamRef = useRef<MediaStream | null>(null);
  // Bumped on every start/stop so a slow getUserMedia() that finishes after the modal was closed (or
  // after a newer start) is discarded instead of leaving the camera on.
  const startTokenRef = useRef(0);

  const stopStream = useCallback(() => {
    startTokenRef.current += 1;
    const current = streamRef.current;
    if (current) {
      current.getTracks().forEach((track) => track.stop());
    }
    streamRef.current = null;
    setStream(null);
    setHasTorch(false);
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(
    async (mode: FacingMode) => {
      stopStream();
      const token = ++startTokenRef.current;
      setError(null);
      setIsInitializing(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError(
          'Camera access is not supported by this browser environment. You can upload an image file instead.'
        );
        setIsInitializing(false);
        return;
      }

      try {
        let mediaStream: MediaStream;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch (firstErr) {
          const name = (firstErr as { name?: string } | null)?.name;
          // Permission problems will not be fixed by relaxing constraints.
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
            throw firstErr;
          }
          mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (token !== startTokenRef.current) {
          // Closed or restarted while the browser was opening the camera.
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = mediaStream;
        const track = mediaStream.getVideoTracks()[0];
        const capabilities =
          track && typeof track.getCapabilities === 'function'
            ? (track.getCapabilities() as unknown as Record<string, unknown>)
            : null;
        setHasTorch(!!capabilities && 'torch' in capabilities);
        setStream(mediaStream);
      } catch (err) {
        if (token !== startTokenRef.current) return;
        console.warn('Camera getUserMedia error:', err);
        const name = (err as { name?: string } | null)?.name;
        setError(
          name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError'
            ? 'Camera permission was denied. Please allow camera permissions in your browser or select an image file.'
            : 'Unable to access camera on this device. You can upload a photo file directly.'
        );
      } finally {
        if (token === startTokenRef.current) setIsInitializing(false);
      }
    },
    [stopStream]
  );

  // The <video> element is always mounted while the modal is open, so the stream can be attached the
  // moment it exists. (It used to be attached before the element was rendered, which left a black
  // viewfinder.)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (stream) {
      video.srcObject = stream;
      const playing = video.play();
      if (playing && typeof playing.catch === 'function') playing.catch(() => undefined);
    } else {
      video.srcObject = null;
    }
  }, [stream]);

  // Open / close, and restart when the camera is flipped.
  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedImage(null);
      setError(null);
      return;
    }
    void startCamera(facingMode);
    return () => {
      stopStream();
    };
    // Only react to opening/closing and flipping the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, facingMode]);

  // Phones stop the camera when the app is backgrounded; bring it back on return.
  useEffect(() => {
    if (!isOpen || capturedImage) return;
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const track = streamRef.current?.getVideoTracks()[0];
      if (!track || track.readyState === 'ended') {
        void startCamera(facingMode);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isOpen, capturedImage, facingMode, startCamera]);

  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await (track as unknown as { applyConstraints: (c: unknown) => Promise<void> }).applyConstraints({
        advanced: [{ torch: !torchOn }],
      });
      setTorchOn(!torchOn);
    } catch (err) {
      console.error('Torch toggle failed:', err);
    }
  };

  const handleCaptureSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return; // nothing to capture yet
    const canvas = canvasRef.current || document.createElement('canvas');

    const scale = Math.min(1, MAX_CAPTURE_EDGE / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setCapturedImage(canvas.toDataURL('image/jpeg', 0.86));
    stopStream();
  };

  const handleConfirmAttachment = () => {
    if (!capturedImage) return;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `receipt_camera_${timestamp}.jpg`;
    onCapture(capturedImage, fileName);
    onClose();
  };

  const handleRetake = () => {
    setCapturedImage(null);
    void startCamera(facingMode);
  };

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
    e.target.value = '';
  };

  const handleModalClose = () => {
    stopStream();
    setCapturedImage(null);
    onClose();
  };

  const showVideo = !error && !isInitializing && !capturedImage;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      titleId="receipt-camera-modal-title"
      zIndexClass="z-popover"
      backdropClassName="bg-black/90 backdrop-blur-md"
      panelClassName="w-full max-w-xl"
    >
      <div className="w-full max-h-[calc(100dvh-1.5rem)] bg-slate-950 rounded-3xl border border-white/20 shadow-2xl flex flex-col overflow-hidden relative text-white">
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
        <div className="p-3 sm:p-4 flex items-center justify-between gap-2 border-b border-white/10 shrink-0 bg-slate-900/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-brand-500/20 text-brand-400 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="receipt-camera-modal-title" className="font-bold text-sm truncate">
                Receipt &amp; Invoice Scanner
              </h3>
              <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                Direct camera photo capture &amp; attachment
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!capturedImage && hasTorch && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`p-2.5 rounded-xl transition-colors ${
                  torchOn ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
                title="Toggle Torch/Flash"
                aria-label="Toggle torch"
              >
                {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
              </button>
            )}

            {!capturedImage && (
              <button
                type="button"
                onClick={toggleFacingMode}
                className="p-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white transition-colors"
                title="Flip Camera (Front / Rear)"
                aria-label="Flip camera"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleModalClose}
              aria-label="Close camera scanner"
              className="p-2.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewfinder / Captured Image Display.
            Phones: a tall viewfinder (up to 60% of the screen height) that shrinks on short landscape
            screens so the shutter button never leaves the screen. Larger screens: fixed aspect ratio. */}
        <div className="relative h-[min(60dvh,34rem)] min-h-[7rem] shrink sm:h-auto sm:shrink-0 sm:aspect-[16/11] sm:max-h-[calc(100dvh-14rem)] bg-black flex items-center justify-center overflow-hidden">
          {/* Always mounted so the stream has somewhere to attach. Shown only while live. */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-contain ${showVideo ? '' : 'invisible'}`}
            style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
          />

          {error ? (
            <div className="relative p-6 text-center space-y-3 max-w-sm">
              <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
              <p className="text-xs text-slate-300">{error}</p>
              <button
                type="button"
                onClick={() => fileFallbackRef.current?.click()}
                className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md bubble-btn"
              >
                <Upload className="w-4 h-4" />
                <span>Choose Photo File</span>
              </button>
            </div>
          ) : isInitializing ? (
            <div className="relative text-center space-y-2 text-slate-400">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-brand-500" />
              <p className="text-xs font-semibold">Opening device camera...</p>
            </div>
          ) : capturedImage ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black">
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
            /* Viewfinder Receipt Bounding Guide */
            <div className="absolute inset-3 sm:inset-6 border-2 border-dashed border-white/60 rounded-2xl pointer-events-none flex flex-col justify-between p-2 sm:p-3">
              <div className="flex justify-between gap-2 text-[10px] uppercase tracking-widest font-mono text-white/80">
                <span>Align Receipt Here</span>
                <span className="hidden sm:inline">Optical</span>
              </div>

              <div className="w-full h-0.5 bg-brand-500 shadow-sm animate-pulse my-auto" />

              <div className="text-center text-[10px] text-white/60 font-mono">
                Hold camera steady over invoice
              </div>
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="p-3 sm:p-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-[calc(1rem+env(safe-area-inset-bottom))] bg-slate-900/90 border-t border-white/10 shrink-0">
          {capturedImage ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retake</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmAttachment}
                className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-500/30 transition-all bubble-btn"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Attach to Journal Entry</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <button
                type="button"
                onClick={() => fileFallbackRef.current?.click()}
                className="justify-self-start inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 text-xs font-semibold transition-colors"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Upload</span>
                <span className="hidden sm:inline">Upload File Instead</span>
              </button>

              {/* Circular Shutter Button */}
              <button
                type="button"
                onClick={handleCaptureSnapshot}
                disabled={isInitializing || !!error || !stream}
                className="w-16 h-16 rounded-full border-4 border-white bg-white/20 hover:bg-white/40 active:scale-95 transition-all flex items-center justify-center shadow-xl group cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title="Capture Receipt Photo"
                aria-label="Capture receipt photo"
              >
                <div className="w-11 h-11 rounded-full bg-white group-hover:scale-90 transition-transform" />
              </button>

              <span className="justify-self-end text-[11px] text-slate-400 font-mono text-right">
                {facingMode === 'environment' ? 'Back' : 'Front'}
                <span className="hidden sm:inline"> Camera</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
