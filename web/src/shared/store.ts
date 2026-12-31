import { useSyncExternalStore } from "react";

/** A small box of values that React and the 3D world both read. */
export class Store<T extends object> {
  now: T;
  private listeners = new Set<() => void>();
  constructor(start: T) { this.now = start; }
  set(part: Partial<T>) {
    if ((Object.keys(part) as (keyof T)[]).every((k) => Object.is(this.now[k], part[k]))) return;
    this.now = { ...this.now, ...part };
    for (const tell of this.listeners) tell();
  }
  subscribe = (tell: () => void) => { this.listeners.add(tell); return () => { this.listeners.delete(tell); }; };
}

/** Reads one value. `pick` must return a plain value, or an object that is kept in the store. */
export const useStore = <T extends object, V>(store: Store<T>, pick: (now: T) => V) => useSyncExternalStore(store.subscribe, () => pick(store.now));
