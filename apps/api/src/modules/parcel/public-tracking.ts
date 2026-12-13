/**
 * Public tracking timeline serialization.
 *
 * `TrackingHistory.note` is an internal field: it can contain operator-entered
 * delivery-failure reasons or admin resolution notes. Public tracking must
 * never echo it. Instead, the public timeline derives a fixed, customer-safe
 * label from the event status and ignores any stored note.
 */

export interface PublicTrackingHistoryRecord {
  status: string;
  location: string;
  createdAt?: Date | string | null;
  /** Present on internal records; intentionally ignored by the public serializer. */
  note?: unknown;
}

export interface PublicTrackingTimelineEvent {
  status: string;
  note: string;
  location: string;
  timestamp: Date | string | null;
}

const PUBLIC_STATUS_LABELS: Readonly<Record<string, string>> = {
  BOOKED: "Parcel booking created.",
  RECEIVED_AT_ORIGIN: "Parcel received at origin branch.",
  DISPATCHED: "Parcel dispatched toward the destination branch.",
  RECEIVED_AT_DESTINATION: "Parcel received at destination branch.",
  OUT_FOR_DELIVERY: "Parcel is out for delivery.",
  DELIVERED: "Parcel delivered.",
  DELIVERY_FAILED: "Delivery attempt was unsuccessful.",
  CANCELLED: "Parcel cancelled.",
  EXPIRED: "Prepaid payment window expired.",
};

const FALLBACK_PUBLIC_STATUS_LABEL = "Parcel status updated.";

export const getPublicStatusLabel = (status: string): string =>
  PUBLIC_STATUS_LABELS[status] ?? FALLBACK_PUBLIC_STATUS_LABEL;

export const toPublicTrackingEvent = (
  record: PublicTrackingHistoryRecord
): PublicTrackingTimelineEvent => ({
  status: record.status,
  note: getPublicStatusLabel(record.status),
  location: record.location,
  timestamp: record.createdAt ?? null,
});

export const toPublicTrackingTimeline = (
  records: PublicTrackingHistoryRecord[]
): PublicTrackingTimelineEvent[] => records.map(toPublicTrackingEvent);
