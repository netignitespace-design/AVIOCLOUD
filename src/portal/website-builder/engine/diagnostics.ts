import type { AvioAsset, AvioNode, AvioPageDocument } from './types';

export type AvioDiagnosticSeverity = 'high' | 'medium' | 'low' | 'info';
export type AvioDiagnosticCategory = 'accessibility' | 'design' | 'performance';

export type AvioStudioDiagnostic = {
  id: string;
  category: AvioDiagnosticCategory;
  severity: AvioDiagnosticSeverity;
  title: string;
  message: string;
  nodeId?: string;
};

function visitDocument(document: AvioPageDocument, visit: (node: AvioNode, depth: number) => void) {
  const seen = new Set<string>();
  const visitNode = (nodeId: string, depth: number) => {
    if (seen.has(nodeId)) return;
    const node = document.nodes[nodeId];
    if (!node) return;
    seen.add(nodeId);
    visit(node, depth);
    for (const childId of Object.values(node.slots).flat()) visitNode(childId, depth + 1);
  };
  visitNode(document.rootNodeId, 0);
}

function stringProp(node: AvioNode, key: string): string {
  const value = node.props[key];
  return typeof value === 'string' ? value.trim() : '';
}

function headingLevel(node: AvioNode): number {
  const value = stringProp(node, 'level').toLowerCase();
  const match = /^h([1-6])$/.exec(value);
  return match ? Number(match[1]) : 2;
}

function hexRgb(value: unknown): [number, number, number] | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw);
  if (!match) return null;
  const hex = match[1].length === 3
    ? match[1].split('').map((part) => part + part).join('')
    : match[1];
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

