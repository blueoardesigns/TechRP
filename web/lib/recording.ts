// web/lib/recording.ts
//
// Recordings live in our own R2 bucket (Vapi custom storage). Vapi's
// /mono-recording endpoint redirects to an *unsigned* R2 URL, which the browser
// cannot read — R2 requires SigV4 on every object read and returns an
// InvalidArgument/Authorization XML error instead of audio. So we read the
// object location from the call artifact and presign it ourselves.
//
// This module holds no authorization logic on purpose: callers decide who may
// see a recording. /api/recording checks session ownership;
// /api/share/[token]/recording checks a review-mode share token.
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/** Playback links are short-lived; long enough to start and scrub a long call. */
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export type RecordingResult =
  | { ok: true; url: string }
  | { ok: false; status: number; error: string };

/**
 * Turn a Vapi-reported recording URL into an R2 object key.
 *
 * Vapi stores the object at the bucket root, so the key is just the path. Some
 * responses include the bucket as the first segment — strip it when present so
 * both shapes resolve to the same key.
 */
export function objectKeyFromUrl(rawUrl: string, bucket: string): string | null {
  try {
    const { pathname } = new URL(rawUrl);
    const key = decodeURIComponent(pathname.replace(/^\/+/, ''));
    if (!key) return null;
    return key.startsWith(`${bucket}/`) ? key.slice(bucket.length + 1) : key;
  } catch {
    return null;
  }
}

export async function resolveRecordingUrl(vapiCallId: string): Promise<RecordingResult> {
  if (!process.env.VAPI_API_KEY) {
    return { ok: false, status: 500, error: 'VAPI_API_KEY is not configured' };
  }

  const callRes = await fetch(`https://api.vapi.ai/call/${vapiCallId}`, {
    headers: { Authorization: `Bearer ${process.env.VAPI_API_KEY}` },
  });
  if (!callRes.ok) {
    console.error('Vapi call lookup failed:', callRes.status, callRes.statusText);
    return { ok: false, status: callRes.status, error: 'Failed to fetch recording from Vapi API' };
  }

  const call = await callRes.json();
  // Vapi populates these only once the recording has finished uploading.
  const recordingUrl: string | null =
    call?.artifact?.recording?.mono?.combinedUrl ?? call?.artifact?.recordingUrl ?? null;
  if (!recordingUrl) {
    return { ok: false, status: 404, error: 'Recording not available yet' };
  }

  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    console.error('R2 storage env vars are not configured');
    return { ok: false, status: 500, error: 'Recording storage is not configured' };
  }

  const key = objectKeyFromUrl(recordingUrl, R2_BUCKET);
  if (!key) {
    return { ok: false, status: 502, error: 'Recording location is unreadable' };
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });

  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }),
    { expiresIn: SIGNED_URL_TTL_SECONDS },
  );

  return { ok: true, url };
}
