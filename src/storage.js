import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

function occurrenceKey(row) {
  return `${row.guildId}:${row.messageId}:${row.normalizedUrl}`;
}

class JsonStorage {
  constructor(file) {
    this.file = file;
    this.rows = [];
    this.guildSettings = {};
    this.channelSettings = {};
    this.backfillStates = {};
    this.writeQueue = Promise.resolve();
    this.batchDepth = 0;
    this.batchDirty = false;
  }

  async init() {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    try {
      const parsed = JSON.parse(await fs.readFile(this.file, 'utf8'));
      this.rows = Array.isArray(parsed.rows) ? parsed.rows : [];
      this.guildSettings = parsed.guildSettings ?? {};
      this.channelSettings = parsed.channelSettings ?? {};
      this.backfillStates = parsed.backfillStates ?? {};
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  async beginBatch() { this.batchDepth += 1; }

  async endBatch() {
    this.batchDepth = Math.max(0, this.batchDepth - 1);
    if (this.batchDepth === 0 && this.batchDirty) {
      this.batchDirty = false;
      await this.persist();
    }
  }

  async persist() {
    if (this.batchDepth > 0) { this.batchDirty = true; return; }
    const snapshot = JSON.stringify({
      rows: this.rows,
      guildSettings: this.guildSettings,
      channelSettings: this.channelSettings,
      backfillStates: this.backfillStates
    }, null, 2);
    // A failed write must not poison every later write.
    this.writeQueue = this.writeQueue.catch(() => {}).then(async () => {
      const temp = `${this.file}.tmp`;
      await fs.writeFile(temp, snapshot, 'utf8');
      await fs.rename(temp, this.file);
    });
    await this.writeQueue;
  }

  async findEarliest(guildId, normalizedUrl, excludeMessageId = null) {
    return this.rows
      .filter((row) => row.guildId === guildId && row.normalizedUrl === normalizedUrl && row.messageId !== excludeMessageId)
      .sort((a, b) => a.createdAt - b.createdAt)[0] ?? null;
  }

  async countOccurrences(guildId, normalizedUrl) {
    return this.rows.filter((row) => row.guildId === guildId && row.normalizedUrl === normalizedUrl).length;
  }

  async findRecentOccurrence(guildId, channelId, normalizedUrl, notBefore, excludeMessageId = null) {
    return this.rows
      .filter((row) => row.guildId === guildId && row.channelId === channelId
        && row.normalizedUrl === normalizedUrl && row.createdAt >= notBefore
        && row.messageId !== excludeMessageId)
      .sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;
  }

  async transferOccurrence(guildId, fromMessageId, normalizedUrl, replacement) {
    const row = this.rows.find((item) => item.guildId === guildId
      && item.messageId === fromMessageId && item.normalizedUrl === normalizedUrl);
    if (!row) return null;
    row.messageId = replacement.messageId;
    row.channelId = replacement.channelId;
    row.originalUrl = replacement.originalUrl;
    await this.persist();
    return row;
  }

  async addOccurrence(row) {
    const key = occurrenceKey(row);
    if (this.rows.some((existing) => occurrenceKey(existing) === key)) return false;
    this.rows.push(row);
    await this.persist();
    return true;
  }

  async getMessageLinks(guildId, messageId) {
    return this.rows.filter((row) => row.guildId === guildId && row.messageId === messageId);
  }

  async removeMessageOccurrences(guildId, messageId) {
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => !(row.guildId === guildId && row.messageId === messageId));
    if (this.rows.length !== before) await this.persist();
    return before - this.rows.length;
  }

  async forget(guildId, normalizedUrl) {
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => !(row.guildId === guildId && row.normalizedUrl === normalizedUrl));
    if (this.rows.length !== before) await this.persist();
    return before - this.rows.length;
  }

  async stats(guildId) {
    const rows = this.rows.filter((row) => row.guildId === guildId);
    return {
      occurrences: rows.length,
      uniqueLinks: new Set(rows.map((row) => row.normalizedUrl)).size
    };
  }

  async ping() { return true; }

