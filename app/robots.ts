import type { MetadataRoute } from "next"

const SITE = "https://gaga-list.vercel.app"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/privacy", "/terms"],
      disallow: ["/app", "/admin", "/api", "/join", "/alexa"]
    },
    sitemap: `${SITE}/sitemap.xml`
  }
}
