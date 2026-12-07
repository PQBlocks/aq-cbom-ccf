// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * Validation result caching module.
 *
 * Provides an in-memory cache for validation results. The cache is keyed
 * by a hash of the BOM content, so identical inputs can skip re-validation
 * in batch operations. Cache entries include a timestamp for TTL-based
 * eviction when needed.
 *
 * The cache is intentionally simple: it does not persist to disk, does
 * not support distributed entries, and does not handle cache stampedes.
 * These limitations are by design: validation is fast enough that caching
 * is a performance optimisation, not a correctness requirement.
 */

import type { CcbomReport } from './types.ts';

/** An entry in the validation cache. */
export interface CacheEntry {
  /** The validation report result. */
  report: CcbomReport;
  /** Unix timestamp (seconds) when this entry was created. */
  timestamp: number;
  /** The hash string used as the cache key. */
  key: string;
}

/** A simple in-memory cache for validation results. */
export class ValidationCache {
  private readonly entries: Map<string, CacheEntry> = new Map();
  private readonly maxSize: number;
  private readonly ttlSeconds: number;

  /** Create a new cache.
   *
   * @param options Configuration options.
   *   - maxSize: maximum number of entries (default 100)
   *   - ttlSeconds: time-to-live in seconds (default 3600 = 1 hour)
   */
  constructor(options?: { maxSize?: number; ttlSeconds?: number }) {
    this.maxSize = options?.maxSize ?? 100;
    this.ttlSeconds = options?.ttlSeconds ?? 3600;
  }

  /** The number of entries currently in the cache. */
  get size(): number {
    return this.entries.size;
  }

  /** The maximum number of entries the cache can hold. */
  get capacity(): number {
    return this.maxSize;
  }

  /** The TTL in seconds for new entries. */
  get ttl(): number {
    return this.ttlSeconds;
  }

  /** Compute a cache key from a BOM input string.
   *
   * Uses a simple hash function for speed. Production use could swap
   * in a crypto-based hash for collision resistance.
   *
   * @param input The raw BOM JSON string.
   * @returns A hex-encoded hash string.
   */
  computeKey(input: string): string {
    // Simple FNV-1a hash for performance; acceptable for cache keys
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash.toString(16);
  }

  /** Retrieve a cached entry by key.
   *
   * Returns undefined if the key is missing or the entry has expired.
   *
   * @param key The cache key.
   * @returns The cached entry, or undefined.
   */
  get(key: string): CacheEntry | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;

    const now = Math.floor(Date.now() / 1000);
    if (now - entry.timestamp > this.ttlSeconds) {
      this.entries.delete(key);
      return undefined;
    }

    return entry;
  }

  /** Store a validation result in the cache.
   *
   * If the cache is full, the oldest entry is evicted.
   *
   * @param key The cache key.
   * @param report The validation result to cache.
   */
  set(key: string, report: CcbomReport): void {
    const now = Math.floor(Date.now() / 1000);

    // Evict oldest if at capacity
    if (this.entries.size >= this.maxSize) {
      let oldestKey: string | null = null;
      let oldestTs = Number.POSITIVE_INFINITY;
      for (const [k, e] of this.entries) {
        if (e.timestamp < oldestTs) {
          oldestTs = e.timestamp;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, {
      report,
      timestamp: now,
      key,
    });
  }

  /** Check if a key exists in the cache (and is not expired). */
  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  /** Remove a specific entry from the cache. */
  delete(key: string): boolean {
    return this.entries.delete(key);
  }

  /** Clear all entries from the cache. */
  clear(): void {
    this.entries.clear();
  }

  /** Remove all expired entries from the cache. Returns count of entries removed. */
  purgeExpired(): number {
    const now = Math.floor(Date.now() / 1000);
    let removed = 0;
    for (const [key, entry] of this.entries) {
      if (now - entry.timestamp > this.ttlSeconds) {
        this.entries.delete(key);
        removed++;
      }
    }
    return removed;
  }
}

/** Global singleton cache used by default by validateCBOM. */
let globalCache: ValidationCache | null = null;

/** Get (or create) the global validation cache.
 *
 * @param options Optional cache configuration.
 * @returns The global ValidationCache instance.
 */
export function getGlobalCache(options?: { maxSize?: number; ttlSeconds?: number }): ValidationCache {
  if (!globalCache) {
    globalCache = new ValidationCache(options);
  }
  return globalCache;
}

/** Clear the global cache. Primarily useful for tests. */
export function clearGlobalCache(): void {
  globalCache?.clear();
  globalCache = null;
}

/** Check if a BOM input is already cached.
 *
 * @param input The raw BOM JSON string.
 * @param cache Optional cache instance (uses global default if omitted).
 * @returns The cached report if present and valid, undefined otherwise.
 */
export function getCachedResult(
  input: string,
  cache?: ValidationCache,
): CcbomReport | undefined {
  const c = cache ?? getGlobalCache();
  const key = c.computeKey(input);
  const entry = c.get(key);
  return entry?.report;
}

/** Cache a BOM input with its validation result.
 *
 * @param input The raw BOM JSON string.
 * @param report The validation result.
 * @param cache Optional cache instance (uses global default if omitted).
 */
export function cacheResult(
  input: string,
  report: CcbomReport,
  cache?: ValidationCache,
): void {
  const c = cache ?? getGlobalCache();
  const key = c.computeKey(input);
  c.set(key, report);
}