import mongoose, { Schema, Model } from "mongoose";

export interface IAppSettings {
  _id: string;
  apiKey: string;
  totalRequests: number;
  rateLimitPerHour: number;
  createdAt: Date;
  updatedAt: Date;
}

const AppSettingsSchema = new Schema(
  {
    _id: { type: String, default: "default" },
    apiKey: { type: String, required: true },
    totalRequests: { type: Number, default: 0 },
    rateLimitPerHour: { type: Number, default: 1000 },
  },
  { timestamps: true, _id: false }
);

export const AppSettings: Model<IAppSettings> =
  mongoose.models.AppSettings ||
  mongoose.model<IAppSettings>("AppSettings", AppSettingsSchema);
