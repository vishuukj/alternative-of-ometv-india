import React, { useEffect, useRef } from 'react';
import { getCountryByCode } from '../constants';

interface SoloDemoCanvasProps {
  name: string;
  countryCode: string;
  speaking: boolean;
  blurred: boolean;
}

export const SoloDemoCanvas: React.FC<SoloDemoCanvasProps> = ({
  name,
  countryCode,
  speaking,
  blurred,
}) => {
  const waveRef = useRef<HTMLCanvasElement | null>(null);
  const country = getCountryByCode(countryCode);

  useEffect(() => {
    const canvas = waveRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 24;
      const gap = 4;
      const barWidth = (w - gap * (bars - 1)) / bars;

      for (let i = 0; i < bars; i++) {
        const distFromCenter = Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
        const envelope = 1 - distFromCenter * 0.65;
        const amp = speaking
          ? (0.28 + 0.68 * Math.abs(Math.sin(phase * 1.9 + i * 0.52))) * envelope
          : (0.1 + 0.14 * Math.abs(Math.sin(phase * 0.7 + i * 0.4))) * envelope;
        const barHeight = Math.max(4, amp * (h - 6));
        const x = i * (barWidth + gap);
        const y = (h - barHeight) / 2;

        ctx.fillStyle = speaking ? '#34D399' : '#818CF8';
        ctx.globalAlpha = speaking ? 0.92 : 0.45;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 3);
        ctx.fill();
      }

      phase += speaking ? 0.12 : 0.04;
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [speaking]);

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#0F172A] transition-[filter,transform] duration-300 ${
        blurred ? 'blur-2xl scale-105' : 'blur-0 scale-100'
      }`}
    >
      <img
        src="/src/assets/images/demo_studio_backdrop_1798085044379.jpg"
        alt="Solo test mode studio environment"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover opacity-85"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19]/90 via-[#0B0F19]/35 to-[#0B0F19]/45" />

      <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
        <div
          className={`mb-4 flex h-24 w-24 items-center justify-center rounded-full border-2 bg-[#111827]/85 text-3xl font-bold text-white shadow-2xl backdrop-blur-md transition-transform duration-300 sm:h-28 sm:w-28 sm:text-4xl ${
            speaking ? 'scale-105 border-emerald-400/90' : 'border-indigo-400/60'
          }`}
        >
          {name.slice(0, 1).toUpperCase()}
        </div>
        <div className="text-lg font-semibold text-white">
          {country.flag} {name}
        </div>
        <div className="mt-1 text-xs text-slate-300">Simulated studio feed · Solo Test Mode</div>
        <canvas
          ref={waveRef}
          width={220}
          height={32}
          className="mt-4 h-8 w-56 max-w-full"
          aria-hidden="true"
        />
      </div>
    </div>
  );
};
