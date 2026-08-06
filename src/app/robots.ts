import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/urls";

/**
 * Served at /robots.txt.
 *
 * Everything behind a purchase or a login is disallowed. Plan URLs are
 * capability tokens — if one ever leaked into a crawl it would expose a
 * customer's plan, so they're excluded explicitly as well as being noindexed.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = publicOrigin();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/coach",
          "/plan/",
          "/success",
          "/signin",
          "/subscribe",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
