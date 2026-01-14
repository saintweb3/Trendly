export const ThemeTokens = {
    colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: "hsl(var(--card))",
        primary: "hsl(var(--primary))",
        accent: "hsl(var(--accent))",
        border: "hsl(var(--border))",
    },
    spacing: {
        container: "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8",
        section: "py-12 md:py-24",
    },
    effects: {
        glass: "bg-background/60 backdrop-blur-md border border-border/50",
        gradient: "bg-gradient-to-b from-background to-background/80",
    },
} as const;
