import { Suspense } from "react";
import { Loader } from "../../components/loader";
import { BannerBadges, BannerGlyph, PhotoBanner } from "../../components/photo-banner";
import { pageMeta } from "../../lib/seo";
import { LoginForm } from "./login-form";

export const metadata = pageMeta({
  title: "Sign in",
  description: "Sign in to Dwijo with your phone number and password.",
  path: "/login",
  index: false,
});

export default function LoginPage() {
  return (
    <main className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-line bg-white shadow-[0_24px_60px_-20px_rgba(9,38,91,0.25)] md:grid-cols-[1.05fr_1fr]">
      <PhotoBanner className="hidden rounded-none md:flex" priority={false}>
        <div className="flex min-h-full flex-col justify-end gap-4 p-10">
          <p className="text-xs font-bold tracking-[0.16em] text-[#9db9f5] uppercase">
            Dwijo
          </p>
          <p className="text-4xl leading-[1.1] font-black tracking-tight text-white italic">
            Book. Drive.{" "}
            <span className="bg-linear-to-r from-[#5fb0ff] to-[#2d7dff] bg-clip-text pr-1 text-transparent">
              Easy.
            </span>
          </p>
          <p className="max-w-sm text-[0.9375rem] leading-6 text-white/90">
            Your phone number and a password are all you need to book and track trips.
          </p>
          <BannerBadges
            items={[
              { icon: <BannerGlyph name="shield" />, label: "Verified shops" },
              { icon: <BannerGlyph name="rupee" />, label: "Fee now, rest at pickup" },
            ]}
          />
        </div>
      </PhotoBanner>
      <div className="flex min-w-0 flex-col justify-center gap-6 px-5 py-7 sm:px-10 sm:py-12">
        <Suspense fallback={<Loader label="Loading the form…" small />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
