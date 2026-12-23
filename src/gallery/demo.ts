// A stand-in gallery for builds with no online service: example posts plus your own, on this device.
import { Gallery, GalleryError, GalleryPost, loadImage, NewPost, PAGE, Shot, shrink, View } from './types';
import after1 from '../assets/gallery/demo-1.jpg?inline';
import after2 from '../assets/gallery/demo-2.jpg?inline';
import after3 from '../assets/gallery/demo-3.jpg?inline';
import after4 from '../assets/gallery/demo-4.jpg?inline';

const KEY = 'restoration-gallery-demo-v1';

interface Own { id: string; level: number; stars: number; before: string | null; after: string }
interface Saved { own: Own[]; voted: string[]; hidden: string[] }

const EXAMPLES = [
  { id: 'demo-1', level: 1, name: 'Example Player 1', stars: 3, votes: 24, pic: after1 },
  { id: 'demo-2', level: 2, name: 'Example Player 2', stars: 3, votes: 17, pic: after2 },
  { id: 'demo-3', level: 3, name: 'Example Player 3', stars: 2, votes: 9, pic: after3 },
  { id: 'demo-4', level: 4, name: 'Example Player 4', stars: 3, votes: 31, pic: after4 },
];

export class DemoGallery implements Gallery {
  readonly demo = true;
  private d: Saved = { own: [], voted: [], hidden: [] };

  constructor() {
    try { Object.assign(this.d, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* start empty */ }
  }

  private keep() { localStorage.setItem(KEY, JSON.stringify(this.d)); }
  private tryKeep() { try { this.keep(); } catch { /* storage unavailable: lasts until the game closes */ } }

  async hello() { return { name: 'You', moderator: false }; }

  async list(view: View, offset: number): Promise<GalleryPost[]> {
    const base = { status: 'approved' as const, reports: 0 };
    const own = this.d.own.map((o): GalleryPost => ({ ...base, id: o.id, level: o.level, name: 'You', stars: o.stars, hasBefore: !!o.before, votes: 0, voted: false, mine: true }));
    const others = EXAMPLES.filter((e) => !this.d.hidden.includes(e.id)).map(({ pic: _, ...e }): GalleryPost => {
      const voted = this.d.voted.includes(e.id);
      return { ...base, ...e, votes: e.votes + (voted ? 1 : 0), hasBefore: false, voted, mine: false };
    });
    const all = view === 'mine' ? own : view === 'review' ? [] : [...own, ...others];
    if (view === 'top') all.sort((a, b) => b.votes - a.votes);
    return all.slice(offset, offset + PAGE);
  }

  photo(p: GalleryPost, which: Shot) {
    const o = this.d.own.find((x) => x.id === p.id);
    const url = o ? o[which] : EXAMPLES.find((e) => e.id === p.id)?.pic;
    return url ? loadImage(url) : Promise.reject(new Error('no picture'));
  }

  async submit(p: NewPost) {
    const jpg = (c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.8);
    this.d.own.unshift({ id: `own-${Date.now()}`, level: p.level, stars: p.stars, before: p.before && jpg(p.before), after: jpg(shrink(p.after, 640, 480)) });
    try { this.keep(); } catch { this.d.own.shift(); throw new GalleryError('No room left on this device'); }
    return true;
  }

  async vote(p: GalleryPost, on: boolean) {
    this.d.voted = this.d.voted.filter((id) => id !== p.id);
    if (on) this.d.voted.push(p.id);
    this.tryKeep();
    return (EXAMPLES.find((e) => e.id === p.id)?.votes ?? 0) + (on ? 1 : 0);
  }

  async report(p: GalleryPost) { this.d.hidden.push(p.id); this.tryKeep(); }
  block(p: GalleryPost) { return this.report(p); }
  async remove(p: GalleryPost) { this.d.own = this.d.own.filter((o) => o.id !== p.id); this.tryKeep(); }
  async moderate() { /* nothing to review in the demo */ }
}
