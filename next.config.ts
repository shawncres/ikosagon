import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The enhance route loads these with require() at runtime. Trace them into the function so a real file can be enhanced.
  outputFileTracingIncludes: {
    "/api/ikolearn/enhance": ["./public/ikolearn/enhance.js", "./public/ikolearn/cloud-model.js"],
  },
  // IkoReadTube is a standalone static page in public/ikoreadtube/ (no site nav/chrome). Make the bare folder URLs serve its index.
  async rewrites() {
    return { beforeFiles: [
      /* Hidden ROM engine test: rank.ikosagon.com serves public/rank/. */
      { source: "/", has: [{ type: "host", value: "rank.ikosagon.com" }], destination: "/rank/index.html" },
      { source: "/play", has: [{ type: "host", value: "rank.ikosagon.com" }], destination: "/rank/play.html" },
    ], afterFiles: [
      // Hidden ROM engine test (noindex): public/rank/.
      { source: "/rank", destination: "/rank/index.html" },
      { source: "/rank/", destination: "/rank/index.html" },
      { source: "/rank/play", destination: "/rank/play.html" },
      { source: "/ikoreadtube", destination: "/ikoreadtube/index.html" },
      { source: "/ikoreadtube/", destination: "/ikoreadtube/index.html" },
      { source: "/ikoreadtube/privacy", destination: "/ikoreadtube/privacy.html" },
      // IkoLearn: standalone static app in public/ikolearn/ (indexable; learners + legacy family pages stay noindex).
      { source: "/ikolearn", destination: "/ikolearn/index.html" },
      { source: "/ikolearn/", destination: "/ikolearn/index.html" },
      { source: "/ikolearn/privacy", destination: "/ikolearn/privacy.html" },
      { source: "/ikolearn/learners", destination: "/ikolearn/learners.html" },
      // IkoLearn reader demo: standalone static page in public/ikolearn/reader/ (indexable). Shows an IkoLearn EPUB on a 3D pocket e-reader and links to /ikolearn.
      { source: "/ikolearn/reader", destination: "/ikolearn/reader/index.html" },
      { source: "/ikolearn/reader/", destination: "/ikolearn/reader/index.html" },
      // The Infinite End promo: standalone static page in public/infiniteendpromo/ (unlisted for now).
      { source: "/infiniteendpromo", destination: "/infiniteendpromo/index.html" },
      { source: "/infiniteendpromo/", destination: "/infiniteendpromo/index.html" },
      // The Infinite End: standalone static game in public/infiniteend/. The Meta Horizon Store app opens /infiniteend?pwa=1.
      { source: "/infiniteend", destination: "/infiniteend/index.html" },
      { source: "/infiniteend/privacy", destination: "/infiniteend/privacy.html" },
      // The Infinite End test build: standalone static page in public/infiniteendtest/ (hidden).
      { source: "/infiniteendtest", destination: "/infiniteendtest/index.html" },
      { source: "/infiniteendtest/", destination: "/infiniteendtest/index.html" },
      // The Infinite End demo: the public, desktop-first build (indexable) in public/infiniteenddemo/.
      // The Infinite End codec test: the demo line with live codec voices, its own hidden page in public/infiniteendcodec/.
      { source: "/infiniteendcodec", destination: "/infiniteendcodec/index.html" },
      { source: "/infiniteendcodec/", destination: "/infiniteendcodec/index.html" },
      { source: "/infiniteenddemo", destination: "/infiniteenddemo/index.html" },
      { source: "/infiniteenddemo/", destination: "/infiniteenddemo/index.html" },
      // Bezel Boy: standalone static page in public/bezel-boy/.
      { source: "/bezel-boy", destination: "/bezel-boy/index.html" },
      { source: "/bezel-boy/", destination: "/bezel-boy/index.html" },
    ] };
  },
  async headers() {
    return [
      { source: "/ikoreadtube/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteendpromo", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteendpromo/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteendtest", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteendcodec", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteendcodec/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteenddev", headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteenddev/:path*", headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/infiniteendtest/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  async redirects() {
    return [
      // PR 114: IkoLearn is for any curious learner; the old parents page goes back to the app (the recap is in your name card)
      { source: "/ikolearn/family", destination: "/ikolearn/", permanent: false },
      { source: "/ikolearn/family.html", destination: "/ikolearn/", permanent: false },
      {
        source: "/projects/ai-recording-artist",
        destination: "/projects/ikoartist",
        permanent: true,
      },
      // IkoLine → IkoAgent (call-flow demo)
      {
        source: "/projects/ikoline",
        destination: "/projects/ikoagent",
        permanent: true,
      },
      {
        source: "/projects/ikoline/:path*",
        destination: "/projects/ikoagent/:path*",
        permanent: true,
      },
      // Ikosagon Learn (early homeschool concept) → IkoLearn, which supersedes it
      {
        source: "/projects/ikosagon-learn",
        destination: "/projects/ikolearn",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
