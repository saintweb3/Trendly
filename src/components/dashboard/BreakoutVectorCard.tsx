import { useState } from "react"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { SignalStack, SignalSignatures, SignalMetricsData } from "./SignalStack"
import { Line, LineChart, ResponsiveContainer } from "recharts"
import { GitBranch, Rocket, MessageSquare, ChevronDown, ChevronUp, Star, TrendingUp, Clock } from "lucide-react"
import { VectorTimeContext, VectorKeyPlayer } from "@/types/forecast"

interface BreakoutVectorCardProps {
    title: string
    whyNow: string
    signals: SignalSignatures
    keyPlayers: VectorKeyPlayer[]
    sparklineData?: number[]
    className?: string
    timeContext?: VectorTimeContext
    signalMetrics?: SignalMetricsData
    insights?: {
        what_it_is: string
        why_now: string
        build_opportunities: string[]
        who_its_for: string
    }
}

export function BreakoutVectorCard({
    title,
    whyNow,
    signals,
    keyPlayers,
    sparklineData,
    className,
    timeContext,
    signalMetrics,
    insights
}: BreakoutVectorCardProps) {
    const [showInsights, setShowInsights] = useState(false)

    // Format star count for display (e.g., 1.2k)
    const formatStars = (stars?: number) => {
        if (!stars) return null
        if (stars >= 1000) return `${(stars / 1000).toFixed(1)}k`
        return stars.toString()
    }


    return (
        <Card className={cn("overflow-hidden border-white/5 bg-white/5 backdrop-blur-sm transition-all hover:bg-white/10", className)}>
            <div className="p-6 grid gap-6 md:grid-cols-2 lg:grid-cols-7">
                <div className="space-y-4 lg:col-span-4">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-xl font-bold tracking-tight text-white">{title}</h3>
                            <Badge variant="outline" className="border-accent/40 text-accent bg-accent/10 text-[10px] uppercase tracking-wider">
                                Breakout
                            </Badge>
                            {timeContext && (
                                <Badge variant="outline" className="border-white/20 text-muted-foreground bg-white/5 text-[10px] gap-1">
                                    <Clock className="h-2.5 w-2.5" />
                                    {timeContext.recent_activity}
                                </Badge>
                            )}
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            {whyNow}
                        </p>
                    </div>

                    <div className="space-y-2">
                        <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground/80">Key Drivers</h4>
                        <div className="flex flex-wrap gap-2">
                            {keyPlayers.map((player, i) => (
                                <a
                                    key={i}
                                    href={player.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="group"
                                >
                                    <Badge variant="secondary" className="bg-white/5 hover:bg-accent/20 hover:text-accent transition-colors cursor-pointer gap-1.5 pl-2 pr-2.5 py-1.5">
                                        {player.type === 'repo' && <GitBranch className="h-3 w-3 opacity-50 group-hover:opacity-100" />}
                                        {player.type === 'product' && <Rocket className="h-3 w-3 opacity-50 group-hover:opacity-100" />}
                                        {player.type === 'discussion' && <MessageSquare className="h-3 w-3 opacity-50 group-hover:opacity-100" />}
                                        <span className="max-w-[150px] truncate">{player.name}</span>
                                        {player.type === 'repo' && player.stars && (
                                            <span className="flex items-center gap-0.5 text-[10px] text-amber-400 ml-1">
                                                <Star className="h-2.5 w-2.5 fill-current" />
                                                {formatStars(player.stars)}
                                            </span>
                                        )}
                                        {player.type === 'repo' && player.velocity && player.velocity > 2 && (
                                            <span className="flex items-center gap-0.5 text-[10px] text-emerald-400 ml-0.5">
                                                <TrendingUp className="h-2.5 w-2.5" />
                                            </span>
                                        )}
                                    </Badge>
                                </a>
                            ))}
                        </div>
                    </div>

                    {insights && (
                        <div className="pt-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setShowInsights(!showInsights)}
                                className="text-xs text-muted-foreground hover:text-accent p-0 h-auto"
                            >
                                {showInsights ? <ChevronUp className="mr-1 h-3 w-3" /> : <ChevronDown className="mr-1 h-3 w-3" />}
                                {showInsights ? "Hide Build Insights" : "Show Build Insights"}
                            </Button>

                            {showInsights && (
                                <div className="mt-3 p-4 rounded-lg bg-black/20 border border-white/5 text-sm space-y-3 animate-in fade-in slide-in-from-top-1">
                                    <div>
                                        <h5 className="font-semibold text-accent/90 mb-1 text-xs uppercase tracking-wide">What it is</h5>
                                        <p className="text-muted-foreground">{insights.what_it_is}</p>
                                    </div>
                                    <div>
                                        <h5 className="font-semibold text-accent/90 mb-1 text-xs uppercase tracking-wide">Target Audience</h5>
                                        <p className="text-muted-foreground">{insights.who_its_for}</p>
                                    </div>
                                    <div>
                                        <h5 className="font-semibold text-accent/90 mb-1 text-xs uppercase tracking-wide">Build Opportunities</h5>
                                        <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                                            {insights.build_opportunities.map((opp: string, k: number) => (
                                                <li key={k}>{opp}</li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="space-y-4 lg:col-span-3">
                    <div className="rounded-lg bg-black/20 p-4 border border-white/5">
                        <SignalStack signals={signals} metrics={signalMetrics} />
                    </div>
                </div>
            </div>

            {/* Sparkline Footer if data exists */}
            {sparklineData && (
                <div className="h-16 w-full mt-auto border-t border-white/5 bg-accent/5">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={sparklineData.map((val, i) => ({ val, i }))}>
                            <Line
                                type="monotone"
                                dataKey="val"
                                stroke="hsl(var(--accent))"
                                strokeWidth={1.5}
                                dot={false}
                                strokeOpacity={0.6}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            )}
        </Card>
    )

}
