"use client";

import React from 'react';

export type InspectorChoice = {
  value: string;
  label: string;
  shortLabel?: string;
};

export function InspectorChoiceGroup({
  label,
  value,
  options,
  onChange,
  columns,
}: {
  label: string;
  value: string;
  options: readonly InspectorChoice[];
  onChange: (value: string) => void;
  columns?: number;
}) {
  return (
    <div className="avio-native-choice-control">
      <span className="avio-native-choice-label">{label}</span>
      <div
        className="avio-native-choice-group"
        role="group"
        aria-label={label}
        style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={value === option.value ? 'is-selected' : ''}
            aria-pressed={value === option.value}
            aria-label={option.label}
            title={option.label}
            onClick={() => onChange(option.value)}
          >
            <span>{option.shortLabel ?? option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export type SpacingEdges = {
  top: string;
  right: string;
  bottom: string;
  left: string;
};

const EMPTY_EDGES: SpacingEdges = { top: '', right: '', bottom: '', left: '' };

export function SpacingBoxControl({
  label,
  values,
  onChange,
  tokens,
  variablePrefix,
}: {
  label: string;
  values: SpacingEdges;
  onChange: (values: SpacingEdges) => void;
  tokens?: Record<string, string | number>;
  variablePrefix?: string;
}) {
  const [linked, setLinked] = React.useState(false);
  const safeValues = { ...EMPTY_EDGES, ...values };
  const update = (edge: keyof SpacingEdges, value: string) => {
    if (linked) {
      onChange({ top: value, right: value, bottom: value, left: value });
      return;
    }
    onChange({ ...safeValues, [edge]: value });
  };

  return (
    <fieldset className="avio-native-spacing-box" aria-label={label}>
      <div className="avio-native-spacing-heading">
        <span className="avio-native-spacing-title">{label}</span>
        <button
          type="button"
          className={linked ? 'is-linked' : ''}
          aria-pressed={linked}
          aria-label={linked ? 'Unlink spacing values' : 'Link spacing values'}
          title={linked ? 'Unlink values' : 'Link values'}
          onClick={() => setLinked((current) => !current)}
        >
          {linked ? '↔ Linked' : '◇ Link'}
        </button>
      </div>
      <div className="avio-native-spacing-grid">
        {(['top', 'right', 'bottom', 'left'] as const).map((edge) => (
          <label key={edge}>
            <span>{edge[0].toUpperCase() + edge.slice(1)}</span>
            <input
              type="text"
              inputMode="text"
              value={safeValues[edge]}
              aria-label={label + ' ' + edge}
              placeholder="0"
              onChange={(event) => update(edge, event.target.value)}
            />
            {tokens && variablePrefix && (
              <select
                aria-label={label + ' ' + edge + ' site spacing token'}
                value={Object.keys(tokens).find((key) => safeValues[edge] === 'var(' + variablePrefix + '-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()) + ')') ?? ''}
                onChange={(event) => {
                  const key = event.target.value;
                  update(edge, key ? 'var(' + variablePrefix + '-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()) + ')' : '');
                }}
              >
                <option value="">Custom value</option>
                {Object.entries(tokens).map(([key, token]) => (
                  <option key={key} value={key}>{key.replace(/([A-Z])/g, ' $1')} · {String(token)}</option>
                ))}
              </select>
            )}
          </label>
        ))}
      </div>
      <small className="avio-native-field-help">Use px, rem, em or % values. Leave a side empty to inherit its normal value.</small>
    </fieldset>
  );
}


export function ThemeTokenControl({
  label,
  value,
  tokens,
  variablePrefix,
  onChange,
}: {
  label: string;
  value: string;
  tokens: Record<string, string | number>;
  variablePrefix: string;
  onChange: (value: string) => void;
}) {
  const variableName = (key: string) => variablePrefix + '-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
  const tokenValue = (key: string) => 'var(' + variableName(key) + ')';
  const selected = Object.keys(tokens).find((key) => value === tokenValue(key)) ?? '';

  return (
    <label className="avio-native-field avio-native-theme-token-control">
      <span>{label}</span>
      <select value={selected} onChange={(event) => onChange(event.target.value ? tokenValue(event.target.value) : '')}>
        <option value="">Custom value / inherit</option>
        {Object.entries(tokens).map(([key, token]) => (
          <option key={key} value={key}>
            {key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())} · {String(token)}
          </option>
        ))}
      </select>
    </label>
  );
}
