import { supabase } from '@/lib/supabase/server'
import { searchReposForNiche, computeGithubMomentumScores } from '@/lib/sources/github'
import { fetchProductHuntPosts, computeLaunchDensity } from '@/lib/sources/productHunt'
import { fetchHackerNewsItems, computeDiscussionDepth } from '@/lib/sources/hackerNews'
import { computeSearchAcceleration } from '@/lib/sources/googleTrends'
import { computeNpmMomentum } from '@/lib/sources/npm'
import { mineRedditProblems } from '@/lib/sources/reddit'
import { computeStackOverflowActivity } from '@/lib/sources/stackoverflow'
import { computeAppStoreOpportunity } from '@/lib/sources/appStore'
import { generateForecast } from '@/lib/scoring/forecast'
import { Vector, ForecastResult } from '@/types/forecast'
import { expandNiche } from '@/lib/query/expandNiche'

export interface AnalysisResult {
    niche: string
    niche_id: string
    forecast: ForecastResult
    signals: {
        github_momentum: unknown
        launch_density: unknown
        discussion_depth: unknown
        search_acceleration: unknown
        npm_momentum?: unknown
        reddit_problems?: unknown
        stackoverflow_activity?: unknown
        app_store_opportunity?: unknown
    }
    meta: {
        labelling_status: "ok" | "failed"
        labelling_error: string | null
        vectors_source: "gpt" | "fallback"
        github_sample_status: "OK" | "LOW_SAMPLE"
        missing_sources: string[]
    }
}

