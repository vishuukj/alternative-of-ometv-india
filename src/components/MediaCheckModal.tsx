import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Video,
  MessageSquare,
  RefreshCw,
  AlertCircle,
  X,
} from 'lucide-react';

interface MediaCheckModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmVideo: (stream: MediaStream, initialMuted: boolean, initialCamOff: boolean) => void;
  onFallbackText: () => void;
}

export const MediaCheckModal: React.FC<MediaCheckModalProps> = ({
  open,
  onClose,
  onConfirmVideo,
  onFallbackText,
}) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const confirmedRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopPreviewStream = useCallback(() => {
    stopMeter();
    if (streamRef.current && !confirmedRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    streamRef.current = null;
    setStream(null);
  }, [stopMeter]);

  const startMeter = useCallback(
    (mediaStream: MediaStream) => {
      stopMeter();
      if (mediaStream.getAudioTracks().length === 0) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(mediaStream);
        source.connect(analyser);
        audioContextRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            sum += data[i];
          }
          const avg = sum / data.length;
          setAudioLevel(Math.min(100, Math.round((avg / 90) * 100)));
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // AudioContext may be blocked until gesture
      }
    },
    [stopMeter]
  );

  const requestMedia = useCallback(
    async (videoId?: string, audioId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Your browser does not support camera or microphone access. You can still join in Text-Only mode.');
        return;
      }

      setLoading(true);
      setError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      try {
        const constraints: MediaStreamConstraints = {
          video: videoId
            ? { deviceId: { exact: videoId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: audioId
            ? { deviceId: { exact: audioId }, echoCancellation: true, noiseSuppression: true }
            : { echoCancellation: true, noiseSuppression: true },
        };

        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = mediaStream;
        setStream(mediaStream);
        setIsMuted(false);
        setIsCamOff(false);
        startMeter(mediaStream);

        const devices = await navigator.mediaDevices.enumerateDevices();
        const cams = devices.filter((d) => d.kind === 'videoinput');
        const mics = devices.filter((d) => d.kind === 'audioinput');
        setVideoDevices(cams);
        setAudioDevices(mics);

        if (!videoId && cams.length > 0) setSelectedVideoId(cams[0].deviceId);
        if (!audioId && mics.length > 0) setSelectedAudioId(mics[0].deviceId);
      } catch (err) {
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera or microphone permission was denied. Allow access in your browser settings, or continue with Text-Only chat.'
            : 'No camera or microphone was detected on this device. You can retry or join in Text-Only mode.';
        setError(message);
        setStream(null);
      } finally {
        setLoading(false);
      }
    },
    [startMeter]
  );

  useEffect(() => {
    if (!open) {
      stopPreviewStream();
      confirmedRef.current = false;
      setError(null);
      return;
    }

    confirmedRef.current = false;
    void requestMedia();

    return () => {
      stopPreviewStream();
    };
  }, [open, requestMedia, stopPreviewStream]);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const toggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      streamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  };

  const toggleCam = () => {
    setIsCamOff((prev) => {
      const next = !prev;
      streamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  };

  const handleEnterQueue = () => {
    if (!streamRef.current) return;
    confirmedRef.current = true;
    stopMeter();
    onConfirmVideo(streamRef.current, isMuted, isCamOff);
  };

  const handleClose = () => {
    confirmedRef.current = false;
    stopPreviewStream();
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-check-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#1F2937] bg-[#111827] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="media-check-title" className="text-lg font-semibold text-white sm:text-xl">
              Check your camera & microphone
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Preview your feed before entering the live matchmaking queue
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close camera check"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Video preview frame */}
        <div className="relative mt-4 aspect-video w-full overflow-hidden rounded-xl border border-[#1F2937] bg-[#0B0F19]">
          {loading ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400">
              <RefreshCw className="h-7 w-7 animate-spin text-indigo-400" />
              <span className="text-sm">Requesting camera and microphone access...</span>
            </div>
          ) : error ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                <AlertCircle className="h-6 w-6" />
              </div>
              <p className="max-w-sm text-sm text-slate-300">{error}</p>
              <button
                type="button"
                onClick={() => void requestMedia(selectedVideoId || undefined, selectedAudioId || undefined)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#161F31] px-4 py-2 text-xs font-medium text-white transition-colors hover:border-slate-600"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Access
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full -scale-x-100 object-cover transition-opacity duration-200 ${
                  isCamOff ? 'opacity-0' : 'opacity-100'
                }`}
              />
              {isCamOff && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0B0F19] text-slate-400">
                  <CameraOff className="h-8 w-8" />
                  <span className="text-sm">Camera is turned off</span>
                </div>
              )}

              {/* Quick pre-call media toggles */}
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/10 bg-[#0B0F19]/80 px-2 py-1.5 backdrop-blur-md">
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                    isMuted
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'bg-slate-800/90 text-white hover:bg-slate-700'
                  }`}
                  aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                >
                  {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                    isCamOff
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'bg-slate-800/90 text-white hover:bg-slate-700'
                  }`}
                  aria-label={isCamOff ? 'Turn camera on' : 'Turn camera off'}
                >
                  {isCamOff ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Mic input meter & device selectors */}
        {stream && !error && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-20 text-xs font-medium text-slate-400">Mic level</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0B0F19]">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    isMuted ? 'bg-slate-600' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${isMuted ? 0 : audioLevel}%` }}
                />
              </div>
              <span className="w-10 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                {isMuted ? 'OFF' : `${audioLevel}%`}
              </span>
            </div>

            {(videoDevices.length > 1 || audioDevices.length > 1) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {videoDevices.length > 1 && (
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-400">Camera</span>
                    <select
                      value={selectedVideoId}
                      onChange={(e) => {
                        setSelectedVideoId(e.target.value);
                        void requestMedia(e.target.value, selectedAudioId || undefined);
                      }}
                      className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                    >
                      {videoDevices.map((d, idx) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {audioDevices.length > 1 && (
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-400">Microphone</span>
                    <select
                      value={selectedAudioId}
                      onChange={(e) => {
                        setSelectedAudioId(e.target.value);
                        void requestMedia(selectedVideoId || undefined, e.target.value);
                      }}
                      className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                    >
                      {audioDevices.map((d, idx) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => {
              confirmedRef.current = false;
              stopPreviewStream();
              onFallbackText();
            }}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#1F2937] bg-[#0B0F19] px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
          >
            <MessageSquare className="h-4 w-4" />
            Use Text-Only Instead
          </button>

          <button
            type="button"
            disabled={!stream || loading}
            onClick={handleEnterQueue}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Video className="h-4 w-4" />
            Enter Video Queue
          </button>
        </div>
      </div>
    </div>
  );
};
