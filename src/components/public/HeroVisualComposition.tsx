import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ShieldCheck, Activity, Terminal, ArrowUpRight, CheckCircle2, Globe } from 'lucide-react';

export function HeroVisualComposition() {
  const shouldReduceMotion = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div className="relative w-full max-w-5xl mx-auto px-2 sm:px-4 lg:px-6 pt-4 pb-8 select-none">
      {/* Background Radial Glow */}
      <div 
        aria-hidden="true"
        className="absolute -top-12 left-1/2 -translate-x-1/2 w-[90%] sm:w-[650px] h-[340px] bg-[radial-gradient(ellipse_at_center,rgba(53,87,125,0.35),rgba(20,30,48,0.1)_60%,transparent_75%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(53,87,125,0.45),rgba(16,24,39,0.2)_60%,transparent_80%)] blur-2xl pointer-events-none -z-10"
      />

      {/* 3D Container with Perspective */}
      <div 
        className="relative [perspective:1400px] transition-transform duration-700 ease-out"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: isHovered ? -4 : [0, -6, 0],
                  rotateX: isHovered ? 2 : 4,
                  rotateY: isHovered ? 0 : -2,
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 6, ease: 'easeInOut' },
                  rotateX: { duration: 0.4, ease: 'easeOut' },
                  rotateY: { duration: 0.4, ease: 'easeOut' },
                }
          }
          style={{ transformStyle: 'preserve-3d' }}
          className="relative rounded-2xl sm:rounded-3xl border border-[#526984]/40 bg-[#141E30]/95 backdrop-blur-xl shadow-[0_24px_50px_-12px_rgba(12,20,33,0.7),0_0_0_1px_rgba(82,105,132,0.25)] overflow-hidden"
        >
          {/* Browser Window Header */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-[#526984]/30 bg-[#101827]/80 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#E57373]/80 border border-[#E57373]/40" />
              <span className="w-3 h-3 rounded-full bg-[#FFB74D]/80 border border-[#FFB74D]/40" />
              <span className="w-3 h-3 rounded-full bg-[#81C784]/80 border border-[#81C784]/40" />
            </div>

            {/* URL / System Address Bar */}
            <div className="flex items-center gap-2 px-3 sm:px-5 py-1 rounded-full bg-[#172438] border border-[#526984]/40 text-[11px] font-mono text-[#AAB7C7] max-w-[240px] sm:max-w-sm w-full justify-center shadow-inner">
              <Globe className="w-3 h-3 text-[#35577D]" />
              <span className="truncate">https://aviocloud.co.za/solutions</span>
              <span className="text-[10px] text-[#35577D] font-bold">HTTPS</span>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono text-[#7F91A8]">
              <span className="inline-block w-2 h-2 rounded-full bg-[#81C784] animate-pulse" />
              <span className="hidden sm:inline">ONLINE</span>
            </div>
          </div>

          {/* Dimensional Interface Workspace */}
          <div className="p-4 sm:p-6 lg:p-8 bg-gradient-to-b from-[#141E30] to-[#101827]">
            {/* Top Workspace Bar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-[#526984]/25">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1B2A40] to-[#35577D] border border-[#526984]/50 flex items-center justify-center shadow-sm">
                  <span className="font-extrabold text-sm text-[#F1F4F8]">AC</span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#F1F4F8] tracking-tight">Production Platform Hub</h3>
                  <p className="text-xs text-[#AAB7C7]">Multi-tenant architecture & managed infrastructure</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#1B2A40] border border-[#526984]/40 text-[11px] font-mono text-[#F1F4F8] flex items-center gap-1.5 shadow-xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#81C784]" />
                  <span>SLA 99.98% Guaranteed</span>
                </span>
              </div>
            </div>

            {/* Grid Layout: Main Canvas & Interactive Telemetry */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-6 items-stretch">
              {/* Left Column: Platform Metrics & System Health */}
              <div className="lg:col-span-8 flex flex-col gap-4">
                {/* Metric Summary Cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-[#1B2A40]/80 border border-[#526984]/35 shadow-xs">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#AAB7C7] block mb-1">Response Time</span>
                    <span className="text-lg sm:text-xl font-bold font-mono text-[#F1F4F8]">14ms</span>
                    <span className="text-[10px] text-[#81C784] font-medium block mt-0.5">Edge CDN Active</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#1B2A40]/80 border border-[#526984]/35 shadow-xs">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#AAB7C7] block mb-1">System Uptime</span>
                    <span className="text-lg sm:text-xl font-bold font-mono text-[#F1F4F8]">99.99%</span>
                    <span className="text-[10px] text-[#81C784] font-medium block mt-0.5">30-day continuous</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#1B2A40]/80 border border-[#526984]/35 shadow-xs">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#AAB7C7] block mb-1">Security Score</span>
                    <span className="text-lg sm:text-xl font-bold font-mono text-[#F1F4F8]">A+</span>
                    <span className="text-[10px] text-[#81C784] font-medium block mt-0.5">HSTS & WAF Encrypted</span>
                  </div>
                </div>

                {/* Simulated Visual Graph / Platform Performance */}
                <div className="p-5 rounded-2xl bg-[#172438]/90 border border-[#526984]/40 flex flex-col justify-between flex-1 min-h-[160px] relative overflow-hidden">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#35577D]" />
                      <span className="text-xs font-bold text-[#F1F4F8] tracking-tight">System Throughput & Ingestion</span>
                    </div>
                    <span className="text-[11px] font-mono text-[#AAB7C7]">Live Feed</span>
                  </div>

                  {/* SVG Wave Graph */}
                  <div className="w-full h-24 relative mt-2">
                    <svg className="w-full h-full overflow-visible" viewBox="0 0 500 100" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="heroGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#35577D" stopOpacity="0.45" />
                          <stop offset="100%" stopColor="#35577D" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M0,70 Q60,30 120,45 T240,30 T360,50 T440,20 T500,35 L500,100 L0,100 Z"
                        fill="url(#heroGradient)"
                      />
                      <path
                        d="M0,70 Q60,30 120,45 T240,30 T360,50 T440,20 T500,35"
                        fill="none"
                        stroke="#35577D"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {/* Interactive Pulse Points */}
                      <circle cx="240" cy="30" r="4" fill="#F1F4F8" stroke="#35577D" strokeWidth="2" />
                      <circle cx="440" cy="20" r="4" fill="#F1F4F8" stroke="#35577D" strokeWidth="2" />
                    </svg>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#526984]/25 text-[11px] text-[#AAB7C7]">
                    <span>Automated Traffic Routing</span>
                    <span className="font-mono text-[#81C784]">0 dropped frames</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Layered Live Code / Deploy State */}
              <div className="lg:col-span-4 flex flex-col justify-between p-5 rounded-2xl bg-[#101827] border border-[#526984]/45 shadow-inner">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-[#526984]/30 mb-3">
                    <div className="flex items-center gap-1.5 text-xs font-mono text-[#AAB7C7]">
                      <Terminal className="w-3.5 h-3.5 text-[#35577D]" />
                      <span>deploy.config.ts</span>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1B2A40] text-[#81C784]">Synced</span>
                  </div>

                  <div className="font-mono text-[11px] leading-relaxed text-[#AAB7C7] space-y-1.5">
                    <p><span className="text-[#35577D]">const</span> <span className="text-[#F1F4F8]">service</span> = {'{'}</p>
                    <p className="pl-3">framework: <span className="text-[#81C784]">&apos;React + TypeScript&apos;</span>,</p>
                    <p className="pl-3">hosting: <span className="text-[#81C784]">&apos;AVIO Managed Edge&apos;</span>,</p>
                    <p className="pl-3">ssl: <span className="text-[#81C784]">&apos;Automated Zero-Touch&apos;</span>,</p>
                    <p className="pl-3">backup: <span className="text-[#81C784]">&apos;Daily Snapshots&apos;</span>,</p>
                    <p className="pl-3">status: <span className="text-[#81C784]">&apos;OPTIMAL&apos;</span></p>
                    <p>{'};'}</p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#526984]/30">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#F1F4F8]">
                    <CheckCircle2 className="w-4 h-4 text-[#81C784] shrink-0" />
                    <span>Engineered for zero downtime</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Floating Secondary Layer 1 (Bottom Right: Verified Security Badge) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: isHovered ? -8 : [0, 8, 0],
                  x: isHovered ? 4 : [0, 2, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 5.5, ease: 'easeInOut', delay: 0.3 },
                  x: { repeat: Infinity, duration: 6, ease: 'easeInOut', delay: 0.2 },
                }
          }
          className="hidden md:flex items-center gap-3 absolute -bottom-5 -right-3 sm:right-6 px-4 py-2.5 rounded-2xl bg-[#1B2A40]/95 backdrop-blur-xl border border-[#526984]/60 shadow-[0_16px_32px_rgba(12,20,33,0.8)] z-20"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#141E30] to-[#35577D] border border-[#526984]/50 flex items-center justify-center text-[#81C784]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-bold text-[#F1F4F8] block">Enterprise Infrastructure</span>
            <span className="text-[11px] text-[#AAB7C7] font-mono">Continuous Threat Protection</span>
          </div>
        </motion.div>

        {/* Floating Secondary Layer 2 (Top Left: Precision Responsive Indicator) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: isHovered ? -6 : [0, -8, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 5, ease: 'easeInOut', delay: 0.7 },
                }
          }
          className="hidden md:flex items-center gap-2.5 absolute -top-4 left-6 px-3.5 py-1.5 rounded-full bg-[#172438]/95 backdrop-blur-md border border-[#526984]/50 shadow-[0_10px_24px_rgba(12,20,33,0.7)] z-20"
        >
          <span className="w-2 h-2 rounded-full bg-[#81C784]" />
          <span className="text-[11px] font-mono text-[#F1F4F8]">Full-Stack Web & Systems Delivery</span>
        </motion.div>
      </div>
    </div>
  );
}
