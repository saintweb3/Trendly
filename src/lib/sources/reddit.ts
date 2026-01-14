import { getOrFetch } from '@/lib/cache'

export interface RedditPost {
    title: string
    url: string
    subreddit: string
    score: number
    num_comments: number
    created_utc: number
    selftext: string
    is_problem_post: boolean
    problem_keywords: string[]
}

export interface RedditProblemResult {
    score: number
    posts: RedditPost[]
    problem_count: number
    top_problems: string[]
}

// Keywords that indicate someone is looking for a solution
const PROBLEM_KEYWORDS = [
    'i wish', 'looking for', 'anyone know', 'is there', 'recommend',
    'alternative to', 'tired of', 'frustrated with', 'hate that',
    'why is there no', 'need a', 'want to find', 'help me find',
    'does anyone use', 'what do you use for', 'best way to',
    'how do you', 'struggling with', 'pain point', 'annoying',
    'broken', 'doesnt work', "doesn't work", 'sucks', 'terrible'
]

// Subreddits relevant for SaaS/app discovery
const TARGET_SUBREDDITS = [
    'SaaS', 'startups', 'Entrepreneur', 'smallbusiness',
    'webdev', 'programming', 'software', 'apps',
    'productivity', 'selfhosted', 'sideproject'
]

interface RedditApiResponse {
    data: {
        children: Array<{
            data: {
                title: string
                url: string
                permalink: string
                subreddit: string
                score: number
                num_comments: number
                created_utc: number
                selftext: string
            }
        }>
    }
}

/**
 * Searches Reddit for posts related to a query.
 * Uses the public Reddit JSON API (no auth required for basic search).
 */
async function searchReddit(query: string, subreddit?: string, limit: number = 25): Promise<RedditPost[]> {
    const cacheKey = `reddit:search:${query}:${subreddit || 'all'}`

    return getOrFetch<RedditPost[]>(cacheKey, async () => {
        try {
            const subPath = subreddit ? `r/${subreddit}/` : ''
            const url = `https://www.reddit.com/${subPath}search.json?q=${encodeURIComponent(query)}&sort=relevance&t=month&limit=${limit}`

            const res = await fetch(url, {
                headers: {
                    'User-Agent': 'Trendly/1.0 (Trend Discovery Tool)',
                    'Accept': 'application/json'
                },
                next: { revalidate: 3600 } // Cache for 1 hour
            })

            if (!res.ok) {
                console.warn(`Reddit API returned ${res.status} for query: ${query}`)
                return []
            }

            const data: RedditApiResponse = await res.json()

            return (data.data?.children || []).map(child => {
                const post = child.data
                const textToCheck = (post.title + ' ' + post.selftext).toLowerCase()

                // Find which problem keywords are present
                const foundKeywords = PROBLEM_KEYWORDS.filter(kw => textToCheck.includes(kw))
                const isProblemPost = foundKeywords.length > 0

                return {
                    title: post.title,
                    url: `https://reddit.com${post.permalink}`,
                    subreddit: post.subreddit,
                    score: post.score,
                    num_comments: post.num_comments,
                    created_utc: post.created_utc,
                    selftext: post.selftext?.slice(0, 500) || '',
                    is_problem_post: isProblemPost,
                    problem_keywords: foundKeywords
                }
            })
        } catch (e) {
            console.error(`Failed to search Reddit for ${query}`, e)
            return []
        }
    }, { ttlSeconds: 3600 })
}

/**
 * Mines Reddit for problems and opportunities related to keywords.
 * Focuses on finding posts where people are asking for solutions.
 */
export async function mineRedditProblems(keywords: string[], nicheId?: string): Promise<RedditProblemResult> {
    const allPosts: RedditPost[] = []

    // Search across target subreddits
    for (const kw of keywords.slice(0, 3)) {
        // General search
        const generalPosts = await searchReddit(kw, undefined, 15)
        allPosts.push(...generalPosts)

        // Targeted subreddit searches
        for (const sub of TARGET_SUBREDDITS.slice(0, 3)) {
            const posts = await searchReddit(kw, sub, 10)
            allPosts.push(...posts)
            // Rate limit friendly
            await new Promise(r => setTimeout(r, 500))
        }

        await new Promise(r => setTimeout(r, 300))
    }

    // Dedupe by URL
    const uniquePosts = Array.from(
        new Map(allPosts.map(p => [p.url, p])).values()
    )

    // Filter to problem posts with decent engagement
    const problemPosts = uniquePosts.filter(p =>
        p.is_problem_post &&
        (p.score >= 5 || p.num_comments >= 3)
    )

    // Sort by engagement
    const sortedPosts = problemPosts.sort((a, b) =>
        (b.score + b.num_comments * 2) - (a.score + a.num_comments * 2)
    ).slice(0, 10)

    // Extract common problem themes
    const keywordCounts = new Map<string, number>()
    for (const post of problemPosts) {
        for (const kw of post.problem_keywords) {
            keywordCounts.set(kw, (keywordCounts.get(kw) || 0) + 1)
        }
    }
    const topProblems = Array.from(keywordCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([kw]) => kw)

    // Score: High engagement problem posts = strong signal
    // 5+ problem posts with 50+ combined score = high signal
    const totalEngagement = problemPosts.reduce((sum, p) => sum + p.score + p.num_comments, 0)
    const postCountScore = Math.min(100, problemPosts.length * 15)
    const engagementScore = Math.min(100, totalEngagement / 5)

    const score = Math.round(postCountScore * 0.5 + engagementScore * 0.5)

    if (nicheId) {
        console.log(`[reddit] Niche ${nicheId}: ${problemPosts.length} problem posts, ${totalEngagement} engagement, score ${score}`)
    }

    return {
        score,
        posts: sortedPosts,
        problem_count: problemPosts.length,
        top_problems: topProblems
    }
}
