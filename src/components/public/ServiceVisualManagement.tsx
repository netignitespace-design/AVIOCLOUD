import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Server, ShieldAlert, RefreshCw, HardDrive, Cpu, CheckCircle } from 'lucide-react';

export function ServiceVisualManagement() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="relative w-full h-full min-h-[380px] lg:min-h-[440px] flex items-center justify-center p-2 sm:p-4 select-none">
      {/* Background Soft Glow */}
      <div 
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_60%,rgba(53,87,125,0.24),transparent_70%)] pointer-events-none"
      />

      <div className="relative w-full max-w-lg [perspective:1200px]">
        {/* Main Monitoring Panel */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: [0, -5, 0],
                  rotateX: 2,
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
          className="relative rounded-2xl bg-[#141E30] border border-[#526984]/40 shadow-[0_22px_45px_rgba(12,20,33,0.75)] overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#101827] border-b border-[#526984]/30">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#35577D]" />
              <span className="text-xs font-bold text-[#F1F4F8] tracking-tight">Active Infrastructure Guardian</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#172438] border border-[#81C784]/40 text-[10px] font-mono text-[#81C784]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#81C784] animate-ping" />
              <span>All Systems Nominal</span>
            </div>
          </div>

          {/* Infrastructure Panels */}
          <div className="p-4 sm:p-5 bg-gradient-to-b from-[#141E30] to-[#101827] space-y-3.5">
            {/* System Status Nodes */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#172438] border border-[#526984]/35 flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-[9px] font-mono uppercase text-[#AAB7C7] block">Web Uptime</span>
                  <span className="text-sm font-bold font-mono text-[#F1F4F8]">99.98%</span>
                </div>
                <div className="w-7 h-7 rounded-lg bg-[#141E30] border border-[#526984]/30 flex items-center justify-center text-[#81C784]">
                  <CheckCircle className="w-4 h-4" />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#172438] border border-[#526984]/35 flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-[9px] font-mono uppercase text-[#AAB7C7] block">Daily Backups</span>
                  <span className="text-sm font-bold font-mono text-[#F1F4F8]">30 Snapshots</span>
                </div>
                <div className="w-7 h-7 rounded-lg bg-[#141E30] border border-[#526984]/30 flex items-center justify-center text-[#35577D]">
                  <HardDrive className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Real-time System Telemetry Feed */}
            <div className="p-3.5 rounded-xl bg-[#172438] border border-[#526984]/35 space-y-3">
              <div className="flex items-center justify-between text-xs pb-2 border-b border-[#526984]/25">
                <span className="font-bold text-[#F1F4F8] text-[11px]">Continuous Automated Healthchecks</span>
                <span className="font-mono text-[9px] text-[#AAB7C7]">Interval: 60s</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#81C784]" />
                    <span className="text-[#F1F4F8]">SSL Certificate Auto-Renewal</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#AAB7C7]">Valid (365d)</span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#81C784]" />
                    <span className="text-[#F1F4F8]">Security Core & Dependency Patches</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#81C784]">Up to date</span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#81C784]" />
                    <span className="text-[#F1F4F8]">Content Updates & Edits Handled</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#35577D] font-bold">Priority Support</span>
                </div>
              </div>
            </div>

            {/* Server Load & CPU Visual */}
            <div className="p-3 rounded-xl bg-[#101827] border border-[#526984]/30 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono text-[#AAB7C7]">
                <div className="flex items-center gap-1.5">
                  <Cpu className="w-3 h-3 text-[#35577D]" />
                  <span>Managed Compute Load</span>
                </div>
                <span className="text-[#81C784]">12% Normal</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#172438] overflow-hidden">
                <div className="w-[12%] h-full bg-[#35577D] rounded-full" />
              </div>
            </div>
          </div>
        </motion.div>

        {/* Floating Secondary Layer (Backups Badge) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: [0, 6, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 5.5, ease: 'easeInOut', delay: 0.6 },
                }
          }
          className="absolute -bottom-5 -right-2 sm:-right-4 px-4 py-2 rounded-2xl bg-[#1B2A40]/95 backdrop-blur-xl border border-[#526984]/60 shadow-[0_16px_30px_rgba(12,20,33,0.85)] flex items-center gap-2.5 z-20"
        >
          <div className="w-7 h-7 rounded-lg bg-[#141E30] border border-[#526984]/40 flex items-center justify-center text-[#81C784]">
            <RefreshCw className="w-4 h-4 animate-[spin_8s_linear_infinite]" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-[#F1F4F8] block">Hands-Off Maintenance</span>
            <span className="text-[9px] font-mono text-[#AAB7C7]">We handle everything</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
