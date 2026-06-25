"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Music, Upload } from "lucide-react";
import PageHeader from "@/components/admin/PageHeader";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import SoundPlayer from "@/components/admin/SoundPlayer";
import { PageLoader } from "@/components/ui/LoadingSpinner";
import { Sound, SoundCategory } from "@/types/sound";
import toast from "react-hot-toast";

export default function EditSoundPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [sound, setSound] = useState<Sound | null>(null);
  const [categories, setCategories] = useState<SoundCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("Active");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/admin/sounds/${id}`).then((r) => r.json()),
      fetch("/api/admin/categories").then((r) => r.json()),
    ]).then(([soundRes, catRes]) => {
      if (soundRes.success) {
        setSound(soundRes.data);
        setName(soundRes.data.name);
        setCategoryId(soundRes.data.categoryId);
        setStatus(soundRes.data.status);
      }
      if (catRes.success) setCategories(catRes.data.categories);
      setLoading(false);
    });
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("categoryId", categoryId);
      formData.append("status", status);
      if (file) formData.append("file", file);

      const res = await fetch(`/api/admin/sounds/${id}`, { method: "PUT", body: formData });
      const data = await res.json();
      if (data.success) {
        toast.success("Sound updated");
        router.push("/admin/sounds");
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Failed to update sound");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;
  if (!sound) return <div className="text-center py-12 text-slate-500">Sound not found</div>;

  return (
    <div>
      <PageHeader
        title="Edit Sound"
        subtitle="Update sound details or replace the audio file."
        breadcrumbs={["Dashboard", "Sounds", "Edit"]}
        actions={
          <Link href="/admin/sounds">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-4 h-4" /> Back
            </Button>
          </Link>
        }
      />

      <form onSubmit={handleSubmit} className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center gap-4 p-4 bg-violet-50 rounded-xl">
          <SoundPlayer url={sound.url} name={sound.name} />
          <div>
            <p className="text-sm font-medium text-slate-900">{sound.name}</p>
            <p className="text-xs text-slate-500">Current audio file</p>
          </div>
        </div>

        <Select
          label="Category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          required
        />

        <Input
          label="Sound Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          icon={<Music className="w-4 h-4" />}
          required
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
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Replace Audio (optional)</label>
          <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center">
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-sm"
            />
            {file && <p className="text-xs text-violet-600 mt-2">{file.name}</p>}
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <Button type="submit" loading={submitting}>Save changes</Button>
          <Link href="/admin/sounds">
            <Button type="button" variant="outline">Cancel</Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
