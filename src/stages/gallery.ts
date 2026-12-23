import { gallery, Gallery, GalleryError, GalleryPost, PAGE, Shot, View } from '../gallery';
import type { Game, Ptr, Stage } from '../game';
import { heart } from '../icons';
import { levelByNumber } from '../levels';
import { button, H, inRect, Rect, star, text, W } from '../ui';

const BACK_BTN: Rect = { x: 210, y: 1156, w: 300, h: 88 };
const LIST: Rect = { x: 0, y: 206, w: W, h: 920 };
const CARD_W = 320, CARD_H = 330, GAP = 20, COL_X = 30;
const PIC_H = 240;

// The close-up of one post.
const BIG: Rect = { x: 40, y: 230, w: 640, h: 480 };
const SWAP_BTN: Rect = { x: 230, y: 728, w: 260, h: 64 };
const LIKE_BTN: Rect = { x: 190, y: 900, w: 340, h: 96 };
const SMALL_L: Rect = { x: 60, y: 1040, w: 290, h: 68 };
const SMALL_R: Rect = { x: 370, y: 1040, w: 290, h: 68 };
const YES_BTN: Rect = { x: 380, y: 700, w: 240, h: 88 };
const NO_BTN: Rect = { x: 100, y: 700, w: 240, h: 88 };

type Pic = CanvasImageSource | 'loading' | 'failed';
interface Ask { title: string; lines: string[]; yes: string; run: () => Promise<void> }

export const restoredName = (n: number) => (levelByNumber(n)?.name ?? `Level ${n}`).replace(/^Rusty /, '');

/** What to tell the player when the gallery fails. */
export const galleryProblem = (e: unknown) => (e instanceof GalleryError ? e.message : 'Could not reach the gallery');

/** Everyone's shared restorations: browse, vote, report, and manage your own. */
export class GalleryStage implements Stage {
  step = -1;
  fullHud = true;
  private api: Gallery | null = null;
  private moderator = false;
  private me = '';
  private view: View = 'top';
  private posts: GalleryPost[] = [];
  private state: 'loading' | 'ready' | 'failed' = 'loading';
  private more = false;
  /** Goes up when the list is reloaded, so late answers for the old one are dropped. */
  private run = 0;
  private pics = new Map<string, Pic>();
  private scroll = 0;
  private drag: { y: number; from: number; moved: boolean } | null = null;
  private open: GalleryPost | null = null;
  private shot: Shot = 'after';
  private ask: Ask | null = null;
  private voting = new Set<string>();
  private busy = false;
  private t = 0;

  constructor(private g: Game) { void this.load(); }

  instruction() { return ''; }

  private get tabs(): { view: View; label: string; r: Rect }[] {
    const t: [View, string][] = [['top', 'Most liked'], ['new', 'Newest'], ['mine', 'Mine']];
    if (this.moderator) t.push(['review', 'Review']);
    const w = (660 - (t.length - 1) * 12) / t.length;
    return t.map(([view, label], i) => ({ view, label, r: { x: 30 + i * (w + 12), y: 128, w, h: 60 } }));
  }

  private async load(append = false) {
    if (append && this.state === 'loading') return;
    const run = append ? this.run : ++this.run;
    if (!append) { this.posts = []; this.scroll = 0; this.more = false; }
    this.state = 'loading';
    try {
      if (!this.api) {
        const api = await gallery();
        const me = await api.hello();
        this.api = api;
        this.me = me.name;
        this.moderator = me.moderator;
      }
      const got = await this.api.list(this.view, append ? this.posts.length : 0);
      if (run !== this.run) return;
      // Votes can move a post between pages, so skip any already shown.
      const have = new Set(this.posts.map((p) => p.id));
      this.posts.push(...got.filter((p) => !have.has(p.id)));
      this.more = got.length === PAGE;
      this.state = 'ready';
    } catch (e) {
      if (run !== this.run) return;
      console.warn('gallery', e);
      this.state = 'failed';
      this.more = false;
    }
  }

  /** A post's picture, loading it the first time it is needed. */
  private pic(p: GalleryPost, which: Shot): Pic {
    const key = `${p.id}-${which}`;
    const have = this.pics.get(key);
    if (have) return have;
    this.pics.set(key, 'loading');
    // Forget the oldest pictures so a long scroll doesn't fill the phone's memory.
    if (this.pics.size > 60) this.pics.delete(this.pics.keys().next().value!);
    this.api!.photo(p, which).then((im) => this.pics.set(key, im), () => this.pics.set(key, 'failed'));
    return 'loading';
  }

