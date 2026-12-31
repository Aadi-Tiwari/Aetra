import { Store, useStore } from "./store.ts";

/** The visitor's own sentence. It stays in this browser tab, and every page that shows it follows along. */
const KEY = "aetra-own-words", own = new Store({ text: sessionStorage.getItem(KEY) ?? "" });
export const useOwn = () => useStore(own, (now) => now.text);
export const writeOwn = (text: string) => { own.set({ text }); sessionStorage.setItem(KEY, text); };
