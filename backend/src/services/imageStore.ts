import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { paths } from "../config/paths.js";

const USER_AGENT = "VG-CardDir/1.0";

function sanitizeFileName(value: string): string {
  return value.replace(/[^A-Z0-9_-]+/gi, "_");
}

function extensionFromContentType(contentType: string | null): string {
  if (!contentType) {
    return ".png";
  }

  if (contentType.includes("jpeg")) return ".jpg";
  if (contentType.includes("webp")) return ".webp";
  if (contentType.includes("gif")) return ".gif";
  return ".png";
}

export async function cacheCardImage(
  canonicalName: string,
  sourceImageUrl?: string,
): Promise<{ imageUrl?: string; sourceImageUrl?: string }> {
  if (!sourceImageUrl) {
    return {};
  }

  const response = await fetch(sourceImageUrl, {
    headers: {
      "user-agent": USER_AGENT,
    },
  });

  if (!response.ok) {
    return {
      imageUrl: sourceImageUrl,
      sourceImageUrl,
    };
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  const ext = extensionFromContentType(response.headers.get("content-type"));
  const fileName = `${sanitizeFileName(canonicalName)}${ext}`;

  await fs.mkdir(paths.cardImageDir, { recursive: true });
  await fs.writeFile(path.join(paths.cardImageDir, fileName), bytes);

  return {
    imageUrl: `${env.publicBaseUrl}/media/card-images/${fileName}`,
    sourceImageUrl,
  };
}
