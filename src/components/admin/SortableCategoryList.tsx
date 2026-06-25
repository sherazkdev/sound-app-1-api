"use client";

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import Badge from "@/components/ui/Badge";
import { SoundCategory } from "@/types/sound";

interface SortableCategoryListProps {
  categories: SoundCategory[];
  onReorder: (orderedIds: string[]) => Promise<void>;
  onEdit: (cat: SoundCategory) => void;
  onDelete: (id: string) => void;
  reordering?: boolean;
}

function SortableRow({
  category,
  onEdit,
  onDelete,
}: {
  category: SoundCategory;
  onEdit: (cat: SoundCategory) => void;
  onDelete: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={`border-b border-slate-50 hover:bg-slate-50 transition-colors ${
        isDragging ? "bg-violet-50 shadow-md relative z-10" : ""
      }`}
    >
      <td className="px-4 py-3 w-10">
        <button
          type="button"
          className="p-1 rounded text-slate-400 hover:text-violet-600 cursor-grab active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="w-4 h-4" />
        </button>
      </td>
      <td className="px-4 py-3 w-12 text-sm font-medium text-violet-600">{category.order}</td>
      <td className="px-4 py-3 text-sm font-medium text-slate-900">{category.name}</td>
      <td className="px-4 py-3 text-sm text-slate-500 font-mono">{category.slug}</td>
      <td className="px-4 py-3 text-sm text-slate-600">{category._count?.sounds ?? 0}</td>
      <td className="px-4 py-3">
        <Badge variant={category.status === "Active" ? "success" : "warning"}>{category.status}</Badge>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          <Link href={`/admin/sounds?category=${category.id}`}>
            <button
              type="button"
              className="px-2 py-1 text-xs text-violet-600 hover:bg-violet-50 rounded transition-colors"
            >
              View Sounds
            </button>
          </Link>
          <button
            type="button"
            onClick={() => onEdit(category)}
            className="p-1.5 rounded-md text-violet-600 hover:bg-violet-50 transition-colors"
            title="Edit"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(category.id)}
            className="p-1.5 rounded-md text-red-500 hover:bg-red-50 transition-colors"
            title="Delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function SortableCategoryList({
  categories,
  onReorder,
  onEdit,
  onDelete,
  reordering,
}: SortableCategoryListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = categories.findIndex((c) => c.id === active.id);
    const newIndex = categories.findIndex((c) => c.id === over.id);
    const reordered = arrayMove(categories, oldIndex, newIndex);
    await onReorder(reordered.map((c) => c.id));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <div className={`overflow-x-auto ${reordering ? "opacity-60 pointer-events-none" : ""}`}>
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="px-4 py-3 w-10" />
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3 w-12">Order</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Name</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Slug</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Sounds</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Status</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            <SortableContext items={categories.map((c) => c.id)} strategy={verticalListSortingStrategy}>
              {categories.map((cat) => (
                <SortableRow key={cat.id} category={cat} onEdit={onEdit} onDelete={onDelete} />
              ))}
            </SortableContext>
          </tbody>
        </table>
      </div>
    </DndContext>
  );
}
