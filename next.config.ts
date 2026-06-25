import type { NextConfig } from "next";

const audioHeaders = [
  { key: "Accept-Ranges", value: "bytes" },
  { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
];

const nextConfig: NextConfig = {
  experimental: {
    middlewareClientMaxBodySize: "10mb",
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  serverExternalPackages: ["adm-zip"],
  async headers() {
    const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }];
    return [
      {
        source: "/uploads/sounds/:path*.mp3",
        headers: [{ key: "Content-Type", value: "audio/mpeg" }, ...audioHeaders, ...cors],
      },
      {
        source: "/uploads/sounds/:path*.wav",
        headers: [{ key: "Content-Type", value: "audio/wav" }, ...audioHeaders, ...cors],
      },
      {
        source: "/uploads/sounds/:path*.ogg",
        headers: [{ key: "Content-Type", value: "audio/ogg" }, ...audioHeaders, ...cors],
      },
      {
        source: "/uploads/sounds/:path*.m4a",
        headers: [{ key: "Content-Type", value: "audio/mp4" }, ...audioHeaders, ...cors],
      },
      {
        source: "/uploads/:path*",
        headers: cors,
      },
    ];
  },
};

export default nextConfig;
