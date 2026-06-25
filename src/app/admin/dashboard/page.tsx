"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Music, CheckCircle, FolderOpen, HardDrive, Activity, BarChart3, Pencil, Trash2 } from "lucide-react";
import StatsCard from "@/components/admin/StatsCard";
import PageHeader from "@/components/admin/PageHeader";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import CopyButton from "@/components/ui/CopyButton";
import SoundPlayer from "@/components/admin/SoundPlayer";
import { PageLoader } from "@/components/ui/LoadingSpinner";
import { ConfirmModal } from "@/components/ui/Modal";
import { formatFileSize, formatDate } from "@/lib/utils";
import { DashboardStats, Sound } from "@/types/sound";
import toast from "react-hot-toast";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [sounds, setSounds] = useState<Sound[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/stats").then((r) => r.json()),
      fetch("/api/admin/sounds?limit=5").then((r) => r.json()),
    ]).then(([statsRes, soundsRes]) => {
      if (statsRes.success) setStats(statsRes.data);
      if (soundsRes.success) setSounds(soundsRes.data.sounds);
      setLoading(false);
    });
  }, []);

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/sounds/${deleteId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setSounds((prev) => prev.filter((s) => s.id !== deleteId));
        toast.success("Sound deleted");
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

  if (loading) return <PageLoader />;

  return (
    <div>
      <div className="bg-gradient-to-r from-violet-600 to-violet-700 rounded-2xl p-6 lg:p-8 mb-6 text-white relative overflow-hidden">
        <div className="absolute right-0 top-0 w-48 h-48 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/4" />
        <div className="relative">
          <h2 className="text-2xl font-bold">Welcome back, Admin!</h2>
          <p className="text-violet-100 mt-1 text-sm">Manage your sounds API content and monitor system activity.</p>
        </div>
      </div>

      <PageHeader title="Dashboard" subtitle="Overview of your Sounds API system." />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatsCard title="Total Sounds" value={stats?.totalSounds || 0} icon={Music} iconColor="text-violet-600" iconBg="bg-violet-50" />
        <StatsCard title="Active Sounds" value={stats?.activeSounds || 0} icon={CheckCircle} iconColor="text-green-600" iconBg="bg-green-50" />
        <StatsCard title="Categories" value={stats?.totalCategories || 0} icon={FolderOpen} iconColor="text-indigo-600" iconBg="bg-indigo-50" />
        <StatsCard title="Inactive Sounds" value={stats?.inactiveSounds || 0} icon={Music} iconColor="text-orange-600" iconBg="bg-orange-50" />
        <StatsCard title="Storage Used" value={formatFileSize(stats?.storageUsed || 0)} icon={HardDrive} iconColor="text-red-600" iconBg="bg-red-50" subtitle="Unlimited storage" />
        <StatsCard title="API Requests" value={stats?.totalApiRequests || 0} icon={BarChart3} iconColor="text-purple-600" iconBg="bg-purple-50" subtitle={stats?.apiStatus || "Active"} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between p-5 border-b border-slate-200">
          <h3 className="font-semibold text-slate-900">Recent Sounds</h3>
          <Link href="/admin/sounds">
            <Button variant="outline" size="sm">View All Sounds</Button>
          </Link>
        </div>
        {sounds.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">No sounds yet. Upload your first sound!</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left text-xs font-medium text-slate-500 px-5 py-3">Play</th>
                  <th className="text-left text-xs font-medium text-slate-500 px-5 py-3">Name</th>
                  <th className="text-left text-xs font-medium text-slate-500 px-5 py-3">Category</th>
                  <th className="text-left text-xs font-medium text-slate-500 px-5 py-3">Status</th>
                  <th className="text-left text-xs font-medium text-slate-500 px-5 py-3">Created</th>
                  <th className="text-left text-xs font-medium text-slate-500 px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sounds.map((sound) => (
                  <tr key={sound.id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3">
                      <SoundPlayer url={sound.url} name={sound.name} compact />
                    </td>
                    <td className="px-5 py-3 text-sm font-medium text-slate-900">{sound.name}</td>
                    <td className="px-5 py-3 text-sm text-slate-600">{sound.category?.name || "—"}</td>
                    <td className="px-5 py-3">
                      <Badge variant={sound.status === "Active" ? "success" : "warning"}>{sound.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-sm text-slate-500">{formatDate(sound.createdAt)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1">
                        <CopyButton text={sound.url} label="Sound URL" />
                        <Link href={`/admin/sounds/edit/${sound.id}`}>
                          <button type="button" className="p-1.5 rounded-md text-violet-600 hover:bg-violet-50 transition-colors">
                            <Pencil className="w-4 h-4" />
                          </button>
                        </Link>
                        <button type="button" onClick={() => setDeleteId(sound.id)} className="p-1.5 rounded-md text-red-500 hover:bg-red-50 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
