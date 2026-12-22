"use client";

// Fills in the browser's time zone just before the demo form is sent, so the sample's dates
// count from the visitor's own today. Without it the server falls back to what it already knows.
export function DemoTimeZone() {
  return (
    <input
      type="hidden"
      name="tz"
      ref={(el) => {
        if (el) el.value = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
      }}
    />
  );
}
