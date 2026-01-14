import { getOrFetch } from '@/lib/cache'
import { supabase } from '@/lib/supabase/server'

const BASE_URL = 'https://hacker-news.firebaseio.com/v0'

export interface HNItem {
    id: number
    title: string
    url?: string
    score: number
    descendants: number // comment count
    time: number
    by: string
    type: string
}

/**
 * Fetches item details from HN API.
 */
async function fetchItem(id: number): Promise<HNItem | null> {
    try {
        const res = await fetch(`${BASE_URL}/item/${id}.json`)
        if (!res.ok) return null
        return res.json()
    } catch (e) {
        console.error(`Failed to fetch HN item ${id}`, e)
        return null
    }
}

/**
 * Scans top and new stories for niche keywords.
 * Returns only items that match.
 */
/**
 * Scans top and new stories for expanded keywords.
 * Returns only items that match providing strict filtering.
 */
export async function fetchHackerNewsItems(expandedKeywords: string[], negativeTerms: string[]): Promise<HNItem[]> {
    // Null safety - return empty if no keywords provided
    if (!expandedKeywords || expandedKeywords.length === 0) {
        return []
    }

    const primaryKey = expandedKeywords.slice(0, 3).join('-')
    const cacheKey = `hn:items:expanded:${primaryKey}`

    return getOrFetch<HNItem[]>(cacheKey, async () => {
        // 1. Fetch Top 100 + New 100 IDs
        const [topIdsRes, newIdsRes] = await Promise.all([
            fetch(`${BASE_URL}/topstories.json?limitToFirst=100&orderBy="$key"`).then(r => r.json()),
            fetch(`${BASE_URL}/newstories.json?limitToFirst=100&orderBy="$key"`).then(r => r.json())
        ])

        const allIds = Array.from(new Set([...(topIdsRes || []), ...(newIdsRes || [])])).slice(0, 150) // Limit total to scan

        // 2. Fetch Details in batches
        const items: HNItem[] = []
        const batchSize = 25
        for (let i = 0; i < allIds.length; i += batchSize) {
            const batch = allIds.slice(i, i + batchSize)
            const results = await Promise.all(batch.map(id => fetchItem(id as number)))
            items.push(...(results.filter(x => x !== null) as HNItem[]))
        }
        console.log(`[HackerNews] Fetched ${items.length} items from top/new stories`)

        // Extract all unique words from keywords (more lenient matching)
        const allWords = new Set<string>()
        expandedKeywords.forEach(kw => {
            kw.toLowerCase().split(/[\s_-]+/).forEach(word => {
                if (word.length > 2) allWords.add(word) // Words > 2 chars (lowered from 3)
            })
        })
        const keywordWords = Array.from(allWords)
        console.log(`[HackerNews] Matching any of: ${keywordWords.slice(0, 8).join(', ')}`)

        // 3. Filter by Keywords & Negative Terms
        const filtered = items.filter(item => {
            if (!item.title) return false
            const text = (item.title + (item.url || '')).toLowerCase()

            // Negative Check
            if (negativeTerms.some(term => text.includes(term))) return false

            // Positive Check - match at least 1 word for broad relevance
            const matchCount = keywordWords.filter(w => text.includes(w)).length
            return matchCount >= 1
        })

        console.log(`[HackerNews] After filtering: ${filtered.length} items matched (1+ keyword word)`)
        return filtered
    }, { ttlSeconds: 60 * 60 }) // Cache for 1 hour only as HN moves fast
}

/**
 * Persist items to Supabase.
 */
export async function upsertHNItems(items: HNItem[], nicheId?: string) {
    if (!nicheId || items.length === 0) return

    for (const item of items) {
        const { error } = await supabase
            .from('hn_items')
            .upsert({
                niche_id: nicheId,
                hn_id: item.id,
                title: item.title,
                url: item.url,
                score: item.score,
                descendants: item.descendants, // comments
                time_posted: new Date(item.time * 1000).toISOString()
            }, { onConflict: 'niche_id, hn_id' })

        if (error) console.error('HN Upsert error:', error)
    }
}

/**
 * Compute Discussion Depth Score.
 */
export async function computeDiscussionDepth(items: HNItem[], nicheId?: string) {
    // 1. Persist
    await upsertHNItems(items, nicheId)

    if (items.length === 0) {
        return {
            score: 0,
            metrics: { depth_weighted: 0, recurrence: 0, technicalness: 0 },
            top_items: []
        }
    }

    // 2. Metrics

    // Technicalness Proxy
    const techWords = ['api', 'benchmark', 'latency', 'open-source', 'self-host', 'dx', 'sdk', 'rust', 'wasm', 'linux', 'compiler', 'database', 'ai', 'llm', 'gpu', 'inference']
    const pctTechnical = items.filter(i => {
        const t = (i.title + (i.url || '')).toLowerCase()
        return techWords.some(w => t.includes(w))
    }).length / items.length

    // Depth Weighted
    // Weighted average of comments, where score acts as a "validity" multiplier
    const totalWeightedComments = items.reduce((sum, i) => {
        return sum + (i.descendants * Math.log1p(i.score))
    }, 0)
    const avgDepth = totalWeightedComments / items.length

    // Recurrence (Distinct Stems - approximated by unique titles that aren't identical)
    // Actually, distinct stories is just items.length here since we filtered by niche.
    // So "recurrence" is just density of matches.
    const recurrence = items.length

    // 3. Normalization & Scoring
    const normTech = Math.min(1, pctTechnical * 2) // 50% technical is max score
    const normDepth = Math.min(1, avgDepth / 50) // 50 weighted comments avg is max
    const normRecur = Math.min(1, recurrence / 5) // 5 matching stories in top 200 is high density

    const score = Math.round(
        (normDepth * 0.55 + normRecur * 0.25 + normTech * 0.20) * 100
    )

    // 4. Rank
    const rankedItems = items.sort((a, b) => b.score - a.score).slice(0, 8)

    return {
        score,
        metrics: {
            depth_weighted: Math.round(avgDepth * 100) / 100,
            recurrence: recurrence,
            technicalness: Math.round(pctTechnical * 100) / 100
        },
        top_items: rankedItems
    }
}
