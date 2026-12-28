import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, put } from "@vercel/blob";
import { getServerEnv } from "@/lib/env";
import { createToken } from "@/lib/security/crypto";

/*
 * Where uploaded images are kept.
 *
 * - "blob": Vercel Blob, used whenever BLOB_READ_WRITE_TOKEN is set. This is
 *   the only option on Vercel, whose servers keep no files between requests.
 * - "local": a folder on this machine (.data/uploads, never committed),
 *   served by the /media-files route. For development and self-hosting.
 *
 * On Vercel without a Blob token there is nowhere to keep uploads, so the
 * media library says so instead of pretending to save them.
 */

export type StorageDriver = "blob" | "local";

export interface StoredFile {
  driver: StorageDriver;
  key: string;
  url: string;
}

export interface MediaStorage {
  driver: StorageDriver;
  save: (data: Buffer, contentType: string) => Promise<StoredFile>;
  remove: (file: { key: string; url: string }) => Promise<void>;
}

/** Path the local driver serves files from. */
export const LOCAL_MEDIA_ROUTE = "/media-files";
/** How long browsers and CDNs may keep a photo. Short, so a deleted photo stops being served within a day. */
export const MEDIA_CACHE_SECONDS = 60 * 60 * 24;
const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

/** "2027/01/<random>.webp": a year folder, and a name nobody can guess or collide with. */
const KEY_PATTERN = /^\d{4}\/[a-z0-9_-]{16,64}\.webp$/;

export function isStorageKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

function newKey(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}/${createToken(18).toLowerCase().replace(/[^a-z0-9_-]/g, "")}.webp`;
}

function blobStorage(token: string): MediaStorage {
  return {
    driver: "blob",
    async save(data, contentType) {
      const key = `media/${newKey()}`;
      const blob = await put(key, data, { access: "public", contentType, token, cacheControlMaxAge: MEDIA_CACHE_SECONDS });
      return { driver: "blob", key: blob.pathname, url: blob.url };
    },
    async remove(file) {
      await del(file.url, { token });
    },
  };
}

function localPath(key: string): string {
  if (!isStorageKey(key)) throw new Error("Refusing an unexpected storage key");
  return path.join(LOCAL_ROOT, ...key.split("/"));
}

const localStorage: MediaStorage = {
  driver: "local",
  async save(data) {
    const key = newKey();
    const file = localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data, { flag: "wx" });
    return { driver: "local", key, url: `${LOCAL_MEDIA_ROUTE}/${key}` };
  },
  async remove(file) {
    await rm(localPath(file.key), { force: true });
  },
};

/** Reads a locally stored file for the /media-files route, or null when there is none. */
export async function readLocalFile(key: string): Promise<Buffer | null> {
  if (!isStorageKey(key)) return null;
  try {
    return await readFile(localPath(key));
  } catch {
    return null;
  }
}

export interface StorageEnvironment {
  BLOB_READ_WRITE_TOKEN?: string;
  VERCEL?: string;
}

/** The storage this server can use, or null when uploads are not possible here. */
export function resolveStorage(env: StorageEnvironment): MediaStorage | null {
  if (env.BLOB_READ_WRITE_TOKEN) return blobStorage(env.BLOB_READ_WRITE_TOKEN);
  if (env.VERCEL) return null;
  return localStorage;
}

/** The storage that holds an existing file, so it can be deleted with its record. */
export function storageFor(driver: string | null, env: StorageEnvironment): MediaStorage | null {
  if (driver === "local") return localStorage;
  if (driver === "blob" && env.BLOB_READ_WRITE_TOKEN) return blobStorage(env.BLOB_READ_WRITE_TOKEN);
  return null;
}

/** What this server's environment says about storage. VERCEL is set by the platform on every deployment. */
export function serverStorageEnvironment(): StorageEnvironment {
  return { BLOB_READ_WRITE_TOKEN: getServerEnv().BLOB_READ_WRITE_TOKEN, VERCEL: process.env.VERCEL };
}

export const STORAGE_UNAVAILABLE_MESSAGE =
  "Photo uploads are not set up on this server yet. A Vercel Blob store must be connected to the project (BLOB_READ_WRITE_TOKEN); see docs/ENVIRONMENT.md.";
