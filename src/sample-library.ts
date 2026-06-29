import type { HarnessSample } from "./types";
import { BUILTIN_SAMPLES, getFormatLabel } from "./presets";

const DB_NAME = "audio-player-harness";
const DB_VERSION = 1;
const STORE = "files";

interface StoredFileRecord {
  id: string;
  name: string;
  type: string;
  blob: Blob;
  createdAt: number;
}

interface StoredUrlSample {
  id: string;
  title: string;
  fileUrl: string;
  artistName?: string;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
}

async function idbPut(record: StoredFileRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).put(record);
  });
}

async function idbGetAll(): Promise<StoredFileRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => {
      db.close();
      resolve(req.result as StoredFileRecord[]);
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).delete(id);
  });
}

const blobUrlCache = new Map<string, string>();

export function revokeSampleBlobUrl(id: string) {
  const url = blobUrlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    blobUrlCache.delete(id);
  }
}

function blobUrlForRecord(record: StoredFileRecord): string {
  const cached = blobUrlCache.get(record.id);
  if (cached) return cached;
  const url = URL.createObjectURL(record.blob);
  blobUrlCache.set(record.id, url);
  return url;
}

function urlSamplesKey(storageKey: string) {
  return `${storageKey}:url-samples:v1`;
}

export function loadUrlSamples(storageKey: string): StoredUrlSample[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(urlSamplesKey(storageKey));
    return raw ? (JSON.parse(raw) as StoredUrlSample[]) : [];
  } catch {
    return [];
  }
}

export function saveUrlSamples(storageKey: string, samples: StoredUrlSample[]) {
  try {
    localStorage.setItem(urlSamplesKey(storageKey), JSON.stringify(samples));
  } catch {
    /* quota */
  }
}

export async function persistUploadedFile(file: File): Promise<HarnessSample> {
  const id = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await idbPut({
    id,
    name: file.name,
    type: file.type,
    blob: file,
    createdAt: Date.now(),
  });
  const fileUrl = URL.createObjectURL(file);
  blobUrlCache.set(id, fileUrl);
  return {
    id,
    title: file.name.replace(/\.[^.]+$/, ""),
    fileUrl,
    format: getFormatLabel(file.name),
    source: "upload",
    artistName: "Local upload",
  };
}

export async function loadUploadedSamples(): Promise<HarnessSample[]> {
  const records = await idbGetAll();
  return records
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((r) => ({
      id: r.id,
      title: r.name.replace(/\.[^.]+$/, ""),
      fileUrl: blobUrlForRecord(r),
      format: getFormatLabel(r.name),
      source: "upload" as const,
      artistName: "Local upload",
    }));
}

export async function removeUploadedSample(id: string): Promise<void> {
  revokeSampleBlobUrl(id);
  await idbDelete(id);
}

export function addUrlSample(
  storageKey: string,
  input: { title: string; fileUrl: string; artistName?: string },
): HarnessSample {
  const list = loadUrlSamples(storageKey);
  const sample: StoredUrlSample = {
    id: `url-${Date.now()}`,
    title: input.title.trim() || "Custom Stream",
    fileUrl: input.fileUrl.trim(),
    artistName: input.artistName,
    createdAt: Date.now(),
  };
  saveUrlSamples(storageKey, [sample, ...list]);
  return {
    id: sample.id,
    title: sample.title,
    fileUrl: sample.fileUrl,
    artistName: sample.artistName,
    format: getFormatLabel(sample.fileUrl),
    source: "url",
  };
}

export function removeUrlSample(storageKey: string, id: string) {
  saveUrlSamples(
    storageKey,
    loadUrlSamples(storageKey).filter((s) => s.id !== id),
  );
}

export function urlSamplesToHarness(samples: StoredUrlSample[]): HarnessSample[] {
  return samples.map((s) => ({
    id: s.id,
    title: s.title,
    fileUrl: s.fileUrl,
    artistName: s.artistName,
    format: getFormatLabel(s.fileUrl),
    source: "url",
  }));
}

export function mergeSampleLibrary(
  uploaded: HarnessSample[],
  urlSaved: HarnessSample[],
  publicFiles: HarnessSample[],
  includeBuiltin = true,
): HarnessSample[] {
  const seen = new Set<string>();
  const out: HarnessSample[] = [];

  const push = (s: HarnessSample) => {
    const key = `${s.source}:${s.fileUrl}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(s);
  };

  uploaded.forEach(push);
  urlSaved.forEach(push);
  publicFiles.forEach(push);
  if (includeBuiltin) BUILTIN_SAMPLES.forEach(push);

  return out;
}
