import type { NextConfig } from 'next'

// Baseline security headers. A full Content-Security-Policy needs nonces for
// Next's inline scripts and is tracked in docs/development/KNOWN_ISSUES.md.
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
]

const nextConfig: NextConfig = {
  // Lets e2e tests build into their own folder without clobbering .next
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
  // Dev only: let phones on the same Wi-Fi load the dev server (npm run dev:lan).
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.16.*.*'],
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