  private cardRect(i: number): Rect {
    return { x: COL_X + (i % 2) * (CARD_W + GAP), y: LIST.y + 10 + Math.floor(i / 2) * (CARD_H + GAP) - this.scroll, w: CARD_W, h: CARD_H };
  }

  private heartRect(c: Rect): Rect { return { x: c.x + c.w - 116, y: c.y + PIC_H + 8, w: 108, h: CARD_H - PIC_H - 16 }; }

  private get maxScroll() {
    return Math.max(0, Math.ceil(this.posts.length / 2) * (CARD_H + GAP) + 20 - LIST.h);
  }

  down(p: Ptr) {
    if (this.ask) { this.downAsk(p); return true; }
    if (this.open) { this.downOpen(p, this.open); return true; }
    if (inRect(p, BACK_BTN)) { this.g.sfx.pick(); this.g.goto(0); return true; }
    for (const t of this.tabs) {
      if (!inRect(p, t.r)) continue;
      this.g.sfx.pick();
      this.view = t.view;
      void this.load();
      return true;
    }
    if (inRect(p, LIST)) this.drag = { y: p.y, from: this.scroll, moved: false };
    return true;
  }

  move(p: Ptr) {
    const d = this.drag;
    if (!d) return;
    if (Math.abs(p.y - d.y) > 12) d.moved = true;
    if (d.moved) this.scroll = Math.max(0, Math.min(this.maxScroll, d.from + d.y - p.y));
  }

  up(p: Ptr) {
    const d = this.drag;
    this.drag = null;
    if (!d || d.moved || !inRect(p, LIST)) return;
    if (this.state === 'failed') { this.g.sfx.pick(); void this.load(); return; }
    const i = this.posts.findIndex((_, k) => inRect(p, this.cardRect(k)));
    if (i < 0) return;
    const post = this.posts[i];
    if (post.status === 'approved' && inRect(p, this.heartRect(this.cardRect(i)))) { void this.vote(post); return; }
    this.g.sfx.pick();
    this.open = post;
    this.shot = 'after';
  }

  private async vote(p: GalleryPost) {
    if (p.mine) { this.g.sfx.clunk(); this.g.toast('You can’t vote for your own'); return; }
    if (this.voting.has(p.id)) return;
    this.voting.add(p.id);
    const on = !p.voted;
    if (on) this.g.sfx.coin(); else this.g.sfx.pick();
    // Show the vote straight away and put it back if it doesn't go through.
    const was = p.votes;
    p.voted = on;
    p.votes += on ? 1 : -1;
    try { p.votes = await this.api!.vote(p, on); } catch (e) {
      p.voted = !on;
      p.votes = was;
      this.g.toast(galleryProblem(e));
    }
    this.voting.delete(p.id);
  }

  private downOpen(p: Ptr, post: GalleryPost) {
    if (inRect(p, BACK_BTN)) { this.g.sfx.pick(); this.open = null; return; }
    if (post.hasBefore && inRect(p, SWAP_BTN)) { this.g.sfx.pick(); this.shot = this.shot === 'after' ? 'before' : 'after'; return; }
    if (this.view === 'review') {
      if (inRect(p, LIKE_BTN)) void this.act(() => this.api!.moderate(post, 'approve'), 'Approved', post);
      else if (inRect(p, SMALL_L)) void this.act(() => this.api!.moderate(post, 'remove'), 'Removed', post);
      else if (inRect(p, SMALL_R)) {
        this.ask = { title: 'Ban this player?', lines: ['All of their posts will be hidden', 'and they can’t post or vote.'], yes: 'Ban', run: () => this.act(() => this.api!.moderate(post, 'ban'), 'Player banned', post, true) };
      }
      return;
    }
    if (post.mine) {
      if (inRect(p, SMALL_R)) {
        this.ask = { title: 'Delete this post?', lines: ['It leaves the gallery along', 'with all of its votes.'], yes: 'Delete', run: () => this.act(() => this.api!.remove(post), 'Post deleted', post) };
      }
      return;
    }
    if (inRect(p, LIKE_BTN)) void this.vote(post);
    else if (inRect(p, SMALL_L)) {
      this.ask = { title: 'Report this post?', lines: ['You won’t see it again, and we', 'will check it against the rules.'], yes: 'Report', run: () => this.act(() => this.api!.report(post), 'Thanks, we’ll take a look', post) };
    } else if (inRect(p, SMALL_R)) {
      this.ask = { title: 'Block this player?', lines: ['You won’t see anything', `from ${post.name} again.`], yes: 'Block', run: () => this.act(() => this.api!.block(post), 'Player blocked', post, true) };
    }
  }

