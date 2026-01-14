import { getOrFetch } from '@/lib/cache'
import { supabase } from '@/lib/supabase/server'

const GITHUB_TOKEN = process.env.GITHUB_TOKEN
const BASE_URL = 'https://api.github.com'

if (!GITHUB_TOKEN) {
    console.warn('GITHUB_TOKEN is missing. GitHub API calls will likely fail or be rate-limited.')
}

export interface GitHubRepo {
    id: number
    name: string
    full_name: string
    html_url: string
    description: string
    stargazers_count: number
    forks_count: number
    open_issues_count: number
    watchers_count: number
    language: string | null
    topics: string[]
    created_at: string
    pushed_at: string
    subscribers_count?: number // Watchers in GitHub API terms often means subscribers, but the search API returns stargazers as watchers usually. Explicit detail endpoint needed for real subscribers.
}

export interface RankedRepo extends GitHubRepo {
    momentum_score: number
    metrics: {
        star_velocity: number
        contributor_accel: number
        fork_ratio: number
        recency: number
    }
    contributor_count: number
}

/**
 * Searches GitHub for repositories matching the niche.
 */
/**
 * Searches GitHub for repositories using expanded GPT-5 queries.
 */
export async function searchReposForNiche(queries: string[]): Promise<GitHubRepo[]> {
    // queries = ["fitness app stars:>10 pushed:>=2024-01-01", "gym api stars:>10..."]
    // We will execute them in parallel (up to 3) and merge results.
    const limitedQueries = queries.slice(0, 3)
    const cacheKey = `github:search:expanded:${queries[0]}:${queries.length}`

    return getOrFetch<GitHubRepo[]>(cacheKey, async () => {
        const fetchResults = await Promise.allSettled(
            limitedQueries.map(async (q) => {
                const url = `${BASE_URL}/search/repositories?q=${encodeURIComponent(q)}&per_page=15` // 15 per query * 3 = 45 candidates
                const res = await fetch(url, {
                    headers: {
                        'Authorization': `Bearer ${GITHUB_TOKEN}`,
                        'Accept': 'application/vnd.github.v3+json'
                    }
                })
                if (!res.ok) throw new Error(await res.text())
                const data = await res.json()
                return data.items || []
            })
        )

        const allRepos: GitHubRepo[] = []
        const seenIds = new Set<number>()

        for (const result of fetchResults) {
            if (result.status === 'fulfilled') {
                for (const repo of result.value) {
                    if (!seenIds.has(repo.id)) {
                        seenIds.add(repo.id)
                        allRepos.push(repo)
                    }
                }
            } else {
                console.error('[GitHub] Sub-Query Failed:', result.reason)
            }
        }

        console.log(`[GitHub] Search complete: ${allRepos.length} repos found from ${limitedQueries.length} queries`)
        if (allRepos.length === 0) {
            console.warn('[GitHub] No repos found. Token valid?', GITHUB_TOKEN ? 'Token present' : 'NO TOKEN!')
        }

        return allRepos
    })
}

/**

/**
 * Persists repo metadata and snapshot to Supabase.
 */
export async function upsertRepoAndSnapshot(repo: GitHubRepo, contributorCount: number, nicheId?: string) {
    if (!nicheId) {
        // If we don't have a niche_id context yet, we skip persistence logic or fetch a default one.
        // For MVP, if nicheId is missing, we just skip DB persistence to avoid FK errors,
        // but typically you'd want to ensure the niche exists first.
        // console.warn('Skipping DB upsert due to missing nicheId')
        return
    }

    // 1. Upsert Repo
    const { data: repoRecord, error: repoError } = await supabase
        .from('repos')
        .upsert(
            {
                niche_id: nicheId,
                full_name: repo.full_name,
                url: repo.html_url,
                topics: repo.topics,
                language: repo.language,
                updated_at: new Date().toISOString()
            },
            { onConflict: 'niche_id, full_name' }
        )
        .select('id')
        .single()

    if (repoError || !repoRecord) {
        console.error('Repo upsert failed:', repoError)
        return
    }

    // 2. Upsert Snapshot
    const today = new Date().toISOString().split('T')[0]
    const { error: snapError } = await supabase
        .from('repo_snapshots')
        .upsert(
            {
                repo_id: repoRecord.id,
                snapshot_date: today,
                stars: repo.stargazers_count,
                forks: repo.forks_count,
                open_issues: repo.open_issues_count,
                watchers: repo.watchers_count, // API returns stargazers count as watchers usually, but explicit watchers count check is good if object differs
                contributor_count: contributorCount,
                pushed_at: repo.pushed_at
            },
            { onConflict: 'repo_id, snapshot_date' }
        )

    if (snapError) {
        console.error('Snapshot upsert failed:', snapError)
    }
}

/**
 * Computes momentum scores for a list of repos.
 */
