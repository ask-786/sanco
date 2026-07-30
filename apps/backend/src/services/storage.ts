import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { env } from '../config/env';

export interface StoredFile {
  /** Path relative to the storage root, e.g. `posters/ab12.png`. */
  key: string;
  /** URL the frontend can load, e.g. `/uploads/posters/ab12.png`. */
  url: string;
}

export interface StorageAdapter {
  save(buffer: Buffer, opts: { prefix: string; extension: string; contentType: string }): Promise<StoredFile>;
  read(key: string): Promise<Buffer>;
  /** Resolves a stored URL/key back to bytes, for feeding images to a provider. */
  readByUrl(url: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

const ROOT = path.isAbsolute(env.UPLOAD_DIR)
  ? env.UPLOAD_DIR
  : path.join(__dirname, '../..', env.UPLOAD_DIR);

/** Strips the public `/uploads/` mount to get a storage key. */
function urlToKey(url: string): string {
  const withoutOrigin = url.replace(env.PUBLIC_BASE_URL, '');
  return withoutOrigin.replace(/^\/uploads\//, '').replace(/^\//, '');
}

/**
 * Local-disk storage. Swap this for an S3/R2 adapter in production — the
 * interface is deliberately narrow so nothing else has to change.
 */
class LocalStorage implements StorageAdapter {
  async save(
    buffer: Buffer,
    { prefix, extension }: { prefix: string; extension: string; contentType: string },
  ): Promise<StoredFile> {
    const key = `${prefix}/${randomUUID()}.${extension.replace(/^\./, '')}`;
    const dest = path.join(ROOT, key);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, buffer);
    return { key, url: `/uploads/${key}` };
  }

  async read(key: string): Promise<Buffer> {
    return fs.readFile(path.join(ROOT, key));
  }

  async readByUrl(url: string): Promise<Buffer> {
    if (/^https?:\/\//i.test(url) && !url.startsWith(env.PUBLIC_BASE_URL)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch remote image ${url}: ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    }
    return this.read(urlToKey(url));
  }

  async delete(key: string): Promise<void> {
    await fs.rm(path.join(ROOT, key), { force: true });
  }
}

export const storage: StorageAdapter = new LocalStorage();

export { createReadStream, ROOT as STORAGE_ROOT };
