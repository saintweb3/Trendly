import { getOrFetch } from '@/lib/cache'
import { supabase } from '@/lib/supabase/server'

const PH_TOKEN = process.env.PRODUCTHUNT_TOKEN
const GRAPHQL_URL = 'https://api.producthunt.com/v2/api/graphql'

if (!PH_TOKEN) {
    console.warn('PRODUCTHUNT_TOKEN is missing. data will be empty.')
}

export interface PHPost {
    id: string
    name: string
    tagline: string
    url: string
    votesCount: number
    commentsCount: number
    createdAt: string
    topics: { edges: { node: { name: string, slug: string } }[] }
}

interface PHResponseEdge {
    node: PHPost
}

/**
 * Jaccard Similarity between two strings (tokenized).
 */
function getJaccardSimilarity(str1: string, str2: string): number {
    const tokenize = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2))
    const s1 = tokenize(str1)
    const s2 = tokenize(str2)

    const intersection = new Set(Array.from(s1).filter(x => s2.has(x)))
    const union = new Set([...Array.from(s1), ...Array.from(s2)])

    if (union.size === 0) return 0
    return intersection.size / union.size
}

/**
 * Fetches recent posts from Product Hunt and filters by expanded keywords.
 */
/**
 * Fetches recent posts from Product Hunt with Complexity Safety.
 */
export async function fetchProductHuntPosts(expandedKeywords: string[], negativeTerms: string[], timeframeDays: number = 30): Promise<PHPost[]> {
    // Generate a unique cache key based on the primary keywords
    const primaryKey = expandedKeywords.slice(0, 3).join('-')
    const cacheKey = `ph:posts:simple:${primaryKey}:${timeframeDays}`

    return getOrFetch<PHPost[]>(cacheKey, async () => {
        let topicSlug = 'tech'
        const combined = expandedKeywords.join(' ').toLowerCase()
        if (combined.includes('ai') || combined.includes('intelligence')) topicSlug = 'artificial-intelligence'

        // 1. Complexity-Safe Query Construction
        // We remove deep nesting and reduce counts to stay under 500k complexity points.
        const executeQuery = async (limit: number) => {
            const query = `
            {
              posts(topic: "${topicSlug}", order: NEWEST, first: ${limit}) {
                edges {
                  node {
                    id
                    name
                    tagline
                    url
                    votesCount
                    commentsCount
                    createdAt
                    topics {
                        edges {
                            node {
                                name
                            }
                        }
                    }
                  }
                }
              }
            }
            `
            return fetch(GRAPHQL_URL, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${PH_TOKEN}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({ query })
            })
        }

        // 2. Attempt Fetch with Fallback
        let res: Response
        let json: { data?: { posts?: { edges?: PHResponseEdge[] } }, errors?: unknown[] }

        try {
            // Attempt 1: 20 items (Standard)
            res = await executeQuery(20)
            if (!res.ok) throw new Error(await res.text())
            json = await res.json()

            // Check for complexity error specifically
            if (json.errors && JSON.stringify(json.errors).includes('complexity')) {
                console.warn('PH Complexity Hit, retrying with lower limit...')
                // Attempt 2: 10 items (Safe Mode)
                res = await executeQuery(10)
                if (!res.ok) throw new Error(await res.text())
                json = await res.json()
            }

            if (json.errors) {
                console.error('PH GraphQL Errors:', json.errors)
                return []
            }
        } catch (e) {
            console.error('PH API Fatal:', e)
            return []
        }

        const allPosts: PHPost[] = (json.data?.posts?.edges || []).map((e: PHResponseEdge) => e.node)

        console.log(`[ProductHunt] Fetched ${allPosts.length} posts, topic: ${topicSlug}`)

        // Client-side filtering
        const cutoff = new Date()
        cutoff.setDate(cutoff.getDate() - timeframeDays)

        // Extract all unique words from keywords (more lenient matching)
        const allWords = new Set<string>()
        expandedKeywords.forEach(kw => {
            kw.toLowerCase().split(/[\s_-]+/).forEach(word => {
                if (word.length > 2) allWords.add(word) // Words > 2 chars (lowered from 3)
            })
        })
        const keywordWords = Array.from(allWords)
        console.log(`[ProductHunt] Matching any of: ${keywordWords.slice(0, 8).join(', ')}`)

        const filtered = allPosts.filter(p => {
            // 1. Date Check
            if (new Date(p.createdAt) < cutoff) return false

            // Safety: Ensure topics exist
            const topicNames = p.topics?.edges?.map(e => e.node.name).join(" ") || ""
            const text = (p.name + " " + p.tagline + " " + topicNames).toLowerCase()

            // 2. Negative Filtering (Strict content safety)
            if (negativeTerms.some(term => text.includes(term))) return false

            // 3. Positive Filtering (Match at least 1 word for broad relevance)
            const matchCount = keywordWords.filter(w => text.includes(w)).length
            return matchCount >= 1
        })

        console.log(`[ProductHunt] After filtering: ${filtered.length} posts matched (1+ keyword word)`)
        return filtered
    })
}

