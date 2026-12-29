import type { BoardStore, Template } from "@manuel-software/widget-layouts";

/** Opens boards on one store in turn, so a slow load can never land on top of a later one. */
interface Opener {
  wanted: symbol | undefined;
  queue: Promise<void>;
  wake: (() => void) | undefined;
}

const openers = new WeakMap<BoardStore, Opener>();

function openerOf(store: BoardStore): Opener {
  let opener = openers.get(store);
  if (!opener) {
    opener = { wanted: undefined, queue: Promise.resolve(), wake: undefined };
    openers.set(store, opener);
  }

  return opener;
}

const hasUnsaved = (store: BoardStore) => {
  const { board, status } = store.getState();
  return board !== null && ["dirty", "saving", "error", "conflict"].includes(status);
};

/** Waits for the open board to be saved. Resolves early when nobody wants the next board any more. */
async function leaveCurrent(store: BoardStore, opener: Opener, isWanted: () => boolean): Promise<void> {
  while (isWanted() && hasUnsaved(store)) {
    await store.flush();
    if (!isWanted() || !hasUnsaved(store)) return;

    await new Promise<void>((resolve) => {
      const unsubscribe = store.subscribe(done);
      opener.wake = done;

      function done() {
        unsubscribe();
        opener.wake = undefined;
        resolve();
      }
    });
  }
}

export function requestBoard(
  store: BoardStore,
  id: string,
  template: () => Template | undefined,
  onSettled: () => void,
): () => void {
  const opener = openerOf(store);
  const request = Symbol(id);
  const isWanted = () => opener.wanted === request;
  const isOpen = () => store.getState().board?.id === id;

  const run = async () => {
    if (!isWanted()) return;

    if (!isOpen()) {
      await leaveCurrent(store, opener, isWanted);
      if (!isWanted()) return;

      const found = await store.load(id);
      const starter = template();
      if (isWanted() && !found && starter) store.createFromTemplate(starter, { id });
    }

    if (isWanted()) onSettled();
  };

  opener.wanted = request;
  opener.wake?.();
  opener.queue = opener.queue.then(run).catch(() => {
    if (isWanted()) onSettled();
  });

  return () => {
    if (!isWanted()) return;

    opener.wanted = undefined;
    opener.wake?.();
  };
}
