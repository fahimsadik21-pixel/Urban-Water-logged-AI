import React, { useEffect, useRef, useState } from 'react';
import { CameraOff, RefreshCw } from 'lucide-react';
import { apiFetchBlob } from '../lib/api';

interface AuthenticatedImageProps {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
  unavailableLabel?: string;
}

export const AuthenticatedImage: React.FC<AuthenticatedImageProps> = ({
  src,
  alt,
  className = '',
  eager = false,
  unavailableLabel = 'Frame unavailable',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState<boolean>(eager);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>(eager ? 'loading' : 'idle');
  const [retryTick, setRetryTick] = useState<number>(0);

  // Lazy viewport observation unless eager
  useEffect(() => {
    if (eager) {
      setInView(true);
      return;
    }
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [eager]);

  // Authenticated blob fetch + cleanup of previous object URLs + abort on unmount/change
  useEffect(() => {
    if (!inView || !src) return;

    const controller = new AbortController();
    let activeUrl: string | null = null;
    setStatus('loading');

    apiFetchBlob(src, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        activeUrl = URL.createObjectURL(blob);
        setObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return activeUrl;
        });
        setStatus('loaded');
      })
      .catch((err: any) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        setStatus('error');
      });

    return () => {
      controller.abort();
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [inView, src, retryTick]);

  // Cleanup any remaining URL on final unmount
  useEffect(() => {
    return () => {
      setObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#041911]">
      {status === 'loaded' && objectUrl && (
        <img src={objectUrl} alt={alt} className={className} />
      )}

      {(status === 'idle' || status === 'loading') && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#062419] via-[#0a3625] to-[#041911] animate-pulse"
        >
          <span className="text-[11px] font-mono text-[#7db198]">Loading frame…</span>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#041911] p-3 text-center text-xs text-[#97baa8]">
          <CameraOff className="h-5 w-5 text-[#f97316]" />
          <span className="font-medium">{unavailableLabel}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setRetryTick((t) => t + 1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#1a523c] bg-[#082c1e] px-2.5 py-1 text-[11px] font-semibold text-[#eafff3] hover:border-[#2bd598]/60"
          >
            <RefreshCw className="h-3 w-3 text-[#2bd598]" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
};
