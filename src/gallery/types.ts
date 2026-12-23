export type View = 'top' | 'new' | 'mine' | 'review';
export type Shot = 'before' | 'after';

export interface GalleryPost {
  id: string;
  level: number;
  /** The player's made-up name. */
  name: string;
  stars: number;
  hasBefore: boolean;
  /** Only your own posts and the review list are ever anything but approved. */
  status: 'pending' | 'approved' | 'removed';
  votes: number;
  reports: number;
  voted: boolean;
  mine: boolean;
}

export interface NewPost { level: number; stars: number; before: HTMLCanvasElement | null; after: HTMLCanvasElement }

/** Something the player can be told; anything else thrown is shown as a connection problem. */
export class GalleryError extends Error {}

/** Where shared restorations live: online, or a demo kept on this device. */
export interface Gallery {
  readonly demo: boolean;
  hello(): Promise<{ name: string; moderator: boolean }>;
  list(view: View, offset: number): Promise<GalleryPost[]>;
  photo(p: GalleryPost, which: Shot): Promise<CanvasImageSource>;
  /** Resolves to true if the post is already public, false if it waits for a check. */
  submit(p: NewPost): Promise<boolean>;
  /** Resolves to the new vote count. */
  vote(p: GalleryPost, on: boolean): Promise<number>;
  report(p: GalleryPost): Promise<void>;
  /** Hide everything by the player who made this post. */
  block(p: GalleryPost): Promise<void>;
  remove(p: GalleryPost): Promise<void>;
  moderate(p: GalleryPost, action: 'approve' | 'remove' | 'ban'): Promise<void>;
}

export const PAGE = 20;

/** A smaller copy of a photo, for uploading. */
export function shrink(src: HTMLCanvasElement, w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return c;
}

export async function loadImage(url: string) {
  const im = new Image();
  im.src = url;
  await im.decode();
  return im;
}
