// The online gallery: Supabase, with an anonymous sign-in. The server side is supabase/gallery.sql.
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Gallery, GalleryError, GalleryPost, loadImage, NewPost, PAGE, Shot, shrink, View } from './types';

interface Row {
  id: string; folder: string; level: number; name: string; stars: number; has_before: boolean;
  status: GalleryPost['status']; votes: number; reports: number; voted: boolean; mine: boolean;
}
type OnlinePost = GalleryPost & { folder: string };

const SAY: Record<string, string> = {
  'daily limit': 'That is enough posts for today. Try again tomorrow!',
  banned: 'This player can no longer use the gallery',
};

/** A random UUID. (crypto.randomUUID is missing on a plain http address, like a phone on the dev server.) */
function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return [...b].map((v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0')).join('');
}

export class OnlineGallery implements Gallery {
  readonly demo = false;
  private db: SupabaseClient;
  private user: Promise<string> | null = null;

  constructor(url: string, key: string) {
    this.db = createClient(url, key, { auth: { storageKey: 'restoration-gallery-player', detectSessionInUrl: false } });
  }

  /** This device's player id, signing in without an account the first time. */
  private signIn(): Promise<string> {
    this.user ??= (async () => {
      const { data, error } = await this.db.auth.getSession();
      if (error) throw error;
      if (data.session) return data.session.user.id;
      const anon = await this.db.auth.signInAnonymously();
      if (anon.error || !anon.data.user) throw anon.error ?? new Error('no user');
      return anon.data.user.id;
    })();
    this.user.catch(() => { this.user = null; });
    return this.user;
  }

  private async call<T>(fn: string, args: object = {}): Promise<T> {
    await this.signIn();
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw SAY[error.message] ? new GalleryError(SAY[error.message]) : error;
    return data as T;
  }

  hello() { return this.call<{ name: string; moderator: boolean }>('gallery_hello'); }

  async list(view: View, offset: number) {
    const rows = await this.call<Row[]>('gallery_list', { p_view: view, p_offset: offset, p_limit: PAGE });
    return rows.map(({ has_before, ...r }): OnlinePost => ({ ...r, hasBefore: has_before }));
  }

  async photo(p: GalleryPost, which: Shot) {
    const { data, error } = await this.db.storage.from('gallery').download(`${(p as OnlinePost).folder}/${p.id}-${which}.jpg`);
    if (error) throw error;
    const url = URL.createObjectURL(data);
    try { return await loadImage(url); } finally { URL.revokeObjectURL(url); }
  }

  async submit(p: NewPost) {
    const user = await this.signIn(), id = newId();
    const files = [{ name: `${user}/${id}-after.jpg`, pic: shrink(p.after, 800, 600) }];
    if (p.before) files.push({ name: `${user}/${id}-before.jpg`, pic: p.before });
    const store = this.db.storage.from('gallery');
    try {
      for (const f of files) {
        const blob = await new Promise<Blob | null>((res) => f.pic.toBlob(res, 'image/jpeg', 0.82));
        if (!blob) throw new Error('could not encode the picture');
        const { error } = await store.upload(f.name, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
      }
      return (await this.call<string>('gallery_submit', { p_id: id, p_level: p.level, p_stars: p.stars, p_has_before: !!p.before })) === 'approved';
    } catch (e) {
      // Don't leave pictures behind that belong to no post (the server refuses if the post did go in).
      void store.remove(files.map((f) => f.name));
      throw e;
    }
  }

  vote(p: GalleryPost, on: boolean) { return this.call<number>('gallery_vote', { p_post: p.id, p_on: on }); }
  report(p: GalleryPost) { return this.call<void>('gallery_report', { p_post: p.id }); }
  block(p: GalleryPost) { return this.call<void>('gallery_block', { p_post: p.id }); }

  async remove(p: GalleryPost) {
    await this.call('gallery_delete', { p_post: p.id });
    const base = `${(p as OnlinePost).folder}/${p.id}`;
    await this.db.storage.from('gallery').remove([`${base}-after.jpg`, `${base}-before.jpg`]);
  }

  moderate(p: GalleryPost, action: 'approve' | 'remove' | 'ban') {
    return this.call<void>('gallery_moderate', { p_post: p.id, p_action: action });
  }
}
