import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";
import { getChallengeView } from "@/lib/daily/data";
import { isDailyId } from "@/lib/daily/input";
import { deleteChallengeAction } from "../../../actions";

export const metadata = { title: "Delete challenge · Founder HQ" };

// Deleting asks first, and Cancel keeps the challenge. Another account's id looks like a made-up one.
export default async function DeleteChallengePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ problem?: string }> }) {
  await connection();
  await requireSignedIn();
  const { id } = await params;
  const { problem } = await searchParams;
  const loaded = isDailyId(id) ? await getChallengeView(id) : null;
  const view = loaded?.ok ? loaded.value : null;
  if (!view) {
    return (
      <AppFrame current="/daily">
        <div className="page-head">
          <h1>Challenge not found</h1>
        </div>
        <p className="lede">
          It may have been deleted, or the address is wrong. <AppLink href="/daily">Back to Daily</AppLink>
        </p>
      </AppFrame>
    );
  }
  return (
    <AppFrame current="/daily">
      <div className="page-head item-head">
        <h1>Delete “{view.challenge.name}”?</h1>
      </div>
      <p className="lede">This removes the challenge, its must-dos, its ticks and its history. It can&apos;t be undone.</p>
      {problem === "delete" && (
        <p role="alert" className="alert">
          Couldn&apos;t delete the challenge. Try again.
        </p>
      )}
      <div className="actions">
        <form action={deleteChallengeAction.bind(null, view.challenge.id)}>
          <button type="submit" className="btn btn-danger">
            Delete challenge
          </button>
        </form>
        <AppLink href={`/daily/challenges/${view.challenge.id}`} className="btn">
          Cancel
        </AppLink>
      </div>
    </AppFrame>
  );
}
