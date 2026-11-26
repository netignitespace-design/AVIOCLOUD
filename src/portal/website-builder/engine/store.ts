import type { AvioEditorCommand } from './commands';
import { applyAvioCommands } from './commands';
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

export type AvioEditorStoreOptions = { maxHistory?: number; now?: () => number };
type HistoryEntry = { document: AvioPageDocument; label: string; timestamp: number };

export class AvioEditorStore {
  private document: AvioPageDocument;
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  private listeners = new Set<() => void>();
  private revision = 0;
  private savedRevision = 0;
  private lastError: string | null = null;
  private readonly maxHistory: number;
  private readonly now: () => number;
  private snapshot: AvioEditorSnapshot;

  constructor(initialDocument: AvioPageDocument, options: AvioEditorStoreOptions = {}) {
    const validation = validateAvioPageDocument(initialDocument);
    if (!validation.valid) throw new Error('Cannot initialise editor with invalid document: ' + validation.issues.map((issue) => issue.message).join(' '));
    this.document = initialDocument;
    this.maxHistory = Math.max(2, options.maxHistory ?? 100);
    this.now = options.now ?? Date.now;
    this.snapshot = this.createSnapshot();
  }

  private createSnapshot(): AvioEditorSnapshot {
    return { document: this.document, canUndo: this.past.length > 0, canRedo: this.future.length > 0, revision: this.revision, dirty: this.revision !== this.savedRevision, lastError: this.lastError };
  }

  private publish() {
    this.snapshot = this.createSnapshot();
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getSnapshot = () => this.snapshot;

  dispatch(command: AvioEditorCommand) { return this.transact([command], command.type); }

  transact(commands: readonly AvioEditorCommand[], label = 'Edit page') {
    const result = applyAvioCommands(this.document, commands);
    if (!result.ok) {
      this.lastError = result.error;
      this.publish();
      return result;
    }
    if (result.document === this.document) return result;
    this.past.push({ document: this.document, label, timestamp: this.now() });
    if (this.past.length > this.maxHistory) this.past.shift();
    this.future = [];
    this.document = result.document;
    this.revision += 1;
    this.lastError = null;
    this.publish();
    return result;
  }

  undo() {
    const previous = this.past.pop();
    if (!previous) return false;
    this.future.push({ document: this.document, label: previous.label, timestamp: this.now() });
    this.document = previous.document;
    this.revision += 1;
    this.lastError = null;
    this.publish();
    return true;
  }

  redo() {
    const next = this.future.pop();
    if (!next) return false;
    this.past.push({ document: this.document, label: next.label, timestamp: this.now() });
    this.document = next.document;
    this.revision += 1;
    this.lastError = null;
    this.publish();
    return true;
  }

  markSaved(savedDocument?: AvioPageDocument) {
    if (savedDocument && JSON.stringify(savedDocument) !== JSON.stringify(this.document)) return false;
    this.savedRevision = this.revision;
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
    this.document = document;
    this.past = [];
    this.future = [];
    this.revision += 1;
    if (markClean) this.savedRevision = this.revision;
    this.lastError = null;
    this.publish();
    return true;
  }
}
