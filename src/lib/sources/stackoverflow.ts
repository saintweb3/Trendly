import { getOrFetch } from '@/lib/cache'

export interface StackOverflowQuestion {
    title: string
    link: string
    tags: string[]
    score: number
    view_count: number
    answer_count: number
    is_answered: boolean
    creation_date: number
}

export interface StackOverflowResult {
    score: number
    questions: StackOverflowQuestion[]
    question_count: number
    unanswered_count: number
    trending_tags: string[]
}

interface SOApiResponse {
    items: Array<{
        title: string
        link: string
        tags: string[]
        score: number
        view_count: number
        answer_count: number
        is_answered: boolean
        creation_date: number
    }>
    quota_remaining: number
}

/**
 * Searches StackOverflow for questions related to a query.
 * Uses the public Stack Exchange API (300 requests/day without key).
 */
async function searchQuestions(query: string, tagged?: string): Promise<StackOverflowQuestion[]> {
    const cacheKey = `stackoverflow:search:${query}:${tagged || 'all'}`

    return getOrFetch<StackOverflowQuestion[]>(cacheKey, async () => {
        try {
            // Get questions from last 30 days
            const fromDate = Math.floor((Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000)

            let url = `https://api.stackexchange.com/2.3/search/advanced?` +
                `order=desc&sort=votes&site=stackoverflow&` +
                `q=${encodeURIComponent(query)}&` +
                `fromdate=${fromDate}&pagesize=30`

            if (tagged) {
                url += `&tagged=${encodeURIComponent(tagged)}`
            }

            const res = await fetch(url, {
                headers: { 'Accept': 'application/json' },
                next: { revalidate: 3600 }
            })

            if (!res.ok) {
                console.warn(`StackOverflow API returned ${res.status}`)
                return []
            }

            const data: SOApiResponse = await res.json()

            // Log quota for monitoring
            if (data.quota_remaining < 50) {
                console.warn(`[stackoverflow] Low quota remaining: ${data.quota_remaining}`)
            }

            return (data.items || []).map(item => ({
                title: item.title,
                link: item.link,
                tags: item.tags,
                score: item.score,
                view_count: item.view_count,
                answer_count: item.answer_count,
                is_answered: item.is_answered,
                creation_date: item.creation_date
            }))
        } catch (e) {
            console.error(`Failed to search StackOverflow for ${query}`, e)
            return []
        }
    }, { ttlSeconds: 3600 })
}

/**
 * Gets question count for a tag over time to detect trends.
 */
async function getTagQuestionCount(tag: string): Promise<number> {
    const cacheKey = `stackoverflow:tag:${tag}`

    return getOrFetch<number>(cacheKey, async () => {
        try {
            const fromDate = Math.floor((Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000)

            const url = `https://api.stackexchange.com/2.3/questions?` +
                `order=desc&sort=creation&site=stackoverflow&` +
                `tagged=${encodeURIComponent(tag)}&` +
                `fromdate=${fromDate}&pagesize=1&filter=total`

            const res = await fetch(url, {
                headers: { 'Accept': 'application/json' },
                next: { revalidate: 3600 }
            })

            if (!res.ok) return 0

            const data = await res.json()
            return data.total || 0
        } catch (e) {
            console.error(`Failed to get tag count for ${tag}`, e)
            return 0
        }
    }, { ttlSeconds: 3600 })
}

/**
 * Computes StackOverflow activity for a niche.
 * High question volume + unanswered questions = opportunity signal.
 */
export async function computeStackOverflowActivity(keywords: string[], nicheId?: string): Promise<StackOverflowResult> {
    const allQuestions: StackOverflowQuestion[] = []

    // Search for each keyword
    for (const kw of keywords.slice(0, 3)) {
        const questions = await searchQuestions(kw)
        allQuestions.push(...questions)
        await new Promise(r => setTimeout(r, 300))
    }

    // Dedupe by link
    const uniqueQuestions = Array.from(
        new Map(allQuestions.map(q => [q.link, q])).values()
    )

    // Count unanswered high-value questions (score > 0, not answered)
    const unansweredQuestions = uniqueQuestions.filter(q => !q.is_answered && q.score > 0)

    // Extract trending tags
    const tagCounts = new Map<string, number>()
    for (const q of uniqueQuestions) {
        for (const tag of q.tags) {
            tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1)
        }
    }
    const trendingTags = Array.from(tagCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([tag]) => tag)

    // Score: More questions + unanswered = more opportunity
    // 20+ questions in 30 days = active topic
    // 5+ unanswered with votes = unmet need
    const volumeScore = Math.min(100, uniqueQuestions.length * 4)
    const unansweredScore = Math.min(100, unansweredQuestions.length * 15)

    const score = Math.round(volumeScore * 0.4 + unansweredScore * 0.6)

    if (nicheId) {
        console.log(`[stackoverflow] Niche ${nicheId}: ${uniqueQuestions.length} questions, ${unansweredQuestions.length} unanswered, score ${score}`)
    }

    return {
        score,
        questions: uniqueQuestions.sort((a, b) => b.score - a.score).slice(0, 10),
        question_count: uniqueQuestions.length,
        unanswered_count: unansweredQuestions.length,
        trending_tags: trendingTags
    }
}
