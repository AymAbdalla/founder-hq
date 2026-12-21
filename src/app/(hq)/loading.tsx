import { PageLoading } from "@/components/page-loading";

// Shown the moment a tab or link is tapped, while the server prepares the page (plan slice 22).
// Next.js loads it ahead for the five main tabs, so the tap itself waits for nothing.
export default function Loading() {
  return <PageLoading />;
}
