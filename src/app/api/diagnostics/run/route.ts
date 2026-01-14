import { NextRequest, NextResponse } from 'next/server'
import { runDiagnostics } from '@/lib/diagnostics/runDiagnostics'
import fs from 'fs'
import path from 'path'
import os from 'os'

export const dynamic = 'force-dynamic' // Ensure it always runs fresh

export async function GET(req: NextRequest) {
    // 1. Auth Check
    const adminKey = process.env.ADMIN_DIAGNOSTICS_KEY
    const headerKey = req.headers.get('x-trendly-admin-key')

    if (!adminKey || headerKey !== adminKey) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 2. Run Diagnostics
    const report = await runDiagnostics()

    // 3. Write to File
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const filename = `trendly-diagnostics-${timestamp}.json`
    const tmpDir = os.tmpdir()
    const filePath = path.join(tmpDir, filename)

    try {
        fs.writeFileSync(filePath, JSON.stringify(report, null, 2))
    } catch (e) {
        console.error('Failed to write diagnostic report to disk:', e)
        // Check if we can write to /tmp explicitly if os.tmpdir() failed?
        // Usually os.tmpdir() is correct.
    }

    // 4. Return Report
    return NextResponse.json({
        message: 'Diagnostics completed',
        report_file: filePath,
        report
    })
}
