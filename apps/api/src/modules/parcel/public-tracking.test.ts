import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  toPublicTrackingEvent,
  toPublicTrackingTimeline,
} from "./public-tracking.js";

describe("public tracking timeline privacy", () => {
  it("replaces operator and admin notes with safe status labels", () => {
    const timeline = toPublicTrackingTimeline([
      {
        status: "DELIVERY_FAILED",
        location: "Dhaka Branch, Mirpur, Dhaka",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        note: "Receiver refused delivery; call 01700000000 before retry",
      },
      {
        status: "CANCELLED",
        location: "Admin resolution",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        note: "Internal: suspected fraud, do not refund",
      },
    ]);

    assert.deepEqual(
      timeline.map((event) => event.note),
      ["Delivery attempt was unsuccessful.", "Parcel cancelled."]
    );

    const serialized = JSON.stringify(timeline);
    assert.equal(serialized.includes("Receiver refused"), false);
    assert.equal(serialized.includes("01700000000"), false);
    assert.equal(serialized.includes("suspected fraud"), false);
    assert.equal(serialized.includes("Internal:"), false);
  });

  it("preserves legitimate public status, location, and timestamp information", () => {
    const timestamp = new Date("2026-01-01T12:00:00.000Z");
    const event = toPublicTrackingEvent({
      status: "RECEIVED_AT_DESTINATION",
      location: "Uttara Branch, Uttara, Dhaka",
      createdAt: timestamp,
      note: "internal note that must not leak",
    });

    assert.equal(event.status, "RECEIVED_AT_DESTINATION");
    assert.equal(event.location, "Uttara Branch, Uttara, Dhaka");
    assert.equal(event.timestamp, timestamp);
    assert.equal(event.note, "Parcel received at destination branch.");
  });

  it("uses a generic safe label for unknown statuses and exposes no extra fields", () => {
    const event = toPublicTrackingEvent({
      status: "SOME_INTERNAL_STATE",
      location: "System",
      createdAt: null,
      note: "do not expose",
    });

    assert.deepEqual(Object.keys(event).sort(), [
      "location",
      "note",
      "status",
      "timestamp",
    ]);
    assert.equal(event.note, "Parcel status updated.");
    assert.equal(JSON.stringify(event).includes("do not expose"), false);
  });
});
