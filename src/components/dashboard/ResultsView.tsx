"use client"

import { useState, useRef } from "react"
import { toPng } from "html-to-image"
import { Container } from "@/components/ui/Container"
import { Button } from "@/components/ui/button"
import { ForecastCard } from "@/components/dashboard/ForecastCard"
import { SignalMetricsData } from "@/components/dashboard/SignalStack"
import { BreakoutVectorCard } from "@/components/dashboard/BreakoutVectorCard"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Lock, Share2, GitBranch, MessageSquare, Search, Database, AlertCircle, Download, Smartphone } from "lucide-react"
import { ForecastData } from "@/types/forecast"

export function ResultsView({ niche, data, missingSources = [] }: { niche: string, data: ForecastData, missingSources?: string[] }) {
    const [isLocked, setIsLocked] = useState(false)
    const [isCopied, setIsCopied] = useState(false)
    const [isCapturing, setIsCapturing] = useState(false)
    const cardRef = useRef<HTMLDivElement>(null)



    const dateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

    // Generate the X post caption
    const getXCaption = () => {
        const confidenceEmoji = data.confidence >= 70 ? '🔥' : data.confidence >= 40 ? '📈' : '🔍'
        const topVectors = data.vectors.slice(0, 2).map(v => v.title).join(', ')

        return `${confidenceEmoji} Just ran a trend forecast for "${niche}" on @TrendlyApp

Confidence: ${data.confidence}%
${topVectors ? `Top signals: ${topVectors}` : ''}

Finding what's about to trend before it does.
#buildinpublic #indiehackers`
    }

    const handleCopy = async () => {
        if (isCapturing || !cardRef.current) return

        setIsCapturing(true)

        try {
            // Capture the card as PNG
            const dataUrl = await toPng(cardRef.current, {
                quality: 1,
                pixelRatio: 2,
                backgroundColor: '#0a0a0a'
            })

            // Convert to blob and copy to clipboard
            const response = await fetch(dataUrl)
            const blob = await response.blob()

            // Try to copy image to clipboard (only works on some browsers)
            try {
                await navigator.clipboard.write([
                    new ClipboardItem({ 'image/png': blob })
                ])
                console.log('Image copied to clipboard')
            } catch (clipboardErr) {
                console.log('Clipboard API not supported or failed', clipboardErr)
            }

            // Open X compose with caption
            const caption = encodeURIComponent(getXCaption())
            window.open(`https://twitter.com/intent/tweet?text=${caption}`, '_blank')

            setIsCopied(true)
            setTimeout(() => setIsCopied(false), 3000)
        } catch (err) {
            console.error('Failed to capture card:', err)
        } finally {
            setIsCapturing(false)
        }
    }

    // Transform API vectors to Component props
    // Now using actual per-vector signals from the backend
    const vectors = data.vectors.map(v => {
        // Use per-vector signals if available, otherwise fallback to derived
        const vectorSignals = v.signals || {
            github: v.key_players.some(p => p.type === 'repo') ? v.signal_strength : 0,
            launch: v.key_players.some(p => p.type === 'product') ? v.signal_strength * 0.8 : 0,
            discussion: v.key_players.some(p => p.type === 'discussion') ? v.signal_strength * 0.7 : 0,
            search: v.signal_strength * 0.5,
            npm: 0,
            reddit: 0,
            stackoverflow: 0,
            appStore: 0
        }

        // Transform VectorMetrics to SignalMetricsData for SignalStack
        const signalMetrics: SignalMetricsData | undefined = v.metrics ? {
            github: v.metrics.repo_count > 0 ? { stars: v.metrics.total_stars, velocity: v.metrics.avg_velocity } : undefined,
            launch: v.metrics.launch_count > 0 ? { count: v.metrics.launch_count, avgUpvotes: v.metrics.avg_upvotes } : undefined,
            discussion: v.metrics.thread_count > 0 ? { threads: v.metrics.thread_count, comments: v.metrics.total_comments } : undefined,
            search: v.metrics.trend_change_pct !== 0 ? { changePct: v.metrics.trend_change_pct } : undefined,
            npm: v.metrics.npm_downloads > 0 ? { downloads: v.metrics.npm_downloads, growth: v.metrics.npm_growth } : undefined,
            reddit: v.metrics.reddit_threads > 0 ? { threads: v.metrics.reddit_threads, engagement: v.metrics.reddit_engagement } : undefined,
            so: v.metrics.so_questions > 0 ? { questions: v.metrics.so_questions } : undefined,
            appStore: v.metrics.app_count > 0 ? { count: v.metrics.app_count, rating: v.metrics.app_rating } : undefined
        } : undefined

        return {
            title: v.title,
            whyNow: v.why_now,
            signals: {
                githubMomentum: vectorSignals.github,
                launchDensity: vectorSignals.launch,
                discussionDepth: vectorSignals.discussion,
                searchAcceleration: vectorSignals.search,
                npmVelocity: vectorSignals.npm || 0,
                redditSignal: vectorSignals.reddit || 0,
                stackoverflowSignal: vectorSignals.stackoverflow || 0,
                appStoreSignal: vectorSignals.appStore || 0
            },
            keyPlayers: v.key_players,
            timeContext: v.time_context,
            signalMetrics // Pass metrics through for SignalStack
        }
    })

    // Determine signals for stack
    const signals = {
        githubMomentum: data.signal_stack.github,
        launchDensity: data.signal_stack.launch,
        discussionDepth: data.signal_stack.discussion,
        searchAcceleration: data.signal_stack.search
    }

    return (
        <main className="min-h-screen pb-20 pt-24">
            <Container className="max-w-7xl">
                <div className="flex flex-col gap-12">

                    {/* Top Section */}
                    <section className="grid md:grid-cols-2 gap-8 items-start">
                        <div className="space-y-6">
                            <div className="space-y-2">
                                <h1 className="text-3xl font-bold tracking-tight">Forecast Results</h1>
                                <p className="text-muted-foreground">Analysis based on {niche} trend signals.</p>
                                {missingSources.length > 0 && (
                                    <div className="flex items-center gap-2 text-amber-500 text-sm bg-amber-500/10 px-3 py-2 rounded-lg border border-amber-500/20">
                                        <AlertCircle className="h-4 w-4" />
                                        <span>Data partial. Sources failed: {missingSources.join(', ')}</span>
                                    </div>
                                )}
                                {data.signal_stack?.driver === 'pressure' && (
                                    <div className="flex items-center gap-2 text-violet-400 text-sm bg-violet-400/10 px-3 py-2 rounded-lg border border-violet-400/20">
                                        <Database className="h-4 w-4" />
                                        <span>High Build Pressure detected. Mature ecosystem with persistent pain points.</span>
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap gap-4">
                                <Button
                                    variant="outline"
                                    className={`border-white/10 ${isLocked ? 'bg-accent/10 border-accent/20 text-accent' : 'hover:bg-white/5'}`}
                                    onClick={() => setIsLocked(!isLocked)}
                                >
                                    <Lock className="mr-2 h-4 w-4" />
                                    {isLocked ? "Prediction Locked" : "Lock Prediction"}
                                </Button>
                                <Button
                                    variant="outline"
                                    className="border-white/10 hover:bg-white/5"
                                    onClick={handleCopy}
                                    disabled={isCapturing}
                                >
                                    {isCapturing ? (
                                        <><Download className="mr-2 h-4 w-4 animate-pulse" />Generating...</>
                                    ) : isCopied ? (
                                        <><Share2 className="mr-2 h-4 w-4" />Shared!</>
                                    ) : (
                                        <><Share2 className="mr-2 h-4 w-4" />Share to X</>
                                    )}
                                </Button>
                            </div>
                        </div>

                        <div className="flex justify-center md:justify-end">
                            <div ref={cardRef}>
                                <ForecastCard
                                    title={niche}
                                    timestamp={isLocked ? dateStr : undefined}
                                    confidence={data.confidence}
                                    vectors={vectors.slice(0, 3).map(v => ({ name: v.title, growth: 'High', data: [10, 40, 30, 70, 60, 90] }))}
                                    className="w-full max-w-md shadow-[0_0_50px_-15px_hsl(var(--accent)/0.2)]"
                                />
                            </div>
                        </div>
                    </section>

                    <hr className="border-white/5" />

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                        {/* Vectors */}
                        <div className="lg:col-span-2 space-y-8">
                            <div className="flex items-center justify-between">
                                <h2 className="text-2xl font-bold tracking-tight">Breakout Vectors</h2>
                                <Badge variant="outline" className="border-accent/20 text-accent bg-accent/5">
                                    {data.vectors.length} Signals Detected
                                </Badge>
                            </div>
                            <div className="grid gap-6">
                                {vectors.map((vector, i) => (
                                    <BreakoutVectorCard
                                        key={i}
                                        title={vector.title}
                                        whyNow={vector.whyNow}
                                        signals={vector.signals}
                                        keyPlayers={vector.keyPlayers}
                                        timeContext={vector.timeContext}
                                        signalMetrics={vector.signalMetrics}
                                        insights={data.vectors[i]?.insights as { what_it_is: string; why_now: string; build_opportunities: string[]; who_its_for: string } | undefined}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* Summary */}
                        {/* Summary */}

                        <div className="space-y-6">
                            <Card className="bg-card/30 border-white/10 backdrop-blur-md">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-lg">
                                        <Database className="h-4 w-4 text-accent" /> Signals Summary
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <ul className="space-y-4 text-sm text-muted-foreground">
                                        <li className="flex gap-3">
                                            <span className="flex h-2 w-2 translate-y-1.5 rounded-full bg-accent" />
                                            Confidence Score: {data.confidence}%
                                            {data.signal_stack?.driver === 'pressure' && <span className="text-violet-400 font-medium ml-1">(Build Pressure Driven)</span>}
                                        </li>
                                        {data.confidence > 60 && data.signal_stack?.driver !== 'pressure' && (
                                            <li className="flex gap-3">
                                                <span className="flex h-2 w-2 translate-y-1.5 rounded-full bg-accent" />
                                                Strong cross-confirmation detected across multiple sources.
                                            </li>
                                        )}
                                        {data.signal_stack?.build_pressure && (
                                            <li className="flex gap-3">
                                                <span className={`flex h-2 w-2 translate-y-1.5 rounded-full ${data.signal_stack.build_pressure.level === 'HIGH' ? 'bg-violet-500' : 'bg-white/20'}`} />
                                                Build Pressure: <span className={data.signal_stack.build_pressure.level === 'HIGH' ? 'text-violet-400 font-bold' : ''}>{data.signal_stack.build_pressure.level}</span>
                                                <span className="text-muted-foreground/60">({data.signal_stack.build_pressure.reason})</span>
                                            </li>
                                        )}
                                        <li className="flex gap-3">
                                            <span className="flex h-2 w-2 translate-y-1.5 rounded-full bg-accent" />
                                            Driven by: {data.vectors.slice(0, 2).map(v => v.title).join(", ")}
                                        </li>
                                    </ul>
                                </CardContent>
                            </Card>

                            <div className="space-y-3">
                                <h3 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">
                                    Data Sources
                                </h3>
                                <div className="flex flex-wrap gap-2">
                                    {[
                                        { name: 'GitHub', icon: GitBranch, active: true },
                                        { name: 'Hacker News', icon: MessageSquare, active: true },
                                        { name: 'Google Trends', icon: Search, active: true },
                                        { name: 'App Store', icon: Smartphone, active: true },
                                    ].map((source) => (
                                        <Badge
                                            key={source.name}
                                            variant={missingSources.includes(source.name.toLowerCase().replace(' ', '')) ? "destructive" : "secondary"}
                                            className="bg-white/5 hover:bg-white/10 text-muted-foreground border-white/5 py-1.5 px-3 gap-2"
                                        >
                                            <source.icon className="h-3 w-3" />
                                            {source.name}
                                        </Badge>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </Container >
        </main >
    )
}
