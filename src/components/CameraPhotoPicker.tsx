"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export interface UploadedFileState {
  fileName: string;
  fileType: string;
  base64Content: string;
}

interface CameraPhotoPickerProps {
  label?: string;
  accept?: string;
  value: UploadedFileState | null;
  onChange: (file: UploadedFileState | null) => void;
  defaultFacing?: "user" | "environment";
  compact?: boolean;
}

function readFileAsBase64(
  file: File | undefined,
  onDone: (res: UploadedFileState | null) => void
) {
  if (!file) {
    onDone(null);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    onDone({
      fileName: file.name,
      fileType: file.type || "application/octet-stream",
      base64Content: typeof reader.result === "string" ? reader.result : "",
    });
  };
  reader.readAsDataURL(file);
}

export function CameraPhotoPicker({
  label,
  accept = "image/*",
  value,
  onChange,
  defaultFacing = "environment",
  compact = false,
}: CameraPhotoPickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">(defaultFacing);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: "user" | "environment") => {
      stopStream();
      setCapturedDataUrl(null);
      setCameraError(null);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setCameraError(
          "Direct browser camera requires HTTPS or localhost. Use 'Device Camera' or 'Choose File' below."
        );
        return;
      }

      setCameraLoading(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError(
          "Unable to access camera. Check browser camera permission or use 'Device Camera' / 'Choose File'."
        );
      } finally {
        setCameraLoading(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!cameraOpen) {
      stopStream();
      return;
    }
    void startCamera(facing);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCameraOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      stopStream();
    };
  }, [cameraOpen, facing, startCamera, stopStream]);

  function handleOpenCamera() {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      nativeCamInputRef.current?.click();
      return;
    }
    setCameraOpen(true);
  }

  function handleSnapFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    setCapturedDataUrl(dataUrl);
    stopStream();
  }

  function handleConfirmPhoto() {
    if (!capturedDataUrl) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    onChange({
      fileName: `photo-${stamp}.jpg`,
      fileType: "image/jpeg",
      base64Content: capturedDataUrl,
    });
    setCapturedDataUrl(null);
    setCameraOpen(false);
  }

  const isImagePreview = Boolean(
    value && value.base64Content && value.fileType.startsWith("image/")
  );

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <span className={`font-label text-light-on-surface ${compact ? "text-label-sm" : "text-label-md"}`}>
          {label}
        </span>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        onChange={(e) => {
          readFileAsBase64(e.target.files?.[0], onChange);
          e.target.value = "";
        }}
        className="hidden"
      />
      <input
        ref={nativeCamInputRef}
        type="file"
        accept="image/*"
        capture={facing}
        onChange={(e) => {
          readFileAsBase64(e.target.files?.[0], onChange);
          e.target.value = "";
        }}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm text-light-on-surface transition-colors whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            upload_file
          </span>
          <span>Choose File</span>
        </button>

        <button
          type="button"
          onClick={handleOpenCamera}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-light-primary bg-light-secondary-container/50 hover:bg-light-secondary-container font-label text-label-sm text-light-primary transition-colors whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            photo_camera
          </span>
          <span>Take Photo</span>
        </button>
      </div>

      {value ? (
        <div className="flex items-center gap-2 rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-1">
          {isImagePreview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value.base64Content}
              alt={value.fileName}
              className="w-7 h-7 rounded object-cover border border-light-outline-variant shrink-0"
            />
          )}
          <span className="font-body text-body-sm text-light-on-surface truncate flex-1">
            {value.fileName}
          </span>
          <button
            type="button"
            aria-label="Clear selected file"
            onClick={() => onChange(null)}
            className="text-light-on-surface-variant hover:text-light-error shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      ) : (
        <p className="font-body text-[11px] text-light-on-surface-variant">
          No file chosen
        </p>
      )}

      {cameraOpen && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-gutter-md"
          onClick={() => setCameraOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={label ? `Take photo for ${label}` : "Take photo"}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="bg-gradient-to-r from-[#0B2E59] to-[#174680] text-white px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  photo_camera
                </span>
                <h3 className="font-headline text-label-lg text-white truncate">
                  {label ? `Take Photo · ${label}` : "Take Photo"}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!capturedDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setFacing((prev) => (prev === "user" ? "environment" : "user"))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 font-label text-label-sm text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      flip_camera_android
                    </span>
                    <span>Flip</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close camera"
                  onClick={() => setCameraOpen(false)}
                  className="inline-flex items-center justify-center w-8 h-8 rounded bg-white/15 hover:bg-white/25 text-white transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </header>

            <div className="p-gutter-md flex flex-col gap-gutter-md bg-slate-950/95">
              <div className="relative w-full aspect-video rounded overflow-hidden bg-black flex items-center justify-center">
                {capturedDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={capturedDataUrl}
                    alt="Captured preview"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                )}
                {cameraLoading && !capturedDataUrl && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white font-label text-label-md">
                    Starting camera...
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="rounded bg-amber-50 border border-amber-300 p-gutter-sm flex flex-wrap items-center justify-between gap-2">
                  <p className="font-body text-body-sm text-amber-950 flex-1">
                    {cameraError}
                  </p>
                  <button
                    type="button"
                    onClick={() => nativeCamInputRef.current?.click()}
                    className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap"
                  >
                    Open Device Camera
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setCameraOpen(false)}
                  className="px-gutter-md py-1.5 rounded border border-white/25 text-white font-label text-label-md hover:bg-white/10"
                >
                  Cancel
                </button>

                {capturedDataUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void startCamera(facing)}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded border border-white/30 bg-white/10 text-white font-label text-label-md hover:bg-white/20"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        refresh
                      </span>
                      <span>Retake</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmPhoto}
                      className="inline-flex items-center gap-1.5 px-gutter-lg py-1.5 rounded bg-emerald-500 text-white font-label text-label-lg hover:bg-emerald-600"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        check
                      </span>
                      <span>Use Photo</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={cameraLoading || Boolean(cameraError)}
                    onClick={handleSnapFrame}
                    className="inline-flex items-center gap-1.5 px-gutter-lg py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      camera
                    </span>
                    <span>Capture Photo</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
