"use client"

import { cn } from "@/lib/utils"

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

export interface SignalMetricsData {
    github?: { stars: number; velocity: number }
    launch?: { count: number; avgUpvotes: number }
    discussion?: { threads: number; comments: number }
    search?: { changePct: number }
    npm?: { downloads: number; growth: number }
    reddit?: { threads: number; engagement: number }
    so?: { questions: number }
    appStore?: { count: number; rating: number }
}

interface SignalStackProps {
    signals: SignalSignatures
    metrics?: SignalMetricsData
    className?: string
}

export function SignalStack({ signals, metrics, className }: SignalStackProps) {
    // Format numbers for display
    const formatNum = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n.toString()

    const categories = [
        {
            key: 'githubMomentum' as keyof SignalSignatures,
            label: 'GitHub Momentum',
            getMetric: () => metrics?.github ? `${formatNum(metrics.github.stars)}★ · ${metrics.github.velocity}★/day` : null
        },
        {
            key: 'npmVelocity' as keyof SignalSignatures,
            label: 'Code Velocity',
            getMetric: () => metrics?.npm ? `${formatNum(metrics.npm.downloads)} downloads · ${metrics.npm.growth}% growth` : null
        },
        {
            key: 'launchDensity' as keyof SignalSignatures,
            label: 'Launch Density',
            getMetric: () => metrics?.launch ? `${metrics.launch.count} launch${metrics.launch.count > 1 ? 'es' : ''} · ${metrics.launch.avgUpvotes} avg upvotes` : null
        },
        {
            key: 'discussionDepth' as keyof SignalSignatures,
            label: 'Discussion Depth',
            getMetric: () => metrics?.discussion ? `${metrics.discussion.threads} thread${metrics.discussion.threads > 1 ? 's' : ''} · ${metrics.discussion.comments} comments` : null
        },
        {
            key: 'redditSignal' as keyof SignalSignatures,
            label: 'Community Pain',
            getMetric: () => metrics?.reddit ? `${metrics.reddit.threads} threads · ${formatNum(metrics.reddit.engagement)} engagement` : null
        },
        {
            key: 'stackoverflowSignal' as keyof SignalSignatures,
            label: 'Build Pressure',
            getMetric: () => metrics?.so ? `${metrics.so.questions} questions` : null
        },
        {
            key: 'appStoreSignal' as keyof SignalSignatures,
            label: 'App Opportunity',
            getMetric: () => metrics?.appStore ? `${metrics.appStore.count} apps · ${metrics.appStore.rating.toFixed(1)} avg rating` : null
        },
        {
            key: 'searchAcceleration' as keyof SignalSignatures,
            label: 'Search Velocity',
            getMetric: () => metrics?.search && metrics.search.changePct !== 0 ? `${metrics.search.changePct > 0 ? '+' : ''}${metrics.search.changePct}% trend` : null
        },
    ]

    // Identify dominant signal for tinting
    const scores = categories.map(c => signals[c.key]);
    const maxScore = Math.max(...scores);
    // Only apply dominance if there is a meaningful score (>0)
    const dominantKey = maxScore > 0 ? categories.find(c => signals[c.key] === maxScore)?.key : null;

    return (
        <div className={cn("space-y-3", className)}>
            {categories.map((cat) => {
                const rawScore = signals[cat.key];
                const isDominant = cat.key === dominantKey;
                const metricLabel = cat.getMetric();

                // Calculate full bars and fractional remainder
                const barValue = 20;
                const fullBars = Math.floor(rawScore / barValue);
                const fractional = rawScore % barValue;
                const partialWidthPercent = 70 + (fractional / barValue) * 30;

                return (
                    <div key={cat.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-3 text-sm">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className={cn(
                                    "text-muted-foreground font-medium text-xs uppercase transition-colors whitespace-nowrap",
                                    isDominant && "text-accent/90"
                                )}>
                                    {cat.label}
                                </span>
                                {isDominant && (
                                    <span className="hidden sm:inline-block shrink-0 text-[10px] text-accent/70 font-mono tracking-tighter border border-accent/20 px-1 rounded">
                                        PRI
                                    </span>
                                )}
                            </div>

                            <div className="flex gap-1 shrink-0">
                                {[1, 2, 3, 4, 5].map((level) => {
                                    const isFull = level <= fullBars;
                                    const isPartial = level === fullBars + 1;
                                    const isActive = isFull || (isPartial && fractional > 0);

                                    return (
                                        <div
                                            key={level}
                                            style={{
                                                width: isPartial && fractional > 0 ? `${(partialWidthPercent / 100) * 16}px` : undefined
                                            }}
                                            className={cn(
                                                "h-1.5 w-4 rounded-full transition-all duration-500",
                                                isActive
                                                    ? cn(
                                                        "bg-accent shadow-[0_0_8px_0_hsl(var(--accent)/0.5)]",
                                                        isDominant && "bg-accent brightness-110 shadow-[0_0_12px_1px_hsl(var(--accent)/0.6)]"
                                                    )
                                                    : "bg-white/10"
                                            )}
                                        />
                                    )
                                })}
                            </div>
                        </div>
                        {metricLabel && (
                            <p className="text-[10px] text-muted-foreground/60 font-mono pl-0">{metricLabel}</p>
                        )}
                    </div>
                )
            })}
        </div>
    )
}
