import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { InventoryDatabase } from '../src/types/inventory';
import { normalizeLinks } from './operations';
import { createSeed } from './seed';
import { parseDatabase, ValidationError } from './validate';

const DAILY_BACKUPS_KEPT = 30;
const IMPORT_BACKUPS_KEPT = 5;

function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function hasCode(error: unknown, ...codes: string[]): boolean {
  return codes.includes((error as NodeJS.ErrnoException | undefined)?.code ?? '');
}

/** Writes a sibling temp file, flushes it, then renames it over the target. */
export async function writeFileAtomic(target: string, contents: string): Promise<void> {
  const temp = `${target}.${process.pid}.tmp`;
  try {
    const handle = await fs.open(temp, 'w');
    try {
      await handle.writeFile(contents, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    for (let attempt = 1; ; attempt++) {
      try {
        await fs.rename(temp, target);
        return;
      } catch (error) {
        // On Windows an antivirus scan or open editor can briefly lock the target.
        if (attempt >= 6 || !hasCode(error, 'EPERM', 'EACCES', 'EBUSY')) throw error;
        await new Promise((resolve) => setTimeout(resolve, attempt * 40));
      }
    }
  } catch (error) {
    await fs.rm(temp, { force: true });
    throw error;
  }
}

export class InventoryStore {
  readonly file: string;
  readonly backupDir: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(dataDir: string, private readonly now: () => Date = () => new Date()) {
    this.file = path.join(dataDir, 'inventory.json');
    this.backupDir = path.join(dataDir, 'backups');
  }

  /** Runs jobs one at a time so two quick saves can never overwrite each other. */
  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const result = this.queue.then(job);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async load(): Promise<InventoryDatabase> {
    let raw: string;
    try {
      raw = await fs.readFile(this.file, 'utf8');
    } catch (error) {
      if (!hasCode(error, 'ENOENT')) throw error;
      const seed = createSeed(this.now());
      await this.save(seed);
      return seed;
    }
    // A damaged file is reported, never replaced: the user's data may still be recoverable.
    try {
      const db = parseDatabase(JSON.parse(raw.replace(/^\uFEFF/, '')));
      normalizeLinks(db);
      return db;
    } catch (error) {
      if (!(error instanceof SyntaxError) && !(error instanceof ValidationError)) throw error;
      throw new Error(`Cannot read ${this.file}: ${error.message}. Fix the file or restore one from ${this.backupDir}.`);
    }
  }

  private async save(db: InventoryDatabase): Promise<void> {
    await fs.mkdir(this.backupDir, { recursive: true });
    await writeFileAtomic(this.file, `${JSON.stringify(db, null, 2)}\n`);
  }

  private async backup(name: string, pattern: RegExp, keep: number): Promise<void> {
    await fs.mkdir(this.backupDir, { recursive: true });
    const target = path.join(this.backupDir, name);
    const exists = await fs.access(target).then(() => true, () => false);
    if (!exists) await writeFileAtomic(target, await fs.readFile(this.file, 'utf8'));
    const old = (await fs.readdir(this.backupDir)).filter((file) => pattern.test(file)).sort().slice(0, -keep);
    await Promise.all(old.map((file) => fs.rm(path.join(this.backupDir, file), { force: true })));
  }

  /** Snapshots the data as it stood before the day's first change, so that day can be undone. */
  private backupDaily(): Promise<void> {
    return this.backup(`inventory-${localDay(this.now())}.json`, /^inventory-\d{4}-\d{2}-\d{2}\.json$/, DAILY_BACKUPS_KEPT);
  }

  read(): Promise<InventoryDatabase> {
    return this.enqueue(() => this.load());
  }

  update<T>(change: (db: InventoryDatabase) => T): Promise<{ result: T; db: InventoryDatabase }> {
    return this.enqueue(async () => {
      const db = await this.load();
      const result = change(db);
      db.updatedAt = this.now().toISOString();
      await this.backupDaily();
      await this.save(db);
      return { result, db };
    });
  }

  /**
   * Replaces everything. The current file is always kept as a before-import copy, damaged or not, but
   * only readable data may become the daily backup: that is the file people restore from.
   */
  replace(input: unknown): Promise<InventoryDatabase> {
    return this.enqueue(async () => {
      const db = parseDatabase(input);
      normalizeLinks(db);
      db.updatedAt = this.now().toISOString();
      const exists = await fs.access(this.file).then(() => true, () => false);
      if (exists) {
        const readable = await this.load().then(() => true, () => false);
        if (readable) await this.backupDaily();
        const stamp = this.now().toISOString().replace(/[:.]/g, '-');
        await this.backup(`before-import-${stamp}.json`, /^before-import-.*\.json$/, IMPORT_BACKUPS_KEPT);
      }
      await this.save(db);
      return db;
    });
  }
}
