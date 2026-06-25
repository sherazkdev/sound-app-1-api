"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import PageHeader from "@/components/admin/PageHeader";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { PageLoader } from "@/components/ui/LoadingSpinner";
import { ConfirmModal } from "@/components/ui/Modal";
import { SoundCategory } from "@/types/sound";
import toast from "react-hot-toast";
import SortableCategoryList from "@/components/admin/SortableCategoryList";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<SoundCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [reordering, setReordering] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SoundCategory | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState("Active");

  const handleReorder = async (orderedIds: string[]) => {
    const previousCategories = [...categories];

    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const optimistic = orderedIds
      .map((id, index) => {
        const cat = categoryMap.get(id);
        if (cat) {
          return { ...cat, order: index + 1 };
        }
        return null;
      })
      .filter((c): c is SoundCategory => c !== null);

    setCategories(optimistic);
    setReordering(true);

    try {
      const res = await fetch("/api/admin/categories/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds }),
      });
      const data = await res.json();
      if (data.success) {
        setCategories(data.data.categories);
        toast.success("Category order updated");
      } else {
        toast.error(data.message || "Failed to update category order");
        setCategories(previousCategories);
      }
    } catch {
      toast.error("Failed to update category order");
      setCategories(previousCategories);
    } finally {
      setReordering(false);
    }
  };

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/categories");
    const data = await res.json();
    if (data.success) setCategories(data.data.categories);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSlug("");
    setStatus("Active");
    setModalOpen(true);
  };

  const openEdit = (cat: SoundCategory) => {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setStatus(cat.status);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const url = editing ? `/api/admin/categories/${editing.id}` : "/api/admin/categories";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug: slug || undefined, status }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(editing ? "Category updated" : "Category created");
        setModalOpen(false);
        fetchCategories();
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Failed to save category");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/categories/${deleteId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        toast.success("Category deleted");
        fetchCategories();
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Failed to delete category");
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Categories"
        subtitle="Manage sound categories for your sounds library."
        breadcrumbs={["Dashboard", "Categories"]}
        actions={
          <Button size="sm" className="gap-1.5" onClick={openCreate}>
            <Plus className="w-4 h-4" /> Add Category
          </Button>
        }
      />

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <PageLoader />
        ) : categories.length === 0 ? (
          <div className="p-12 text-center text-slate-500">No categories yet.</div>
        ) : (
          <SortableCategoryList
            categories={categories}
            onReorder={handleReorder}
            onEdit={openEdit}
            onDelete={setDeleteId}
            reordering={reordering}
          />
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Category" : "Add Category"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit} loading={submitting}>{editing ? "Save" : "Create"}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Slug (optional)" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-generated from name" />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={[
              { value: "Active", label: "Active" },
              { value: "Inactive", label: "Inactive" },
            ]}
          />
        </form>
      </Modal>

      <ConfirmModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Category"
        message="Deleting a category will also delete all sounds within it. This cannot be undone."
        confirmText="Delete"
        loading={deleting}
      />
    </div>
  );
}
