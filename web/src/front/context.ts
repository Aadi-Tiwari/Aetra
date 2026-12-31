import { createContext, useContext } from "react";
import { useStore } from "../shared/store.ts";
import type { Facts, Show } from "./Show.ts";

export const ShowContext = createContext<Show | null>(null);
export function useShow() {
  const show = useContext(ShowContext);
  if (!show) throw new Error("This part of the page needs the map's controller.");
  return show;
}
export const useFact = <V,>(pick: (f: Facts) => V) => useStore(useShow().facts, pick);
