import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Layers, Database, Activity, GitBranch, ArrowUpRight } from 'lucide-react';

export function ServiceVisualPlatforms() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="relative w-full h-full min-h-[380px] lg:min-h-[440px] flex items-center justify-center p-2 sm:p-4 select-none">
      {/* Background Soft Glow */}
      <div 
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_40%_50%,rgba(53,87,125,0.22),transparent_70%)] pointer-events-none"
      />

      <div className="relative w-full max-w-lg [perspective:1200px]">
        {/* Main Dashboard Panel */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: [0, -5, 0],
                  rotateX: 2,
                  rotateY: 2,
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 6.5, ease: 'easeInOut' },
                }
          }
          style={{ transformStyle: 'preserve-3d' }}
          className="relative rounded-2xl bg-[#141E30] border border-[#526984]/40 shadow-[0_22px_45px_rgba(12,20,33,0.75)] overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#101827] border-b border-[#526984]/30">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#35577D]" />
              <span className="text-xs font-bold text-[#F1F4F8] tracking-tight">Internal Operations Portal</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#81C784] animate-pulse" />
              <span className="text-[10px] font-mono text-[#AAB7C7]">Live Engine</span>
            </div>
          </div>

          {/* Dashboard Canvas */}
          <div className="p-4 sm:p-5 bg-gradient-to-b from-[#141E30] to-[#101827] space-y-4">
            {/* Top KPI Cards */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-2.5 rounded-xl bg-[#1B2A40] border border-[#526984]/35">
                <span className="text-[9px] font-mono uppercase tracking-wider text-[#AAB7C7] block">Daily Volume</span>
                <span className="text-sm font-bold font-mono text-[#F1F4F8] mt-0.5 block">R1.42M</span>
                <span className="text-[9px] text-[#81C784] font-medium">+18.4%</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#1B2A40] border border-[#526984]/35">
                <span className="text-[9px] font-mono uppercase tracking-wider text-[#AAB7C7] block">Active Users</span>
                <span className="text-sm font-bold font-mono text-[#F1F4F8] mt-0.5 block">2,480</span>
                <span className="text-[9px] text-[#81C784] font-medium">99.9% sync</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#1B2A40] border border-[#526984]/35">
                <span className="text-[9px] font-mono uppercase tracking-wider text-[#AAB7C7] block">API Latency</span>
                <span className="text-sm font-bold font-mono text-[#F1F4F8] mt-0.5 block">21ms</span>
                <span className="text-[9px] text-[#35577D] font-medium">Postgres DB</span>
              </div>
            </div>

            {/* Visual Analytics Chart */}
            <div className="p-3.5 rounded-xl bg-[#172438] border border-[#526984]/35 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#F1F4F8] text-[11px]">Automated Workflow Pipelines</span>
                <span className="font-mono text-[10px] text-[#AAB7C7]">Real-time execution</span>
              </div>

              {/* Multi-step pipeline tracker */}
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                <div className="p-2 rounded-lg bg-[#141E30] border border-[#526984]/40 text-center">
                  <span className="text-[8px] font-mono text-[#AAB7C7] block">Client Intake</span>
                  <span className="text-[10px] font-bold text-[#81C784] mt-0.5 block">Verified</span>
                </div>
                <div className="p-2 rounded-lg bg-[#141E30] border border-[#526984]/40 text-center">
                  <span className="text-[8px] font-mono text-[#AAB7C7] block">Auto Invoice</span>
                  <span className="text-[10px] font-bold text-[#81C784] mt-0.5 block">Issued</span>
                </div>
                <div className="p-2 rounded-lg bg-[#1B2A40] border border-[#35577D] text-center">
                  <span className="text-[8px] font-mono text-[#AAB7C7] block">Data Sync</span>
                  <span className="text-[10px] font-bold text-[#35577D] mt-0.5 block">Processing</span>
                </div>
                <div className="p-2 rounded-lg bg-[#141E30] border border-[#526984]/30 text-center opacity-70">
                  <span className="text-[8px] font-mono text-[#7F91A8] block">Audit Log</span>
                  <span className="text-[10px] font-bold text-[#7F91A8] mt-0.5 block">Queued</span>
                </div>
              </div>

              {/* Area Bar visualization */}
              <div className="pt-2 flex items-end gap-1.5 h-14">
                {[35, 52, 45, 68, 85, 72, 90, 65, 80, 95, 88, 100].map((h, i) => (
                  <div key={i} className="flex-1 bg-[#141E30] rounded-sm overflow-hidden h-full flex items-end">
                    <div
                      style={{ height: `${h}%` }}
                      className={`w-full rounded-sm transition-all duration-500 ${
                        i >= 8 ? 'bg-[#35577D]' : 'bg-[#526984]/50'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Database Record Preview */}
            <div className="p-3 rounded-xl bg-[#101827] border border-[#526984]/30 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <Database className="w-3.5 h-3.5 text-[#35577D]" />
                <span className="font-mono text-[10px] text-[#AAB7C7]">PostgreSQL Schema · Multi-tenant isolated</span>
              </div>
              <span className="text-[10px] font-mono text-[#81C784]">Secure RBAC</span>
            </div>
          </div>
        </motion.div>

        {/* Floating Secondary Layer (Integration Badge) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  y: [0, 7, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  y: { repeat: Infinity, duration: 5.2, ease: 'easeInOut', delay: 0.4 },
                }
          }
          className="absolute -bottom-5 -left-3 sm:-left-4 px-4 py-2 rounded-2xl bg-[#1B2A40]/95 backdrop-blur-xl border border-[#526984]/60 shadow-[0_16px_30px_rgba(12,20,33,0.85)] flex items-center gap-2.5 z-20"
        >
          <div className="w-7 h-7 rounded-lg bg-[#141E30] border border-[#526984]/40 flex items-center justify-center text-[#35577D]">
            <GitBranch className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-[#F1F4F8] block">Custom API & Integrations</span>
            <span className="text-[9px] font-mono text-[#AAB7C7]">Paystack · Accounting · CRM</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
