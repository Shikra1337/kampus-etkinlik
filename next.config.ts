import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  headers: () => [
    // Vercel önizlemeleri ve `test` adresi arama motoruna girmez.
    ...(process.env.VERCEL_ENV === "preview"
      ? [{ source: "/:yol*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }]
      : []),
    // Linkli etkinliğe kaydolan kişi giriş yaparken kod dönüş adresinde durur. Google'a iletilmez, arama motoruna
    // girmez. "no-referrer" olamaz: tarayıcı formu kimin gönderdiğini de gizler, Next o zaman girişi reddeder.
    ...["/giris", "/ad-onayi"].map((source) => ({
      source,
      headers: [
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "X-Robots-Tag", value: "noindex" },
      ],
    })),
    {
      // Bilet yalnızca sahibine açılır, adresi yine de başka siteye iletilmez ve arama motoruna girmez.
      source: "/bilet/:id*",
      headers: [
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "X-Robots-Tag", value: "noindex" },
      ],
    },
    {
      // Linkli etkinliğin adresi gizlidir: arama motoruna girmez, geçilen siteye iletilmez.
      source: "/link/:kod*",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
