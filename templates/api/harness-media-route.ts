/**
 * Next.js App Router — public/harness-media 스캔 API
 * 복사 위치: src/app/api/harness/media/route.ts
 */
import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const MEDIA_DIR = path.join(process.cwd(), "public", "harness-media");
const ALLOWED_EXT = new Set([".mp3", ".m4a", ".wav", ".ogg", ".m3u8"]);

export async function GET() {
  try {
    await fs.mkdir(MEDIA_DIR, { recursive: true });
    const entries = await fs.readdir(MEDIA_DIR, { withFileTypes: true });
    const files = entries
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .filter((name) => ALLOWED_EXT.has(path.extname(name).toLowerCase()))
      .sort()
      .map((name) => ({
        name,
        url: `/harness-media/${name}`,
      }));

    return NextResponse.json({ files });
  } catch {
    return NextResponse.json({ files: [] });
  }
}
