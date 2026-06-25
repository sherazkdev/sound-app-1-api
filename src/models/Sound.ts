import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface ISound extends Document {
  name: string;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  order: number;
  status: string;
  categoryId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SoundSchema = new Schema<ISound>(
  {
    name: { type: String, required: true, trim: true, index: true },
    url: { type: String, required: true },
    fileName: { type: String, required: true },
    fileSize: { type: Number, default: 0 },
    mimeType: { type: String, default: "audio/mpeg" },
    order: { type: Number, default: 0, index: true },
    status: { type: String, default: "Active", index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "SoundCategory", required: true, index: true },
  },
  { timestamps: true }
);

SoundSchema.index({ categoryId: 1, order: 1 });
SoundSchema.index({ categoryId: 1, status: 1, order: 1 });
SoundSchema.index({ createdAt: -1 });

export const Sound: Model<ISound> =
  mongoose.models.Sound || mongoose.model<ISound>("Sound", SoundSchema);
