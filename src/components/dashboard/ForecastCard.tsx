"use client"

import { cn } from "@/lib/utils"
import { TrendingUp, Lock } from "lucide-react"
import { ResponsiveContainer, Area, AreaChart } from "recharts"
import Image from "next/image"
import LogoImg from "@/assets/Logo.png"

interface Vector {
    name: string
    growth: string
    data: number[]
}

interface ForecastCardProps {
    title: string
    timestamp?: string
    confidence: number // 0-100
    vectors: Vector[]
    className?: string
}

export function ForecastCard({ title, timestamp, confidence, vectors, className }: ForecastCardProps) {
    // Confidence segments (5 total)
    const segments = [20, 40, 60, 80, 100];
    const formattedTitle = title.toLowerCase().replace(/\s+/g, '-');

    return (
        <div className={cn(
            "relative overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-card to-background shadow-2xl backdrop-blur-md group hover:border-accent/40 transition-all duration-500",
            className
        )}>
            {/* Glossy sheen effect overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

            <div className="p-6 space-y-6">
                {/* Header */}
                <div className="flex justify-between items-start">
                    <div className="space-y-1">
                        <h3 className="text-xl font-bold tracking-tight text-foreground">{title}</h3>
                        {timestamp && (
                            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground/80">
                                <Lock className="h-3 w-3" />
                                <span>LOCKED: {timestamp}</span>
                            </div>
                        )}
                        {!timestamp && (
                            <p className="text-xs text-muted-foreground">
                                {confidence >= 70 ? "Breakout signals detected" :
                                    confidence >= 40 ? "Early momentum forming" :
                                        "Weak signal — exploratory only"}
                            </p>
                        )}
                    </div>
                    <Image
                        src={LogoImg}
                        alt="Trendly"
                        width={32}
                        height={32}
                        className="rounded-full border border-accent/20"
                    />
                </div>

                {/* Confidence Meter */}
                <div className="space-y-2">
                    <div className="flex justify-between text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                        <span>Signal Integrity</span>
                        <span className="text-foreground">{confidence}%</span>
                    </div>
                    <div className="flex gap-1 h-1.5">
                        {segments.map((threshold, i) => (
                            <div
                                key={i}
                                className={cn(
                                    "flex-1 rounded-full transition-all duration-700 ease-out",
                                    confidence >= threshold
                                        ? "bg-accent shadow-[0_0_8px_0_hsl(var(--accent)/0.5)]"
                                        : "bg-muted/20"
                                )}
                            />
                        ))}
                    </div>
                </div>

                {/* Breakout Vectors or Relevant Themes */}
                {confidence < 20 ? (
                    <div className="space-y-4">
                        <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-4">
                            <h4 className="flex items-center gap-2 text-sm font-semibold text-yellow-500 mb-2">
                                <Lock className="h-4 w-4" />
                                Insufficient Momentum for Breakout Call
                            </h4>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                We detected activity, but no clear &quot;breakout&quot; velocity yet.
                                Showing relevant themes instead to help you navigate this space.
                            </p>
                        </div>
                        <div className="space-y-3 opacity-80">
                            {vectors.length > 0 ? (
                                vectors.slice(0, 3).map((vector, i) => (
                                    <div key={i} className="flex items-center justify-between p-3 rounded-lg border border-white/5 bg-white/5">
                                        <span className="text-sm font-medium text-foreground/80">{vector.name}</span>
                                        <span className="text-xs text-muted-foreground">Monitoring</span>
                                    </div>
                                ))
                            ) : (
                                <div className="p-3 text-center rounded-lg border border-white/5 bg-white/5">
                                    <span className="text-sm text-muted-foreground">Low signal — showing closest adjacent patterns below</span>
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <h4 className="text-xs uppercase tracking-widest text-accent font-semibold mb-2">Confirmed Breakouts</h4>
                        {vectors.map((vector, i) => (
                            <div key={i} className="flex items-center justify-between group/vector">
                                <div className="flex flex-col">
                                    <span className="text-sm font-medium text-foreground/90 group-hover/vector:text-accent transition-colors">
                                        {vector.name}
                                    </span>
                                    <span className="text-xs text-accent font-mono">{vector.growth}</span>
                                </div>

                                {/* Mini Sparkline */}
                                <div className="h-8 w-24 opacity-60 group-hover/vector:opacity-100 transition-opacity">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={vector.data.map(d => ({ value: d }))}>
                                            <defs>
                                                <linearGradient id={`gradient-${formattedTitle}-${i}`} x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="hsl(var(--accent))" stopOpacity={0.3} />
                                                    <stop offset="95%" stopColor="hsl(var(--accent))" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <Area
                                                type="monotone"
                                                dataKey="value"
                                                stroke="hsl(var(--accent))"
                                                fill={`url(#gradient-${formattedTitle}-${i})`}
                                                strokeWidth={2}
                                                isAnimationActive={false}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Footer / Watermark */}
                <div className="absolute bottom-0 right-0 p-4 opacity-10 pointer-events-none">
                    <TrendingUp className="h-24 w-24 -mr-8 -mb-8" />
                </div>
            </div>
        </div>
    )
}
