"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Music, Upload } from "lucide-react";
import PageHeader from "@/components/admin/PageHeader";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { PageLoader } from "@/components/ui/LoadingSpinner";
import { SoundCategory } from "@/types/sound";
import toast from "react-hot-toast";

function AddSoundForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedCategory = searchParams.get("category") || "";

  const [categories, setCategories] = useState<SoundCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(preselectedCategory);
  const [status, setStatus] = useState("Active");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    fetch("/api/admin/categories")
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setCategories(data.data.categories);
          if (!categoryId && data.data.categories.length > 0) {
            setCategoryId(data.data.categories[0].id);
          }
        }
        setLoading(false);
      });
  }, [categoryId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please select an audio file");
      return;
    }
    if (!categoryId) {
      toast.error("Please select a category");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (name.trim()) formData.append("name", name.trim());
      formData.append("categoryId", categoryId);
      formData.append("status", status);

      const res = await fetch("/api/admin/sounds", { method: "POST", body: formData });
      const data = await res.json();
      if (data.success) {
        toast.success("Sound uploaded successfully");
        router.push("/admin/sounds");
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Failed to upload sound");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <div>
      <PageHeader
        title="Add Sound"
        subtitle="Upload a new sound file to a category."
        breadcrumbs={["Dashboard", "Sounds", "Add"]}
        actions={
          <Link href="/admin/sounds">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-4 h-4" /> Back
            </Button>
          </Link>
        }
      />

      <form onSubmit={handleSubmit} className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <Select
          label="Category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          required
        />

        <Input
          label="Sound Name (optional)"
          placeholder="Auto-generated from filename if empty"
          value={name}
          onChange={(e) => setName(e.target.value)}
          icon={<Music className="w-4 h-4" />}
        />

        <Select
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: "Active", label: "Active" },
            { value: "Inactive", label: "Inactive" },
          ]}
        />

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Audio File</label>
          <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center hover:border-violet-300 transition-colors">
            <Upload className="w-10 h-10 text-violet-400 mx-auto mb-3" />
            <p className="text-sm text-slate-600 mb-2">MP3, WAV, OGG, M4A, AAC, FLAC — max 50MB</p>
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-sm"
              required
            />
            {file && <p className="text-xs text-violet-600 mt-2 font-medium">{file.name}</p>}
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <Button type="submit" loading={submitting}>Upload Sound</Button>
          <Link href="/admin/sounds">
            <Button type="button" variant="outline">Cancel</Button>
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function AddSoundPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <AddSoundForm />
    </Suspense>
  );
}