export async function analyzeNiche(niche: string, timeframeDays: number = 30, onProgress?: (msg: string) => void): Promise<AnalysisResult> {
    // 1. Ensure Niche Exists
    const slug = niche.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const { data: nicheRecord, error: nicheError } = await supabase
        .from('niches')
        .upsert({ slug, display_name: niche }, { onConflict: 'slug' })
        .select('id')
        .single()

    if (nicheError || !nicheRecord) {
        throw new Error(`Database error handling niche: ${nicheError?.message}`)
    }

    const nicheId = nicheRecord.id

    // 2. Expand Query
    const expansion = await expandNiche(niche, timeframeDays, onProgress)

    // 3. Parallel Data Fetching
    onProgress?.(`Scanning data sources for "${niche}"...`)

    // We can wrap the promises to report when they finish
    const reportPromise = <T>(p: Promise<T>, source: string) => p.then(res => {
        onProgress?.(`Finished scanning ${source}.`)
        return res
    })

    const [githubRes, phRes, hnRes, searchRes, npmRes, redditRes, soRes, appStoreRes] = await Promise.allSettled([
        reportPromise(searchReposForNiche(expansion.github_queries || []), 'GitHub'),
        reportPromise(fetchProductHuntPosts(expansion.ph_keywords || [], expansion.negative_terms || [], timeframeDays), 'ProductHunt'),
        reportPromise(fetchHackerNewsItems(expansion.hn_keywords || [], expansion.negative_terms || []), 'HackerNews'),
        reportPromise(computeSearchAcceleration(expansion.trends_keywords || [], nicheId), 'Google Trends'),
        reportPromise(computeNpmMomentum((expansion.github_queries || []).slice(0, 3), nicheId), 'npm'),
        reportPromise(mineRedditProblems((expansion.hn_keywords || expansion.github_queries || []).slice(0, 3), nicheId), 'Reddit'),
        reportPromise(computeStackOverflowActivity((expansion.github_queries || []).slice(0, 3), nicheId), 'StackOverflow'),
        reportPromise(computeAppStoreOpportunity((expansion.trends_keywords || expansion.github_queries || []).slice(0, 3), nicheId), 'AppStore')
    ])

    const missing_sources: string[] = []

    // Log detailed errors for failed sources
    if (githubRes.status === 'rejected') {
        console.error('[AnalyzeNiche] GitHub FAILED:', githubRes.reason)
        missing_sources.push('github')
    }
    if (phRes.status === 'rejected') {
        console.error('[AnalyzeNiche] ProductHunt FAILED:', phRes.reason)
        missing_sources.push('producthunt')
    }
    if (hnRes.status === 'rejected') {
        console.error('[AnalyzeNiche] HackerNews FAILED:', hnRes.reason)
        missing_sources.push('hackernews')
    }
    if (searchRes.status === 'rejected') {
        console.error('[AnalyzeNiche] GoogleTrends FAILED:', searchRes.reason)
        missing_sources.push('googletrends')
    }
    if (npmRes.status === 'rejected') console.error('[AnalyzeNiche] npm FAILED:', npmRes.reason)
    if (redditRes.status === 'rejected') console.error('[AnalyzeNiche] Reddit FAILED:', redditRes.reason)
    if (soRes.status === 'rejected') console.error('[AnalyzeNiche] StackOverflow FAILED:', soRes.reason)
    if (appStoreRes.status === 'rejected') console.error('[AnalyzeNiche] AppStore FAILED:', appStoreRes.reason)

    const githubCandidates = githubRes.status === 'fulfilled' ? githubRes.value : []
    const phPosts = phRes.status === 'fulfilled' ? phRes.value : []
    const hnItems = hnRes.status === 'fulfilled' ? hnRes.value : []
    const searchStats = searchRes.status === 'fulfilled' ? searchRes.value : { score: 0, metrics: { mean_acceleration: 0, breakout_velocity: 0 }, top_trends: [], related_queries: [] }
    const npmStats = npmRes.status === 'fulfilled' ? npmRes.value : { score: 0, packages: [], emerging_count: 0 }
    const redditStats = redditRes.status === 'fulfilled' ? redditRes.value : { score: 0, posts: [], problem_count: 0, top_problems: [] }
    const soStats = soRes.status === 'fulfilled' ? soRes.value : { score: 0, questions: [], question_count: 0, unanswered_count: 0, trending_tags: [] }
    const appStoreStats = appStoreRes.status === 'fulfilled' ? appStoreRes.value : { score: 50, metrics: { saturation_count: 0, avg_rating_top_10: 0, freshness_score: 0, price_barrier: 0, top_apps: [] }, opportunity_type: 'red_ocean' as const }

    // Log success counts
    console.log(`[AnalyzeNiche] Results: GitHub=${githubCandidates.length}, PH=${phPosts.length}, HN=${hnItems.length}, missing=${missing_sources.join(',')}`)

    // 4. Score Candidates
    onProgress?.(`Scoring ${githubCandidates.length} repos, ${phPosts.length} launches, ${hnItems.length} threads...`)
    const topCandidates = githubCandidates.slice(0, 10)
    const { repos: scoredRepos, status: githubSampleStatus } = await computeGithubMomentumScores(topCandidates, nicheId)
    const launchStats = await computeLaunchDensity(phPosts, nicheId)
    const discussStats = await computeDiscussionDepth(hnItems, nicheId)

    // 5. Label Vectors
    onProgress?.(`Identifying breakout vectors & insights...`)
    let labellingStatus: "ok" | "failed" = "ok"
    let labellingError: string | null = null
    let vectorsSource: "gpt" | "fallback" = "fallback"
    let overrideVectors: Vector[] | undefined = undefined
    let confidenceCap = 100

    try {
        if (scoredRepos.length === 0 && phPosts.length === 0 && hnItems.length === 0) {
            // No candidates to label
        } else {
            const { labelVectors } = await import('@/lib/postprocess/labelVectors')
            const labelResult = await labelVectors(
                niche,
                expansion.canonical_niche,
                scoredRepos,
                phPosts,
                hnItems
            )

            if (labelResult.verdict === 'off_target' || labelResult.verdict === 'low_signal') {
                overrideVectors = []
                confidenceCap = 15
                vectorsSource = "gpt"
            } else {
                const repoMap = new Map(scoredRepos.map(r => [r.full_name, r]))
                const phMap = new Map(phPosts.map(p => [p.name, p]))
                const hnMap = new Map(hnItems.map(h => [h.title, h]))

                overrideVectors = labelResult.vectors.map(v => {
                    const mappedPlayers = [
                        ...(v.evidence?.repos || []).map(name => {
                            const r = repoMap.get(name)
                            return r ? { name: r.full_name, url: r.html_url, type: 'repo' as const, score: r.momentum_score, stars: r.stargazers_count, velocity: r.metrics.star_velocity } : null
                        }),
                        ...(v.evidence?.producthunt || []).map(name => {
                            const p = phMap.get(name)
                            return p ? { name: p.name, url: p.url, type: 'product' as const, score: 50, upvotes: p.votesCount } : ({ name, url: '', type: 'product' as const, score: 50, upvotes: 0 })
                        }),
                        ...(v.evidence?.hackernews || []).map(title => {
                            const h = hnMap.get(title)
                            return h ? { name: h.title, url: h.url || '', type: 'discussion' as const, score: 30, comments: h.descendants } : ({ name: title, url: '', type: 'discussion' as const, score: 30, comments: 0 })
                        })
                    ].filter(Boolean) as { name: string, url: string, type: 'repo' | 'product' | 'discussion', score: number, stars?: number, velocity?: number, upvotes?: number, comments?: number }[]

                    // Compute Metrics
                    let totalStars = 0
                    let totalVelocity = 0
                    let repoCount = 0
                    let launchCount = 0
                    let totalUpvotes = 0
                    let threadCount = 0
                    let totalComments = 0

                    let vectorScore = 0
                    if (mappedPlayers.length > 0) {
                        vectorScore = mappedPlayers.reduce((acc, p) => {
                            // Aggregate metrics
                            if (p.type === 'repo') {
                                totalStars += p.stars || 0
                                totalVelocity += p.velocity || 0
                                repoCount++
                            } else if (p.type === 'product') {
                                totalUpvotes += p.upvotes || 0
                                launchCount++
                            } else if (p.type === 'discussion') {
                                totalComments += p.comments || 0
                                threadCount++
                            }
                            return acc + p.score
                        }, 0) / mappedPlayers.length
                    }
                    if (mappedPlayers.length > 2) vectorScore += 10

                    // Construct Metrics Object
                    const metrics = {
                        repo_count: repoCount,
                        total_stars: totalStars,
                        avg_velocity: repoCount > 0 ? Number((totalVelocity / repoCount).toFixed(1)) : 0,
                        stars_gained_90d: Math.round(totalVelocity * 90),
                        launch_count: launchCount,
                        avg_upvotes: launchCount > 0 ? Math.round(totalUpvotes / launchCount) : 0,
                        thread_count: threadCount,
                        total_comments: totalComments,
                        trend_change_pct: 0,
                        // New signals initialized to 0 for GPT path (since labelVectors doesn't map them yet)
                        npm_downloads: 0,
                        npm_growth: 0,
                        reddit_threads: 0,
                        reddit_engagement: 0,
                        so_questions: 0,
                        app_count: 0,
                        app_rating: 0
                    }

                    // Construct Signals Object
                    const signals = {
                        github: repoCount > 0 ? Math.min(100, (totalStars / Math.max(1, repoCount)) / 10 + (totalVelocity * 10)) : 0, // Approx score
                        launch: launchCount > 0 ? 60 + (launchCount * 10) : 0,
                        discussion: threadCount > 0 ? 50 + (threadCount * 10) : 0,
                        search: 50,
                        npm: 0,
                        reddit: 0,
                        stackoverflow: 0,
                        appStore: 0
                    }

                    return {
                        title: v.title,
                        why_now: v.why_now,
                        signal_strength: Math.min(99, Math.round(vectorScore * 10) / 10),
                        key_players: mappedPlayers.map(p => ({
                            name: p.name,
                            url: p.url,
                            type: p.type,
                            stars: p.stars,
                            velocity: p.velocity
                        })),
                        metrics,
                        signals
                    }
                })
                vectorsSource = "gpt"
            }
        }
    } catch (error: unknown) {
        const err = error as Error
        console.error('[AnalyzeNiche] LabelVectors Failed:', err.message)
        labellingStatus = "failed"
        labellingError = err.message
        vectorsSource = "fallback"
    }

    // 6. Generate Forecast
    const forecast = await generateForecast({
        niche,
        github: { repos: scoredRepos },
        ph: { posts: phPosts, score: launchStats.score },
        hn: { items: hnItems, score: discussStats.score },
        search: { trends: searchStats.top_trends, score: searchStats.score },
        negative_terms: expansion.negative_terms,
        keyword_groups: expansion.keyword_groups
    }, nicheId, overrideVectors)

    console.log(`[AnalyzeNiche] Forecast generated: Confidence=${forecast.confidence}, Vectors=${forecast.vectors.length}, Source=${vectorsSource || 'fallback'}`)

    if (forecast.confidence > confidenceCap) {
        forecast.confidence = confidenceCap
    }

    // Return detailed result
    return {
        niche,
        niche_id: nicheId,
        forecast,
        signals: {
            github_momentum: {
                score: Math.round(scoredRepos.reduce((acc, r) => acc + r.momentum_score, 0) / Math.max(1, scoredRepos.length)),
                repo_count: scoredRepos.length,
                top_candidates: scoredRepos.slice(0, 10)
            },
            launch_density: {
                score: launchStats.score,
                launch_count: launchStats.metrics.launch_count
            },
            discussion_depth: {
                score: discussStats.score,
                discussion_count: discussStats.metrics.recurrence
            },
            search_acceleration: {
                score: searchStats.score,
                acceleration_mean: searchStats.metrics.mean_acceleration,
                related_queries: searchStats.related_queries || []
            },
            npm_momentum: {
                score: npmStats.score,
                emerging_count: npmStats.emerging_count,
                packages: npmStats.packages.slice(0, 5)
            },
            reddit_problems: {
                score: redditStats.score,
                problem_count: redditStats.problem_count,
                top_problems: redditStats.top_problems,
                posts: redditStats.posts.slice(0, 5)
            },
            stackoverflow_activity: {
                score: soStats.score,
                question_count: soStats.question_count,
                unanswered_count: soStats.unanswered_count,
                trending_tags: soStats.trending_tags,
                questions: soStats.questions.slice(0, 5)
            },
            app_store_opportunity: {
                score: appStoreStats.score,
                metrics: appStoreStats.metrics,
                opportunity_type: appStoreStats.opportunity_type
            }
        },
        meta: {
            labelling_status: labellingStatus,
            labelling_error: labellingError,
            vectors_source: vectorsSource,
            github_sample_status: githubSampleStatus,
            missing_sources
        }
    }
}