function luminance(rgb: [number, number, number]): number {
  const channels = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(foreground: unknown, background: unknown): number | null {
  const fg = hexRgb(foreground);
  const bg = hexRgb(background);
  if (!fg || !bg) return null;
  const first = luminance(fg);
  const second = luminance(bg);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function analyzeAvioAccessibility(document: AvioPageDocument): AvioStudioDiagnostic[] {
  const issues: AvioStudioDiagnostic[] = [];
  const headings: Array<{ level: number; nodeId: string }> = [];
  let h1Nodes: string[] = [];

  visitDocument(document, (node) => {
    if (node.type === 'Image' && !stringProp(node, 'alt')) {
      issues.push({
        id: 'image-alt:' + node.id,
        category: 'accessibility',
        severity: 'high',
        title: 'Image needs alternative text',
        message: 'Add a short description so screen-reader users understand the image.',
        nodeId: node.id,
      });
    }

    if (node.type === 'Gallery' && Array.isArray(node.props.images)) {
      node.props.images.forEach((item, index) => {
        if (!item || typeof item !== 'object' || typeof (item as Record<string, unknown>).alt !== 'string' || !(item as Record<string, unknown>).alt?.toString().trim()) {
          issues.push({
            id: 'gallery-image-alt:' + node.id + ':' + index,
            category: 'accessibility',
            severity: 'high',
            title: 'Gallery image needs alternative text',
            message: 'Add a short description for each gallery image so screen-reader users understand its content.',
            nodeId: node.id,
          });
        }
      });
    }

    if (node.type === 'Button' && !stringProp(node, 'label')) {
      issues.push({
        id: 'button-label:' + node.id,
        category: 'accessibility',
        severity: 'high',
        title: 'Button needs a label',
        message: 'Give this button a clear name that describes its action.',
        nodeId: node.id,
      });
    }

    if (node.type === 'Heading') {
      const level = headingLevel(node);
      headings.push({ level, nodeId: node.id });
      if (level === 1) h1Nodes.push(node.id);
    }

    const foreground = node.styles?.base?.color ?? node.props.textColor ?? node.props.color;
    const background = node.styles?.base?.backgroundColor ?? node.props.backgroundColor ?? node.props.background;
    const ratio = contrastRatio(foreground, background);
    if (ratio !== null && ratio < 4.5) {
      issues.push({
        id: 'contrast:' + node.id,
        category: 'accessibility',
        severity: ratio < 3 ? 'high' : 'medium',
        title: 'Text contrast may be too low',
        message: 'The explicit foreground/background colours have a contrast ratio of ' + ratio.toFixed(2) + ':1. Aim for at least 4.5:1 for normal text.',
        nodeId: node.id,
      });
    }
  });

  if (h1Nodes.length > 1) {
    issues.push({
      id: 'multiple-h1',
      category: 'accessibility',
      severity: 'medium',
      title: 'More than one main heading',
      message: 'Use one clear H1 for the page and organise the remaining headings beneath it.',
      nodeId: h1Nodes[1],
    });
  }

  for (let index = 1; index < headings.length; index += 1) {
    const previous = headings[index - 1];
    const current = headings[index];
    if (current.level > previous.level + 1) {
      issues.push({
        id: 'heading-order:' + current.nodeId,
        category: 'accessibility',
        severity: 'medium',
        title: 'Heading levels skip',
        message: 'The sequence jumps from H' + previous.level + ' to H' + current.level + '. Use heading levels in order to preserve a clear document outline.',
        nodeId: current.nodeId,
      });
    }
  }

  return issues;
}

export function analyzeAvioDesign(document: AvioPageDocument): AvioStudioDiagnostic[] {
  const suggestions: AvioStudioDiagnostic[] = [];
  const headings: string[] = [];
  const buttons: string[] = [];
  const emptySections: string[] = [];

  visitDocument(document, (node) => {
    if (node.type === 'Heading' && headingLevel(node) === 1) headings.push(node.id);
    if (node.type === 'Button') buttons.push(node.id);
    if (node.type === 'Section' && (node.slots.content ?? []).length === 0) emptySections.push(node.id);
  });

  if (headings.length === 0) {
    suggestions.push({
      id: 'design-missing-h1',
      category: 'design',
      severity: 'medium',
      title: 'Add a clear page heading',
      message: 'A descriptive H1 helps visitors understand the page immediately. Keep it concise and specific.',
    });
  } else if (headings.length > 1) {
    suggestions.push({
      id: 'design-multiple-h1',
      category: 'design',
      severity: 'low',
      title: 'Review the main heading',
      message: 'Consider using one primary H1 and H2/H3 headings for the supporting sections.',
      nodeId: headings[1],
    });
  }

  if (buttons.length === 0) {
    suggestions.push({
      id: 'design-no-cta',
      category: 'design',
      severity: 'low',
      title: 'Consider adding a clear next step',
      message: 'A relevant call-to-action button can help visitors understand what to do next. Add one only if it supports the page goal.',
    });
  }

  for (const nodeId of emptySections) {
    suggestions.push({
      id: 'design-empty-section:' + nodeId,
      category: 'design',
      severity: 'low',
      title: 'Empty section',
      message: 'Add content or remove this section so the published page does not contain an unintended blank area.',
      nodeId,
    });
  }

  return suggestions;
}

export function analyzeAvioPerformance(document: AvioPageDocument, assets: readonly AvioAsset[] = []): AvioStudioDiagnostic[] {
  const issues: AvioStudioDiagnostic[] = [];
  const assetById = new Map(assets.map((asset) => [asset.id, asset]));
  let nodeCount = 0;
  let deepestLevel = 0;
  let videoCount = 0;
  let mapCount = 0;
  let totalReferencedAssetBytes = 0;

  visitDocument(document, (node, depth) => {
    nodeCount += 1;
    deepestLevel = Math.max(deepestLevel, depth);
    if (node.type === 'VideoEmbed') videoCount += 1;
    if (node.type === 'MapEmbed') mapCount += 1;

    if (node.type === 'Gallery' && Array.isArray(node.props.images)) {
      node.props.images.forEach((item, index) => {
        const assetId = item && typeof item === 'object' && typeof (item as Record<string, unknown>).assetId === 'string'
          ? String((item as Record<string, unknown>).assetId)
          : '';
        const asset = assetId ? assetById.get(assetId) : undefined;
        if (asset) {
          totalReferencedAssetBytes += asset.sizeBytes;
          if (asset.sizeBytes >= 5_000_000) {
            issues.push({
              id: 'large-gallery-image:' + node.id + ':' + index,
              category: 'performance',
              severity: 'high',
              title: 'Large gallery image file',
              message: asset.fileName + ' is ' + (asset.sizeBytes / 1_000_000).toFixed(1) + ' MB. Compress or replace it with a smaller WebP/AVIF version.',
              nodeId: node.id,
            });
          }
        }
      });
    }

    if (node.type === 'Image') {
      const assetId = stringProp(node, 'assetId');
      const asset = assetId ? assetById.get(assetId) : undefined;
      if (asset) {
        totalReferencedAssetBytes += asset.sizeBytes;
        if (asset.sizeBytes >= 5_000_000) {
          issues.push({
            id: 'large-image:' + node.id,
            category: 'performance',
            severity: 'high',
            title: 'Large image file',
            message: asset.fileName + ' is ' + (asset.sizeBytes / 1_000_000).toFixed(1) + ' MB. Consider compressing or resizing it before publishing.',
            nodeId: node.id,
          });
        } else if (asset.sizeBytes >= 1_500_000) {
          issues.push({
            id: 'heavy-image:' + node.id,
            category: 'performance',
            severity: 'medium',
            title: 'Image could be lighter',
            message: asset.fileName + ' is ' + (asset.sizeBytes / 1_000_000).toFixed(1) + ' MB. A smaller WebP or AVIF image may load faster.',
            nodeId: node.id,
          });
        }
        if ((asset.width ?? 0) > 2800 || (asset.height ?? 0) > 2800) {
          issues.push({
            id: 'oversized-image-dimensions:' + node.id,
            category: 'performance',
            severity: 'low',
            title: 'Image dimensions are unusually large',
            message: 'This image is larger than 2800 pixels on at least one side. Check whether the page needs the full resolution.',
            nodeId: node.id,
          });
        }
      } else if (stringProp(node, 'src')) {
        issues.push({
          id: 'external-image:' + node.id,
          category: 'performance',
          severity: 'info',
          title: 'External image source',
          message: 'This image is not managed in the site media library. Importing it can make image optimisation and replacement easier.',
          nodeId: node.id,
        });
      }
    }
  });

  if (nodeCount > 140) {
    issues.push({
      id: 'node-count-high',
      category: 'performance',
      severity: 'high',
      title: 'Large page structure',
      message: 'The page contains ' + nodeCount + ' components. Review repeated content and consider simplifying deeply nested layouts.',
    });
  } else if (nodeCount > 80) {
    issues.push({
      id: 'node-count-medium',
      category: 'performance',
      severity: 'medium',
      title: 'Page structure is getting large',
      message: 'The page contains ' + nodeCount + ' components. Keep repeated layouts and decorative elements intentional.',
    });
  }

  if (deepestLevel > 8) {
    issues.push({
      id: 'layout-depth',
      category: 'performance',
      severity: 'medium',
      title: 'Deeply nested layout',
      message: 'The deepest component is nested ' + deepestLevel + ' levels down. Simplifying the structure can make the page easier to maintain.',
    });
  }

  if (videoCount + mapCount > 3) {
    issues.push({
      id: 'embed-count',
      category: 'performance',
      severity: 'medium',
      title: 'Several embedded media items',
      message: 'The page contains ' + videoCount + ' video and ' + mapCount + ' map embeds. Consider loading non-essential embeds only when visitors need them.',
    });
  }

  if (totalReferencedAssetBytes > 12_000_000) {
    issues.push({
      id: 'total-image-weight',
      category: 'performance',
      severity: 'medium',
      title: 'High total image weight',
      message: 'Referenced media-library images total about ' + (totalReferencedAssetBytes / 1_000_000).toFixed(1) + ' MB. Compress the largest images first.',
    });
  }

  return issues;
}
