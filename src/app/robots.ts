import type { MetadataRoute } from "next";

/** Next Shindig is invite-only: ask search engines to stay out entirely. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
