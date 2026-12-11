import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const execFileAsync = promisify(execFile);

export interface PopplerTextResult {
  text: string;
  pages: number;
}

/**
 * Ekstraksi teks PDF memakai `pdftotext` (poppler) jika tersedia.
 * Mengembalikan null bila binary tidak ada / gagal / hasil kosong.
 */
export async function extractPdfTextWithPoppler(
  buffer: Buffer,
): Promise<PopplerTextResult | null> {
  let dir: string | null = null;
  try {
    dir = await mkdtemp(join(tmpdir(), 'ai-scoring-'));
    const pdfPath = join(dir, 'document.pdf');
    const txtPath = join(dir, 'document.txt');
    await writeFile(pdfPath, buffer);

    await execFileAsync(
      'pdftotext',
      ['-layout', '-enc', 'UTF-8', pdfPath, txtPath],
      { timeout: 60_000, maxBuffer: 32 * 1024 * 1024 },
    );

    const text = (await readFile(txtPath, 'utf8')).trim();
    if (!text) return null;

    let pages = 1;
    try {
      const info = await execFileAsync('pdfinfo', [pdfPath], {
        timeout: 20_000,
      });
      const match = info.stdout.match(/^Pages:\s+(\d+)/m);
      if (match) pages = Number(match[1]);
    } catch {
      // Abaikan: jumlah halaman hanya informasi tambahan.
    }

    return { text, pages };
  } catch {
    return null;
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Render halaman PDF menjadi PNG (base64) memakai `pdftoppm` (poppler)
 * agar model vision bisa membaca halaman yang teksnya tidak terekstrak.
 * Mengembalikan array data URL PNG, satu per halaman.
 */
export async function renderPdfPages(
  buffer: Buffer,
  maxPages: number,
): Promise<string[]> {
  let dir: string | null = null;
  try {
    dir = await mkdtemp(join(tmpdir(), 'ai-scoring-pages-'));
    const pdfPath = join(dir, 'document.pdf');
    await writeFile(pdfPath, buffer);

    const limit = Math.max(1, Math.min(maxPages, 30));
    await execFileAsync(
      'pdftoppm',
      ['-png', '-r', '150', '-f', '1', '-l', String(limit), pdfPath, join(dir, 'page')],
      { timeout: 120_000, maxBuffer: 32 * 1024 * 1024 },
    );

    const files = (await readdir(dir))
      .filter((name) => name.startsWith('page') && name.endsWith('.png'))
      .sort();

    const pages: string[] = [];
    for (const file of files) {
      const png = await readFile(join(dir, file));
      pages.push(`data:image/png;base64,${png.toString('base64')}`);
    }
    return pages;
  } catch {
    return [];
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function hasPoppler(): Promise<boolean> {
  try {
    await execFileAsync('pdftotext', ['-v'], { timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}
