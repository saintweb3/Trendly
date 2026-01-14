"use client"

import Image from "next/image"
import Link from "next/link"
import { Menu, TrendingUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Container } from "@/components/ui/Container"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { useAuth } from "@/components/auth/AuthContext"
import LogoImg from "@/assets/Logo.png"

const navLinks = [
    { href: "/predict", label: "Predict" },
    { href: "/explore", label: "Explore" },
    { href: "/method", label: "Method" },
]

export function Navbar() {
    const { user, signOut } = useAuth()

    return (
        <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/60 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
            <Container className="flex h-16 items-center justify-between">
                <Link href="/" className="flex items-center gap-2 transition-opacity hover:opacity-80">
                    <Image src={LogoImg} alt="Trendly Logo" width={64} height={64} className="rounded-full" />
                </Link>

                {/* Desktop Nav */}
                <nav className="hidden md:flex items-center gap-8">
                    {navLinks.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            className="text-sm font-medium text-muted-foreground transition-colors hover:text-accent"
                        >
                            {link.label}
                        </Link>
                    ))}

                </nav>

                <div className="hidden md:flex items-center gap-4">
                    {!user ? (
                        <Button
                            asChild
                            className="bg-white/5 text-foreground hover:bg-white/10 hover:text-accent border border-white/10"
                        >
                            <Link href="/login">Log In</Link>
                        </Button>
                    ) : (
                        <Button
                            onClick={() => signOut()}
                            className="bg-white/5 text-foreground hover:bg-white/10 hover:text-accent border border-white/10"
                        >
                            Log Out
                        </Button>
                    )}
                    <Button
                        asChild
                        className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-[0_0_20px_-5px_hsl(var(--accent))]"
                    >
                        <Link href="/predict">
                            Run a Forecast
                        </Link>
                    </Button>
                </div>

                {/* Mobile Nav */}
                <Sheet>
                    <SheetTrigger asChild>
                        <Button variant="ghost" size="icon" className="md:hidden">
                            <Menu className="h-6 w-6" />
                            <span className="sr-only">Toggle menu</span>
                        </Button>
                    </SheetTrigger>
                    <SheetContent side="right" className="w-[300px] border-l border-white/10 bg-background/95 backdrop-blur-xl">
                        <div className="flex flex-col gap-8 mt-8">
                            <nav className="flex flex-col gap-4">
                                {navLinks.map((link) => (
                                    <Link
                                        key={link.href}
                                        href={link.href}
                                        className="text-lg font-medium text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                        {link.label}
                                    </Link>
                                ))}

                            </nav>
                            <div className="flex flex-col gap-3">
                                {!user ? (
                                    <Button
                                        asChild
                                        className="w-full bg-white/5 border border-white/10"
                                    >
                                        <Link href="/login">Log In</Link>
                                    </Button>
                                ) : (
                                    <Button
                                        onClick={() => signOut()}
                                        className="w-full bg-white/5 border border-white/10"
                                    >
                                        Log Out
                                    </Button>
                                )}
                                <Button className="w-full bg-accent text-accent-foreground" asChild>
                                    <Link href="/predict">
                                        Run a Forecast
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    </SheetContent>
                </Sheet>
            </Container>
        </header>
    )
}
