"use client"

import Link from "next/link"
import { Container } from "@/components/ui/Container"
import { Button } from "@/components/ui/button"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { ArrowRight, GitBranch, Search, MessageSquare, Rocket, ShieldCheck } from "lucide-react"

export default function MethodPage() {
    return (
        <main className="min-h-screen pb-20 pt-24">
            <Container className="max-w-4xl space-y-24">

                {/* Intro */}
                <section className="space-y-6 text-center">
                    <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl lg:text-6xl">
                        Signals, not certainty.
                    </h1>
                    <p className="text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                        We don&apos;t predict the future. We quantify the present by listening to the noise that precedes a breakout.
                    </p>
                </section>

                {/* Signal Stack Explanation */}
                <section className="space-y-12">
                    <div className="text-center space-y-2">
                        <h2 className="text-3xl font-bold tracking-tight">The Signal Sack</h2>
                        <p className="text-muted-foreground">Our composite index is built from four distinct vectors.</p>
                    </div>

                    <div className="grid md:grid-cols-2 gap-8">
                        {/* Vector 1 */}
                        <div className="p-8 rounded-2xl border border-white/5 bg-card/30 backdrop-blur-sm space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-accent/10 text-accent">
                                    <GitBranch className="h-6 w-6" />
                                </div>
                                <h3 className="text-xl font-bold">Code Velocity</h3>
                            </div>
                            <p className="text-muted-foreground">
                                We track open source momentum and <strong className="font-bold text-foreground">npm package downloads</strong>. A spike in repo creation, fork activity, and download velocity often precedes commercial adoption by 6-12 months.
                            </p>
                            <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                                <div className="h-full bg-accent w-3/4 rounded-full" />
                            </div>
                        </div>

                        {/* Vector 2 */}
                        <div className="p-8 rounded-2xl border border-white/5 bg-card/30 backdrop-blur-sm space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                                    <Rocket className="h-6 w-6" />
                                </div>
                                <h3 className="text-xl font-bold">Launch Density</h3>
                            </div>
                            <p className="text-muted-foreground">
                                <strong className="font-bold text-foreground">App Store Intelligence</strong> and Product Hunt launches. We analyze market saturation and compute a "Quality Gap" score (low ratings = high opportunity) to find under-served mobile niches.
                            </p>
                            <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                                <div className="h-full bg-blue-500 w-1/2 rounded-full" />
                            </div>
                        </div>

                        {/* Vector 3 */}
                        <div className="p-8 rounded-2xl border border-white/5 bg-card/30 backdrop-blur-sm space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-purple-500/10 text-purple-500">
                                    <MessageSquare className="h-6 w-6" />
                                </div>
                                <h3 className="text-xl font-bold">Discussion Depth</h3>
                            </div>
                            <p className="text-muted-foreground">
                                Semantic analysis of <strong className="font-bold text-foreground">StackOverflow questions</strong>, Reddit threads, and Hacker News. We specifically mine for "Build Pressure"—unsolved technical problems and high-engagement complaints.
                            </p>
                            <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                                <div className="h-full bg-purple-500 w-2/3 rounded-full" />
                            </div>
                        </div>

                        {/* Vector 4 */}
                        <div className="p-8 rounded-2xl border border-white/5 bg-card/30 backdrop-blur-sm space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-green-500/10 text-green-500">
                                    <Search className="h-6 w-6" />
                                </div>
                                <h3 className="text-xl font-bold">Search Acceleration</h3>
                            </div>
                            <p className="text-muted-foreground">
                                Second-derivative analysis of Google Trends data. We look for accelerating growth, not just high volume.
                            </p>
                            <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                                <div className="h-full bg-green-500 w-4/5 rounded-full" />
                            </div>
                        </div>
                    </div>
                </section>

                {/* Confidence Explanation */}
                <section className="rounded-3xl border border-accent/20 bg-accent/5 p-8 md:p-12 text-center space-y-6">
                    <ShieldCheck className="h-12 w-12 text-accent mx-auto" />
                    <h2 className="text-2xl font-bold">How we compute confidence</h2>
                    <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                        Our confidence score is a weighted average of the four vectors above, penalized by &quot;noise&quot; (e.g., bot activity or paid marketing spikes). A score above 80% represents a <strong className="text-foreground">Statistical Breakout</strong>—meaning the trend has crossed the chasm from early adopters to early majority in at least two vectors.
                    </p>
                </section>

                {/* FAQ */}
                <section className="space-y-8">
                    <h2 className="text-3xl font-bold tracking-tight text-center">Frequently Asked Questions</h2>
                    <Accordion type="single" collapsible className="w-full">
                        <AccordionItem value="item-1">
                            <AccordionTrigger>Where does the data come from?</AccordionTrigger>
                            <AccordionContent>
                                We aggregate real-time data from public APIs including GitHub, Reddit, Google Trends, and various app store analytics providers.
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-2">
                            <AccordionTrigger>How often is the data updated?</AccordionTrigger>
                            <AccordionContent>
                                Our &quot;Live Preview&quot; and specific metric vectors are updated every 6 hours. Historical trendlines are recalculated daily.
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-3">
                            <AccordionTrigger>Can I export the data?</AccordionTrigger>
                            <AccordionContent>
                                Yes. On the Results page, you can download a CSV snapshot of the current forecast vectors (Premium plan only).
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-4">
                            <AccordionTrigger>Is this financial advice?</AccordionTrigger>
                            <AccordionContent>
                                Absolutely not. Trendly is a market intelligence tool for builders, researchers, and product teams. It quantifies attention, not asset prices.
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-5">
                            <AccordionTrigger>What does &quot;Locked&quot; mean on a forecast?</AccordionTrigger>
                            <AccordionContent>
                                Locking a forecast creates a timestamped proof of the prediction on our ledger. This allows you to prove you &quot;called it&quot; before it was obvious.
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </section>

                {/* CTA */}
                <section className="text-center py-12 md:py-20">
                    <Button size="lg" className="bg-foreground text-background hover:bg-foreground/90 h-14 px-10 text-lg rounded-full" asChild>
                        <Link href="/predict">
                            Start Forecasting <ArrowRight className="ml-2 h-5 w-5" />
                        </Link>
                    </Button>
                </section>

            </Container>
        </main>
    )
}
