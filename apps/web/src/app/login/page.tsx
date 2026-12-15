import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/sync";

  const user = await getOptionalSessionUser();
  if (user) {
    redirect(nextPath);
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl flex-col items-center justify-center px-6 py-12">
      <div className="mb-8 text-center">
        <span className="font-mono text-xs tracking-widest text-[var(--accent-gold)] uppercase">
          Multi-User Chronicle Access
        </span>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          Sign in to Hearth and Trail
        </h1>
        <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          Sync local WoW: Forever journeys, correlate screenshots, and publish read-only chronicles
          or Hardcore memorials.
        </p>
      </div>

      <LoginForm nextPath={nextPath} initialError={params.error} />
    </main>
  );
}