  private downAsk(p: Ptr) {
    const a = this.ask!;
    if (inRect(p, YES_BTN)) { this.ask = null; void a.run(); }
    else if (inRect(p, NO_BTN)) { this.ask = null; this.g.sfx.pick(); }
  }

  /** Do something that takes a post off the list; `reload` when it affects other posts too. */
  private async act(run: () => Promise<void>, done: string, post: GalleryPost, reload = false) {
    if (this.busy) return;
    this.busy = true;
    this.g.sfx.clunk();
    try {
      await run();
      this.g.toast(done);
      this.open = null;
      if (reload) void this.load();
      else {
        this.posts = this.posts.filter((x) => x !== post);
        this.scroll = Math.min(this.scroll, this.maxScroll);
      }
    } catch (e) {
      console.warn('gallery', e);
      this.g.toast(galleryProblem(e));
    }
    this.busy = false;
  }

  update(dt: number) {
    this.t += dt;
    if (this.more && this.state === 'ready' && this.scroll > this.maxScroll - 500) void this.load(true);
  }

  hud(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = '#141b24';
    ctx.fillRect(-2000, -2000, W + 4000, H + 4000);
    if (this.open) this.drawOpen(ctx, this.open);
    else this.drawList(ctx);
    if (this.ask) this.drawAsk(ctx, this.ask);
  }

  private drawList(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.beginPath(); ctx.rect(-2000, LIST.y, W + 4000, LIST.h); ctx.clip();
    this.posts.forEach((p, i) => {
      const r = this.cardRect(i);
      if (r.y < LIST.y + LIST.h && r.y + r.h > LIST.y) this.drawCard(ctx, p, r);
    });
    ctx.restore();
    if (!this.posts.length) {
      const say = this.state === 'loading' ? ['Opening the gallery…', '']
        : this.state === 'failed' ? ['Could not reach the gallery', 'Tap to try again']
          : this.view === 'mine' ? ['Nothing shared yet', 'Finish a level, tap Share, then Post to gallery']
            : this.view === 'review' ? ['All caught up', 'No posts are waiting'] : ['No posts yet', 'Be the first to share a restoration!'];
      text(ctx, say[0], W / 2, 600, 34, '#fde68a', 'center', '800');
      text(ctx, say[1], W / 2, 648, 24, 'rgba(255,255,255,0.7)', 'center', '600');
    }
    text(ctx, 'PLAYER GALLERY', W / 2, 44, 38, '#fbbf24', 'center', '900');
    const sub = !this.api ? '' : this.api.demo ? 'Demo: example posts, saved on this device only' : `You are ${this.me}`;
    text(ctx, sub, W / 2, 92, 22, 'rgba(255,255,255,0.7)', 'center', '600');
    for (const t of this.tabs) {
      const on = t.view === this.view;
      ctx.fillStyle = on ? '#f59e0b' : '#273445';
      ctx.beginPath(); ctx.roundRect(t.r.x, t.r.y, t.r.w, t.r.h, 30); ctx.fill();
      text(ctx, t.label, t.r.x + t.r.w / 2, t.r.y + 31, 25, on ? '#1f1300' : '#e2e8f0', 'center', '800');
    }
    button(ctx, BACK_BTN, '◀ Back', '#f59e0b');
  }

  private drawPic(ctx: CanvasRenderingContext2D, p: GalleryPost, which: Shot, r: Rect) {
    ctx.fillStyle = '#0b1016';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const im = this.pic(p, which);
    if (im === 'loading' || im === 'failed') text(ctx, im === 'loading' ? 'Loading…' : 'No picture', r.x + r.w / 2, r.y + r.h / 2, 22, 'rgba(255,255,255,0.5)', 'center', '600');
    else ctx.drawImage(im, r.x, r.y, r.w, r.h);
  }

