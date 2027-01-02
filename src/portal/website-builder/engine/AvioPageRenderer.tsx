"use client";

import React from 'react';
import { Copy, GripVertical, MoveDown, MoveUp, Pencil, Plus, Settings2, Trash2 } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { AvioNode, AvioPageDocument, AvioSiteTheme, AvioStyleProperty } from './types';
import { createAvioThemeCssVariables, validateAvioSiteTheme } from './theme.js';
import { isSafeAvioCssColor, validateAvioPageDocument } from './document.js';
import { getAvioComponent } from './registry.js';
import { AvioIconView } from './IconView';

export type AvioPageRendererProps = {
  document: AvioPageDocument;
  interactive?: boolean;
  previewMode?: boolean;
  wireframe?: boolean;
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string, globalPartKind?: 'header' | 'footer') => void;
  onDeleteNode?: (nodeId: string) => void;
  onDuplicateNode?: (nodeId: string) => void;
  onMoveNodeBy?: (nodeId: string, direction: -1 | 1) => void;
  onSpacingChange?: (nodeId: string, property: 'paddingTop' | 'paddingBottom', value: string) => void;
  onResizeColumn?: (nodeId: string, nextNodeId: string, width: string, nextWidth: string) => void;
  onResizeGrid?: (nodeId: string, template: string) => void;
  protectedNodeIds?: string[];
  resolveAsset?: (assetId: string) => string | undefined;
  onInlineEdit?: (nodeId: string, property: string, value: string) => void;
  editing?: { nodeId: string; property: string; value: string } | null;
  onInlineEditChange?: (value: string) => void;
  onInlineEditCommit?: () => void;
  onInlineEditCancel?: () => void;
  onMoveNode?: (sourceId: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
  onRequestAdd?: (nodeId: string) => void;
  onInsertComponent?: (type: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
  onInsertSectionAt?: (index: number) => void;
  onInsertRowAt?: (sectionId: string) => void;
  externalDragType?: string | null;
  theme?: AvioSiteTheme;
  className?: string;
};

const RESPONSIVE_MEDIA: Record<'tablet' | 'mobile', string> = {
  tablet: '(max-width: 1024px)',
  mobile: '(max-width: 767px)',
};

const CSS_PROPERTY_NAMES: Record<AvioStyleProperty, string> = {
  display: 'display',
  position: 'position',
  width: 'width',
  minWidth: 'min-width',
  maxWidth: 'max-width',
  height: 'height',
  minHeight: 'min-height',
  maxHeight: 'max-height',
  margin: 'margin',
  marginBlock: 'margin-block',
  marginInline: 'margin-inline',
  marginTop: 'margin-top',
  marginRight: 'margin-right',
  marginBottom: 'margin-bottom',
  marginLeft: 'margin-left',
  padding: 'padding',
  paddingBlock: 'padding-block',
  paddingInline: 'padding-inline',
  paddingTop: 'padding-top',
  paddingRight: 'padding-right',
  paddingBottom: 'padding-bottom',
  paddingLeft: 'padding-left',
  gap: 'gap',
  rowGap: 'row-gap',
  columnGap: 'column-gap',
  gridTemplateColumns: 'grid-template-columns',
  flexDirection: 'flex-direction',
  flexWrap: 'flex-wrap',
  flexGrow: 'flex-grow',
  flexShrink: 'flex-shrink',
  flexBasis: 'flex-basis',
  order: 'order',
  alignSelf: 'align-self',
  justifySelf: 'justify-self',
  alignItems: 'align-items',
  justifyContent: 'justify-content',
  background: 'background',
  backgroundColor: 'background-color',
  color: 'color',
  fontFamily: 'font-family',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  lineHeight: 'line-height',
  letterSpacing: 'letter-spacing',
  fontStyle: 'font-style',
  textTransform: 'text-transform',
  textDecoration: 'text-decoration',
  textAlign: 'text-align',
  opacity: 'opacity',
  border: 'border',
  borderColor: 'border-color',
  borderWidth: 'border-width',
  borderStyle: 'border-style',
  borderTop: 'border-top',
  borderBottom: 'border-bottom',
  borderLeft: 'border-left',
  borderRight: 'border-right',
  borderRadius: 'border-radius',
  boxShadow: 'box-shadow',
  backdropFilter: 'backdrop-filter',
  overflow: 'overflow',
  aspectRatio: 'aspect-ratio',
  objectFit: 'object-fit',
  objectPosition: 'object-position',
  visibility: 'visibility',
};

const safeUrl = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const url = value.trim();
  if (/[\u0000-\u001f\u007f]/.test(url) || url.startsWith('//') || url.includes(String.fromCharCode(92))) return undefined;
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(url)) return url;
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) ? undefined : url;
};

function safeEmbedUrl(value: unknown, allowedHosts: string[]): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !allowedHosts.includes(url.hostname.toLowerCase())) return undefined;
    return url.toString();
  } catch { return undefined; }
}

const stringProp = (node: AvioNode, key: string, fallback = ''): string => {
  const value = node.props[key];
  return typeof value === 'string' ? value : fallback;
};

const linkListProp = (node: AvioNode, key: string): Array<{ label: string; url: string }> => {
  const value = node.props[key];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is { label: string; url: string } => Boolean(item) && typeof item === 'object' && !Array.isArray(item) && typeof (item as Record<string, unknown>).label === 'string' && typeof (item as Record<string, unknown>).url === 'string') as Array<{ label: string; url: string }>;
};

const numberProp = (node: AvioNode, key: string, fallback: number): number => {
  const value = node.props[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
};

function baseStyle(node: AvioNode): CSSProperties {
  return { ...(node.styles?.base ?? {}), ...(node.meta?.hidden ? { display: 'none' } : {}) } as CSSProperties;
}

function responsiveCss(document: AvioPageDocument, nodeIndexes: Map<string, number>, containerOnly = false): string {
  const rules: string[] = [];
  for (const breakpoint of ['tablet', 'mobile'] as const) {
    const declarations: string[] = [];
    for (const [nodeId, node] of Object.entries(document.nodes)) {
      const styles = node.styles?.[breakpoint];
      const index = nodeIndexes.get(nodeId);
      if (!styles || index === undefined) continue;
      const values = Object.entries(styles).flatMap(([property, value]) => {
        const cssProperty = CSS_PROPERTY_NAMES[property as AvioStyleProperty];
        if (!cssProperty) return [];
        const cssValue = String(value).trim();
        if (cssValue.includes('\\') || /[;{}<>\u0000-\u001f\u007f]/.test(cssValue) || /url\s*\(|expression\s*\(|javascript\s*:|@import|<\/style/i.test(cssValue)) return [];
        if (!cssValue) return [];
        const declaration = cssProperty + ':' + cssValue + ' !important';
        // Column widths also control flex-basis in the normal renderer.
        return node.type === 'Column' && property === 'width'
          ? [declaration, 'flex-basis:' + cssValue + ' !important']
          : [declaration];
      });
      if (values.length) declarations.push(`[data-avio-node-index="${index}"]{${values.join(';')};}`);
    }
    if (declarations.length) {
      const ruleBody = declarations.join('');
      if (!containerOnly) rules.push(`@media ${RESPONSIVE_MEDIA[breakpoint]}{${ruleBody}}`);
      rules.push(`@container avio-page ${RESPONSIVE_MEDIA[breakpoint]}{${ruleBody}}`);
    }
  }
  return rules.join('\n');
}


function ColumnResizeHandle({ nodeId, nextNodeId, onResize, disabled = false }: {
  nodeId: string;
  nextNodeId: string;
  onResize: NonNullable<AvioPageRendererProps['onResizeColumn']>;
  disabled?: boolean;
}) {
  const dragRef = React.useRef<{
    pointerId: number;
    startX: number;
    firstStart: number;
    secondStart: number;
    availableWidth: number;
    scaleX: number;
    first: HTMLElement;
    second: HTMLElement;
    originalFirstFlex: string;
    originalSecondFlex: string;
    nextFirst: number;
    nextSecond: number;
  } | null>(null);
  const [dragging, setDragging] = React.useState(false);

  const measure = (handle: HTMLElement, delta = 0) => {
    const first = handle.closest<HTMLElement>('.avio-native-column');
    const second = first?.nextElementSibling instanceof HTMLElement
      && first.nextElementSibling.matches('.avio-native-column')
      ? first.nextElementSibling as HTMLElement
      : null;
    const row = first?.parentElement;
    if (!first || !second || !row) return null;
    const rowRect = row.getBoundingClientRect();
    const scaleX = row.offsetWidth > 0 ? rowRect.width / row.offsetWidth : 1;
    const firstWidth = first.getBoundingClientRect().width / (scaleX || 1);
    const secondWidth = second.getBoundingClientRect().width / (scaleX || 1);
    const columns = Array.from(row.children).filter((child) => (child as HTMLElement).matches('.avio-native-column'));
    const rowStyle = window.getComputedStyle(row);
    const gap = Number.parseFloat(rowStyle.columnGap) || Number.parseFloat(rowStyle.gap) || 0;
    const horizontalPadding = (Number.parseFloat(rowStyle.paddingLeft) || 0) + (Number.parseFloat(rowStyle.paddingRight) || 0);
    const availableWidth = Math.max(1, row.clientWidth - horizontalPadding - gap * Math.max(0, columns.length - 1));
    const pairWidth = firstWidth + secondWidth;
    const firstNext = Math.max(64, Math.min(pairWidth - 64, firstWidth + delta));
    const secondNext = pairWidth - firstNext;
    if (pairWidth <= 128) return null;
    return {
      first, second, firstNext, secondNext, availableWidth,
      firstPercent: firstNext / availableWidth * 100,
      secondPercent: secondNext / availableWidth * 100,
      scaleX: scaleX || 1,
    };
  };

  const commitResize = (handle: HTMLElement, delta: number) => {
    const result = measure(handle, delta);
    if (!result) return;
    onResize(nodeId, nextNodeId, result.firstPercent.toFixed(3) + '%', result.secondPercent.toFixed(3) + '%');
  };

  const finish = (event: React.PointerEvent<HTMLButtonElement>, shouldCommit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    drag.first.style.flex = drag.originalFirstFlex;
    drag.second.style.flex = drag.originalSecondFlex;
    setDragging(false);
    if (shouldCommit && (Math.abs(drag.nextFirst - drag.firstStart) > 1 || Math.abs(drag.nextSecond - drag.secondStart) > 1)) {
      const firstWidth = drag.nextFirst / drag.availableWidth * 100;
      const secondWidth = drag.nextSecond / drag.availableWidth * 100;
      onResize(nodeId, nextNodeId, firstWidth.toFixed(3) + '%', secondWidth.toFixed(3) + '%');
    }
    event.stopPropagation();
  };

  return (
    <button
      type="button"
      className={`avio-native-column-resize${dragging ? ' is-dragging' : ''}`}
      aria-label="Resize column boundary"
      aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight"
      title="Drag to resize columns · use arrow keys for precise adjustment"
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled || event.button !== 0) return;
        const measured = measure(event.currentTarget);
        if (!measured) return;
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          firstStart: measured.first.getBoundingClientRect().width / measured.scaleX,
          secondStart: measured.second.getBoundingClientRect().width / measured.scaleX,
          availableWidth: measured.availableWidth,
          scaleX: measured.scaleX,
          first: measured.first,
          second: measured.second,
          originalFirstFlex: measured.first.style.flex,
          originalSecondFlex: measured.second.style.flex,
          nextFirst: measured.first.getBoundingClientRect().width / measured.scaleX,
          nextSecond: measured.second.getBoundingClientRect().width / measured.scaleX,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const pairWidth = drag.firstStart + drag.secondStart;
        const delta = (event.clientX - drag.startX) / drag.scaleX;
        const nextFirst = Math.max(64, Math.min(pairWidth - 64, drag.firstStart + delta));
        const nextSecond = pairWidth - nextFirst;
        drag.nextFirst = nextFirst;
        drag.nextSecond = nextSecond;
        drag.first.style.flex = '0 1 ' + (nextFirst / drag.availableWidth * 100).toFixed(3) + '%';
        drag.second.style.flex = '0 1 ' + (nextSecond / drag.availableWidth * 100).toFixed(3) + '%';
        event.stopPropagation();
      }}
      onPointerUp={(event) => finish(event, true)}
      onPointerCancel={(event) => finish(event, false)}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        event.stopPropagation();
        const movement = (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 32 : 12);
        commitResize(event.currentTarget, movement);
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <span aria-hidden="true" />
    </button>
  );
}


