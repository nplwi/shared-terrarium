import { useCallback, useState } from 'react';
import type { PlacedItem } from '../types/terrarium';

export interface ItemDiff {
  id: string;
  prev: PlacedItem | null; // null means item was newly created
  next: PlacedItem | null; // null means item was deleted
}

export interface UndoEntry {
  diffs: ItemDiff[];
}

const MAX_HISTORY = 5;

export function useUndoHistory() {
  const [stack, setStack] = useState<UndoEntry[]>([]);

  const pushUndo = useCallback((diffs: ItemDiff[]) => {
    if (diffs.length === 0) return;
    setStack((prev) => [...prev.slice(-(MAX_HISTORY - 1)), { diffs }]);
  }, []);

  const popUndo = useCallback((): UndoEntry | null => {
    let popped: UndoEntry | null = null;
    setStack((prev) => {
      if (prev.length === 0) return prev;
      popped = prev[prev.length - 1];
      return prev.slice(0, -1);
    });
    return popped;
  }, []);

  const clearUndo = useCallback(() => {
    setStack([]);
  }, []);

  return {
    canUndo: stack.length > 0,
    undoCount: stack.length,
    pushUndo,
    popUndo,
    clearUndo,
  };
}
