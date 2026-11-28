import { Suspense } from "react";
import { Brand } from "../../components/brand";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="stage-3d mx-auto flex w-full max-w-md flex-col gap-5 px-5 py-7 sm:px-8">
      <div className="-mx-5 -mt-7 mb-1 flex justify-center rounded-t-[20px] bg-mist py-6 sm:-mx-8">
        <Brand />
      </div>
      <Suspense fallback={<p className="text-lg text-navy/70">Loading the form…</p>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
