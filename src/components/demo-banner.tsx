import { signOut } from "@/app/actions";
import { resetDemoAction } from "@/lib/demo/actions";
import { DemoResetButton } from "./demo-reset-button";

// Shown at the top of every signed-in page while the account is a demo account. Plain words
// first, then the two things a visitor can do: start the sample over, or sign up for real.
export function DemoBanner() {
  return (
    <div className="demo-banner" role="note" aria-label="Demo account">
      <p className="demo-banner-text">
        <strong>Demo — sample data.</strong> Nothing here is saved for long: demo accounts are deleted after 24 hours.
      </p>
      <div className="demo-banner-actions">
        <form action={resetDemoAction}>
          <DemoResetButton />
        </form>
        <form action={signOut}>
          <button type="submit" className="btn btn-small btn-primary">Sign up</button>
        </form>
      </div>
    </div>
  );
}
