import { cloudinary } from "@/lib/cloudinary";

/**
 * CVs are stored as Cloudinary "authenticated" files, which have no public URL.
 * Signed Cloudinary URLs don't expire and work for anyone holding them, so they
 * are only used here on the server and must never be sent to a browser.
 */
export const CV_TYPE = "authenticated";

const signedUrl = (publicId: string, type: "upload" | typeof CV_TYPE) =>
  cloudinary.url(publicId, { resource_type: "raw", type, sign_url: true, secure: true });

/** Downloads a CV. Callers must check who is asking first. */
export async function openCv(publicId: string, signal?: AbortSignal): Promise<Response> {
  // Older CVs are public "upload" files until /api/cron/secure-cvs moves them.
  // Checked first so a file moved between the two requests is still found.
  const old = await fetch(signedUrl(publicId, "upload"), { signal, cache: "no-store" });
  if (old.ok) return old;
  await old.body?.cancel();
  return fetch(signedUrl(publicId, CV_TYPE), { signal, cache: "no-store" });
}

/** Names issued by /api/upload/cv-signature: <userId>_<jobId>_<unix seconds>. */
const CV_NAME = /^(cvs\/[a-z0-9-]+\/)?[a-z0-9-]+_[a-z0-9-]+_\d{10}(\.[a-z0-9]+)?$/i;
export const isCvName = (publicId: string) => CV_NAME.test(publicId);

const BATCH = 5;

/**
 * Makes any still-public CV private, keeping its id so application records
 * don't change. Safe to run repeatedly: moved files drop out of the listing.
 */
export async function secureOldCvs(deadline: number): Promise<{ moved: number; failed: number; done: boolean }> {
  let moved = 0;
  let failed = 0;
  let cursor: string | undefined;
  do {
    const page = await cloudinary.api.resources({
      resource_type: "raw",
      type: "upload",
      max_results: 500,
      ...(cursor && { next_cursor: cursor }),
    });
    const ids = (page.resources as { public_id: string }[]).map((r) => r.public_id).filter(isCvName);
    for (let i = 0; i < ids.length; i += BATCH) {
      if (Date.now() > deadline) return { moved, failed, done: false };
      const results = await Promise.allSettled(
        ids.slice(i, i + BATCH).map((id) =>
          cloudinary.uploader.rename(id, id, {
            resource_type: "raw",
            type: "upload",
            to_type: CV_TYPE,
            invalidate: true, // drop copies cached at the old public URL
          })
        )
      );
      for (const r of results) {
        if (r.status === "fulfilled") moved++;
        else {
          failed++;
          console.error("[secure-cvs] move failed:", (r.reason as { message?: string })?.message ?? r.reason);
        }
      }
    }
    cursor = page.next_cursor;
  } while (cursor);
  return { moved, failed, done: failed === 0 };
}
