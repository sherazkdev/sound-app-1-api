import Link from "next/link";
import {
  Shield,
  BookOpen,
  Lock,
  Music,
  Settings,
  CheckCircle,
  Waves,
  Zap,
  Globe,
  FolderOpen,
} from "lucide-react";
import Button from "@/components/ui/Button";

const features = [
  {
    icon: Music,
    title: "Sounds API",
    description: "Deliver categorized ambient sounds with ordered playback lists to your mobile and web apps.",
    items: ["Category-based organization", "Order-controlled responses", "Audio preview in dashboard", "MP3, WAV, OGG support"],
  },
  {
    icon: Lock,
    title: "Authentication Based",
    description: "All public API endpoints are protected with x-api-key authentication for secure access.",
    items: ["Login Protected Admin Panel", "API Key Authentication", "Rate Limiting", "Secure Content Management"],
  },
  {
    icon: Settings,
    title: "Admin Managed Content",
    description: "Full control over categories and sounds with drag-and-drop ordering and status management.",
    items: ["Add, Edit, Delete Sounds", "Category CRUD", "Drag-and-Drop Reorder", "Active/Inactive Status"],
  },
];

const endpoints = [
  { method: "GET", path: "/api/v1/categories", description: "List categories with sounds" },
  { method: "GET", path: "/api/v1/categories/:id", description: "Get category with ordered sounds" },
  { method: "GET", path: "/api/v1/sounds", description: "List active sounds" },
  { method: "GET", path: "/api/v1/sounds/:id", description: "Get sound by ID" },
];

const methodColors: Record<string, string> = {
  GET: "bg-green-100 text-green-700",
  POST: "bg-violet-100 text-violet-700",
  PUT: "bg-orange-100 text-orange-700",
  DELETE: "bg-red-100 text-red-700",
};

