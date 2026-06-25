"use client";

import { useRef, useState } from "react";
import { Play, Pause, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveMediaUrl } from "@/lib/sound-url";

interface SoundPlayerProps {
  url: string;
  name: string;
  compact?: boolean;
  className?: string;
}

export default function SoundPlayer({ url, name, compact, className }: SoundPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const src = resolveMediaUrl(url);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      document.querySelectorAll("audio").forEach((el) => {
        if (el !== audio) el.pause();
      });
      audio.play().catch(() => setError(true));
      setPlaying(true);
    }
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
        onError={() => setError(true)}
      />
      <button
        type="button"
        onClick={toggle}
        title={playing ? "Pause" : `Play ${name}`}
        className={cn(
          "flex items-center justify-center rounded-full transition-colors",
          compact
            ? "w-8 h-8 bg-violet-50 text-violet-600 hover:bg-violet-100"
            : "w-10 h-10 bg-violet-600 text-white hover:bg-violet-700"
        )}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>
      {!compact && (
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Volume2 className="w-3.5 h-3.5" />
          {error ? "File unavailable" : "Preview"}
        </div>
      )}
    </div>
  );
}
