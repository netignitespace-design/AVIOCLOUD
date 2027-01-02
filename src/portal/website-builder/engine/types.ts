/**
 * AVIO's editor-neutral website document contracts.
 *
 * This module intentionally has no React, Puck, DOM, Supabase or browser imports.
 */

export const AVIO_DOCUMENT_SCHEMA_VERSION = 1 as const;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export type AvioBreakpoint = 'base' | 'tablet' | 'mobile';

export type AvioStyleProperty =
  | 'display'
  | 'position'
  | 'width'
  | 'minWidth'
  | 'maxWidth'
  | 'height'
  | 'minHeight'
  | 'maxHeight'
  | 'margin'
  | 'marginBlock'
  | 'marginInline'
  | 'marginTop'
  | 'marginRight'
  | 'marginBottom'
  | 'marginLeft'
  | 'padding'
  | 'paddingBlock'
  | 'paddingInline'
  | 'paddingTop'
  | 'paddingRight'
  | 'paddingBottom'
  | 'paddingLeft'
  | 'gap'
  | 'rowGap'
  | 'columnGap'
  | 'gridTemplateColumns'
  | 'flexDirection'
  | 'flexWrap'
  | 'flexGrow'
  | 'flexShrink'
  | 'flexBasis'
  | 'order'
  | 'alignSelf'
  | 'justifySelf'
  | 'alignItems'
  | 'justifyContent'
  | 'background'
  | 'backgroundColor'
  | 'color'
  | 'fontFamily'
  | 'fontSize'
  | 'fontWeight'
  | 'lineHeight'
  | 'letterSpacing'
  | 'fontStyle'
  | 'textTransform'
  | 'textDecoration'
  | 'textAlign'
  | 'opacity'
  | 'border'
  | 'borderColor'
  | 'borderWidth'
  | 'borderStyle'
  | 'borderTop'
  | 'borderBottom'
  | 'borderLeft'
  | 'borderRight'
  | 'borderRadius'
  | 'boxShadow'
  | 'backdropFilter'
  | 'overflow'
  | 'aspectRatio'
  | 'objectFit'
  | 'objectPosition'
  | 'visibility';

export type AvioStyleValue = string | number;
export type AvioStyleProperties = Partial<Record<AvioStyleProperty, AvioStyleValue>>;

export type AvioResponsiveStyles = Partial<Record<AvioBreakpoint, AvioStyleProperties>>;

export type AvioNodeMotionPreset = 'none' | 'fade-in' | 'fade-up' | 'slide-up' | 'scale-in';
export type AvioNodeHoverPreset = 'none' | 'lift' | 'glow' | 'scale';

export type AvioNodeMeta = {
  label?: string;
  locked?: boolean;
  hidden?: boolean;
  motion?: AvioNodeMotionPreset;
  hover?: AvioNodeHoverPreset;
};

export type AvioNode = {
  id: string;
  type: string;
  componentVersion: number;
  props: JsonObject;
  styles: AvioResponsiveStyles;
  slots: Record<string, string[]>;
  meta?: AvioNodeMeta;
};

export type AvioPageDocument = {
  schemaVersion: typeof AVIO_DOCUMENT_SCHEMA_VERSION;
  pageId: string;
  rootNodeId: string;
  nodes: Record<string, AvioNode>;
  settings?: JsonObject;
};

export type AvioSiteTheme = {
  colors: Record<string, string>;
  typography: Record<string, string>;
  spacing: Record<string, string | number>;
  radii?: Record<string, string | number>;
  shadows?: Record<string, string>;
  backgrounds?: Record<string, string>;
  effects?: Record<string, string>;
  contentWidths?: Record<string, string | number>;
};

export type AvioSlotDefinition = {
  label: string;
  accepts: readonly string[];
  minChildren?: number;
  maxChildren?: number;
};

export type AvioComponentDefinition = {
  type: string;
  version: number;
  label: string;
  category: 'structure' | 'content' | 'sections' | 'site';
  description: string;
  defaultProps: JsonObject;
  slots: Readonly<Record<string, AvioSlotDefinition>>;
  inlineEditableProps?: readonly string[];
  validateProps: (props: JsonObject) => string[];
};

export type AvioComponentRegistry = Readonly<Record<string, AvioComponentDefinition>>;

export type AvioDocumentIssue = {
  code: string;
  path: string;
  message: string;
};

export type AvioDocumentValidation = {
  valid: boolean;
  issues: AvioDocumentIssue[];
};


export type AvioGlobalPartKind = 'header' | 'footer';

export type AvioGlobalPart = {
  id: string;
  kind: AvioGlobalPartKind;
  name: string;
  rootId: string;
  nodes: Record<string, AvioNode>;
  enabled: boolean;
};

export type AvioSiteManifest = {
  schemaVersion: 1;
  siteId: string;
  pageOrder: string[];
  theme: AvioSiteTheme;
  globalParts: Partial<Record<AvioGlobalPartKind, AvioGlobalPart>>;
  settings: JsonObject;
};


export type AvioAsset = {
  id: string;
  siteId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  url: string;
  altText: string;
  width?: number;
  height?: number;
  createdAt?: string;
};
