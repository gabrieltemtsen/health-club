import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/urls";

/**
 * Served at /sitemap.xml. Only public, indexable pages belong here — listing a
 * noindexed or gated URL just spends crawl budget being told no.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicOrigin();
  const now = new Date();

  return [
    {
      url: origin,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${origin}/nigerian-food-calories`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];
}
