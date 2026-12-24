import Link from "next/link";
import { connection } from "next/server";
import { Brand } from "@/components/icons";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Reset your password · Founder HQ" };

export default async function ResetPage() {
  await connection();
  return (
    <main className="auth">
      <Brand />
      <h1>Reset your password</h1>
      <ResetForm />
      <p className="auth-alt">
        <Link className="quiet-link" href="/sign-in/password" prefetch={false}>Back to password sign-in</Link>
      </p>
    </main>
  );
}
