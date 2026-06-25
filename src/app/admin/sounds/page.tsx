"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Plus, Search, RotateCcw, FolderArchive } from "lucide-react";
import PageHeader from "@/components/admin/PageHeader";
import Button from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/LoadingSpinner";
import { ConfirmModal } from "@/components/ui/Modal";
import SortableSoundList from "@/components/admin/SortableSoundList";
import { Sound, SoundCategory } from "@/types/sound";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

function SoundsContent() {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category") || "";

  const [categories, setCategories] = useState<SoundCategory[]>([]);
  const [sounds, setSounds] = useState<Sound[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(categoryParam);
  const [loading, setLoading] = useState(true);
  const [reordering, setReordering] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (categoryParam) setSelectedCategoryId(categoryParam);
  }, [categoryParam]);

  const fetchCategories = useCallback(async () => {
    const res = await fetch("/api/admin/categories");
    const data = await res.json();
    if (data.success) {
      setCategories(data.data.categories);
      setSelectedCategoryId((prev) => prev || data.data.categories[0]?.id || "");
    }
  }, []);

  const fetchSounds = useCallback(async () => {
    if (!selectedCategoryId) {
      setSounds([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const params = new URLSearchParams({
      categoryId: selectedCategoryId,
      limit: "100",
      ...(search && { search }),
      ...(statusFilter !== "all" && { status: statusFilter }),
    });
    const res = await fetch(`/api/admin/sounds?${params}`);
    const data = await res.json();
    if (data.success) setSounds(data.data.sounds);
    setLoading(false);
  }, [selectedCategoryId, search, statusFilter]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    fetchSounds();
  }, [fetchSounds]);

  const handleReorder = async (orderedIds: string[]) => {
    setReordering(true);
    try {
      const res = await fetch("/api/admin/sounds/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId: selectedCategoryId, orderedIds }),
      });
      const data = await res.json();
      if (data.success) {
        setSounds(data.data.sounds);
        toast.success("Order updated");
      } else {
        toast.error(data.message);
        fetchSounds();
      }
    } catch {
      toast.error("Failed to update order");
      fetchSounds();
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/sounds/${deleteId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        toast.success("Sound deleted");
        fetchSounds();
        fetchCategories();
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Failed to delete sound");
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

  return (
    <div>
      <PageHeader
        title="Sounds"
        subtitle="Manage sounds by category. Drag and drop to reorder."
        breadcrumbs={["Dashboard", "Sounds"]}
        actions={
          <>
            <Link href={`/admin/sounds/add${selectedCategoryId ? `?category=${selectedCategoryId}` : ""}`}>
              <Button size="sm" className="gap-1.5">
                <Plus className="w-4 h-4" /> Add Sound
              </Button>
            </Link>
            <Link href="/admin/sounds/zip-upload">
              <Button variant="outline" size="sm" className="gap-1.5">
                <FolderArchive className="w-4 h-4" /> ZIP Upload
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid lg:grid-cols-4 gap-4 mb-4">
        <div className="lg:col-span-1 bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide px-2 mb-2">Categories</p>
          <div className="space-y-1">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  "w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between",
                  selectedCategoryId === cat.id
                    ? "bg-violet-50 text-violet-700"
                    : "text-slate-600 hover:bg-slate-50"
                )}
              >
                <span>{cat.name}</span>
                <span className="text-xs text-slate-400">{cat._count?.sounds ?? 0}</span>
              </button>
            ))}
          </div>
          <Link href="/admin/categories" className="block mt-3 px-2 text-xs text-violet-600 hover:text-violet-700 font-medium">
            Manage Categories →
          </Link>
        </div>

        <div className="lg:col-span-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="search"
                placeholder="Search sounds..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
            >
              <option value="all">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
            <Button variant="outline" size="sm" onClick={() => { setSearch(""); setStatusFilter("all"); }} className="gap-1.5">
              <RotateCcw className="w-4 h-4" /> Reset
            </Button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <PageLoader />
            ) : sounds.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-slate-900 font-medium">No sounds in {selectedCategory?.name || "this category"}</p>
                <p className="text-sm text-slate-500 mt-1">Upload your first sound to get started.</p>
                <Link href={`/admin/sounds/add?category=${selectedCategoryId}`}>
                  <Button className="mt-4 gap-1.5"><Plus className="w-4 h-4" /> Add Sound</Button>
                </Link>
              </div>
            ) : (
              <SortableSoundList
                sounds={sounds}
                onReorder={handleReorder}
                onDelete={setDeleteId}
                reordering={reordering}
              />
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Sound"
        message="Are you sure you want to delete this sound? This action cannot be undone."
        confirmText="Delete"
        loading={deleting}
      />
    </div>
  );
}

export default function SoundsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SoundsContent />
    </Suspense>
  );
}
