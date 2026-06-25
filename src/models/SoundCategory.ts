import mongoose, { Schema, Document, Model } from "mongoose";

export interface ISoundCategory extends Document {
  name: string;
  slug: string;
  order: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

const SoundCategorySchema = new Schema<ISoundCategory>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, index: true },
    order: { type: Number, default: 0, index: true },
    status: { type: String, default: "Active", index: true },
  },
  { timestamps: true }
);

SoundCategorySchema.index({ order: 1, name: 1 });

export const SoundCategory: Model<ISoundCategory> =
  mongoose.models.SoundCategory ||
  mongoose.model<ISoundCategory>("SoundCategory", SoundCategorySchema);
