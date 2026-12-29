"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  createBoardStore,
  type BoardState,
  type BoardStore,
  type BoardStoreOptions,
  type Template,
  type WidgetInstance,
} from "@manuel-software/widget-layouts";
import { requestBoard } from "./open.js";

/** The store's state. Redraws on every change; prefer `useWidget` inside one widget. */
export function useBoard(store: BoardStore): BoardState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** One widget. Redraws only when that widget changes. */
export function useWidget(store: BoardStore, id: string): WidgetInstance | undefined {
  const read = () => store.getState().board?.widgets[id];

  return useSyncExternalStore(store.subscribe, read, read);
}

/**
 * One store that lives as long as the component. Options are read once, on the first render.
 * When the component goes away the last change is saved and the store stops watching.
 */
export function useBoardStore(options: () => BoardStoreOptions): BoardStore {
  const [store] = useState(() => createBoardStore(options()));
  const mounted = useRef(false);
  const released = useRef(false);

  useEffect(() => {
    mounted.current = true;

    if (released.current) {
      released.current = false;
      const { board, status } = store.getState();
      if (board && status === "saved") store.load(board.id).catch(() => {});
    }

    return () => {
      mounted.current = false;
      // React re-runs effects at once in Strict Mode, so wait a moment to see if it comes back.
      setTimeout(async () => {
        if (mounted.current) return;

        await store.flush();
        if (mounted.current) return;

        released.current = true;
        store.dispose();
      });
    };
  }, [store]);

  return store;
}

export interface OpenBoardOptions {
  /** Start from this template when the board is not stored yet. */
  template?: Template;
}

export interface OpenBoard extends BoardState {
  /**
   * False until the board asked for was found, made, missing or failed to load. While it is false,
   * `board` can be empty or still be the previous one.
   */
  ready: boolean;
}

/**
 * Open board `id` and follow it. Unsaved changes are saved before another board opens, when the
 * component goes away and when the page is hidden.
 */
export function useOpenBoard(store: BoardStore, id: string, options: OpenBoardOptions = {}): OpenBoard {
  const state = useBoard(store);
  const [settled, setSettled] = useState<{ store: BoardStore; id: string }>();
  const template = useRef(options.template);

  useEffect(() => {
    template.current = options.template;
  });

  useEffect(
    () =>
      requestBoard(
        store,
        id,
        () => template.current,
        () => setSettled({ store, id }),
      ),
    [store, id],
  );

  useEffect(() => {
    const save = () => void store.flush();
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") save();
    };

    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", saveWhenHidden);

    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", saveWhenHidden);
      save();
    };
  }, [store]);

  const ready = state.board?.id === id || (settled?.store === store && settled.id === id);

  return { ...state, ready };
}
