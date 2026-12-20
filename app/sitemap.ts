import type { MetadataRoute } from "next"

const SITE = "https://gaga-list.vercel.app"

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/` },
    { url: `${SITE}/privacy` },
    { url: `${SITE}/terms` }
  ]
}
