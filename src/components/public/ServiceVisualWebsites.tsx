import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Laptop, Smartphone, Sparkles, CheckCircle2 } from 'lucide-react';

export function ServiceVisualWebsites() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="relative w-full h-full min-h-[380px] lg:min-h-[440px] flex items-center justify-center p-2 sm:p-4 select-none">
      {/* Background Soft Steel Glow */}
      <div 
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_60%_40%,rgba(53,87,125,0.25),transparent_70%)] pointer-events-none"
      />

      {/* Main Dimensional Composition Container */}
      <div className="relative w-full max-w-lg [perspective:1200px]">
        {/* Main Floating Browser Window (Desktop View) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: [0, -5, 0],
                  rotateX: 3,
                  rotateY: -2,
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 6, ease: 'easeInOut' },
                }
          }
          style={{ transformStyle: 'preserve-3d' }}
          className="relative rounded-2xl bg-[#141E30] border border-[#526984]/40 shadow-[0_20px_40px_rgba(12,20,33,0.7)] overflow-hidden"
        >
          {/* Browser Header */}
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#101827] border-b border-[#526984]/30">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#526984]/60" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#526984]/60" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#526984]/60" />
            </div>
            <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#172438] border border-[#526984]/30 text-[10px] font-mono text-[#AAB7C7]">
              <span>client-preview.aviocloud.co.za</span>
            </div>
            <Laptop className="w-3.5 h-3.5 text-[#7F91A8]" />
          </div>

          {/* Website Canvas Preview */}
          <div className="p-4 sm:p-5 bg-gradient-to-b from-[#141E30] to-[#101827] space-y-4">
            {/* Header Mockup */}
            <div className="flex items-center justify-between pb-3 border-b border-[#526984]/20">
              <div className="h-4 w-20 rounded bg-[#35577D]/60 animate-pulse" />
              <div className="flex items-center gap-2">
                <div className="h-2 w-10 rounded bg-[#526984]/40" />
                <div className="h-2 w-10 rounded bg-[#526984]/40" />
                <div className="h-6 w-14 rounded-full bg-[#35577D] text-[9px] font-bold text-white flex items-center justify-center">Contact</div>
              </div>
            </div>

            {/* Hero Mockup with Real-World Image */}
            <div className="grid grid-cols-12 gap-3 items-center">
              <div className="col-span-7 space-y-2">
                <div className="h-3 w-16 rounded bg-[#35577D]/50" />
                <div className="h-5 w-full rounded bg-[#F1F4F8]/90 font-bold" />
                <div className="h-3 w-5/6 rounded bg-[#AAB7C7]/50" />
                <div className="pt-2 flex items-center gap-2">
                  <div className="h-7 px-3 rounded-full bg-gradient-to-r from-[#141E30] to-[#35577D] border border-[#526984]/50 flex items-center text-[10px] font-bold text-[#F1F4F8]">
                    Explore Services
                  </div>
                </div>
              </div>
              <div className="col-span-5 aspect-[4/3] rounded-xl overflow-hidden border border-[#526984]/40 bg-[#172438] relative shadow-md">
                <img
                  src="/portfolio-previews/MC Projects.jpg"
                  alt="Website Design Showcase"
                  className="w-full h-full object-cover"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#101827]/70 via-transparent to-transparent" />
              </div>
            </div>

            {/* Performance Badges */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#526984]/20">
              <div className="p-2 rounded-lg bg-[#172438] border border-[#526984]/30 text-center">
                <span className="text-[9px] font-mono uppercase text-[#AAB7C7] block">Speed</span>
                <span className="text-xs font-bold font-mono text-[#81C784]">99 / 100</span>
              </div>
              <div className="p-2 rounded-lg bg-[#172438] border border-[#526984]/30 text-center">
                <span className="text-[9px] font-mono uppercase text-[#AAB7C7] block">SEO Rank</span>
                <span className="text-xs font-bold font-mono text-[#81C784]">Top Tier</span>
              </div>
              <div className="p-2 rounded-lg bg-[#172438] border border-[#526984]/30 text-center">
                <span className="text-[9px] font-mono uppercase text-[#AAB7C7] block">Design</span>
                <span className="text-xs font-bold font-mono text-[#F1F4F8]">Bespoke</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Floating Mobile Device Layer (Bottom Right) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: [0, 6, 0],
                  rotateZ: -1,
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 5, ease: 'easeInOut', delay: 0.5 },
                }
          }
          className="absolute -bottom-6 -right-3 sm:-right-4 w-36 sm:w-44 rounded-2xl bg-[#101827] border-2 border-[#526984]/60 p-2 shadow-[0_20px_35px_rgba(12,20,33,0.9)] z-20"
        >
          {/* Mobile Notch & Status */}
          <div className="flex items-center justify-between pb-1 px-1 border-b border-[#526984]/30">
            <span className="text-[8px] font-mono text-[#AAB7C7]">09:41</span>
            <div className="w-8 h-1 rounded-full bg-[#526984]/60" />
            <Smartphone className="w-2.5 h-2.5 text-[#35577D]" />
          </div>

          <div className="pt-2 space-y-1.5">
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-[#526984]/30 bg-[#172438]">
              <img
                src="/portfolio-previews/LadyD.png"
                alt="Mobile responsive site preview"
                className="w-full h-full object-cover"
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            <div className="h-2 w-16 rounded bg-[#F1F4F8]/80" />
            <div className="h-1.5 w-full rounded bg-[#526984]/40" />
            <div className="h-4 rounded-full bg-[#35577D] text-[8px] font-bold text-white flex items-center justify-center">
              Mobile First
            </div>
          </div>
        </motion.div>

        {/* Floating Quality Tag (Top Left) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: [0, -4, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 4.5, ease: 'easeInOut', delay: 1 },
                }
          }
          className="absolute -top-3 -left-2 sm:-left-4 px-3 py-1.5 rounded-full bg-[#1B2A40]/95 backdrop-blur-md border border-[#526984]/60 shadow-lg flex items-center gap-1.5 z-20"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#35577D]" />
          <span className="text-[10px] font-mono text-[#F1F4F8] font-semibold">Custom Design & Code</span>
        </motion.div>
      </div>
    </div>
  );
}