  async getGuildSettings(guildId) { return this.guildSettings[guildId] ?? null; }
  async saveGuildSettings(guildId, settings) {
    this.guildSettings[guildId] = settings;
    await this.persist();
    return settings;
  }
  async getChannelSettings(guildId, channelId) {
    return this.channelSettings[`${guildId}:${channelId}`] ?? null;
  }
  async saveChannelSettings(guildId, channelId, settings) {
    this.channelSettings[`${guildId}:${channelId}`] = settings;
    await this.persist();
    return settings;
  }
  async deleteChannelSettings(guildId, channelId) {
    delete this.channelSettings[`${guildId}:${channelId}`];
    await this.persist();
  }
  async getBackfillState(guildId, channelId) {
    return this.backfillStates[`${guildId}:${channelId}`] ?? null;
  }
  async saveBackfillState(guildId, channelId, state) {
    this.backfillStates[`${guildId}:${channelId}`] = state;
    await this.persist();
    return state;
  }
  async removeMessageLinks(guildId, messageId, normalizedUrls) {
    const targets = new Set(normalizedUrls);
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => !(
      row.guildId === guildId && row.messageId === messageId && targets.has(row.normalizedUrl)
    ));
    if (this.rows.length !== before) await this.persist();
    return before - this.rows.length;
  }

  async close() {
    await this.writeQueue;
  }
}


export function buildPostgresConfig(connectionString, { verifyCertificate = false } = {}) {
  const url = new URL(connectionString);
  const sslMode = url.searchParams.get('sslmode');
  // Altare provides sslmode=require with a self-signed certificate chain.
  // node-postgres treats sslmode=require as verify-full and that URL option
  // overrides an explicit ssl object, so remove it and configure TLS here.
  // Encryption stays on; only CA verification is relaxed for Altare.
  url.searchParams.delete('sslmode');
  url.searchParams.delete('uselibpqcompat');
  return {
    connectionString: url.toString(),
    ssl: sslMode === 'disable' ? false : { rejectUnauthorized: verifyCertificate },
    max: 5
  };
}

