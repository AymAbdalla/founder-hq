import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "Daily · Founder HQ" };

// Plan slice 35 fills this in: challenges with daily must-dos, and standing rules.
export default async function DailyPage() {
  await connection();
  await requireSignedIn();
  return (
    <AppFrame current="/daily">
      <div className="page-head">
        <h1>Daily</h1>
      </div>
    </AppFrame>
  );
}
