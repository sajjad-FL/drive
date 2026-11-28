import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="stage-3d mx-auto flex w-full max-w-md flex-col gap-5 px-5 py-7 sm:px-8">
      <Suspense fallback={<p className="text-lg text-navy/70">Loading the form…</p>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
