"use client"

import { useAuth } from "@/components/auth/AuthContext"
import { Button } from "@/components/ui/button"
import { TrendingUp, Loader2 } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import Image from "next/image"
import LogoImg from "@/assets/Logo.png"

import { Suspense } from "react"

function LoginForm() {
    const { user, signInWithEmail, signUpWithEmail, isLoading: authLoading } = useAuth()
    const router = useRouter()
    const searchParams = useSearchParams()
    const next = searchParams.get('next') || '/dashboard'

    const [isSignUp, setIsSignUp] = useState(false)
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        if (user && !authLoading) {
            router.push(next)
        }
    }, [user, authLoading, router, next])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)
        setLoading(true)

        try {
            if (isSignUp) {
                const { error } = await signUpWithEmail(email, password)
                if (error) throw error
                setError("Account created! Please check your email to confirm.")
            } else {
                const { error } = await signInWithEmail(email, password)
                if (error) throw error
                router.push(next)
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "An error occurred"
            setError(msg)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="w-full max-w-md p-8 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-2xl relative z-10 mx-4">
            <div className="flex flex-col items-center text-center space-y-6">
                <Image
                    src={LogoImg}
                    alt="Trendly Logo"
                    width={48}
                    height={48}
                    className="rounded-full ring-4 ring-accent/10"
                />

                <div className="space-y-2">
                    <h1 className="text-2xl font-bold font-serif text-white">
                        {isSignUp ? "Create an Account" : "Welcome Back"}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {isSignUp ? "Start analyzing market trends today." : "Sign in to continue forecasting."}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="w-full space-y-4 text-left">
                    <div className="space-y-2">
                        <label className="text-xs uppercase font-semibold text-muted-foreground ml-1">Email</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-black/20 border border-white/10 rounded-lg px-4 py-3 text-white placeholder:text-muted-foreground focus:outline-none focus:border-accent/50 transition-colors"
                            placeholder="name@example.com"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs uppercase font-semibold text-muted-foreground ml-1">Password</label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-black/20 border border-white/10 rounded-lg px-4 py-3 text-white placeholder:text-muted-foreground focus:outline-none focus:border-accent/50 transition-colors"
                            placeholder="••••••••"
                        />
                    </div>

                    {error && (
                        <div className={cn(
                            "p-3 rounded-lg text-sm text-center",
                            error.includes("confirm") ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
                        )}>
                            {error}
                        </div>
                    )}

                    <Button
                        size="lg"
                        className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-medium h-12 shadow-[0_0_20px_-5px_hsl(var(--accent))]"
                        disabled={loading || authLoading}
                        type="submit"
                    >
                        {loading ? (
                            <Loader2 className="h-5 w-5 animate-spin mr-2" />
                        ) : null}
                        {isSignUp ? "Sign Up" : "Log In"}
                    </Button>
                </form>

                <div className="text-sm text-muted-foreground pt-2">
                    {isSignUp ? "Already have an account?" : "Don't have an account?"}
                    <button
                        onClick={() => {
                            setIsSignUp(!isSignUp)
                            setError(null)
                        }}
                        className="ml-2 text-accent hover:underline font-medium focus:outline-none"
                    >
                        {isSignUp ? "Log In" : "Sign Up"}
                    </button>
                </div>

                <Button
                    variant="ghost"
                    className="w-full text-muted-foreground hover:text-white mt-4"
                    asChild
                >
                    <Link href="/">
                        Return Home
                    </Link>
                </Button>
            </div>
        </div>
    )
}

export default function LoginPage() {
    return (
        <main className="min-h-screen flex items-center justify-center relative overflow-hidden">
            {/* Background Effects */}
            <div className="absolute inset-0 bg-void -z-10" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-neon-blue/10 rounded-full blur-[120px] pointer-events-none" />

            <Suspense fallback={
                <div className="w-full max-w-md p-8 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl flex justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-accent" />
                </div>
            }>
                <LoginForm />
            </Suspense>
        </main>
    )
}