function GridResizeHandles({ nodeId, onResize, disabled = false }: {
  nodeId: string;
  onResize: NonNullable<AvioPageRendererProps['onResizeGrid']>;
  disabled?: boolean;
}) {
  const overlayRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<{
    pointerId: number;
    startX: number;
    boundaryIndex: number;
    tracks: number[];
    originalTracks: number[];
    availableWidth: number;
    scaleX: number;
    grid: HTMLElement;
    handle: HTMLButtonElement;
    originalTemplate: string;
  } | null>(null);
  const [boundaries, setBoundaries] = React.useState<Array<{ index: number; left: number }>>([]);

  const measure = React.useCallback(() => {
    const grid = overlayRef.current?.parentElement;
    if (!grid) return;
    const computed = window.getComputedStyle(grid);
    const trackValues = computed.gridTemplateColumns.match(/-?\d+(?:\.\d+)?px/g) ?? [];
    const tracks = trackValues.map((value) => Number.parseFloat(value)).filter((value) => Number.isFinite(value) && value > 0);
    if (tracks.length < 2) {
      setBoundaries([]);
      return;
    }
    const gap = Number.parseFloat(computed.columnGap) || Number.parseFloat(computed.gap) || 0;
    const paddingLeft = Number.parseFloat(computed.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(computed.paddingRight) || 0;
    const availableWidth = Math.max(1, grid.clientWidth - paddingLeft - paddingRight - gap * (tracks.length - 1));
    let cumulative = paddingLeft;
    const next: Array<{ index: number; left: number }> = [];
    for (let index = 0; index < tracks.length - 1; index += 1) {
      cumulative += tracks[index] + gap;
      next.push({ index, left: cumulative - gap / 2 });
    }
    setBoundaries(next.map((item) => ({ index: item.index, left: Math.min(availableWidth + paddingLeft, item.left) })));
  }, []);

  React.useEffect(() => {
    const grid = overlayRef.current?.parentElement;
    if (!grid) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [measure, nodeId]);

  const computedTracks = (grid: HTMLElement) => {
    const computed = window.getComputedStyle(grid);
    const values = computed.gridTemplateColumns.match(/-?\d+(?:\.\d+)?px/g) ?? [];
    const tracks = values.map((value) => Number.parseFloat(value)).filter((value) => Number.isFinite(value) && value > 0);
    const gap = Number.parseFloat(computed.columnGap) || Number.parseFloat(computed.gap) || 0;
    const paddingLeft = Number.parseFloat(computed.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(computed.paddingRight) || 0;
    const availableWidth = Math.max(1, grid.clientWidth - paddingLeft - paddingRight - gap * Math.max(0, tracks.length - 1));
    return { tracks, availableWidth };
  };

  const formatTemplate = (tracks: number[], availableWidth: number) =>
    tracks.map((width) => (width / availableWidth * 100).toFixed(3) + '%').join(' ');

  const finish = (event: React.PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    drag.grid.style.gridTemplateColumns = drag.originalTemplate;
    const changed = drag.tracks.some((width, index) => Math.abs(width - (drag.originalTracks[index] ?? width)) > 1);
    if (commit && changed) {
      onResize(nodeId, formatTemplate(drag.tracks, drag.availableWidth));
      window.requestAnimationFrame(measure);
    }
    event.stopPropagation();
  };

  return (
    <div ref={overlayRef} className="avio-native-grid-resize-overlay" aria-label="Grid column resize controls">
      {boundaries.map(({ index, left }) => (
        <button
          key={index}
          type="button"
          className="avio-native-grid-resize"
          style={{ left }}
          aria-label={'Resize grid columns ' + (index + 1) + ' and ' + (index + 2)}
          aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight"
          title="Drag to resize grid tracks · use arrow keys for precise adjustment"
          disabled={disabled}
          onPointerDown={(event) => {
            if (disabled || event.button !== 0) return;
            const grid = overlayRef.current?.parentElement;
            if (!grid) return;
            const { tracks, availableWidth } = computedTracks(grid);
            if (tracks[index] === undefined || tracks[index + 1] === undefined || tracks[index] + tracks[index + 1] < 128) return;
            const rect = grid.getBoundingClientRect();
            const scaleX = grid.clientWidth > 0 ? rect.width / grid.clientWidth : 1;
            dragRef.current = {
              pointerId: event.pointerId,
              startX: event.clientX,
              boundaryIndex: index,
              tracks: [...tracks],
              originalTracks: [...tracks],
              availableWidth,
              scaleX: scaleX || 1,
              grid,
              handle: event.currentTarget,
              originalTemplate: grid.style.gridTemplateColumns,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
            event.preventDefault();
            event.stopPropagation();
          }}
          onPointerMove={(event) => {
            const drag = dragRef.current;
            if (!drag || drag.pointerId !== event.pointerId) return;
            const first = drag.tracks[drag.boundaryIndex];
            const second = drag.tracks[drag.boundaryIndex + 1];
            const pairWidth = first + second;
            const delta = (event.clientX - drag.startX) / drag.scaleX;
            const nextFirst = Math.max(64, Math.min(pairWidth - 64, first + delta));
            drag.tracks[drag.boundaryIndex] = nextFirst;
            drag.tracks[drag.boundaryIndex + 1] = pairWidth - nextFirst;
            drag.grid.style.gridTemplateColumns = formatTemplate(drag.tracks, drag.availableWidth);
            drag.handle.style.left = (drag.handle.offsetLeft + delta) + 'px';
            drag.startX = event.clientX;
            event.stopPropagation();
          }}
          onPointerUp={(event) => finish(event, true)}
          onPointerCancel={(event) => finish(event, false)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            event.stopPropagation();
            const grid = overlayRef.current?.parentElement;
            if (!grid) return;
            const { tracks, availableWidth } = computedTracks(grid);
            if (tracks[index] === undefined || tracks[index + 1] === undefined) return;
            const pairWidth = tracks[index] + tracks[index + 1];
            const delta = (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 32 : 12);
            tracks[index] = Math.max(64, Math.min(pairWidth - 64, tracks[index] + delta));
            tracks[index + 1] = pairWidth - tracks[index];
            onResize(nodeId, formatTemplate(tracks, availableWidth));
            window.requestAnimationFrame(measure);
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <span aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

type SectionSpacingEdge = 'top' | 'bottom';

function SectionSpacingHandle({ nodeId, edge, onCommit }: {
  nodeId: string;
  edge: SectionSpacingEdge;
  onCommit: NonNullable<AvioPageRendererProps['onSpacingChange']>;
}) {
  const dragRef = React.useRef<{
    pointerId: number;
    startY: number;
    startValue: number;
    value: number;
    scaleY: number;
    section: HTMLElement;
    originalStyleValue: string;
    originalStylePriority: string;
  } | null>(null);
  const [displayValue, setDisplayValue] = React.useState<number | null>(null);
  const [measuredValue, setMeasuredValue] = React.useState(0);
  const handleRef = React.useRef<HTMLButtonElement>(null);
  const property = edge === 'top' ? 'paddingTop' : 'paddingBottom';
  const cssProperty = edge === 'top' ? 'padding-top' : 'padding-bottom';
  const readValue = (section: HTMLElement) => {
    const value = Number.parseFloat(window.getComputedStyle(section)[property]);
    return Number.isFinite(value) ? value : 0;
  };
  React.useEffect(() => {
    const section = handleRef.current?.closest<HTMLElement>('[data-avio-node-id]');
    if (section) setMeasuredValue(Math.round(readValue(section)));
  }, [nodeId, property]);
  const finishDrag = (event: React.PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (drag.originalStyleValue) {
      drag.section.style.setProperty(cssProperty, drag.originalStyleValue, drag.originalStylePriority);
    } else {
      drag.section.style.removeProperty(cssProperty);
    }
    setDisplayValue(null);
    setMeasuredValue(Math.round(readValue(drag.section)));
    if (commit && Math.abs(drag.value - drag.startValue) >= 1) {
      onCommit(nodeId, property, Math.round(drag.value) + 'px');
    }
    event.stopPropagation();
  };
  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const section = event.currentTarget.closest<HTMLElement>('[data-avio-node-id]');
    if (!section) return;
    const rect = section.getBoundingClientRect();
    const scaleY = section.offsetHeight > 0 ? rect.height / section.offsetHeight : 1;
    const startValue = readValue(section);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startValue,
      value: startValue,
      scaleY: scaleY || 1,
      section,
      originalStyleValue: section.style.getPropertyValue(cssProperty),
      originalStylePriority: section.style.getPropertyPriority(cssProperty),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDisplayValue(Math.round(startValue));
    event.preventDefault();
    event.stopPropagation();
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const movement = (event.clientY - drag.startY) / drag.scaleY;
    const delta = edge === 'top' ? -movement : movement;
    const nextValue = Math.round(Math.min(480, Math.max(0, drag.startValue + delta)));
    drag.value = nextValue;
    drag.section.style.setProperty(cssProperty, nextValue + 'px', 'important');
    setDisplayValue(nextValue);
    event.preventDefault();
    event.stopPropagation();
  };
  const handleFocus = (event: React.FocusEvent<HTMLButtonElement>) => {
    const section = event.currentTarget.closest<HTMLElement>('[data-avio-node-id]');
    if (section) {
      const value = Math.round(readValue(section));
      setDisplayValue(value);
      setMeasuredValue(value);
    }
  };
  const handleBlur = () => setDisplayValue(null);
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const section = event.currentTarget.closest<HTMLElement>('[data-avio-node-id]');
    if (!section) return;
    const current = readValue(section);
    const increase = event.key === 'ArrowUp';
    let next: number | null = null;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const step = event.shiftKey ? 16 : 4;
      next = current + (increase ? step : -step);
    } else if (event.key === 'PageUp') {
      next = current + 32;
    } else if (event.key === 'PageDown') {
      next = current - 32;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = 480;
    }
    if (next === null) return;
    next = Math.min(480, Math.max(0, next));
    setDisplayValue(next);
    setMeasuredValue(next);
    onCommit(nodeId, property, next + 'px');
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <button
      type="button"
      ref={handleRef}
      className={'avio-native-section-spacing-handle avio-native-section-spacing-handle--' + edge}
      role="slider"
      aria-label={'Section ' + edge + ' spacing'}
      aria-keyshortcuts="ArrowUp ArrowDown Shift+ArrowUp Shift+ArrowDown PageUp PageDown Home End"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={480}
      aria-valuenow={displayValue ?? measuredValue}
      aria-valuetext={(displayValue ?? measuredValue) + ' pixels'}
      title={'Drag to adjust ' + edge + ' spacing. Arrow keys change by 4px, Shift+Arrow by 16px, Page keys by 32px, Home sets 0px and End sets 480px.'}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finishDrag(event, true)}
      onPointerCancel={(event) => finishDrag(event, false)}
      onLostPointerCapture={(event) => finishDrag(event, false)}
      onKeyDown={handleKeyDown}
      onClick={(event) => event.stopPropagation()}
    >
      <span aria-hidden="true">↕</span>
      <span>{displayValue === null ? (edge === 'top' ? 'Top space' : 'Bottom space') : displayValue + 'px'}</span>
    </button>
  );
}

function childNodes(node: AvioNode, document: AvioPageDocument, slotName: string, nodeIndexes: Map<string, number>, selectedNodeId?: string | null, resolveAsset?: (assetId: string) => string | undefined, editProps?: Pick<AvioPageRendererProps, 'editing' | 'onInlineEditChange' | 'onInlineEditCommit' | 'onInlineEditCancel' | 'previewMode' | 'onInsertRowAt' | 'onResizeColumn' | 'onResizeGrid' | 'onSpacingChange' | 'protectedNodeIds'>, interactive = false, dropTarget?: { nodeId: string; position: 'inside' | 'before' | 'after'; axis?: 'horizontal' | 'vertical' } | null): ReactNode[] {
  return (node.slots[slotName] ?? []).map((id) => {
    const child = document.nodes[id];
    return child ? <AvioNodeView key={id} node={child} document={document} nodeIndexes={nodeIndexes} selectedNodeId={selectedNodeId} resolveAsset={resolveAsset} {...editProps} interactive={interactive} dropTarget={dropTarget} /> : null;
  });
}

function inlineEditProperty(node: AvioNode): string | null {
  if ((node.type === 'Navigation' || node.type === 'Footer')
    && (node.props.builderMode === 'modular' || (node.slots.content ?? []).length > 0)) return null;
  const propertyByType: Record<string, string> = {
    Heading: 'text',
    RichText: 'content',
    Button: 'label',
    NavigationLink: 'label',
    Navigation: 'brand',
    Footer: 'brand',
  };
  const property = propertyByType[node.type];
  return property && typeof node.props[property] === 'string' ? property : null;
}

type NodeViewProps = {
  node: AvioNode;
  document: AvioPageDocument;
  nodeIndexes: Map<string, number>;
  selectedNodeId?: string | null;
  resolveAsset?: (assetId: string) => string | undefined;
  editing?: AvioPageRendererProps['editing'];
  previewMode?: boolean;
  onInlineEditChange?: AvioPageRendererProps['onInlineEditChange'];
  onInlineEditCommit?: AvioPageRendererProps['onInlineEditCommit'];
  onInlineEditCancel?: AvioPageRendererProps['onInlineEditCancel'];
  interactive?: boolean;
  dropTarget?: { nodeId: string; position: 'inside' | 'before' | 'after'; axis?: 'horizontal' | 'vertical' } | null;
  onInsertSectionAt?: (index: number) => void;
  onInsertRowAt?: (sectionId: string) => void;
  onResizeColumn?: AvioPageRendererProps['onResizeColumn'];
  onResizeGrid?: AvioPageRendererProps['onResizeGrid'];
  onSpacingChange?: AvioPageRendererProps['onSpacingChange'];
  protectedNodeIds?: string[];
};

function AvioNodeView({ node, document, nodeIndexes, selectedNodeId, resolveAsset, editing, previewMode = false, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, interactive = false, dropTarget, onInsertSectionAt, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }: NodeViewProps) {
  const common = {
    'data-avio-node-id': node.id,
    'data-avio-node-type': node.type,
    'data-avio-node-index': nodeIndexes.get(node.id),
    'data-avio-motion': node.meta?.motion && node.meta.motion !== 'none' ? node.meta.motion : undefined,
    'data-avio-hover': node.meta?.hover && node.meta.hover !== 'none' ? node.meta.hover : undefined,
    'data-avio-selected': selectedNodeId === node.id ? 'true' : undefined,
    'data-avio-inline-prop': node.type === 'Heading' ? 'text' : node.type === 'RichText' ? 'content' : node.type === 'Button' ? 'label' : undefined,
    'data-avio-drop-position': dropTarget?.nodeId === node.id ? dropTarget.position : undefined,
    'data-avio-drop-axis': dropTarget?.nodeId === node.id ? dropTarget.axis : undefined,
    style: { ...baseStyle(node), ...(node.meta?.hidden ? { display: 'none' } : {}) },
  } as const;

  switch (node.type) {
    case 'PageRoot': {
      const children = node.slots.content ?? [];
      return (
        <div {...common} className="avio-native-page-root">
          {interactive && onInsertSectionAt && !String(children[0] ?? '').startsWith('global_') && <button type="button" className="avio-native-section-insert" onClick={() => onInsertSectionAt(0)} aria-label="Add section at top"><span>＋</span><span>Add section</span></button>}
          {children.map((childId, index) => {
            const child = document.nodes[childId];
            if (!child) return null;
            return (
              <React.Fragment key={childId}>
                <AvioNodeView node={child} document={document} nodeIndexes={nodeIndexes} selectedNodeId={selectedNodeId} resolveAsset={resolveAsset} editing={editing} previewMode={previewMode} onInlineEditChange={onInlineEditChange} onInlineEditCommit={onInlineEditCommit} onInlineEditCancel={onInlineEditCancel} interactive={interactive} dropTarget={dropTarget} onInsertRowAt={onInsertRowAt} onResizeColumn={onResizeColumn} onResizeGrid={onResizeGrid} onSpacingChange={onSpacingChange} protectedNodeIds={protectedNodeIds} />
                {interactive && onInsertSectionAt && child.type !== 'Footer' && <button type="button" className="avio-native-section-insert" onClick={() => onInsertSectionAt(index + 1)} aria-label="Add section here"><span>＋</span><span>Add section</span></button>}
              </React.Fragment>
            );
          })}
        </div>
      );
    }
    case 'Section': {
      const backgroundAssetId = stringProp(node, 'backgroundAssetId');
      const resolvedBackgroundUrl = backgroundAssetId ? resolveAsset?.(backgroundAssetId) : undefined;
      const safeBackgroundUrl = resolvedBackgroundUrl && /^(https:\/\/|\/(?!\/))[^\s"'()<>\\]+$/i.test(resolvedBackgroundUrl)
        ? resolvedBackgroundUrl
        : undefined;
      const backgroundImage = safeBackgroundUrl
        ? 'url("' + safeBackgroundUrl.replace(/["\\\n\r]/g, '') + '")'
        : undefined;
      return (
        <section {...common} id={stringProp(node, 'anchorId') || undefined} className="avio-native-section" style={{
          background: stringProp(node, 'background', 'transparent'),
          ...baseStyle(node),
          ...(backgroundImage ? {
            backgroundImage,
            backgroundSize: stringProp(node, 'backgroundSize', 'cover'),
            backgroundPosition: stringProp(node, 'backgroundPosition', 'center'),
            backgroundRepeat: 'no-repeat',
          } : {}),
        }}>
          <div className="avio-native-section__inner" style={{ width: '100%', minWidth: 0, maxWidth: stringProp(node, 'contentWidth', '1200px'), marginInline: 'auto' }}>
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}
            {interactive && onInsertRowAt && <button type="button" className="avio-native-layout-insert" onClick={(event) => { event.stopPropagation(); onInsertRowAt(node.id); }} aria-label="Add columns to section" title="Add columns"><span aria-hidden="true">＋</span></button>}
            {interactive && onSpacingChange && !protectedNodeIds?.includes(node.id) && <>
              <SectionSpacingHandle nodeId={node.id} edge="top" onCommit={onSpacingChange} />
              <SectionSpacingHandle nodeId={node.id} edge="bottom" onCommit={onSpacingChange} />
            </>}
          </div>
        </section>
      );
    }
    case 'Container': {
      const styles = baseStyle(node);
      const isGrid = styles.display === 'grid';
      return (
        <div {...common} id={stringProp(node, 'anchorId') || undefined} data-avio-mobile-grid={node.styles?.mobile?.gridTemplateColumns ? 'true' : undefined} className={`avio-native-container${isGrid ? ' avio-native-grid-layout' : ''}`} style={{ width: '100%', minWidth: 0, maxWidth: stringProp(node, 'maxWidth', '1200px'), marginInline: 'auto', ...styles, ...(isGrid ? { position: styles.position ?? 'relative' } : {}) }}>
          {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}
          {interactive && isGrid && onResizeGrid && !node.meta?.locked && <GridResizeHandles nodeId={node.id} onResize={onResizeGrid} />}
        </div>
      );
    }
    case 'Row': {
      const gap = node.props.gap ?? '24px';
      const align = stringProp(node, 'align', 'stretch');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      const styles = baseStyle(node);
      return <div {...common} data-avio-mobile-direction={node.styles?.mobile?.flexDirection ? 'custom' : undefined} className="avio-native-row" style={{ ...styles, display: styles.display ?? 'flex', flexDirection: styles.flexDirection ?? 'row', flexWrap: styles.flexWrap ?? (node.props.wrap === false ? 'nowrap' : 'wrap'), gap: styles.gap ?? gap as CSSProperties['gap'], alignItems: styles.alignItems ?? alignItems }}>{childNodes(node, document, 'columns', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}</div>;
    }
    case 'Column': {
      const styles = baseStyle(node);
      const width = String(styles.width ?? stringProp(node, 'width', '')).trim();
      const parentRow = Object.values(document.nodes).find((candidate) => candidate.type === 'Row' && (candidate.slots.columns ?? []).includes(node.id));
      const columnIds = parentRow?.slots.columns ?? [];
      const columnIndex = columnIds.indexOf(node.id);
      const nextColumnId = columnIds[columnIndex + 1];
      const nextColumn = nextColumnId ? document.nodes[nextColumnId] : undefined;
      const isGrid = styles.display === 'grid';
      return (
        <div {...common} data-avio-mobile-width={node.styles?.mobile?.width ? 'custom' : undefined} data-avio-mobile-grid={node.styles?.mobile?.gridTemplateColumns ? 'true' : undefined} className={`avio-native-column${isGrid ? ' avio-native-grid-layout' : ''}`} style={{ ...styles, flex: width && width !== 'auto' ? '0 1 ' + width : '1 1 0', minWidth: 0, ...(isGrid ? { position: styles.position ?? 'relative' } : {}) }}>
          {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}
          {interactive && isGrid && onResizeGrid && !node.meta?.locked && <GridResizeHandles nodeId={node.id} onResize={onResizeGrid} />}
          {interactive && onResizeColumn && nextColumn?.type === 'Column' && !node.meta?.locked && !nextColumn.meta?.locked && <ColumnResizeHandle nodeId={node.id} nextNodeId={nextColumn.id} onResize={onResizeColumn} />}
        </div>
      );
    }
    case 'Stack': {
      const direction = stringProp(node, 'direction', 'column');
      const gap = node.props.gap ?? '16px';
      const align = stringProp(node, 'align', 'stretch');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      const styles = baseStyle(node);
      return <div {...common} className="avio-native-stack" style={{ ...styles, display: styles.display ?? 'flex', flexDirection: styles.flexDirection ?? direction as CSSProperties['flexDirection'], gap: styles.gap ?? gap as CSSProperties['gap'], alignItems: styles.alignItems ?? alignItems, ...(node.meta?.hidden ? { display: 'none' } : {}) }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}</div>;
    }
    case 'Grid': {
      const columns = Math.min(6, Math.max(1, Math.round(numberProp(node, 'columns', 3))));
      const gap = node.props.gap ?? '24px';
      const hasMobileGridOverride = Boolean(node.styles?.mobile?.gridTemplateColumns);
      const styles = baseStyle(node);
      return (
        <div {...common} data-avio-mobile-grid={hasMobileGridOverride ? 'true' : undefined} className="avio-native-grid" style={{ ...styles, position: styles.position ?? 'relative', display: styles.display ?? 'grid', gridTemplateColumns: styles.gridTemplateColumns ?? `repeat(${columns}, minmax(0, 1fr))`, gap: styles.gap ?? gap as CSSProperties['gap'], ...(node.meta?.hidden ? { display: 'none' } : {}) }}>
          {childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}
          {interactive && onResizeGrid && !node.meta?.locked && <GridResizeHandles nodeId={node.id} onResize={onResizeGrid} />}
        </div>
      );
    }
    case 'Flex': {
      const direction = stringProp(node, 'direction', 'row');
      const gap = node.props.gap ?? '16px';
      const align = stringProp(node, 'align', 'center');
      const justify = stringProp(node, 'justify', 'start');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      const justifyContent = justify === 'between' ? 'space-between' : justify === 'around' ? 'space-around' : justify === 'center' ? 'center' : justify === 'end' ? 'flex-end' : 'flex-start';
      const styles = baseStyle(node);
      return <div {...common} className="avio-native-flex" style={{ ...styles, display: styles.display ?? 'flex', flexDirection: styles.flexDirection ?? direction as CSSProperties['flexDirection'], flexWrap: styles.flexWrap ?? (node.props.wrap === false ? 'nowrap' : 'wrap'), gap: styles.gap ?? gap as CSSProperties['gap'], alignItems: styles.alignItems ?? alignItems, justifyContent: styles.justifyContent ?? justifyContent, ...(node.meta?.hidden ? { display: 'none' } : {}) }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}</div>;
    }
    case 'Icon': {
      return (
        <span {...common} className="avio-native-icon" style={{ ...common.style, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>
          <AvioIconView
            name={stringProp(node, 'name', 'sparkles')}
            size={numberProp(node, 'size', 28)}
            strokeWidth={numberProp(node, 'strokeWidth', 2)}
            color={stringProp(node, 'color', 'currentColor')}
            ariaLabel={stringProp(node, 'ariaLabel')}
          />
        </span>
      );
    }
    case 'Heading': {
      if (editing?.nodeId === node.id && editing.property === 'text') return <textarea {...common} autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); onInlineEditCommit?.(); } }} rows={2} />;
      const level = stringProp(node, 'level', 'h2');
      const text = stringProp(node, 'text', 'Your heading');
      const styles = baseStyle(node);
      const align = String(styles.textAlign ?? stringProp(node, 'align', 'left'));
      const style = { ...styles, textAlign: align as CSSProperties['textAlign'] };
      switch (level) {
        case 'h1': return <h1 {...common} style={style}>{text}</h1>;
        case 'h3': return <h3 {...common} style={style}>{text}</h3>;
        case 'h4': return <h4 {...common} style={style}>{text}</h4>;
        case 'h5': return <h5 {...common} style={style}>{text}</h5>;
        case 'h6': return <h6 {...common} style={style}>{text}</h6>;
        default: return <h2 {...common} style={style}>{text}</h2>;
      }
    }
    case 'RichText':
      if (editing?.nodeId === node.id && editing.property === 'content') return <textarea {...common} autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); onInlineEditCommit?.(); } }} rows={4} />;
      return <p {...common}>{stringProp(node, 'content')}</p>;
    case 'Button': {
      if (editing?.nodeId === node.id && editing.property === 'label') return <input {...common} autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} />;
      const href = safeUrl(node.props.url);
      const variant = stringProp(node, 'variant', 'primary');
      const label = stringProp(node, 'label', 'Get started');
      const hoverBackground = stringProp(node, 'hoverBackground');
      const hoverTextColor = stringProp(node, 'hoverTextColor');
      const buttonBaseStyle = { ...common.style };
      const buttonBackground = typeof buttonBaseStyle.backgroundColor === 'string' ? buttonBaseStyle.backgroundColor : undefined;
      const buttonColor = typeof buttonBaseStyle.color === 'string' ? buttonBaseStyle.color : undefined;
      delete buttonBaseStyle.backgroundColor;
      delete buttonBaseStyle.color;
      const buttonStyle = {
        ...buttonBaseStyle,
        ...(buttonBackground ? { '--avio-button-default-background': buttonBackground } : {}),
        ...(buttonColor ? { '--avio-button-default-color': buttonColor } : {}),
        ...(isSafeAvioCssColor(hoverBackground) ? { '--avio-button-hover-background': hoverBackground } : {}),
        ...(isSafeAvioCssColor(hoverTextColor) ? { '--avio-button-hover-color': hoverTextColor } : {}),
      } as CSSProperties;
      if (!href) return <span {...common} style={buttonStyle} className={`avio-native-button avio-native-button--${variant}`}>{label}</span>;
      return <a {...common} style={buttonStyle} className={`avio-native-button avio-native-button--${variant}`} href={href}>{label}</a>;
    }
    case 'Accordion': {
      const items = Array.isArray(node.props.items) ? node.props.items : [];
      const singleOpen = node.props.singleOpen === true;
      return (
        <div {...common} className="avio-native-accordion">
          {items.map((item, index) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
            const title = typeof item.title === 'string' ? item.title : '';
            const body = typeof item.body === 'string' ? item.body : '';
            if (!title.trim()) return null;
            return (
              <details key={node.id + '-' + index} name={singleOpen ? 'avio-accordion-' + node.id : undefined} className="avio-native-accordion__item">
                <summary>{title}</summary>
                <div className="avio-native-accordion__body">{body}</div>
              </details>
            );
          })}
        </div>
      );
    }
    case 'PricingTable': {
      const title = stringProp(node, 'title', 'Starter plan');
      const price = stringProp(node, 'price', 'R 999');
      const billingPeriod = stringProp(node, 'billingPeriod');
      const description = stringProp(node, 'description');
      const features = Array.isArray(node.props.features) ? node.props.features.filter((item): item is string => typeof item === 'string') : [];
      const buttonLabel = stringProp(node, 'buttonLabel', 'Choose plan');
      const buttonUrl = safeUrl(node.props.buttonUrl);
      const featured = node.props.featured === true;
      const badgeText = stringProp(node, 'badgeText', 'Popular');
      return (
        <article {...common} className={`avio-native-pricing-card${featured ? ' avio-native-pricing-card--featured' : ''}`} aria-labelledby={'avio-pricing-' + node.id}>
          {featured && badgeText && <span className="avio-native-pricing-card__badge">{badgeText}</span>}
          <h3 id={'avio-pricing-' + node.id}>{title}</h3>
          <p className="avio-native-pricing-card__price"><strong>{price}</strong>{billingPeriod && <span>{billingPeriod}</span>}</p>
          {description && <p className="avio-native-pricing-card__description">{description}</p>}
          <ul>{features.map((feature, index) => <li key={node.id + '-feature-' + index}>{feature}</li>)}</ul>
          {buttonLabel && buttonUrl && <a className="avio-native-button avio-native-button--primary" href={buttonUrl}>{buttonLabel}</a>}
        </article>
      );
    }
    case 'Gallery': {
      const images = Array.isArray(node.props.images) ? node.props.images : [];
      const columns = [2, 3, 4].includes(Number(node.props.columns)) ? Number(node.props.columns) : 3;
      const gap = Number.isInteger(node.props.gap) && Number(node.props.gap) >= 0 && Number(node.props.gap) <= 48 ? Number(node.props.gap) : 16;
      const aspectRatio = ['auto', '1/1', '4/3', '16/9'].includes(String(node.props.aspectRatio)) ? String(node.props.aspectRatio) : '4/3';
      const renderedImages = images.map((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
        const assetId = typeof item.assetId === 'string' ? item.assetId : '';
        const src = assetId ? resolveAsset?.(assetId) : undefined;
        if (!src) return null;
        const alt = typeof item.alt === 'string' ? item.alt : '';
        const caption = typeof item.caption === 'string' ? item.caption : '';
        return (
          <figure key={assetId + '-' + index} className="avio-native-gallery__item">
            <img src={src} alt={alt} loading="lazy" decoding="async" />
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        );
      }).filter(Boolean);
      return (
        <div {...common} className="avio-native-gallery" style={{
          ...common.style,
          '--avio-gallery-columns': columns,
          '--avio-gallery-gap': gap + 'px',
          '--avio-gallery-aspect-ratio': aspectRatio,
        } as CSSProperties}>
          {renderedImages.length > 0 ? renderedImages : <p className="avio-native-gallery__empty">Add images from this website’s media library.</p>}
        </div>
      );
    }
    case 'CallToAction': {
      const title = stringProp(node, 'title', 'Ready to take the next step?');
      const description = stringProp(node, 'description');
      const buttonLabel = stringProp(node, 'buttonLabel', 'Get started');
      const buttonUrl = safeUrl(node.props.buttonUrl);
      const align = String(baseStyle(node).textAlign ?? stringProp(node, 'align', 'center'));
      const contentAlignment = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
      return (
        <section {...common} className={`avio-native-cta avio-native-cta--${align}`} style={{
          backgroundColor: stringProp(node, 'background', '#f3f6fa'),
          color: stringProp(node, 'textColor', '#172438'),
          ...baseStyle(node),
        }}>
          <div className="avio-native-cta__inner" style={{ alignItems: contentAlignment, textAlign: align as CSSProperties['textAlign'] }}>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
            {buttonLabel && buttonUrl && <a className="avio-native-button avio-native-button--primary" href={buttonUrl}>{buttonLabel}</a>}
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}
          </div>
        </section>
      );
    }
    case 'Testimonial': {
      const quote = stringProp(node, 'quote', 'A clear, useful customer story goes here.');
      const author = stringProp(node, 'author');
      const role = stringProp(node, 'role');
      const company = stringProp(node, 'company');
      return (
        <figure {...common} className="avio-native-testimonial" style={baseStyle(node)}>
          <blockquote>{quote}</blockquote>
          {(author || role || company) && (
            <figcaption>
              {author && <strong>{author}</strong>}
              {(role || company) && <span>{[role, company].filter(Boolean).join(' · ')}</span>}
            </figcaption>
          )}
        </figure>
      );
    }
    case 'ContactForm': {
      const endpoint = safeUrl(node.props.endpoint) || 'https://aviocloud.space/api/website-builder/enquiries';
      const fields = (Array.isArray(node.props.fields) ? node.props.fields : [])
        .filter((field) => Boolean(field) && typeof field === 'object' && !Array.isArray(field)) as unknown as Array<Record<string, unknown>>;
      const title = stringProp(node, 'title', 'Tell us about your project');
      const description = stringProp(node, 'description');
      const submitLabel = stringProp(node, 'submitLabel', 'Send enquiry');
      const serviceLabel = stringProp(node, 'serviceLabel', 'Website enquiry');
      const disableSubmission = interactive || previewMode;
      const renderedFields = fields.map((field, index) => {
        const name = typeof field.name === 'string' ? field.name : 'field' + index;
        const label = typeof field.label === 'string' ? field.label : 'Field';
        const type = typeof field.type === 'string' ? field.type : 'text';
        const required = field.required === true;
        const placeholder = typeof field.placeholder === 'string' ? field.placeholder : '';
        const options = Array.isArray(field.options) ? (field.options as unknown[]).filter((option): option is string => typeof option === 'string') : [];
        return (
          <label key={name} className="avio-native-contact-form__field">
            <span>{label}{required ? ' *' : ''}</span>
            {type === 'textarea' ? (
              <textarea name={name} placeholder={placeholder} required={required} rows={4} maxLength={4000} />
            ) : type === 'select' ? (
              <select name={name} required={required} defaultValue="">
                <option value="" disabled>Select an option</option>
                {options.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : (
              <input name={name} type={['text', 'email', 'tel', 'number'].includes(type) ? type : 'text'} placeholder={placeholder} required={required} maxLength={500} />
            )}
          </label>
        );
      });
      const submitButton = <button type={disableSubmission ? 'button' : 'submit'} className="avio-native-button avio-native-button--primary" disabled={disableSubmission}>{submitLabel}</button>;
      return (
        <section {...common} className="avio-native-contact-form">
          {title && <h2>{title}</h2>}
          {description && <p>{description}</p>}
          {disableSubmission ? (
            <div className="avio-native-contact-form__preview-fields" role="group" aria-label="Contact form preview">
              {renderedFields}
              {submitButton}
              <p className="avio-native-contact-form__preview-note" role="note">{previewMode ? 'Form submissions are disabled in draft preview.' : 'Form submissions are disabled in the editor.'}</p>
            </div>
          ) : (
            <form action={endpoint} method="POST" acceptCharset="UTF-8">
              <input type="hidden" name="requestedService" value={serviceLabel} />
              <input type="hidden" name="sourcePage" value={stringProp(node, "sourcePage")} />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="avio-native-contact-form__honeypot" />
              {renderedFields}
              {submitButton}
            </form>
          )}
        </section>
      );
    }
    case 'Image': {
      const assetId = stringProp(node, 'assetId');
      const resolved = assetId ? resolveAsset?.(assetId) : undefined;
      // A fresh private-bucket URL from the asset library takes precedence
      // over any URL left in an older document. When an asset ID is present
      // and a resolver is supplied, never fall back to an expired signed URL.
      const src = assetId && resolveAsset
        ? safeUrl(resolved)
        : safeUrl(node.props.src) ?? safeUrl(resolved);
      if (!src) return <div {...common} className="avio-native-image-placeholder" role="img" aria-label={stringProp(node, 'alt', 'Image placeholder')}>Choose an image</div>;
      const alt = stringProp(node, 'alt');
      const caption = stringProp(node, 'caption');
      const linkUrl = safeUrl(node.props.linkUrl);
      const image = <img className="avio-native-image" src={src} alt={alt} loading="lazy" style={baseStyle(node)} />;
      const handleImageLinkClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (!interactive) return;
        event.preventDefault();
        event.stopPropagation();
        onSelectNode?.(node.id);
      };
      const linkedImage = linkUrl ? <a href={linkUrl} target={node.props.target === '_blank' ? '_blank' : undefined} rel={node.props.target === '_blank' ? 'noopener noreferrer' : undefined} className="avio-native-image-link" onClick={interactive ? handleImageLinkClick : undefined}>{image}</a> : image;
      if (caption) return <figure {...common} className="avio-native-image-figure">{linkedImage}<figcaption>{caption}</figcaption></figure>;
      return linkUrl ? <a {...common} href={linkUrl} target={node.props.target === '_blank' ? '_blank' : undefined} rel={node.props.target === '_blank' ? 'noopener noreferrer' : undefined} className="avio-native-image-link" onClick={interactive ? handleImageLinkClick : common.onClick}>{image}</a> : <img {...common} className="avio-native-image" src={src} alt={alt} loading="lazy" />;
    }
    case 'Progress': {
      const value = Math.min(100, Math.max(0, numberProp(node, 'value', 0)));
      const height = Math.min(40, Math.max(2, numberProp(node, 'height', 8)));
      const color = stringProp(node, 'color', '#e65a25');
      const label = stringProp(node, 'label', 'Progress');
      return (
        <div {...common} className="avio-native-progress" style={baseStyle(node)}>
          <div className="avio-native-progress__label"><span>{label}</span><span>{value}%</span></div>
          <div className="avio-native-progress__track" style={{ height }} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
            <span className="avio-native-progress__value" style={{ width: value + '%', backgroundColor: color }} />
          </div>
        </div>
      );
    }
    case 'VideoEmbed': {
      const url = safeUrl(node.props.url);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Video source unavailable</div>;
      return (
        <div {...common} className="avio-native-embed avio-native-embed--video avio-native-video">
          <iframe src={url} title={stringProp(node, 'title', 'Video')} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" />
        </div>
      );
    }
    case 'MapEmbed': {
      const url = safeUrl(node.props.embedUrl);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Map source unavailable</div>;
      return (
        <div {...common} className="avio-native-embed avio-native-embed--map avio-native-map" style={baseStyle(node)}>
          <iframe src={url} title={stringProp(node, 'title', 'Map')} loading="lazy" height={numberProp(node, 'height', 360)} referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" />
        </div>
      );
    }
    case 'NavigationLink': {
      if (editing?.nodeId === node.id && editing.property === 'label') return <input {...common} autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} aria-label="Edit navigation link label" />;
      const href = safeUrl(node.props.url);
      const label = stringProp(node, 'label', 'New link');
      if (!href) return <span {...common} className="avio-native-navigation-link" data-avio-inline-prop="label">{label}</span>;
      return <a {...common} className="avio-native-navigation-link" data-avio-inline-prop="label" href={href} target={node.props.target === '_blank' ? '_blank' : undefined} rel={node.props.target === '_blank' ? 'noopener noreferrer' : undefined}>{label}</a>;
    }
    case 'Navigation': {
      const links = linkListProp(node, 'links');
      const brandUrl = safeUrl(node.props.logoUrl) ?? '/';
      const style = { ...baseStyle(node), backgroundColor: stringProp(node, 'background', '#ffffff'), color: stringProp(node, 'textColor', '#172438'), ...(node.props.sticky === true ? { position: 'sticky' as const, top: 0, zIndex: 50 } : {}) };
      const layout = stringProp(node, 'layout', 'split');
      const content = childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget);
      if (content.length > 0 || node.props.builderMode === 'modular' || String(node.meta?.label ?? '').startsWith('Blank ')) return <header {...common} className={`avio-native-navigation avio-native-navigation--${layout} avio-native-navigation--builder`} style={style}><div className="avio-native-global-part-content">{content}</div></header>;
      return (
        <header {...common} className={`avio-native-navigation avio-native-navigation--${layout}`} style={style}>
          <a className="avio-native-navigation__brand" href={brandUrl} data-avio-node-id={node.id} data-avio-inline-prop="brand">{editing?.nodeId === node.id && editing.property === 'brand' ? <input autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} aria-label="Edit brand name" /> : stringProp(node, 'brand', 'Your brand')}</a>
          <nav aria-label="Main navigation">
            {links.map((link, index) => {
              const href = safeUrl(link.url);
              return href ? <a key={index} href={href}>{link.label}</a> : null;
            })}
          </nav>
          {stringProp(node, 'buttonLabel') && safeUrl(node.props.buttonUrl) && (
            <a className="avio-native-button avio-native-button--primary" href={safeUrl(node.props.buttonUrl)}>{stringProp(node, 'buttonLabel')}</a>
          )}
          <div className="avio-native-global-part-content" style={{ width: '100%', flexBasis: '100%' }}>
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}
          </div>
        </header>
      );
    }
    case 'Footer': {
      const links = linkListProp(node, 'links');
      const style = { ...baseStyle(node), backgroundColor: stringProp(node, 'background', '#101827'), color: stringProp(node, 'textColor', '#ffffff') };
      const layout = stringProp(node, 'layout', 'columns');
      const content = childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget);
      if (content.length > 0 || node.props.builderMode === 'modular' || String(node.meta?.label ?? '').startsWith('Blank ')) return <footer {...common} className={`avio-native-footer avio-native-footer--${layout} avio-native-footer--builder`} style={style}><div className="avio-native-global-part-content">{content}</div></footer>;
      return (
        <footer {...common} className={`avio-native-footer avio-native-footer--${layout}`} style={style}>
          <div className="avio-native-footer__brand">
            <strong data-avio-node-id={node.id} data-avio-inline-prop="brand">{editing?.nodeId === node.id && editing.property === 'brand' ? <input autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} aria-label="Edit brand name" /> : stringProp(node, 'brand', 'Your brand')}</strong>
            {stringProp(node, 'description') && <p>{stringProp(node, 'description')}</p>}
          </div>
          <nav aria-label="Footer navigation">
            {links.map((link, index) => {
              const href = safeUrl(link.url);
              return href ? <a key={index} href={href}>{link.label}</a> : null;
            })}
          </nav>
          {stringProp(node, 'copyright') && <small>{stringProp(node, 'copyright')}</small>}
          <div className="avio-native-global-part-content" style={{ width: '100%', flexBasis: '100%' }}>
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onResizeColumn, onResizeGrid, onSpacingChange, protectedNodeIds }, interactive, dropTarget)}
          </div>
        </footer>
      );
    }
    case 'Spacer':
      return <div {...common} aria-hidden="true" style={{ ...baseStyle(node), height: numberProp(node, 'size', 32) }} />;
    case 'Divider':
      return <hr {...common} style={{ ...baseStyle(node), border: 0, borderTop: `${numberProp(node, 'thickness', 1)}px solid ${stringProp(node, 'color', '#e2e8f0')}` }} />;
    default:
      return <div {...common} className="avio-native-unsupported">This element is not yet supported in the native renderer.</div>;
  }
}

