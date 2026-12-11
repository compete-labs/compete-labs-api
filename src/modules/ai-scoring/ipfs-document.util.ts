const SUPPORTED_IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

export function normalizeIpfsCid(documentCid: string): string {
  let cid = (documentCid || '').trim();
  if (cid.startsWith('ipfs://')) cid = cid.slice('ipfs://'.length);
  if (cid.startsWith('/ipfs/')) cid = cid.slice('/ipfs/'.length);
  // document_cid bisa berupa URL gateway penuh: http(s)://host/ipfs/<cid>
  const gatewayMatch = cid.match(/\/ipfs\/([^/?#]+)/i);
  if (gatewayMatch) cid = gatewayMatch[1];
  return cid.replace(/^\/+/, '');
}

export function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test((value || '').trim());
}

function detectMime(buffer: Buffer): string {
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg';
  if (
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return 'application/octet-stream';
}

export function isSupportedMime(mime: string): boolean {
  return (
    mime === 'application/pdf' ||
    Object.values(SUPPORTED_IMAGE_TYPES).includes(mime)
  );
}

/**
 * Ambil dokumen submission dari IPFS. `documentCid` boleh berupa:
 * - CID mentah (`Qm...` / `bafy...`)
 * - URI `ipfs://<cid>`
 * - URL gateway (`http(s)://host/ipfs/<cid>`)
 * - URL http(s) biasa (diunduh langsung)
 * IPFS service fetch endpoint (/api/ipfs/<cid>) dipakai sebagai sumber utama.
 */
export async function fetchIpfsDocument(documentCid: string): Promise<{
  buffer: Buffer;
  mime: string;
  cid: string;
}> {
  const rawInput = (documentCid || '').trim();
  const cid = normalizeIpfsCid(rawInput);
  if (!rawInput) {
    throw new Error('document_cid is empty');
  }

  // IPFS service base URL. If it already points at /api/ipfs, use it as-is;
  // otherwise append the endpoint. Fetch endpoint: /api/ipfs/<cid>.
  const baseUrl = (
    process.env.IPFS_BASE_URL || 'http://localhost:8003'
  ).replace(/\/$/, '');
  const gatewayBase = baseUrl.endsWith('/api/ipfs')
    ? baseUrl
    : `${baseUrl}/api/ipfs`;

  let buffer: Buffer | null = null;
  const errors: string[] = [];

  // URL http(s) non-IPFS (mis. CDN / signed URL): unduh langsung.
  if (isHttpUrl(rawInput) && !/\/ipfs\//i.test(rawInput)) {
    try {
      const res = await fetch(rawInput, {
        signal: AbortSignal.timeout(60_000),
      });
      if (res.ok) {
        buffer = Buffer.from(await res.arrayBuffer());
      } else {
        errors.push(`Direct URL HTTP ${res.status}`);
      }
    } catch (error: any) {
      errors.push(`Direct URL failed: ${error?.message || error}`);
    }
  }

  if (!buffer && cid) {
    try {
      const res = await fetch(`${gatewayBase}/${encodeURIComponent(cid)}`, {
        signal: AbortSignal.timeout(60_000),
      });
      if (res.ok) {
        buffer = Buffer.from(await res.arrayBuffer());
      } else {
        errors.push(`IPFS service HTTP ${res.status}`);
      }
    } catch (error: any) {
      errors.push(`IPFS service failed: ${error?.message || error}`);
    }
  }

  if (!buffer || buffer.length === 0) {
    throw new Error(
      `Unable to fetch document_cid ${rawInput} from IPFS (${errors.join('; ')})`,
    );
  }

  return { buffer, mime: detectMime(buffer), cid: cid || rawInput };
}
