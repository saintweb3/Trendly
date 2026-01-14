import { RankedRepo } from "@/lib/sources/github"

export interface BuildPressureResult {
    score: number // 0-100
    level: "HIGH" | "MEDIUM" | "LOW"
    reason: string
    indicators: {
        pain_keywords: number
        maturity_score: number
        fragmentation_score: number
    }
}

/**
 * Calculates a "Build Pressure" score based on repository signals.
 * High pressure indicates a mature, high-pain domain where developers keep building tools
 * despite existing solutions (e.g. Auth, Billing, Email).
 */
export function calculateBuildPressure(repos: RankedRepo[]): BuildPressureResult {
    if (repos.length === 0) {
        return { score: 0, level: "LOW", reason: "No data", indicators: { pain_keywords: 0, maturity_score: 0, fragmentation_score: 0 } }
    }

    // 1. Pain Keywords
    // Indicators that developers are looking for something "different" or "yours"
    const PAIN_KEYWORDS = [
        "self-hosted", "self hosted",
        "open source alternative", "opensource alternative",
        "lightweight", "minimalist", "simple",
        "privacy-friendly", "censor-resistant",
        "developer-first", "api-first",
        "authentication", "sso", "identity" // Domain specific but heavily correlated with pressure
    ]

    let keywordHits = 0
    repos.forEach(r => {
        const text = (r.description || "") + " " + (r.name || "")
        const lower = text.toLowerCase()
        PAIN_KEYWORDS.forEach(k => {
            if (lower.includes(k)) keywordHits++
        })
    })

    // Cap at 15 hits for max score
    const painScore = Math.min(100, (keywordHits / 10) * 100)

    // 2. Maturity / Persistence (OSS Persistence)
    // We want long-lived repos that are still active.
    const now = Date.now()
    const activeOldRepos = repos.filter(r => {
        const ageDays = (now - new Date(r.created_at).getTime()) / (1000 * 60 * 60 * 24)
        const lastPushDays = (now - new Date(r.pushed_at).getTime()) / (1000 * 60 * 60 * 24)
        return ageDays > 365 && lastPushDays < 90 // Older than a year, updated recently
    })

    // If we have multiple old-but-active repos, it implies the problem is hard and ongoing.
    const maturityScore = Math.min(100, (activeOldRepos.length / 5) * 100)

    // 3. Fragmentation (Re-implementation frequency)
    // How many "credible" attempts exist?
    const credibleRepos = repos.filter(r => r.stargazers_count > 100)
    const fragmentationScore = Math.min(100, (credibleRepos.length / 8) * 100)

    // Weighted Sum
    // Pain keywords matching is strong signal of intent.
    // Maturity proves it's not a fad.
    // Fragmentation proves it's unsolved.
    const totalScore = (painScore * 0.40) + (maturityScore * 0.40) + (fragmentationScore * 0.20)

    // Boost for "Auth" specific high-cardinality keywords if needed, but generic keywords usually cover it ("self-hosted auth").

    // Normalize level
    let level: "HIGH" | "MEDIUM" | "LOW" = "LOW"
    if (totalScore >= 65) level = "HIGH"
    else if (totalScore >= 40) level = "MEDIUM"

    // Construct Reason
    let reason = "Low build pressure."
    if (level === "HIGH") {
        if (maturityScore > painScore) reason = "High persistence in a mature domain."
        else reason = "Strong developer demand for alternatives."
    } else if (level === "MEDIUM") {
        reason = "Moderate developer activity."
    }

    return {
        score: Math.round(totalScore),
        level,
        reason,
        indicators: {
            pain_keywords: Math.round(painScore),
            maturity_score: Math.round(maturityScore),
            fragmentation_score: Math.round(fragmentationScore)
        }
    }
}