export function AvioPageRenderer({
  document,
  interactive = false,
  previewMode = false,
  wireframe = false,
  selectedNodeId = null,
  onSelectNode,
  onDeleteNode,
  onDuplicateNode,
  onMoveNodeBy,
  onSpacingChange,
  onResizeColumn,
  onResizeGrid,
  protectedNodeIds = [],
  resolveAsset,
  onInlineEdit,
  editing,
  onInlineEditChange,
  onInlineEditCommit,
  onInlineEditCancel,
  onMoveNode,
  onRequestAdd,
  onInsertComponent,
  onInsertSectionAt,
  onInsertRowAt,
  externalDragType,
  theme,
  className,
}: AvioPageRendererProps) {
  const validation = React.useMemo(() => validateAvioPageDocument(document), [document]);
  const themeValidation = React.useMemo(() => validateAvioSiteTheme(theme ?? {}), [theme]);
  const themeVariables = React.useMemo(() => {
    const vars = createAvioThemeCssVariables(theme);
    const linkColor = typeof document.settings?.linkColor === 'string' && isSafeAvioCssColor(document.settings.linkColor)
      ? document.settings.linkColor.trim()
      : undefined;
    if (linkColor) vars['--avio-color-link'] = linkColor;
    return vars;
  }, [theme, document.settings?.linkColor]);
  const nodeIndexes = React.useMemo(() => new Map(Object.keys(document.nodes).map((id, index) => [id, index])), [document.nodes]);
  const nodeParents = React.useMemo(() => {
    const parents = new Map<string, { parentId: string; slot: string; index: number }>();
    for (const parent of Object.values(document.nodes)) {
      for (const [slot, childIds] of Object.entries(parent.slots)) {
        childIds.forEach((childId, index) => parents.set(childId, { parentId: parent.id, slot, index }));
      }
    }
    return parents;
  }, [document.nodes]);
  const draggingNodeRef = React.useRef<string | null>(null);
  const pointerNodeDragRef = React.useRef<{ nodeId: string; pointerId: number; startX: number; startY: number; active: boolean } | null>(null);
  const touchNodeDragRef = React.useRef<{ nodeId: string; startX: number; startY: number; active: boolean } | null>(null);
  const touchDropTargetRef = React.useRef<{ nodeId: string; position: 'inside' | 'before' | 'after'; axis?: 'horizontal' | 'vertical' } | null>(null);
  const canvasRef = React.useRef<HTMLDivElement>(null);
  const [dropTarget, setDropTarget] = React.useState<{ nodeId: string; position: 'inside' | 'before' | 'after'; axis?: 'horizontal' | 'vertical' } | null>(null);
  const [pointerDragActive, setPointerDragActive] = React.useState(false);
  const [toolbarTarget, setToolbarTarget] = React.useState<{ nodeId: string; top: number; left: number } | null>(null);

  const getPointerDropTarget = (sourceId: string, clientX: number, clientY: number) => {
    const sourceType = document.nodes[sourceId]?.type;
    let targetElement = window.document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-avio-node-id]') ?? null;
    while (targetElement) {
      const targetId = targetElement.dataset.avioNodeId;
      const targetNode = targetId ? document.nodes[targetId] : undefined;
      if (targetId && targetId !== sourceId && sourceType && targetNode) {
        let ancestorId = nodeParents.get(targetId)?.parentId;
        const visited = new Set<string>();
        while (ancestorId && !visited.has(ancestorId)) {
          if (ancestorId === sourceId) return null;
          visited.add(ancestorId);
          ancestorId = nodeParents.get(ancestorId)?.parentId;
        }
        const targetDefinition = getAvioComponent(targetNode.type);
        const acceptsInside = Boolean(targetDefinition && Object.values(targetDefinition.slots).some((slot) => slot.accepts.includes(sourceType)));
        const parentLocation = nodeParents.get(targetId);
        const parent = parentLocation ? document.nodes[parentLocation.parentId] : undefined;
        const parentDefinition = parent ? getAvioComponent(parent.type) : undefined;
        const acceptsBeside = Boolean(parent && parentLocation && parentDefinition?.slots[parentLocation.slot]?.accepts.includes(sourceType));
        if (acceptsInside || acceptsBeside) {
          const parentElement = targetElement.parentElement?.closest<HTMLElement>('[data-avio-node-id]');
          const parentDisplay = parentElement ? window.getComputedStyle(parentElement) : undefined;
          const axis: 'horizontal' | 'vertical' = parentDisplay?.display === 'grid'
            || parentDisplay?.display === 'flex' && parentDisplay.flexDirection.startsWith('row')
            ? 'horizontal'
            : 'vertical';
          const rect = targetElement.getBoundingClientRect();
          const ratio = axis === 'horizontal'
            ? (rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5)
            : (rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5);
          const position: 'inside' | 'before' | 'after' = acceptsInside && ratio > 0.2 && ratio < 0.8
            ? 'inside'
            : ratio < 0.5 ? 'before' : 'after';
          if (position === 'inside' && acceptsInside && !targetNode.meta?.locked) return { nodeId: targetId, position, axis };
          if (position !== 'inside' && acceptsBeside) return { nodeId: targetId, position, axis };
          return null;
        }
      }
      targetElement = targetElement.parentElement?.closest<HTMLElement>('[data-avio-node-id]') ?? null;
    }
    return null;
  };

  const handleNodePointerDown = (event: React.PointerEvent<HTMLButtonElement>, nodeId: string, locked: boolean) => {
    if (event.pointerType !== 'pen' || locked || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    pointerNodeDragRef.current = { nodeId, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, active: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleNodePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = pointerNodeDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.active && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
    drag.active = true;
    setPointerDragActive(true);
    setDropTarget(getPointerDropTarget(drag.nodeId, event.clientX, event.clientY));
  };

  const finishNodePointerDrag = (event: React.PointerEvent<HTMLButtonElement>, commitMove: boolean) => {
    const drag = pointerNodeDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (commitMove && drag.active) {
      const target = getPointerDropTarget(drag.nodeId, event.clientX, event.clientY);
      if (target) onMoveNode?.(drag.nodeId, target.nodeId, target.position);
    }
    pointerNodeDragRef.current = null;
    setPointerDragActive(false);
    setDropTarget(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
  };

  const handleNodeTouchStart = (event: React.TouchEvent<HTMLButtonElement>, nodeId: string, locked: boolean) => {
    if (locked || event.changedTouches.length === 0) return;
    const touch = event.changedTouches[0];
    event.preventDefault();
    event.stopPropagation();
    touchNodeDragRef.current = { nodeId, startX: touch.clientX, startY: touch.clientY, active: false };
    touchDropTargetRef.current = null;
    setDropTarget(null);
  };

  const handleNodeTouchMove = (event: React.TouchEvent<HTMLButtonElement>) => {
    const drag = touchNodeDragRef.current;
    const touch = event.touches[0] ?? event.changedTouches[0];
    if (!drag || !touch) return;
    if (!drag.active && Math.hypot(touch.clientX - drag.startX, touch.clientY - drag.startY) < 6) return;
    drag.active = true;
    event.preventDefault();
    event.stopPropagation();
    setPointerDragActive(true);
    const target = getPointerDropTarget(drag.nodeId, touch.clientX, touch.clientY);
    touchDropTargetRef.current = target;
    setDropTarget(target);
  };

  const finishNodeTouchDrag = (event: React.TouchEvent<HTMLButtonElement>, commitMove: boolean) => {
    const drag = touchNodeDragRef.current;
    if (!drag) return;
    const touch = event.changedTouches[0] ?? event.touches[0];
    if (commitMove && drag.active) {
      const target = touch
        ? getPointerDropTarget(drag.nodeId, touch.clientX, touch.clientY) ?? touchDropTargetRef.current
        : touchDropTargetRef.current;
      if (target) onMoveNode?.(drag.nodeId, target.nodeId, target.position);
    }
    touchNodeDragRef.current = null;
    touchDropTargetRef.current = null;
    setPointerDragActive(false);
    setDropTarget(null);
    event.preventDefault();
    event.stopPropagation();
  };
  const positionToolbarForNode = React.useCallback((nodeId: string) => {
    const canvas = canvasRef.current;
    const node = document.nodes[nodeId];
    const element = canvas?.querySelector<HTMLElement>(`[data-avio-node-id="${CSS.escape(nodeId)}"]`);
    if (!canvas || !element || !node || nodeId === document.rootNodeId || node.meta?.hidden) {
      setToolbarTarget(null);
      return;
    }
    const elementStyle = window.getComputedStyle(element);
    const nodeRect = element.getBoundingClientRect();
    if (elementStyle.display === 'none' || elementStyle.visibility === 'hidden' || nodeRect.width <= 0 || nodeRect.height <= 0) {
      setToolbarTarget(null);
      return;
    }
    const canvasRect = canvas.getBoundingClientRect();
    const scaleX = canvas.offsetWidth > 0 ? canvasRect.width / canvas.offsetWidth : 1;
    const scaleY = canvas.offsetHeight > 0 ? canvasRect.height / canvas.offsetHeight : 1;
    const left = Math.min(Math.max(4, (nodeRect.left - canvasRect.left) / (scaleX || 1)), Math.max(4, canvas.offsetWidth - 300));
    const preferredTop = (nodeRect.top - canvasRect.top) / (scaleY || 1) - 38;
    const belowTop = (nodeRect.bottom - canvasRect.top) / (scaleY || 1) + 8;
    const top = preferredTop >= 4 ? preferredTop : Math.min(Math.max(4, canvas.offsetHeight - 38), belowTop);
    setToolbarTarget((current) => current?.nodeId === nodeId
      && Math.abs(current.left - left) < 2 && Math.abs(current.top - top) < 2
      ? current
      : { nodeId, top, left });
  }, [document.nodes, document.rootNodeId]);
  React.useEffect(() => {
    if (!interactive || !selectedNodeId || selectedNodeId === document.rootNodeId) return;
    const frame = window.requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const selectedElement = canvas?.querySelector<HTMLElement>(`[data-avio-node-id="${CSS.escape(selectedNodeId)}"]`);
      if (!selectedElement) return;
      const selectedStyle = window.getComputedStyle(selectedElement);
      if (selectedStyle.display !== 'none' && selectedStyle.visibility !== 'hidden') {
        // Only selection changes trigger auto-scroll; inspector edits must not pull the canvas away from the user.
        selectedElement.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [interactive, selectedNodeId, document.rootNodeId]);
  React.useEffect(() => {
    if (!interactive || !selectedNodeId) {
      setToolbarTarget(null);
      return;
    }
    const updatePosition = () => positionToolbarForNode(selectedNodeId);
    const canvas = canvasRef.current;
    const selectedElement = canvas?.querySelector<HTMLElement>(`[data-avio-node-id="${CSS.escape(selectedNodeId)}"]`);
    const frame = window.requestAnimationFrame(updatePosition);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePosition) : null;
    if (canvas) observer?.observe(canvas);
    if (selectedElement) observer?.observe(selectedElement);
    let scrollFrame: number | null = null;
    const handleScroll = () => {
      if (scrollFrame !== null) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = null;
        updatePosition();
      });
    };
    window.addEventListener('resize', updatePosition);
    // Capture scroll events from nested editor viewports, but update at most once per frame.
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.cancelAnimationFrame(frame);
      if (scrollFrame !== null) window.cancelAnimationFrame(scrollFrame);
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [interactive, selectedNodeId, positionToolbarForNode]);
  const handleCanvasMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.avio-native-node-toolbar')) return;
    const element = target?.closest<HTMLElement>('[data-avio-node-id]');
    const nodeId = element?.dataset.avioNodeId;
    const node = nodeId ? document.nodes[nodeId] : undefined;
    if (!nodeId || !element || !node || nodeId === document.rootNodeId || node.meta?.hidden) {
      if (selectedNodeId) positionToolbarForNode(selectedNodeId);
      else setToolbarTarget(null);
      return;
    }
    positionToolbarForNode(nodeId);
  };
  const responsiveStyles = React.useMemo(() => responsiveCss(document, nodeIndexes, interactive), [document, nodeIndexes, interactive]);
  const responsiveLayoutCss = React.useMemo(() => {
    const mediaFallback = interactive ? '' : `@media(max-width:767px){.avio-native-grid:not([data-avio-mobile-grid="true"]),.avio-native-grid-layout:not([data-avio-mobile-grid="true"]){grid-template-columns:minmax(0,1fr)!important;}}
@media(max-width:767px){.avio-native-row:not([data-avio-mobile-direction="custom"]){flex-direction:column!important;}.avio-native-row:not([data-avio-mobile-direction="custom"])>.avio-native-column:not([data-avio-mobile-width="custom"]){flex:1 1 auto!important;width:100%!important;max-width:100%!important;}.avio-native-row:not([data-avio-mobile-direction="custom"])>.avio-native-column[data-avio-mobile-width="custom"]{flex-basis:auto!important;}.avio-native-row[data-avio-mobile-direction="custom"]>.avio-native-column[data-avio-mobile-width="custom"]{flex-basis:auto!important;}}`;
    return `${mediaFallback}
@container avio-page (max-width:767px){.avio-native-grid:not([data-avio-mobile-grid="true"]),.avio-native-grid-layout:not([data-avio-mobile-grid="true"]){grid-template-columns:minmax(0,1fr)!important;}.avio-native-row:not([data-avio-mobile-direction="custom"]){flex-direction:column!important;}.avio-native-row:not([data-avio-mobile-direction="custom"])>.avio-native-column:not([data-avio-mobile-width="custom"]){flex:1 1 auto!important;width:100%!important;max-width:100%!important;}.avio-native-row:not([data-avio-mobile-direction="custom"])>.avio-native-column[data-avio-mobile-width="custom"]{flex-basis:auto!important;}.avio-native-row[data-avio-mobile-direction="custom"]>.avio-native-column[data-avio-mobile-width="custom"]{flex-basis:auto!important;}}`;
  }, [interactive]);
  const root = document.nodes[document.rootNodeId];

  const resolveCanvasDropIntent = (event: React.DragEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    const element = target?.closest<HTMLElement>('[data-avio-node-id]');
    const targetId = element?.dataset.avioNodeId;
    const sourceId = draggingNodeRef.current || event.dataTransfer.getData('application/x-avio-node');
    const componentType = externalDragType || event.dataTransfer.getData('application/x-avio-component');
    const sourceNode = sourceId ? document.nodes[sourceId] : undefined;
    const sourceType = sourceNode?.type ?? (componentType?.startsWith('template:') ? 'Section' : componentType);
    const targetNode = targetId ? document.nodes[targetId] : undefined;
    if (!targetId || !element || !targetNode || !sourceType || (!sourceId && !componentType) || sourceId === targetId) return null;
    const hasLockedAncestor = (nodeId: string) => {
      let currentId = nodeId;
      const visited = new Set<string>();
      while (currentId !== document.rootNodeId && !visited.has(currentId)) {
        visited.add(currentId);
        const parentId = nodeParents.get(currentId)?.parentId;
        const parent = parentId ? document.nodes[parentId] : undefined;
        if (!parent) return false;
        if (parent.meta?.locked) return true;
        currentId = parent.id;
      }
      return false;
    };
    if (hasLockedAncestor(targetId)) return null;
    if (sourceId && (!sourceNode || sourceId === document.rootNodeId || sourceNode.meta?.locked || hasLockedAncestor(sourceId) || protectedNodeIds?.includes(sourceId))) return null;

    // A node cannot be moved into or beside one of its own descendants.
    if (sourceId) {
      const pending = [...Object.values(sourceNode?.slots ?? {}).flat()];
      const visited = new Set<string>();
      while (pending.length) {
        const childId = pending.pop()!;
        if (childId === targetId) return null;
        if (visited.has(childId)) continue;
        visited.add(childId);
        const child = document.nodes[childId];
        if (child) pending.push(...Object.values(child.slots).flat());
      }
    }

    const targetDefinition = getAvioComponent(targetNode.type);
    const acceptsInside = Boolean(targetDefinition && Object.values(targetDefinition.slots).some((slot) => slot.accepts.includes(sourceType)));
    const targetParent = nodeParents.get(targetId);
    const parent = targetParent ? document.nodes[targetParent.parentId] : undefined;
    const targetSlot = targetParent?.slot;
    const parentDefinition = parent ? getAvioComponent(parent.type) : undefined;
    const acceptsBeside = Boolean(parent && targetSlot && !parent.meta?.locked && parentDefinition?.slots[targetSlot]?.accepts.includes(sourceType));
    if (!acceptsInside && !acceptsBeside) return null;

    const forcedInside = targetId === document.rootNodeId || Boolean(protectedNodeIds?.includes(targetId));
    const parentElement = element.parentElement?.closest<HTMLElement>('[data-avio-node-id]');
    const parentDisplay = parentElement ? window.getComputedStyle(parentElement) : undefined;
    const axis: 'horizontal' | 'vertical' = parentDisplay?.display === 'grid'
      || parentDisplay?.display === 'flex' && parentDisplay.flexDirection.startsWith('row')
      ? 'horizontal'
      : 'vertical';
    const rect = element.getBoundingClientRect();
    const ratio = axis === 'horizontal'
      ? (rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0.5)
      : (rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5);
    const position: 'inside' | 'before' | 'after' = forcedInside || (acceptsInside && ratio > 0.2 && ratio < 0.8)
      ? 'inside'
      : ratio < 0.5 ? 'before' : 'after';
    if (position === 'inside' && !acceptsInside) return null;
    if (position !== 'inside' && !acceptsBeside) return null;
    if (position === 'inside' && targetNode.meta?.locked) return null;
    return { targetId, sourceId, componentType, position, axis };
  };

  const renderTree = (node: AvioNode): ReactNode => {
    const rendered = <AvioNodeView key={node.id} node={node} document={document} nodeIndexes={nodeIndexes} selectedNodeId={selectedNodeId} resolveAsset={resolveAsset} editing={editing} previewMode={previewMode} onInlineEditChange={onInlineEditChange} onInlineEditCommit={onInlineEditCommit} onInlineEditCancel={onInlineEditCancel} interactive={interactive} dropTarget={dropTarget} onInsertSectionAt={onInsertSectionAt} onInsertRowAt={onInsertRowAt} onResizeColumn={onResizeColumn} onResizeGrid={onResizeGrid} onSpacingChange={onSpacingChange} protectedNodeIds={protectedNodeIds} />;
    return rendered;
  };

  if (!validation.valid || !root) return <div className="avio-native-render-error" role="alert">This page cannot be rendered because its document structure is invalid.</div>;
  if (!themeValidation.valid) return <div className="avio-native-render-error" role="alert">This site theme contains invalid design tokens.</div>;

  return (
    <div className={['avio-native-renderer', wireframe ? 'avio-native-renderer--wireframe' : '', className].filter(Boolean).join(' ')} data-avio-renderer data-avio-wireframe={wireframe ? 'true' : undefined} style={{ ...themeVariables, containerType: 'inline-size', containerName: 'avio-page' } as React.CSSProperties}>
      <style>{`.avio-native-canvas--interactive [data-avio-node-id]{cursor:default;transition:outline-color 120ms ease;}.avio-native-canvas--interactive [data-avio-node-id]:hover:not(:has([data-avio-node-id]:hover)){outline:1px dashed rgba(34,119,255,.65);outline-offset:2px;}.avio-native-canvas--interactive [data-avio-inline-prop]{cursor:text;user-select:text;}avio-native-canvas--interactive [data-avio-drop-position=\"before\"]{box-shadow:inset 0 3px #2878ff;}.avio-native-canvas--interactive [data-avio-drop-position=\"after\"]{box-shadow:inset 0 -3px #2878ff;}.avio-native-canvas--interactive [data-avio-drop-position=\"inside\"]{outline:2px solid #2878ff!important;outline-offset:-2px;}.avio-native-canvas--interactive [data-avio-selected=\"true\"]{outline:2px solid #2878ff;outline-offset:2px;}.avio-native-inline-editor{box-sizing:border-box;width:100%;max-width:100%;min-height:2.5em;border:1px solid #2878ff!important;border-radius:4px;background:#fff;color:#172438;padding:8px;font:inherit;resize:vertical;outline:none;}.avio-native-page-root a:not(.avio-native-button){color:var(--avio-color-link,inherit);}.avio-native-page-root .avio-native-navigation a,.avio-native-page-root .avio-native-footer a{color:inherit;text-decoration:none;}${responsiveLayoutCss}\\n${responsiveStyles}`}</style>
      <div
        ref={canvasRef}
        className={['avio-native-canvas', interactive ? 'avio-native-canvas--interactive' : '', pointerDragActive ? 'is-pointer-dragging' : ''].filter(Boolean).join(' ')}
        onMouseMove={interactive ? handleCanvasMouseMove : undefined}
        onMouseLeave={interactive ? () => { if (selectedNodeId) positionToolbarForNode(selectedNodeId); else setToolbarTarget(null); } : undefined}
        onClick={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id]');
          const nodeId = element?.dataset.avioNodeId;
          if (target?.closest('input, textarea, .avio-native-section-insert, .avio-native-layout-insert') || target?.closest('[contenteditable="true"]')) return;
          if (nodeId) {
            event.preventDefault();
            event.stopPropagation();
            onSelectNode?.(nodeId);
            handleCanvasMouseMove(event);
          }
        } : undefined}
        onDragStart={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          if (target?.closest('input, textarea, [contenteditable="true"]')) { event.preventDefault(); return; }
          const dragHandle = target?.closest<HTMLElement>('[data-avio-drag-node-id]');
          const nodeId = dragHandle?.dataset.avioDragNodeId;
          if (!dragHandle || !nodeId || nodeId === document.rootNodeId) { event.preventDefault(); return; }
          draggingNodeRef.current = nodeId;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('application/x-avio-node', nodeId);
          event.dataTransfer.setData('text/plain', nodeId);
        } : undefined}
        onDragOver={interactive ? (event) => {
          const intent = resolveCanvasDropIntent(event);
          if (!intent) {
            setDropTarget(null);
            event.dataTransfer.dropEffect = 'none';
            return;
          }
          event.preventDefault();
          event.dataTransfer.dropEffect = intent.componentType ? 'copy' : 'move';
          setDropTarget((current) => current?.nodeId === intent.targetId && current.position === intent.position && current.axis === intent.axis
            ? current
            : { nodeId: intent.targetId, position: intent.position, axis: intent.axis });
        } : undefined}
        onDrop={interactive ? (event) => {
          const intent = resolveCanvasDropIntent(event);
          if (intent) {
            event.preventDefault();
            if (intent.sourceId) onMoveNode?.(intent.sourceId, intent.targetId, intent.position);
            else if (intent.componentType) onInsertComponent?.(intent.componentType, intent.targetId, intent.position);
          }
          draggingNodeRef.current = null;
          setDropTarget(null);
        } : undefined}
        onDragEnd={interactive ? () => { draggingNodeRef.current = null; setDropTarget(null); } : undefined}
        onDoubleClick={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id][data-avio-inline-prop]');
          const nodeId = element?.dataset.avioNodeId;
          const property = element?.dataset.avioInlineProp;
          const node = nodeId ? document.nodes[nodeId] : undefined;
          const value = node && property ? node.props[property] : undefined;
          if (nodeId && property && typeof value === 'string') {
            event.preventDefault();
            event.stopPropagation();
            onSelectNode?.(nodeId);
            onInlineEdit?.(nodeId, property, value);
          }
        } : undefined}
      >
        {renderTree(root)}
        {interactive && !editing && toolbarTarget && document.nodes[toolbarTarget.nodeId] && (() => {
          const targetNode = document.nodes[toolbarTarget.nodeId];
          const protectedNode = protectedNodeIds.includes(targetNode.id) || targetNode.type === 'PageRoot';
          const locked = Boolean(targetNode.meta?.locked);
          const inlineProperty = inlineEditProperty(targetNode);
          const inlineValue = inlineProperty ? targetNode.props[inlineProperty] : undefined;
          return (
            <div
              className="avio-native-node-toolbar"
              style={{ top: toolbarTarget.top, left: toolbarTarget.left }}
              role="toolbar"
              aria-label={(targetNode.meta?.label || getAvioComponent(targetNode.type)?.label || targetNode.type) + ' controls'}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              {!protectedNode && !locked && onRequestAdd && <button
                type="button"
                aria-label="Add element"
                title="Add an element near this one"
                onClick={() => onRequestAdd(targetNode.id)}
              ><Plus size={14} /></button>}
              {!protectedNode && onMoveNode && <button
                type="button"
                className="avio-native-node-drag-handle"
                aria-label="Drag element"
                title="Drag to move this element"
                draggable={!locked}
                data-avio-drag-node-id={targetNode.id}
                disabled={locked}
                onPointerDown={(event) => handleNodePointerDown(event, targetNode.id, locked)}
                onPointerMove={handleNodePointerMove}
                onPointerUp={(event) => finishNodePointerDrag(event, true)}
                onPointerCancel={(event) => finishNodePointerDrag(event, false)}
                onTouchStart={(event) => handleNodeTouchStart(event, targetNode.id, locked)}
                onTouchMove={handleNodeTouchMove}
                onTouchEnd={(event) => finishNodeTouchDrag(event, true)}
                onTouchCancel={(event) => finishNodeTouchDrag(event, false)}
              ><GripVertical size={14} /></button>}
              {inlineProperty && typeof inlineValue === 'string' && <button
                type="button"
                aria-label="Edit text"
                title="Edit text on canvas"
                disabled={locked}
                onClick={() => {
                  onSelectNode?.(targetNode.id);
                  onInlineEdit?.(targetNode.id, inlineProperty, inlineValue);
                }}
              ><Pencil size={14} /></button>}
              <button type="button" aria-label="Edit element" title="Edit settings" onClick={() => onSelectNode?.(targetNode.id)}><Settings2 size={14} /></button>
              {!protectedNode && <>
                <button type="button" aria-label="Duplicate element" title="Duplicate" disabled={locked || !onDuplicateNode} onClick={() => onDuplicateNode?.(targetNode.id)}><Copy size={14} /></button>
                <button type="button" aria-label="Move element up" title="Move up" disabled={locked || !onMoveNodeBy} onClick={() => onMoveNodeBy?.(targetNode.id, -1)}><MoveUp size={14} /></button>
                <button type="button" aria-label="Move element down" title="Move down" disabled={locked || !onMoveNodeBy} onClick={() => onMoveNodeBy?.(targetNode.id, 1)}><MoveDown size={14} /></button>
                <button type="button" className="is-danger" aria-label="Delete element" title="Delete" disabled={locked || !onDeleteNode} onClick={() => onDeleteNode?.(targetNode.id)}><Trash2 size={14} /></button>
              </>}
            </div>
          );
        })()}
      </div>
      {interactive && selectedNodeId && <span className="sr-only" aria-live="polite">Selected element {selectedNodeId}</span>}
    </div>
  );
}