/**
 * Computes momentum scores for a list of repos.
 * PERFORMANCE OPTIMIZATION: Does NOT fetch contributors anymore to keep request < 8s.
 */
export async function computeGithubMomentumScores(repos: GitHubRepo[], nicheId?: string): Promise<{ repos: RankedRepo[], status: "OK" | "LOW_SAMPLE" }> {
    const results: RankedRepo[] = []

    for (const repo of repos) {
        // PERF FIX: Skip expensive contributor fetch.
        // We use forks_count as a proxy for "developer engagement"
        const contributorCount = 0

        // Persist (fire and forget handled by caller usually, but we keep async await for safety)
        await upsertRepoAndSnapshot(repo, contributorCount, nicheId)

        // --- Calculate Metrics ---

        // 1. Star Velocity
        const createdAt = new Date(repo.created_at).getTime()
        const now = Date.now()
        const ageInDays = Math.max(1, (now - createdAt) / (1000 * 60 * 60 * 24))

        // Logarithmic decay for older repos? No, just linear daily velocity.
        const starVelocity = repo.stargazers_count / ageInDays

        // 2. Fork Ratio (Developer Engagement Proxy)
        const forkRatio = repo.forks_count / Math.max(1, repo.stargazers_count)

        // 3. Recency Boost
        // Boost if pushed within last 30 days
        const lastPush = new Date(repo.pushed_at).getTime()
        const daysSincePush = (now - lastPush) / (1000 * 60 * 60 * 24)
        const recency = Math.max(0, 1 - (daysSincePush / 30)) // 1.0 if today, 0 if >30 days

        results.push({
            ...repo,
            contributor_count: 0,
            metrics: {
                star_velocity: starVelocity,
                contributor_accel: 0,
                fork_ratio: forkRatio,
                recency: recency
            },
            momentum_score: 0
        })
    }

    // --- Normalization Logic (Robust) ---
    const count = results.length
    const sampleStatus = count < 10 ? "LOW_SAMPLE" : "OK"

    // Helper: Calculate standard deviation
    const getStdDev = (vals: number[]) => {
        if (vals.length < 2) return 0
        const mean = vals.reduce((a, b) => a + b, 0) / vals.length
        const sqDiff = vals.map(v => Math.pow(v - mean, 2))
        const avgSqDiff = sqDiff.reduce((a, b) => a + b, 0) / vals.length
        return Math.sqrt(avgSqDiff)
    }

    const starVels = results.map(r => r.metrics.star_velocity)
    const forkRatios = results.map(r => r.metrics.fork_ratio)

    const starStd = getStdDev(starVels)
    // const forkStd = getStdDev(forkRatios)

    // Guards: If variance is near-zero (epsilon), normalization often collapses.
    // If LOW_SAMPLE, use simple Min-Max scaling.
    // If OK sample but low variance, fallback to absolute thresholds.

    const epsilon = 0.00001
    const usePercentiles = sampleStatus === "OK" && starStd > epsilon

    let p90Stars = 1, p10Stars = 0
    let p90Forks = 1

    if (usePercentiles) {
        const getPercentile = (values: number[], p: number) => {
            const sorted = [...values].sort((a, b) => a - b)
            const index = Math.floor(sorted.length * p)
            return sorted[Math.min(sorted.length - 1, index)]
        }
        p90Stars = getPercentile(starVels, 0.9)
        p10Stars = getPercentile(starVels, 0.1)
        p90Forks = getPercentile(forkRatios, 0.9) || 1
    } else {
        // Fallback: Simple Max Scaling or Absolute
        p90Stars = Math.max(...starVels, 1) // Prevent div by 0
        p10Stars = Math.min(...starVels)
        p90Forks = Math.max(...forkRatios, 1)
    }

    // Safety: ensure range > 0
    let starRange = p90Stars - p10Stars
    if (starRange < epsilon) starRange = p90Stars || 1

    const finalRepos = results.map(repo => {
        // Normalize Min-Max (Clamped 0-1)
        const normStar = Math.min(1, Math.max(0, (repo.metrics.star_velocity - p10Stars) / starRange))
        const normForks = Math.min(1, repo.metrics.fork_ratio / p90Forks)
        const normRecency = repo.metrics.recency

        // Weighted Sum: Velocity (60%), Recency (30%), Forks (10%)
        let rawScore = (normStar * 0.60) + (normRecency * 0.30) + (normForks * 0.10)

        // Dampen score if low sample size to reflect lower confidence
        if (sampleStatus === "LOW_SAMPLE") {
            rawScore *= 0.85
        }

        return {
            ...repo,
            momentum_score: Number((rawScore * 100).toFixed(2)) // 2 decimal precision (e.g. 45.21)
        }
    }).sort((a, b) => b.momentum_score - a.momentum_score)

    return { repos: finalRepos, status: sampleStatus }
}