/**
 * Persist posts to Supabase.
 */
export async function upsertPHPosts(posts: PHPost[], nicheId?: string) {
    if (!nicheId) return

    for (const post of posts) {
        // Safe access to topics
        const topics = post.topics?.edges?.map(e => e.node.name) || []

        const { error } = await supabase
            .from('ph_posts')
            .upsert({
                niche_id: nicheId,
                ph_id: post.id,
                name: post.name,
                tagline: post.tagline,
                url: post.url,
                topics: topics,
                votes: post.votesCount,
                comments: post.commentsCount,
                featured_at: post.createdAt
            }, { onConflict: 'niche_id, ph_id' })

        if (error) {
            // console.error('PH Upsert error', error) 
        }
    }
}

/**
 * Compute Launch Density Score.
 */
export async function computeLaunchDensity(posts: PHPost[], nicheId?: string) {
    // 1. Persist first
    await upsertPHPosts(posts, nicheId)

    if (posts.length === 0) {
        return {
            score: 0,
            metrics: { launch_count: 0, distinct_clusters: 0, discussion_intensity: 0 },
            top_posts: []
        }
    }

    // 2. Clustering (Jaccard)
    let clusterPairs = 0
    let comparisons = 0
    for (let i = 0; i < posts.length; i++) {
        for (let j = i + 1; j < posts.length; j++) {
            const sim = getJaccardSimilarity(
                posts[i].name + " " + posts[i].tagline,
                posts[j].name + " " + posts[j].tagline
            )
            comparisons++
            if (sim > 0.15) { // Threshold: >15% word overlap implies same problem space
                clusterPairs++
            }
        }
    }
    const microClusterRatio = comparisons > 0 ? (clusterPairs / comparisons) : 0

    // 3. Discussion Intensity
    const totalVotes = posts.reduce((sum, p) => sum + p.votesCount, 0)
    const totalComments = posts.reduce((sum, p) => sum + p.commentsCount, 0)
    const discussionRatio = totalComments / Math.max(1, totalVotes)

    // 4. Scoring
    // Normalize logic (heuristic based on common PH volumes)
    const normCount = Math.min(1, posts.length / 20) // 20 launches in a month is "high" density for a specific niche
    const normCluster = Math.min(1, microClusterRatio * 5) // 20% overlap ratio is "high"
    const normDiscuss = Math.min(1, discussionRatio * 2) // 0.5 ratio is "high"

    const score = Math.round(
        (normCount * 0.40 + normCluster * 0.40 + normDiscuss * 0.20) * 100
    )

    // 5. Rank top posts by engagement
    const rankedPosts = posts.map(p => ({
        ...p,
        engagement_score: p.votesCount + (p.commentsCount * 2)
    })).sort((a, b) => b.engagement_score - a.engagement_score).slice(0, 10)

    return {
        score,
        metrics: {
            launch_count: posts.length,
            cluster_density: Math.round(microClusterRatio * 100) / 100,
            discussion_intensity: Math.round(discussionRatio * 100) / 100
        },
        top_posts: rankedPosts
    }
}
