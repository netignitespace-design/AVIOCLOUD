import React, { useState, useEffect } from 'react';
import { MeshGradient } from '@paper-design/shaders-react';

export function HeroShaderBackground() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [hasWebGL, setHasWebGL] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Check reduced motion
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    mediaQuery.addEventListener('change', handleMotionChange);

    // Check WebGL support
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) {
        setHasWebGL(false);
      }
    } catch {
      setHasWebGL(false);
    }

    return () => {
      mediaQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  // Static fallback if WebGL is unavailable or user prefers reduced motion
  if (!hasWebGL || prefersReducedMotion) {
    return (
      <div 
        aria-hidden="true" 
        className="absolute inset-0 pointer-events-none -z-10 bg-gradient-to-b from-[#111111] via-[#1A1A1A] to-[#090909] opacity-90"
      />
    );
  }

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
      <MeshGradient
        colors={['#000000', '#1A1A1A', '#2E2E2E', '#777777', '#FFFFFF']}
        speed={0.22}
        className="w-full h-full opacity-45 dark:opacity-55 mix-blend-screen dark:mix-blend-luminosity filter blur-2xl scale-110"
      />
      {/* Subtle overlay gradient to blend edges seamlessly into top and bottom sections */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#FAFAFA]/70 via-transparent to-[#FFFFFF]/90 dark:from-[#090909]/70 dark:via-transparent dark:to-[#141414]/90" />
    </div>
  );
}
