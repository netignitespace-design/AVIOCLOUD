"use client";

import React from 'react';
import { useRouter } from '../../router/RouterContext';
import { AvioNativeSiteWorkspace } from '../website-builder/engine/AvioNativeSiteWorkspace';
import { importLegacyWebsitePage } from '../website-builder/engine/legacyImport';

let previewId = 0;

const previewDocument = importLegacyWebsitePage({
  root: {
    props: {
      pageTitle: 'Home',
      seoDescription: 'A native AVIO Website Studio preview.',
      pageBackground: '#ffffff',
      pageTextColor: '#172438',
      pageLinkColor: '#2868a8',
      pageFont: 'Inter, ui-sans-serif, system-ui, sans-serif',
      pageContentWidth: '1200px',
    },
  },
  content: [
    {
      type: 'Navigation',
      props: {
        brand: 'NORTHSTAR',
        logoUrl: '/',
        links: [{ label: 'Home', url: '/' }, { label: 'Services', url: '#services' }, { label: 'About', url: '#about' }, { label: 'Contact', url: '#contact' }],
        buttonLabel: 'Get in touch',
        buttonUrl: '#contact',
        background: '#ffffff',
        textColor: '#172438',
      },
    },
    {
      type: 'HeroSection',
      props: {
        eyebrow: 'DESIGNED TO MOVE YOU FORWARD',
        title: 'Make your next move a better one.',
        description: 'A clear, confident digital presence built around what your customers need to know.',
        buttonLabel: 'Explore our services',
        buttonUrl: '#services',
        avioPaddingTop: 96,
        avioPaddingBottom: 96,
        avioPaddingInline: 56,
        avioBackgroundColor: '#f3f6fa',
      },
    },
    {
      type: 'TextSection',
      props: {
        eyebrow: 'OUR APPROACH',
        title: 'Clarity first. Better experiences follow.',
        body: 'Use this space to explain what makes your business different. Keep the message focused, useful and easy to understand.',
        avioPaddingTop: 64,
        avioPaddingBottom: 64,
        avioPaddingInline: 56,
      },
    },
    {
      type: 'FeatureGrid',
      props: {
        title: 'A more considered way to work',
        itemOneTitle: 'Thoughtful design',
        itemOneBody: 'A consistent visual system that feels clear and intentional.',
        itemTwoTitle: 'Useful technology',
        itemTwoBody: 'Tools and experiences designed around real customer needs.',
        itemThreeTitle: 'Room to grow',
        itemThreeBody: 'A flexible foundation that can evolve with the business.',
        avioPaddingTop: 56,
        avioPaddingBottom: 56,
        avioPaddingInline: 56,
      },
    },
    {
      type: 'CallToAction',
      props: {
        title: 'Ready to build something better?',
        body: 'Give your visitors one clear next step.',
        buttonLabel: 'Start a conversation',
        buttonUrl: '#contact',
        avioPaddingTop: 72,
        avioPaddingBottom: 72,
        avioPaddingInline: 56,
        avioBackgroundColor: '#172438',
        avioTextColor: '#ffffff',
      },
    },
    {
      type: 'FooterSection',
      props: {
        brand: 'NORTHSTAR',
        description: 'A considered approach to better digital experiences.',
        links: [{ label: 'Privacy', url: '/privacy' }, { label: 'Terms', url: '/terms' }, { label: 'Contact', url: '#contact' }],
        copyright: '© 2026 Northstar. All rights reserved.',
        background: '#101827',
        textColor: '#ffffff',
      },
    },
  ],
}, 'native-preview-home', () => 'native-preview-' + (++previewId)).document;

export function PortalWebsiteStudioNativeLab() {
  const { previousPath, navigate } = useRouter();
  const exitDestination = previousPath && previousPath.startsWith('/portal/') && !previousPath.startsWith('/portal/website/studio')
    ? previousPath
    : '/portal/website/platform';

  return (
    <div className="avio-native-studio-host">
      <AvioNativeSiteWorkspace
        initialPages={[previewDocument]}
        siteName="Northstar Demo"
        onExit={() => navigate(exitDestination)}
      />
    </div>
  );
}
