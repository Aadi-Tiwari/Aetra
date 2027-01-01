/* Names that stick to places on the map. They are normal page elements, moved over the drawing. */

import type { World } from "./World.ts";

export interface Tag { id: string; x: number; y: number; up?: number; title: string; note?: string; kind?: string; rank?: number; /** Keeps a dot on its place while its words have no room. */ dot?: boolean; pick?: () => void }
interface Placed { tag: Tag; el: HTMLElement; note: HTMLElement; size: { w: number; h: number }; /** When it last had no room. */ blocked: number }

const EDGE = 10;
/** Whole pixels would make a name shake while the city glides. */
const put = (el: HTMLElement, x: number, y: number, stem: number) => { el.style.setProperty("--stem", `${stem.toFixed(1)}px`); el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`; };

export class Labels {
  private box: HTMLElement;
  private placed = new Map<string, Placed>();
  /** Names on their way out. They keep to their place while they fade. */
  private going = new Set<Placed>();
  /** The width of the window when the names were measured. They are smaller on a phone. */
  private wide = 0;

  constructor(box: HTMLElement) { this.box = box; }

  set(tags: Tag[]) {
    const keep = new Set(tags.map((t) => t.id));
    for (const [id, old] of this.placed) if (!keep.has(id)) { this.placed.delete(id); this.going.add(old); old.el.classList.add("off"); setTimeout(() => { old.el.remove(); this.going.delete(old); }, 320); }
    for (const tag of tags) {
      const old = this.placed.get(tag.id);
      if (old && !!old.tag.pick === !!tag.pick) {
        if (old.tag.title !== tag.title || old.tag.note !== tag.note || old.tag.kind !== tag.kind) {
          (old.el.querySelector(".tag-title") as HTMLElement).textContent = tag.title;
          old.note.textContent = tag.note ?? "";
          old.note.hidden = !tag.note;
          old.el.className = `tag ${tag.kind ?? ""}${old.el.classList.contains("off") ? " off" : ""}`;
          old.size = { w: old.el.offsetWidth, h: old.el.offsetHeight };
        }
        old.tag = tag;
        continue;
      }
      old?.el.remove();
      const el = document.createElement(tag.pick ? "button" : "div"), body = document.createElement("span"), title = document.createElement("span"), note = document.createElement("span");
      /* The page has a list that does the same with the keyboard, where no name is hidden behind another. */
      if (el instanceof HTMLButtonElement) { el.type = "button"; el.tabIndex = -1; el.addEventListener("click", () => this.placed.get(tag.id)?.tag.pick?.()); }
      el.className = `tag ${tag.kind ?? ""} off`;
      body.className = "tag-body"; title.className = "tag-title"; note.className = "tag-note";
      title.textContent = tag.title;
      note.textContent = tag.note ?? "";
      note.hidden = !tag.note;
      body.append(title, note);
      el.append(body);
      this.box.append(el);
      this.placed.set(tag.id, { tag, el, note, size: { w: el.offsetWidth, h: el.offsetHeight }, blocked: 0 });
    }
  }

  /** Whether a name can be read where it is now. */
  shows(id: string) { const name = this.placed.get(id); return !!name && !name.el.matches(".off, .bare"); }

  /** Moves every name to its place, sliding it in from the edge of the screen if it has to. When two would overlap, the more important one stays. A name that lost its place waits `calm` milliseconds before it comes back, so it doesn't blink while the view moves. */
  place(world: World, words: DOMRect[] = [], calm = 0) {
    const taken: [number, number, number, number][] = words.map((r) => [r.left, r.top, r.width, r.height]);
    const now = performance.now();
    if (world.width !== this.wide) { this.wide = world.width; for (const name of this.placed.values()) name.size = { w: name.el.offsetWidth, h: name.el.offsetHeight }; }
    for (const name of [...this.placed.values()].sort((a, b) => (b.tag.rank ?? 0) - (a.tag.rank ?? 0))) {
      const { tag, el, size } = name;
      const at = world.project(tag.x, tag.y, tag.up ?? 0), t = at.y - size.h;
      let l = at.x - size.w / 2;
      /* Words over a dot move to the right of the page's own words, as long as they still stand over the dot. */
      if (tag.dot) for (const r of words) if (r.right < at.x && t < r.bottom + 10 && at.y > r.top - 10) l = Math.max(l, Math.min(r.right + 14, at.x - 14));
      l = Math.max(EDGE, Math.min(world.width - EDGE - size.w, l));
      const stem = tag.dot ? at.x - l : Math.max(6, Math.min(size.w - 6, at.x - l));
      /* A name needs more room to appear than to stay, so it doesn't blink when it is close to something. */
      const room = el.matches(".off, .bare") ? 10 : -6;
      const free = at.seen && t > room && at.x > EDGE + room && at.x < world.width - EDGE - room && !taken.some(([x, y, w, h]) => l < x + w + room && l + size.w > x - room && t < y + h + room && t + size.h > y - room);
      const bare = !!tag.dot && at.seen && !free && at.x > 0 && at.x < world.width && at.y > 0 && at.y < world.height;
      if (!free) name.blocked = now;
      el.classList.toggle("bare", bare);
      el.classList.toggle("off", !bare && (!free || now - name.blocked < calm));
      if (free) taken.push([l - 4, t - 2, size.w + 8, size.h + 4]); else if (bare) taken.push([at.x - 9, at.y - 9, 18, 18]);
      put(el, l, t, stem);
    }
    for (const { tag, el, size } of this.going) {
      const at = world.project(tag.x, tag.y, tag.up ?? 0), l = Math.max(EDGE, Math.min(world.width - EDGE - size.w, at.x - size.w / 2));
      put(el, l, at.y - size.h, Math.max(6, Math.min(size.w - 6, at.x - l)));
    }
  }
}
