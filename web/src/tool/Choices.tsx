import type { ReactNode } from "react";

/** One pick from a list. Arrow keys move between options, as people expect from a radio group. */
export function Choices<T extends string | number>({ id, label, options, value, className = "", onPick }: { id: string; label: string; options: { value: T; content: ReactNode }[]; value: T; className?: string; onPick: (value: T) => void }) {
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const at = options.findIndex((o) => o.value === value), next = (at + step + options.length) % options.length;
    onPick(options[next].value);
    (e.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div id={id} role="radiogroup" aria-label={label} onKeyDown={move}>
      {options.map((o) => <button key={o.value} type="button" role="radio" className={className} aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => onPick(o.value)}>{o.content}</button>)}
    </div>
  );
}
