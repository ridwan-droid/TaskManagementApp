import React, { useEffect, useState } from 'react';
import { Project } from '../../types/index.ts';

const LOADING_MESSAGES = [
  'Sedang memindahkan papan sprint ke project baru...',
  'Merapikan task & sticky notes di backlog...',
  'Menghitung Estimasi Mandays biar akurat...',
  'Menjemput data terbaru dari spreadsheet...',
  'Hampir siap! Menata prioritas terbaik...',
];

interface ProjectSwitchLoaderProps {
  project: Project | null;
}

export const ProjectSwitchLoader: React.FC<ProjectSwitchLoaderProps> = ({ project }) => {
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    setMessageIndex(Math.floor(Math.random() * LOADING_MESSAGES.length));
    const timer = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1500);
    return () => clearInterval(timer);
  }, [project?.ProjectID]);

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Playful Mascot Hero Card */}
      <div className="relative overflow-hidden bg-white rounded-xl border border-blue-200/80 shadow-xs px-6 py-8 flex flex-col items-center justify-center text-center">
        {/* Soft decorative ambient blobs */}
        <div className="pointer-events-none absolute -top-12 -left-10 w-36 h-36 rounded-full bg-blue-100/60 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -right-10 w-40 h-40 rounded-full bg-indigo-100/60 blur-2xl" />

        {/* Cute Animated Sprint Mascot SVG */}
        <div className="relative w-32 h-28 flex items-center justify-center mb-2">
          {/* Floating Sticky Notes & Sparkles */}
          <div className="animate-pmo-float absolute left-1 top-3 w-7 h-7 rounded-md bg-amber-200 border border-amber-300 shadow-xs flex flex-col justify-center gap-1 px-1.5">
            <span className="block h-0.5 w-full rounded bg-amber-500/70" />
            <span className="block h-0.5 w-3/4 rounded bg-amber-500/70" />
          </div>

          <div className="animate-pmo-float-reverse absolute right-1 top-4 w-7 h-7 rounded-md bg-emerald-200 border border-emerald-300 shadow-xs flex flex-col justify-center gap-1 px-1.5">
            <span className="block h-0.5 w-full rounded bg-emerald-600/70" />
            <span className="block h-0.5 w-2/3 rounded bg-emerald-600/70" />
          </div>

          <svg
            className="animate-pmo-float absolute right-4 bottom-4 w-4 h-4 text-indigo-400"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 2l2.1 6.4L20.5 10l-6.4 1.6L12 18l-2.1-6.4L3.5 10l6.4-1.6L12 2z" />
          </svg>
          <svg
            className="animate-pmo-float-reverse absolute left-5 bottom-5 w-3.5 h-3.5 text-blue-400"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 2l2.1 6.4L20.5 10l-6.4 1.6L12 18l-2.1-6.4L3.5 10l6.4-1.6L12 2z" />
          </svg>

          {/* Ground shadow */}
          <div className="animate-pmo-shadow absolute bottom-1 w-14 h-2.5 rounded-full bg-slate-900" />

          {/* Hopping Bot Buddy carrying a tiny Sprint Card */}
          <div className="animate-pmo-hop relative z-10">
            <svg width="78" height="78" viewBox="0 0 80 80" fill="none">
              {/* Wiggling Antenna */}
              <g className="animate-pmo-wiggle">
                <line x1="40" y1="18" x2="40" y2="8" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
                <circle cx="40" cy="7" r="4" fill="#f59e0b" />
                <circle cx="38.5" cy="5.8" r="1.2" fill="#fef3c7" />
              </g>

              {/* Ears / Side Pods */}
              <rect x="11" y="33" width="6" height="14" rx="3" fill="#4f46e5" />
              <rect x="63" y="33" width="6" height="14" rx="3" fill="#4f46e5" />

              {/* Main Head / Body */}
              <rect x="16" y="18" width="48" height="44" rx="16" fill="#2563eb" />
              <rect x="19" y="21" width="42" height="18" rx="10" fill="#3b82f6" opacity="0.55" />

              {/* Face Screen */}
              <rect x="23" y="27" width="34" height="22" rx="9" fill="#0f172a" />

              {/* Blinking Happy Eyes */}
              <g className="animate-pmo-blink">
                <circle cx="33" cy="37" r="3.6" fill="#38bdf8" />
                <circle cx="34.2" cy="35.8" r="1.2" fill="#ffffff" />
                <circle cx="47" cy="37" r="3.6" fill="#38bdf8" />
                <circle cx="48.2" cy="35.8" r="1.2" fill="#ffffff" />
              </g>

              {/* Rosy Cheeks */}
              <ellipse cx="27.5" cy="41.5" rx="2.4" ry="1.4" fill="#fb7185" opacity="0.7" />
              <ellipse cx="52.5" cy="41.5" rx="2.4" ry="1.4" fill="#fb7185" opacity="0.7" />

              {/* Cute Smile */}
              <path
                d="M36 42.5C37.5 44.8 42.5 44.8 44 42.5"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeLinecap="round"
              />

              {/* Tiny Clipboard / Task Card on belly */}
              <rect x="29" y="53" width="22" height="14" rx="3" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
              <rect x="35" y="51" width="10" height="3.5" rx="1.5" fill="#10b981" />
              <line x1="33" y1="58.5" x2="47" y2="58.5" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="33" y1="62.5" x2="42" y2="62.5" stroke="#cbd5e1" strokeWidth="1.8" strokeLinecap="round" />

              {/* Little Feet */}
              <ellipse cx="29" cy="65.5" rx="5.5" ry="3.2" fill="#1e40af" />
              <ellipse cx="51" cy="65.5" rx="5.5" ry="3.2" fill="#1e40af" />
            </svg>
          </div>
        </div>

        {/* Target Project Label */}
        <div className="relative z-10 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 mb-2">
          <span className="inline-block w-2 h-2 rounded-full bg-blue-600 animate-ping" />
          <span>
            Membuka Project{' '}
            {project ? (
              <strong className="font-mono text-blue-900">
                [{project.ProjectInitial}] {project.ProjectName}
              </strong>
            ) : (
              'terpilih'
            )}
          </span>
        </div>

        {/* Rotating Playful Message */}
        <p className="relative z-10 text-sm font-bold text-slate-800 min-h-[20px]">
          {LOADING_MESSAGES[messageIndex]}
        </p>

        {/* Animated Sweeping Progress Bar */}
        <div className="relative z-10 mt-4 w-64 max-w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200/80">
          <div className="animate-pmo-progress h-full w-1/2 rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-400" />
        </div>
      </div>

      {/* Shimmer Skeleton Preview matching Active Sprint & Backlog layout */}
      <div className="bg-white rounded-lg border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="pmo-skeleton h-4 w-24 rounded" />
            <div className="pmo-skeleton h-4 w-40 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <div className="pmo-skeleton h-6 w-20 rounded-full" />
            <div className="pmo-skeleton h-6 w-16 rounded-full" />
            <div className="pmo-skeleton h-7 w-28 rounded-md hidden sm:block" />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {[0, 1, 2].map((i) => (
            <div key={i} className="px-3 py-2.5 flex items-center gap-3">
              <div className="pmo-skeleton h-3.5 w-3.5 rounded" />
              <div className="pmo-skeleton h-3.5 w-20 rounded font-mono" />
              <div
                className="pmo-skeleton h-3.5 rounded flex-1"
                style={{ maxWidth: i === 0 ? '52%' : i === 1 ? '68%' : '44%' }}
              />
              <div className="pmo-skeleton h-5 w-24 rounded-full shrink-0" />
              <div className="pmo-skeleton h-4 w-8 rounded shrink-0" />
              <div className="pmo-skeleton h-4 w-12 rounded shrink-0" />
              <div className="pmo-skeleton h-5 w-5 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-3.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="pmo-skeleton h-4 w-20 rounded" />
            <div className="pmo-skeleton h-3.5 w-36 rounded" />
          </div>
          <div className="pmo-skeleton h-7 w-28 rounded" />
        </div>
        <div className="divide-y divide-slate-100">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="px-3 py-2.5 flex items-center gap-3">
              <div className="pmo-skeleton h-3.5 w-3.5 rounded" />
              <div className="pmo-skeleton h-3.5 w-20 rounded font-mono" />
              <div
                className="pmo-skeleton h-3.5 rounded flex-1"
                style={{ maxWidth: i % 2 === 0 ? '60%' : '46%' }}
              />
              <div className="pmo-skeleton h-5 w-24 rounded-full shrink-0" />
              <div className="pmo-skeleton h-4 w-8 rounded shrink-0" />
              <div className="pmo-skeleton h-4 w-12 rounded shrink-0" />
              <div className="pmo-skeleton h-5 w-5 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