class PostgresStorage {
  constructor(connectionString, options) {
    this.pool = new pg.Pool(buildPostgresConfig(connectionString, options));
  }

  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS link_occurrences (
        guild_id TEXT NOT NULL,
        normalized_url TEXT NOT NULL,
        original_url TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        author_id TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        is_backfill BOOLEAN NOT NULL DEFAULT FALSE,
        author_name TEXT,
        PRIMARY KEY (guild_id, message_id, normalized_url)
      );
      ALTER TABLE link_occurrences ADD COLUMN IF NOT EXISTS author_name TEXT;
      CREATE INDEX IF NOT EXISTS link_occurrences_lookup
        ON link_occurrences (guild_id, normalized_url, created_at);
      CREATE TABLE IF NOT EXISTS guild_settings (
        guild_id TEXT PRIMARY KEY,
        settings JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS channel_settings (
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        settings JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (guild_id, channel_id)
      );
      CREATE TABLE IF NOT EXISTS backfill_states (
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        state JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (guild_id, channel_id)
      );
    `);
  }

  mapRow(row) {
    if (!row) return null;
    return {
      guildId: row.guild_id,
      normalizedUrl: row.normalized_url,
      originalUrl: row.original_url,
      channelId: row.channel_id,
      messageId: row.message_id,
      authorId: row.author_id,
      createdAt: Number(row.created_at),
      isBackfill: row.is_backfill,
      authorName: row.author_name ?? null
    };
  }

  async findEarliest(guildId, normalizedUrl, excludeMessageId = null) {
    const { rows } = await this.pool.query(
      `SELECT * FROM link_occurrences
       WHERE guild_id = $1 AND normalized_url = $2 AND ($3::text IS NULL OR message_id <> $3)
       ORDER BY created_at ASC LIMIT 1`,
      [guildId, normalizedUrl, excludeMessageId]
    );
    return this.mapRow(rows[0]);
  }

  async countOccurrences(guildId, normalizedUrl) {
    const { rows } = await this.pool.query(
      'SELECT COUNT(*)::int AS count FROM link_occurrences WHERE guild_id = $1 AND normalized_url = $2',
      [guildId, normalizedUrl]
    );
    return rows[0].count;
  }

  async findRecentOccurrence(guildId, channelId, normalizedUrl, notBefore, excludeMessageId = null) {
    const { rows } = await this.pool.query(
      `SELECT * FROM link_occurrences
       WHERE guild_id = $1 AND channel_id = $2 AND normalized_url = $3
         AND created_at >= $4 AND ($5::text IS NULL OR message_id <> $5)
       ORDER BY created_at DESC LIMIT 1`,
      [guildId, channelId, normalizedUrl, notBefore, excludeMessageId]
    );
    return this.mapRow(rows[0]);
  }

  async transferOccurrence(guildId, fromMessageId, normalizedUrl, replacement) {
    const { rows } = await this.pool.query(
      `UPDATE link_occurrences
       SET message_id = $4, channel_id = $5, original_url = $6
       WHERE guild_id = $1 AND message_id = $2 AND normalized_url = $3
       RETURNING *`,
      [guildId, fromMessageId, normalizedUrl, replacement.messageId, replacement.channelId, replacement.originalUrl]
    );
    return this.mapRow(rows[0]);
  }

  async addOccurrence(row) {
    const result = await this.pool.query(
      `INSERT INTO link_occurrences
        (guild_id, normalized_url, original_url, channel_id, message_id, author_id, created_at, is_backfill, author_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT DO NOTHING`,
      [row.guildId, row.normalizedUrl, row.originalUrl, row.channelId, row.messageId, row.authorId, row.createdAt, Boolean(row.isBackfill), row.authorName ?? null]
    );
    return result.rowCount > 0;
  }

  async getMessageLinks(guildId, messageId) {
    const { rows } = await this.pool.query(
      'SELECT * FROM link_occurrences WHERE guild_id = $1 AND message_id = $2',
      [guildId, messageId]
    );
    return rows.map((row) => this.mapRow(row));
  }

  async removeMessageOccurrences(guildId, messageId) {
    const result = await this.pool.query(
      'DELETE FROM link_occurrences WHERE guild_id = $1 AND message_id = $2',
      [guildId, messageId]
    );
    return result.rowCount;
  }

  async forget(guildId, normalizedUrl) {
    const result = await this.pool.query(
      'DELETE FROM link_occurrences WHERE guild_id = $1 AND normalized_url = $2',
      [guildId, normalizedUrl]
    );
    return result.rowCount;
  }

  async stats(guildId) {
    const { rows } = await this.pool.query(
      `SELECT COUNT(*)::int AS occurrences,
              COUNT(DISTINCT normalized_url)::int AS unique_links
       FROM link_occurrences WHERE guild_id = $1`,
      [guildId]
    );
    return { occurrences: rows[0].occurrences, uniqueLinks: rows[0].unique_links };
  }

  async ping() {
    await this.pool.query('SELECT 1');
    return true;
  }

  async getGuildSettings(guildId) {
    const { rows } = await this.pool.query('SELECT settings FROM guild_settings WHERE guild_id = $1', [guildId]);
    return rows[0]?.settings ?? null;
  }
  async saveGuildSettings(guildId, settings) {
    await this.pool.query(
      `INSERT INTO guild_settings (guild_id, settings, updated_at) VALUES ($1,$2,now())
       ON CONFLICT (guild_id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = now()`,
      [guildId, settings]
    );
    return settings;
  }
  async getChannelSettings(guildId, channelId) {
    const { rows } = await this.pool.query(
      'SELECT settings FROM channel_settings WHERE guild_id = $1 AND channel_id = $2',
      [guildId, channelId]
    );
    return rows[0]?.settings ?? null;
  }
  async saveChannelSettings(guildId, channelId, settings) {
    await this.pool.query(
      `INSERT INTO channel_settings (guild_id, channel_id, settings, updated_at) VALUES ($1,$2,$3,now())
       ON CONFLICT (guild_id, channel_id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = now()`,
      [guildId, channelId, settings]
    );
    return settings;
  }
  async deleteChannelSettings(guildId, channelId) {
    await this.pool.query('DELETE FROM channel_settings WHERE guild_id = $1 AND channel_id = $2', [guildId, channelId]);
  }
  async getBackfillState(guildId, channelId) {
    const { rows } = await this.pool.query(
      'SELECT state FROM backfill_states WHERE guild_id = $1 AND channel_id = $2',
      [guildId, channelId]
    );
    return rows[0]?.state ?? null;
  }
  async saveBackfillState(guildId, channelId, state) {
    await this.pool.query(
      `INSERT INTO backfill_states (guild_id, channel_id, state, updated_at) VALUES ($1,$2,$3,now())
       ON CONFLICT (guild_id, channel_id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [guildId, channelId, state]
    );
    return state;
  }
  async removeMessageLinks(guildId, messageId, normalizedUrls) {
    if (!normalizedUrls.length) return 0;
    const result = await this.pool.query(
      'DELETE FROM link_occurrences WHERE guild_id = $1 AND message_id = $2 AND normalized_url = ANY($3::text[])',
      [guildId, messageId, normalizedUrls]
    );
    return result.rowCount;
  }

  async close() {
    await this.pool.end();
  }
}

export function createStorage(env = process.env) {
  if (env.DATABASE_URL) return new PostgresStorage(env.DATABASE_URL, {
    verifyCertificate: env.DATABASE_SSL_VERIFY === 'true'
  });
  return new JsonStorage(env.DATA_FILE || './data/links.json');
}
