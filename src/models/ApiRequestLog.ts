import mongoose, { Schema, Document, Model } from "mongoose";

export interface IApiRequestLog extends Document {
  endpoint: string;
  method: string;
  ipAddress?: string | null;
  createdAt: Date;
}

const ApiRequestLogSchema = new Schema<IApiRequestLog>(
  {
    endpoint: { type: String, required: true, index: true },
    method: { type: String, required: true },
    ipAddress: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ApiRequestLogSchema.index({ createdAt: -1 });

export const ApiRequestLog: Model<IApiRequestLog> =
  mongoose.models.ApiRequestLog ||
  mongoose.model<IApiRequestLog>("ApiRequestLog", ApiRequestLogSchema);