  private drawCard(ctx: CanvasRenderingContext2D, p: GalleryPost, r: Rect) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 18); ctx.clip();
    ctx.fillStyle = '#273445';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    this.drawPic(ctx, p, 'after', { x: r.x, y: r.y, w: r.w, h: PIC_H });
    ctx.restore();
    text(ctx, p.name, r.x + 14, r.y + PIC_H + 28, 21, '#f8fafc', 'left', '800');
    if (p.status === 'approved') {
      for (let i = 0; i < 3; i++) star(ctx, r.x + 26 + i * 30, r.y + PIC_H + 62, 11, i < p.stars);
      const h = this.heartRect(r);
      heart(ctx, h.x + 28, h.y + h.h / 2 + 6, 38, p.voted);
      text(ctx, `${p.votes}`, h.x + 58, h.y + h.h / 2 + 7, 28, p.voted ? '#fda4af' : '#e2e8f0', 'left', '800');
    } else {
      text(ctx, this.statusLine(p), r.x + 14, r.y + PIC_H + 62, 20, '#fde68a', 'left', '700');
    }
  }

  private statusLine(p: GalleryPost) {
    if (p.status === 'removed') return 'Taken down';
    if (this.view === 'review') return p.reports ? `${p.reports} reports` : 'New post';
    return 'Being checked';
  }

  private drawOpen(ctx: CanvasRenderingContext2D, p: GalleryPost) {
    text(ctx, restoredName(p.level), W / 2, 110, 42, '#fbbf24', 'center', '900');
    text(ctx, p.mine ? 'Restored by you' : `Restored by ${p.name}`, W / 2, 168, 26, 'rgba(255,255,255,0.8)', 'center', '700');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(BIG.x - 10, BIG.y - 10, BIG.w + 20, BIG.h + 20);
    this.drawPic(ctx, p, this.shot, BIG);
    if (p.hasBefore) this.small(ctx, SWAP_BTN, this.shot === 'after' ? 'Show before' : 'Show after', '#334155');
    for (let i = 0; i < 3; i++) star(ctx, W / 2 - 60 + i * 60, 842, 24, i < p.stars);
    if (this.view === 'review') {
      button(ctx, LIKE_BTN, 'Approve', '#22c55e');
      this.small(ctx, SMALL_L, 'Remove', '#7f1d1d');
      this.small(ctx, SMALL_R, 'Ban player', '#7f1d1d');
    } else if (p.mine) {
      if (p.status === 'approved') {
        heart(ctx, W / 2 - 34, 948, 52, true);
        text(ctx, `${p.votes}`, W / 2 + 10, 949, 42, '#fda4af', 'left', '800');
      } else text(ctx, this.statusLine(p), W / 2, 948, 30, '#fde68a', 'center', '800');
      this.small(ctx, SMALL_R, 'Delete', '#7f1d1d');
    } else {
      const r = LIKE_BTN;
      ctx.fillStyle = p.voted ? '#9f1239' : '#273445';
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 4;
      ctx.stroke();
      const label = `${p.voted ? 'Voted' : 'Vote'} · ${p.votes}`;
      heart(ctx, r.x + 70, r.y + r.h / 2, 50, p.voted);
      text(ctx, label, r.x + 112, r.y + r.h / 2 + 2, 34, '#fff', 'left', '800');
      this.small(ctx, SMALL_L, 'Report', '#334155');
      this.small(ctx, SMALL_R, 'Block player', '#334155');
    }
    button(ctx, BACK_BTN, '◀ Gallery', '#f59e0b');
  }

  private small(ctx: CanvasRenderingContext2D, r: Rect, label: string, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 26, '#f8fafc', 'center', '800');
  }

  private drawAsk(ctx: CanvasRenderingContext2D, a: Ask) {
    ctx.fillStyle = 'rgba(4,7,11,0.8)';
    ctx.fillRect(-2000, -2000, W + 4000, H + 4000);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(60, 460, 600, 360, 28); ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.stroke();
    text(ctx, a.title, W / 2, 530, 38, '#fde68a', 'center', '900');
    a.lines.forEach((l, i) => text(ctx, l, W / 2, 592 + i * 38, 27, '#e2e8f0', 'center', '600'));
    button(ctx, NO_BTN, 'Cancel', '#94a3b8');
    button(ctx, YES_BTN, a.yes, '#ef4444');
  }
}
