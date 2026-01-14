import { NextRequest, NextResponse } from 'next/server'
import { expandNiche } from '@/lib/query/expandNiche'
import { searchReposForNiche, computeGithubMomentumScores } from '@/lib/sources/github'
import { fetchProductHuntPosts } from '@/lib/sources/productHunt'
import { fetchHackerNewsItems } from '@/lib/sources/hackerNews'
import { labelVectors } from '@/lib/postprocess/labelVectors'
import { clusterVectors } from '@/lib/scoring/forecast'

export async function GET(req: NextRequest) {
    const niche = req.nextUrl.searchParams.get('niche')
    if (!niche) {
        return NextResponse.json({ error: 'Missing niche param' }, { status: 400 })
    }

    try {
        // 1. Expand
        const expansion = await expandNiche(niche, 30)

        // 2. Sample Fetch (Limit 5 per source)
        const [githubRes, phRes, hnRes] = await Promise.allSettled([
            searchReposForNiche(expansion.github_queries.slice(0, 2)), // Fewer queries
            fetchProductHuntPosts(expansion.ph_keywords, expansion.negative_terms, 30),
            fetchHackerNewsItems(expansion.hn_keywords, expansion.negative_terms)
        ])

        const githubCandidates = githubRes.status === 'fulfilled' ? githubRes.value.slice(0, 5) : []
        const phPosts = phRes.status === 'fulfilled' ? phRes.value.slice(0, 5) : []
        const hnItems = hnRes.status === 'fulfilled' ? hnRes.value.slice(0, 5) : []

        // 3. Score Repos (needed for labelVectors)
        const { repos: scoredRepos } = await computeGithubMomentumScores(githubCandidates)

        // 4. Test Label Vectors
        let gptResult = null
        let error = null
        let fallbackVectors = null

        try {
            gptResult = await labelVectors(
                niche,
                expansion.canonical_niche,
                scoredRepos,
                phPosts,
                hnItems
            )
        } catch (e: unknown) {
            const err = e as Error
            error = err.message
            // Generate fallback
            // Mock inputs for clusterVectors
            fallbackVectors = clusterVectors({
                niche,
                github: { repos: scoredRepos },
                ph: { posts: phPosts, score: 0 },
                hn: { items: hnItems, score: 0 },
                search: { trends: [], score: 0 },
                negative_terms: expansion.negative_terms,
                keyword_groups: expansion.keyword_groups
            })
        }

        return NextResponse.json({
            status: error ? 'failed' : 'success',
            niche,
            expansion: {
                canonical: expansion.canonical_niche,
                keywords: expansion.keyword_groups
            },
            candidates: {
                repos: scoredRepos.length,
                ph: phPosts.length,
                hn: hnItems.length
            },
            gpt_result: gptResult,
            error: error,
            fallback_vectors_preview: fallbackVectors?.map(v => v.title)
        })

    } catch (criticalError: unknown) {
        const err = criticalError as Error
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}
