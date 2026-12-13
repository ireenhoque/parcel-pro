import mongoose, { Schema } from "mongoose";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  type IAuditLog,
} from "./audit.types.js";

/**
 * Audit records are append-only from the application. There are no update or
 * delete endpoints; records are written only through audit.service.ts.
 */
const auditLogSchema = new Schema<IAuditLog>(
  {
    actorUserId: { type: String, default: null },
    actorName: { type: String, default: null },
    actorRole: {
      type: String,
      required: true,
      enum: ["CUSTOMER", "OPERATOR", "ADMIN", "SYSTEM"],
    },
    action: {
      type: String,
      required: true,
      enum: [...AUDIT_ACTIONS],
    },
    entityType: {
      type: String,
      required: true,
      enum: [...AUDIT_ENTITY_TYPES],
    },
    entityId: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: null },
    eventKey: { type: String, select: false },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    collection: "audit_logs",
  }
);

auditLogSchema.index({ createdAt: -1, _id: -1 });
auditLogSchema.index({ actorUserId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ eventKey: 1 }, { unique: true, sparse: true });

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);
