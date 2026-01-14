import Link from "next/link"
import { Container } from "@/components/ui/Container"
import { Github } from "lucide-react"

export function Footer() {
    return (
        <footer className="w-full border-t border-white/5 bg-background/40 py-8 backdrop-blur-sm">
            <Container>
                <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">Trendly</span>
                        <span className="hidden md:inline text-muted-foreground">•</span>
                        <span className="text-sm text-muted-foreground">Signals, not certainty.</span>
                    </div>

                    <nav className="flex items-center gap-6">
                        <Link href="/predict" className="text-sm text-muted-foreground hover:text-accent transition-colors">
                            Predict
                        </Link>
                        <Link href="/explore" className="text-sm text-muted-foreground hover:text-accent transition-colors">
                            Explore
                        </Link>
                        <Link href="/method" className="text-sm text-muted-foreground hover:text-accent transition-colors">
                            Method
                        </Link>
                        <Link
                            href="https://github.com"
                            target="_blank"
                            rel="noreferrer"
                            className="text-muted-foreground hover:text-accent transition-colors"
                        >
                            <Github className="h-4 w-4" />
                            <span className="sr-only">GitHub</span>
                        </Link>
                    </nav>

                    <div className="text-xs text-muted-foreground/60 md:hidden">
                        © {new Date().getFullYear()} Trendly Inc.
                    </div>
                </div>
            </Container>
        </footer>
    )
}
