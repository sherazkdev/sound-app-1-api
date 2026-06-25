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
import CopyButton from "@/components/ui/CopyButton";
import SoundPlayer from "@/components/admin/SoundPlayer";
import { formatFileSize, formatDate } from "@/lib/utils";
import { Sound } from "@/types/sound";

interface SortableSoundListProps {
  sounds: Sound[];
  onReorder: (orderedIds: string[]) => Promise<void>;
  onDelete: (id: string) => void;
  reordering?: boolean;
}

function SortableRow({
  sound,
  onDelete,
}: {
  sound: Sound;
  onDelete: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: sound.id,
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
      <td className="px-4 py-3 w-12 text-sm font-medium text-violet-600">{sound.order}</td>
      <td className="px-4 py-3">
        <SoundPlayer url={sound.url} name={sound.name} compact />
      </td>
      <td className="px-4 py-3">
        <p className="text-sm font-medium text-slate-900">{sound.name}</p>
        <p className="text-xs text-slate-400 truncate max-w-[200px]">{sound.fileName}</p>
      </td>
      <td className="px-4 py-3 text-sm text-slate-600">{formatFileSize(sound.fileSize)}</td>
      <td className="px-4 py-3">
        <Badge variant={sound.status === "Active" ? "success" : "warning"}>{sound.status}</Badge>
      </td>
      <td className="px-4 py-3 text-sm text-slate-500">{formatDate(sound.createdAt)}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          <CopyButton text={sound.url} label="Sound URL" />
          <Link href={`/admin/sounds/edit/${sound.id}`}>
            <button
              type="button"
              className="p-1.5 rounded-md text-violet-600 hover:bg-violet-50 transition-colors"
              title="Edit"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </Link>
          <button
            type="button"
            onClick={() => onDelete(sound.id)}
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

export default function SortableSoundList({
  sounds,
  onReorder,
  onDelete,
  reordering,
}: SortableSoundListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = sounds.findIndex((s) => s.id === active.id);
    const newIndex = sounds.findIndex((s) => s.id === over.id);
    const reordered = arrayMove(sounds, oldIndex, newIndex);
    await onReorder(reordered.map((s) => s.id));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <div className={`overflow-x-auto ${reordering ? "opacity-60 pointer-events-none" : ""}`}>
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="px-4 py-3 w-10" />
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3 w-12">Order</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Play</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Sound Name</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Size</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Status</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Created</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            <SortableContext items={sounds.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              {sounds.map((sound) => (
                <SortableRow key={sound.id} sound={sound} onDelete={onDelete} />
              ))}
            </SortableContext>
          </tbody>
        </table>
      </div>
    </DndContext>
  );
}
