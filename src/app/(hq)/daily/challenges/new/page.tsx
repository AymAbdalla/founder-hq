import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { ChallengeForm } from "@/components/daily-forms";
import { requireSignedIn } from "@/components/signed-in";
import { currentToday } from "@/lib/time-zone";
import { createChallengeAction } from "../../actions";

export const metadata = { title: "New challenge · Founder HQ" };

export default async function NewChallengePage() {
  await connection();
  await requireSignedIn();
  return (
    <AppFrame current="/daily">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/daily">Daily</AppLink> / <span>New challenge</span>
      </nav>
      <div className="page-head">
        <h1>New challenge</h1>
      </div>
      <ChallengeForm save={createChallengeAction} today={await currentToday()} />
    </AppFrame>
  );
}
