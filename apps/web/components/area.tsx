import { signOut } from "../app/login/actions";

export function Area({ title, body }: { title: string; body: string }) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8">
      <h1 className="text-4xl font-semibold text-navy">{title}</h1>
      <p className="text-lg leading-7 text-navy/80">{body}</p>
      <form action={signOut}>
        <button
          type="submit"
          className="inline-flex min-h-14 w-full items-center justify-center rounded-[10px] border border-line px-5 text-lg font-semibold text-navy"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}
