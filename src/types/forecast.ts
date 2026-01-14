export interface SignalSignatures {
    githubMomentum: number
    launchDensity: number
    discussionDepth: number
    searchAcceleration: number
    npmVelocity: number
    redditSignal: number
    stackoverflowSignal: number
    appStoreSignal: number
}

export interface VectorKeyPlayer {
    name: string
    url: string
    type: 'repo' | 'product' | 'discussion' | 'package' | 'thread' | 'question' | 'app'
    stars?: number
    velocity?: number
    age_days?: number
}

export interface VectorSignals {
    github: number
    launch: number
    discussion: number
    search: number
    npm: number
    reddit: number
    stackoverflow: number
    appStore: number
}

export interface VectorTimeContext {
    avg_age_months: number
    newest_signal_days: number
    recent_activity: string
}

export interface VectorMetrics {
    repo_count: number
    total_stars: number
    avg_velocity: number
    stars_gained_90d: number
    launch_count: number
    avg_upvotes: number
    thread_count: number
    total_comments: number
    trend_change_pct: number
    // New Metrics
    npm_downloads: number
    npm_growth: number
    reddit_threads: number
    reddit_engagement: number
    so_questions: number
    app_count: number
    app_rating: number
}

export type Vector = BreakoutVector

export interface BreakoutVector {
    title: string
    why_now: string
    key_players: VectorKeyPlayer[]
    signal_strength: number
    signals?: VectorSignals
    metrics?: VectorMetrics
    time_context?: VectorTimeContext
    insights?: {
        what_it_is: string
        why_now: string
        build_opportunities: string[]
        who_its_for: string
    }
}

export interface ForecastData {
    confidence: number
    signal_stack: {
        github: number
        launch: number
        discussion: number
        search: number
        subcategories?: Array<{
            label: string
            confidence: number
            status: "breakout" | "emerging" | "low_signal"
            drivers: string[]
        }>
        build_pressure?: {
            score: number
            level: "HIGH" | "MEDIUM" | "LOW"
            reason: string
            indicators: {
                pain_keywords: number
                maturity_score: number
                fragmentation_score: number
            }
        }
        driver?: string
    }
    vectors: BreakoutVector[]
    x_post: string
    signals?: {
        github_momentum?: unknown
        launch_density?: unknown
        discussion_depth?: unknown
        search_acceleration?: unknown
        app_store_opportunity?: unknown
    }
}

export type ForecastResult = ForecastData

export interface FullForecastResponse {
    status: string
    niche: string
    timeframe: string
    freshness: string
    missing_sources: string[]
    forecast: ForecastData
    signals: {
        github_momentum: unknown
        launch_density: unknown
        discussion_depth: unknown
        search_acceleration: unknown
    }
    meta: {
        rate_limit_remaining: number
    }
}
