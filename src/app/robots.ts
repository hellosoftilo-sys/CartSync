import type { MetadataRoute } from "next";
import { siteConfig } from "../config/site.config";

export default function robots(): MetadataRoute.Robots {
  if (!siteConfig.features.enablePublicLanding) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/user/"],
    },
    sitemap: `${siteConfig.siteUrl.replace(/\/$/, "")}/sitemap.xml`,
  };
}
