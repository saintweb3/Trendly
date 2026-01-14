import { loadEnvConfig } from '@next/env'
import path from 'path'
import fs from 'fs'

// Use dynamic import to ensure env vars are loaded BEFORE the modules are evaluated
// Static imports are hoisted, which causes the imported modules (like supabase/server)
// to read process.env before loadEnvConfig() runs.

async function main() {
    const projectDir = process.cwd()
    loadEnvConfig(projectDir)

    const { runDiagnostics } = await import('@/lib/diagnostics/runDiagnostics')

    console.log("Running Trendly Diagnostics...")

    const report = await runDiagnostics()

    // Summary
    console.log(`\nStatus: ${report.status}`)
    Object.entries(report.checks).forEach(([key, val]) => {
        const result = val as any
        const color = result.status === 'PASS' ? '\x1b[32m' : (result.status === 'WARN' ? '\x1b[33m' : '\x1b[31m')
        const reset = '\x1b[0m'
        console.log(`${key.padEnd(15)}: ${color}${result.status}${reset} (${result.latency_ms}ms) - ${result.message}`)
    })

    // Write file
    const dir = path.join(process.cwd(), 'diagnostics')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir)

    const filename = `report-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
    const filepath = path.join(dir, filename)
    fs.writeFileSync(filepath, JSON.stringify(report, null, 2))

    console.log(`\nFull report saved to: ${filepath}`)

    if (report.status === 'FAIL') process.exit(1)
}

main().catch(console.error)
