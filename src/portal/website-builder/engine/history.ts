import { applyAvioCommand, type AvioCommand, type AvioCommandOptions, type AvioCommandResult } from './commands';
import type { AvioPageDocument } from './types';

export type AvioHistoryEntry = {
  label: string;
  undo: AvioCommand;
  redo: AvioCommand;
  mergeKey?: string;
  timestamp: number;
};

export type AvioHistoryState = {
  document: AvioPageDocument;
  undoStack: AvioHistoryEntry[];
  redoStack: AvioHistoryEntry[];
  revision: number;
};

export type AvioHistoryOptions = {
  maxEntries?: number;
  mergeWindowMs?: number;
  now?: () => number;
};

export class AvioDocumentHistory {
  private state: AvioHistoryState;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly mergeWindowMs: number;
  private mergeBarrier = false;

  constructor(document: AvioPageDocument, options: AvioHistoryOptions = {}) {
    this.state = { document, undoStack: [], redoStack: [], revision: 0 };
    this.maxEntries = Math.max(1, options.maxEntries ?? 100);
    this.mergeWindowMs = Math.max(0, options.mergeWindowMs ?? 1200);
    this.now = options.now ?? Date.now;
  }

  getState(): AvioHistoryState {
    return this.state;
  }

  execute(command: AvioCommand, options: { label?: string; mergeKey?: string; createId?: AvioCommandOptions['createId'] } = {}): AvioCommandResult {
    const result = applyAvioCommand(this.state.document, command, { createId: options.createId });
    const entry: AvioHistoryEntry = {
      label: options.label ?? command.type,
      undo: result.inverse,
      redo: result.normalized,
      mergeKey: options.mergeKey,
      timestamp: this.now(),
    };
    const undoStack = [...this.state.undoStack];
    const previous = undoStack[undoStack.length - 1];
    if (!this.mergeBarrier && entry.mergeKey && previous?.mergeKey === entry.mergeKey && entry.timestamp - previous.timestamp <= this.mergeWindowMs) {
      undoStack[undoStack.length - 1] = {
        ...entry,
        undo: previous.undo,
      };
    } else {
      undoStack.push(entry);
      if (undoStack.length > this.maxEntries) undoStack.splice(0, undoStack.length - this.maxEntries);
    }
    this.mergeBarrier = false;
    this.state = {
      document: result.document,
      undoStack,
      redoStack: [],
      revision: this.state.revision + 1,
    };
    return result;
  }

  undo(): AvioHistoryState {
    const entry = this.state.undoStack[this.state.undoStack.length - 1];
    if (!entry) return this.state;
    const result = applyAvioCommand(this.state.document, entry.undo);
    this.mergeBarrier = true;
    this.state = {
      document: result.document,
      undoStack: this.state.undoStack.slice(0, -1),
      redoStack: [...this.state.redoStack, entry],
      revision: this.state.revision + 1,
    };
    return this.state;
  }

  redo(): AvioHistoryState {
    const entry = this.state.redoStack[this.state.redoStack.length - 1];
    if (!entry) return this.state;
    const result = applyAvioCommand(this.state.document, entry.redo);
    this.mergeBarrier = true;
    this.state = {
      document: result.document,
      undoStack: [...this.state.undoStack, entry],
      redoStack: this.state.redoStack.slice(0, -1),
      revision: this.state.revision + 1,
    };
    return this.state;
  }

  canUndo(): boolean {
    return this.state.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.state.redoStack.length > 0;
  }

  clear(document = this.state.document): AvioHistoryState {
    this.mergeBarrier = true;
    this.state = { document, undoStack: [], redoStack: [], revision: this.state.revision + 1 };
    return this.state;
  }

  replaceDocument(document: AvioPageDocument): AvioHistoryState {
    return this.clear(document);
  }
}
