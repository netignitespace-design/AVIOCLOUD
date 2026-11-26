import { applyAvioCommand, AvioCommandError, type AvioCommand } from './commands';
import type { AvioPageDocument } from './types';
import { validateAvioPageDocument } from './document';

export type AvioEditorSnapshot = {
  document: AvioPageDocument;
  canUndo: boolean;
  canRedo: boolean;
  revision: number;
  dirty: boolean;
  lastError: string | null;
};

export type AvioEditorStoreOptions = {
  maxHistory?: number;
  now?: () => number;
};

type HistoryEntry = {
  command: AvioCommand;
  label: string;
  timestamp: number;
};

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function freezeDeep<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) freezeDeep(child);
  }
  return value;
}

function immutableDocument(document: AvioPageDocument) {
  return freezeDeep(clone(document));
}

export class AvioEditorStore {
  private document: AvioPageDocument;
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  private listeners = new Set<() => void>();
  private revision = 0;
  private savedFingerprint: string;
  private lastError: string | null = null;
  private readonly maxHistory: number;
  private readonly now: () => number;
  private snapshot: AvioEditorSnapshot;

  constructor(initialDocument: AvioPageDocument, options: AvioEditorStoreOptions = {}) {
    const validation = validateAvioPageDocument(initialDocument);
    if (!validation.valid) {
      throw new Error('Cannot initialise editor with invalid document: ' + validation.issues.map((issue) => issue.message).join(' '));
    }
    this.document = immutableDocument(initialDocument);
    this.savedFingerprint = JSON.stringify(this.document);
    this.maxHistory = Math.max(2, Math.min(500, Math.trunc(options.maxHistory ?? 100)));
    this.now = options.now ?? Date.now;
    this.snapshot = this.createSnapshot();
  }

  private createSnapshot(): AvioEditorSnapshot {
    return {
      document: this.document,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      revision: this.revision,
      dirty: JSON.stringify(this.document) !== this.savedFingerprint,
      lastError: this.lastError,
    };
  }

  private publish() {
    this.snapshot = this.createSnapshot();
    for (const listener of this.listeners) listener();
  }

  private remember(stack: HistoryEntry[], entry: HistoryEntry) {
    stack.push(entry);
    if (stack.length > this.maxHistory) stack.shift();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getSnapshot = () => this.snapshot;

  dispatch(command: AvioCommand, label = command.type) {
    return this.transact([command], label);
  }

  transact(commands: readonly AvioCommand[], label = 'Edit page') {
    if (commands.length === 0) {
      const error = 'A transaction must contain at least one command.';
      this.lastError = error;
      this.publish();
      return { ok: false as const, error, code: 'empty_batch' };
    }

    try {
      const command: AvioCommand = commands.length === 1
        ? commands[0]
        : { type: 'batch', commands: [...commands] };
      const result = applyAvioCommand(this.document, command);
      this.document = immutableDocument(result.document);
      this.remember(this.past, { command: result.inverse, label, timestamp: this.now() });
      this.future = [];
      this.revision += 1;
      this.lastError = null;
      this.publish();
      return { ok: true as const, document: this.document, normalized: result.normalized };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The edit could not be applied.';
      const code = error instanceof AvioCommandError ? error.code : 'command_failed';
      this.lastError = message;
      this.publish();
      return { ok: false as const, error: message, code };
    }
  }

  undo() {
    const entry = this.past[this.past.length - 1];
    if (!entry) return false;
    try {
      const result = applyAvioCommand(this.document, entry.command);
      this.past.pop();
      this.remember(this.future, { command: result.inverse, label: entry.label, timestamp: this.now() });
      this.document = immutableDocument(result.document);
      this.revision += 1;
      this.lastError = null;
      this.publish();
      return true;
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : 'Undo failed.';
      this.publish();
      return false;
    }
  }

  redo() {
    const entry = this.future[this.future.length - 1];
    if (!entry) return false;
    try {
      const result = applyAvioCommand(this.document, entry.command);
      this.future.pop();
      this.remember(this.past, { command: result.inverse, label: entry.label, timestamp: this.now() });
      this.document = immutableDocument(result.document);
      this.revision += 1;
      this.lastError = null;
      this.publish();
      return true;
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : 'Redo failed.';
      this.publish();
      return false;
    }
  }

  markSaved(savedDocument?: AvioPageDocument) {
    if (savedDocument && JSON.stringify(savedDocument) !== JSON.stringify(this.document)) return false;
    this.savedFingerprint = JSON.stringify(this.document);
    this.lastError = null;
    this.publish();
    return true;
  }

  replaceDocument(document: AvioPageDocument, markClean = true) {
    const validation = validateAvioPageDocument(document);
    if (!validation.valid) {
      this.lastError = validation.issues.map((issue) => issue.message).join(' ');
      this.publish();
      return false;
    }
    this.document = immutableDocument(document);
    this.past = [];
    this.future = [];
    this.revision += 1;
    if (markClean) this.savedFingerprint = JSON.stringify(this.document);
    this.lastError = null;
    this.publish();
    return true;
  }
}
