import Link from "next/link";
import { connection } from "next/server";
import { Brand } from "@/components/icons";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Sign in with a password · Founder HQ" };

export default async function PasswordSignInPage() {
  await connection();
  return (
    <main className="auth">
      <Brand />
      <h1>Sign in with a password</h1>
      <PasswordForm />
      <p className="auth-alt">
        <Link className="quiet-link" href="/sign-in" prefetch={false}>Back to all sign-in options</Link>
      </p>
    </main>
  );
}