export default function LandingPage() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") || "NEXT_PUBLIC_APP_URL";

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-violet-600 rounded-lg flex items-center justify-center">
              <Waves className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-slate-900 text-lg">Sounds API</span>
          </Link>
          <nav className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">Features</a>
            <a href="#endpoints" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">API Endpoints</a>
            <a href="#docs" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">Documentation</a>
          </nav>
          <Link href="/admin/login">
            <Button size="sm" className="gap-2">
              <Shield className="w-4 h-4" />
              Admin Panel
            </Button>
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-violet-50 via-white to-slate-50 py-20 lg:py-28">
        <div className="absolute inset-0 opacity-30">
          <div className="absolute top-20 left-10 w-72 h-72 bg-violet-200 rounded-full blur-3xl" />
          <div className="absolute bottom-10 right-10 w-96 h-96 bg-violet-100 rounded-full blur-3xl" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-violet-100 text-violet-700 rounded-full text-sm font-medium mb-6">
                <Shield className="w-4 h-4" />
                Secure • Fast • Ordered
              </div>
              <h1 className="text-4xl lg:text-5xl font-bold text-slate-900 leading-tight">
                Premium Sound{" "}
                <span className="text-violet-600">APIs</span> for{" "}
                <span className="text-violet-600">Relaxation Apps</span>
              </h1>
              <p className="mt-5 text-lg text-slate-600 leading-relaxed">
                Category-based sounds API with drag-and-drop ordering, audio uploads, admin dashboard, and x-api-key protected endpoints.
              </p>
              <div className="mt-8 flex flex-wrap gap-4">
                <a href="#docs">
                  <Button size="lg" className="gap-2">
                    <BookOpen className="w-5 h-5" />
                    View API Docs
                  </Button>
                </a>
                <Link href="/admin/login">
                  <Button variant="outline" size="lg" className="gap-2">
                    <Shield className="w-5 h-5" />
                    Admin Panel
                  </Button>
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="bg-white rounded-2xl shadow-xl border border-slate-200 p-6">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                  <span className="text-sm font-medium text-slate-700">API Status: Active</span>
                </div>
                <div className="bg-slate-900 rounded-xl p-4 font-mono text-xs text-slate-300 overflow-x-auto">
                  <pre>{`GET /api/v1/sounds?categorySlug=fire
Header: x-api-key: YOUR_API_KEY

{
  "success": true,
  "data": {
    "sounds": [
      {
        "id": "clx...",
        "name": "Campfire Crackling",
        "url": "${baseUrl}/uploads/sounds/fire/campfire.mp3",
        "order": 1,
        "status": "Active",
        "category": { "slug": "fire" }
      }
    ]
  }
}`}</pre>
                </div>
                <div className="grid grid-cols-4 gap-2 mt-4">
                  {["Categories", "Ordered", "Audio API", "Secure"].map((label) => (
                    <div key={label} className="text-center p-2 bg-slate-50 rounded-lg">
                      <CheckCircle className="w-4 h-4 text-violet-600 mx-auto mb-1" />
                      <p className="text-xs text-slate-600">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="absolute -top-4 -right-4 w-12 h-12 bg-violet-600 rounded-full flex items-center justify-center shadow-lg">
                <FolderOpen className="w-6 h-6 text-white" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8">
            {features.map(({ icon: Icon, title, description, items }) => (
              <div key={title} className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                <div className="w-12 h-12 bg-violet-50 rounded-xl flex items-center justify-center mb-5">
                  <Icon className="w-6 h-6 text-violet-600" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-3">{title}</h3>
                <p className="text-slate-600 text-sm mb-5 leading-relaxed">{description}</p>
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li key={item} className="flex items-center gap-2 text-sm text-slate-700">
                      <CheckCircle className="w-4 h-4 text-violet-600 flex-shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="endpoints" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-slate-900">API Endpoints</h2>
            <p className="text-slate-600 mt-3">All endpoints require the <code className="bg-slate-100 px-2 py-0.5 rounded text-sm">x-api-key</code> header</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            {endpoints.map(({ method, path, description }, i) => (
              <div
                key={`${method}-${path}`}
                className={`flex items-center gap-4 px-6 py-4 ${i !== endpoints.length - 1 ? "border-b border-slate-100" : ""}`}
              >
                <span className={`px-2.5 py-1 rounded text-xs font-bold font-mono ${methodColors[method]}`}>
                  {method}
                </span>
                <code className="text-sm font-mono text-slate-800 flex-1">{path}</code>
                <span className="text-sm text-slate-500 hidden sm:block">{description}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="docs" className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-slate-900">Documentation Preview</h2>
            <p className="text-slate-600 mt-3">Quick start guide for integrating the Sounds API</p>
          </div>
          <div className="grid lg:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h3 className="font-semibold text-slate-900 mb-3">Base URL</h3>
                <code className="block bg-slate-50 px-4 py-3 rounded-lg text-sm font-mono text-slate-800">
                  {baseUrl}/api/v1
                </code>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h3 className="font-semibold text-slate-900 mb-3">Authentication</h3>
                <p className="text-sm text-slate-600 mb-3">Include your API key in every request header:</p>
                <code className="block bg-slate-50 px-4 py-3 rounded-lg text-sm font-mono text-slate-800">
                  x-api-key: YOUR_API_KEY
                </code>
              </div>
              <div className="grid grid-cols-3 gap-4">
                {[
                  { icon: Zap, label: "Fast Response" },
                  { icon: Shield, label: "Secure" },
                  { icon: Globe, label: "REST API" },
                ].map(({ icon: Icon, label }) => (
                  <div key={label} className="bg-white rounded-xl border border-slate-200 p-4 text-center">
                    <Icon className="w-6 h-6 text-violet-600 mx-auto mb-2" />
                    <p className="text-xs font-medium text-slate-700">{label}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <div className="bg-slate-900 rounded-xl p-6">
                <p className="text-xs text-slate-400 mb-3 font-medium uppercase tracking-wide">Example cURL Request</p>
                <pre className="text-xs text-slate-300 font-mono overflow-x-auto leading-relaxed">{`curl -X GET "${baseUrl}/api/v1/sounds?categorySlug=meditation" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -H "Accept: application/json"`}</pre>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <p className="text-xs text-slate-500 mb-3 font-medium uppercase tracking-wide">Example JSON Response</p>
                <pre className="text-xs text-slate-700 font-mono overflow-x-auto leading-relaxed">{`{
  "success": true,
  "data": {
    "sounds": [
      {
        "id": "clx123abc",
        "name": "Gentle Rain",
        "url": "${baseUrl}/uploads/sounds/meditation/gentle-rain.mp3",
        "order": 1,
        "status": "Active",
        "category": { "name": "Meditation", "slug": "meditation" }
      }
    ],
    "pagination": { "page": 1, "perPage": 50, "total": 10 }
  }
}`}</pre>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-violet-600 text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Waves className="w-6 h-6" />
            <span className="font-bold">Sounds API</span>
          </div>
          <p className="text-violet-100 text-sm">
            Need help? Check our documentation or contact{" "}
            <a href="mailto:support@soundsapi.com" className="underline hover:text-white">
              support@soundsapi.com
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
