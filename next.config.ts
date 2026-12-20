import type { NextConfig } from "next"
import withPWAInit from "@ducanh2912/next-pwa"

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  cacheOnFrontEndNav: false,
  reloadOnOnline: false,
  disable: false
})

const nextConfig: NextConfig = {
  // Cabeçalhos básicos. Sem CSP e sem X-Frame-Options de propósito: dependem de
  // saber onde o app é embutido e de carregar scripts de terceiros; ficam para depois.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(self)"
          }
        ]
      }
    ]
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "qcejgeazpduqpnsakqvn.supabase.co",
        pathname: "/storage/v1/object/public/**"
      },
      {
        protocol: "https",
        hostname: "ui-avatars.com"
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com" // Google OAuth avatars
      }
    ]
  }
}
export default withPWA(nextConfig)
