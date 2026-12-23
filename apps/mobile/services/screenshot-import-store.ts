import type { SQLiteDatabase } from 'expo-sqlite';
import { getDatabase } from './database';
import type { ImportAsset, ImportItem, ImportMeta, PhotoScope } from './screenshot-import';

export async function openScreenshotImportStore(userId: string) {
  const db = await getDatabase();
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS screenshot_import_queue (
      asset_id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, status TEXT NOT NULL,
      attempts INTEGER NOT NULL, capture_id INTEGER NULL
    );
    CREATE TABLE IF NOT EXISTS screenshot_import_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  // The local database is shared by every account on the device.
  const prefix = encodeURIComponent(userId) + ':';
  const put = (tx: SQLiteDatabase, key: string, value: string | number) =>
    tx.runAsync(
      'INSERT OR REPLACE INTO screenshot_import_meta (key, value) VALUES (?, ?)',
      prefix + key,
      String(value),
    );
  return {
    async readMeta(): Promise<ImportMeta> {
      const rows = await db.getAllAsync<{ key: string; value: string }>(
        'SELECT substr(key, length(?) + 1) AS key, value FROM screenshot_import_meta WHERE instr(key, ?) = 1',
        prefix,
        prefix,
      );
      const values = Object.fromEntries(rows.map((row) => [row.key, row.value]));
      return {
        page: values.page || undefined,
        highWater: Number(values.high_water || 0),
        scope:
          values.scope === 'selected' || values.scope === 'screenshots' || values.scope === 'photos'
            ? values.scope
            : undefined,
        enabled: values.enabled === '1',
        paused: values.paused === '1',
        cursor: values.cursor === undefined ? null : Number(values.cursor),
        dailyKey: values.daily_key ?? '',
        dailyCount: Number(values.daily_count ?? 0),
      };
    },
    async configure(scope: PhotoScope, start: number) {
      await db.withExclusiveTransactionAsync(async (tx) => {
        // Keep completed IDs for deduplication. An old pending item must never cross consent boundaries.
        await tx.runAsync(
          "UPDATE screenshot_import_queue SET status = 'retired' WHERE instr(asset_id, ?) = 1 AND status IN ('pending','failed')",
          prefix,
        );
        await put(tx, 'page', '');
        await put(tx, 'high_water', 0);
        await put(tx, 'scope', scope);
        await put(tx, 'cursor', start);
        await put(tx, 'enabled', Number(scope !== 'selected'));
        await put(tx, 'paused', 0);
      });
    },
    async reviewed(id: string) {
      await db.runAsync(
        "UPDATE screenshot_import_queue SET status = 'done' WHERE asset_id = ? AND status = 'pending'",
        prefix + id,
      );
    },
    async setFlag(key: 'enabled' | 'paused', value: boolean) {
      await put(db, key, Number(value));
    },
    async enqueue(assets: ImportAsset[], cursor: number, page = '', highWater = 0): Promise<number> {
      let inserted = 0;
      await db.withExclusiveTransactionAsync(async (tx) => {
        for (const asset of assets) {
          const result = await tx.runAsync(
            "INSERT INTO screenshot_import_queue (asset_id, created_at, status, attempts) VALUES (?, ?, 'pending', 0) ON CONFLICT(asset_id) DO UPDATE SET status = 'pending', attempts = 0 WHERE status = 'retired'",
            prefix + asset.id,
            asset.creationTime,
          );
          inserted += result.changes;
        }
        await put(tx, 'page', page);
        await put(tx, 'high_water', highWater);
        await put(tx, 'cursor', cursor);
      });
      return inserted;
    },
    openItems(): Promise<ImportItem[]> {
      return db.getAllAsync<ImportItem>(
        `
        SELECT substr(asset_id, length(?) + 1) AS id, created_at AS creationTime, status, attempts
        FROM screenshot_import_queue WHERE instr(asset_id, ?) = 1 AND status IN ('pending','failed')
        ORDER BY created_at, asset_id`,
        prefix,
        prefix,
      );
    },
    async record(item: ImportItem, dayKey: string) {
      await db.withExclusiveTransactionAsync(async (tx) => {
        const updated = await tx.runAsync(
          "UPDATE screenshot_import_queue SET status = ?, attempts = ? WHERE asset_id = ? AND status = 'pending'",
          item.status,
          item.attempts,
          prefix + item.id,
        );
        if (item.status !== 'done' || !updated.changes) return;
        await tx.runAsync(
          `
          INSERT OR REPLACE INTO screenshot_import_meta (key, value)
          VALUES (?, 1 + COALESCE((
            SELECT CAST(count.value AS INTEGER) FROM screenshot_import_meta AS count
            JOIN screenshot_import_meta AS day ON day.key = ? AND day.value = ?
            WHERE count.key = ?
          ), 0))`,
          prefix + 'daily_count',
          prefix + 'daily_key',
          dayKey,
          prefix + 'daily_count',
        );
        await put(tx, 'daily_key', dayKey);
      });
    },
    async retryFailed() {
      await db.runAsync(
        "UPDATE screenshot_import_queue SET status = 'pending', attempts = 0 WHERE instr(asset_id, ?) = 1 AND status = 'failed'",
        prefix,
      );
    },
  };
}

export type ScreenshotImportStore = Awaited<ReturnType<typeof openScreenshotImportStore>>;
