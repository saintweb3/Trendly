import { supabase } from './supabase/server'

interface CacheOptions {
    ttlSeconds?: number // Default: 21600 (6 hours)
}

/**
 * Gets data from the 'api_cache' table if it exists and is fresh.
 * Otherwise, executes the fetcher function, caches the result, and returns it.
 */
export async function getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: CacheOptions = {}
): Promise<T> {
    const ttl = options.ttlSeconds ?? 6 * 60 * 60 // 6 hours

    // 1. Try to get from cache
    const { data: cached } = await supabase
        .from('api_cache')
        .select('value, created_at')
        .eq('key', key)
        .single()

    if (cached) {
        const ageSeconds = (Date.now() - new Date(cached.created_at).getTime()) / 1000
        if (ageSeconds < ttl) {
            console.log(`[CACHE] Hit: ${key}`)
            return cached.value as T
        }
        console.log(`[CACHE] Stale: ${key} (Age: ${Math.round(ageSeconds)}s)`)
    } else {
        console.log(`[CACHE] Miss: ${key}`)
    }

    // 2. Fetch fresh data
    let freshData: T
    try {
        freshData = await fetcher()
    } catch (err) {
        console.error(`[CACHE] Fetch failed for ${key}:`, err)
        if (cached) {
            console.warn(`[CACHE] Returning stale data for ${key} due to fetch error`)
            return cached.value as T
        }
        throw err
    }

    // 3. Upsert into cache
    // We use upsert to handle race conditions gracefully-ish (last write wins)
    const { error } = await supabase
        .from('api_cache')
        .upsert(
            {
                key,
                value: freshData as unknown as Record<string, unknown>, // Cast to satisfy Supabase JSON type if strict
                created_at: new Date().toISOString() // Update timestamp to now
            },
            { onConflict: 'key' }
        )

    if (error) {
        console.error(`[CACHE] Failed to write to cache for ${key}:`, error)
    }

    return freshData
}
