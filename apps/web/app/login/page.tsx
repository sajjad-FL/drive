import { Suspense } from "react";
import { Brand } from "../../components/brand";
import { BannerBadges, BannerGlyph, PhotoBanner } from "../../components/photo-banner";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-line bg-white shadow-[0_24px_60px_-20px_rgba(9,38,91,0.25)] md:grid-cols-[1.05fr_1fr]">
      <PhotoBanner className="hidden rounded-none md:flex" priority={false}>
        <div className="flex min-h-full flex-col justify-end gap-4 p-10">
          <p className="text-xs font-bold tracking-[0.16em] text-[#9db9f5] uppercase">
            DriveKhom
          </p>
          <p className="text-4xl leading-[1.1] font-black tracking-tight text-white italic">
            Book. Drive.{" "}
            <span className="bg-linear-to-r from-[#5fb0ff] to-[#2d7dff] bg-clip-text pr-1 text-transparent">
              Easy.
            </span>
          </p>
          <p className="max-w-sm text-[15px] leading-6 text-white/90">
            One phone number is your account. We text a 6-digit code to sign you in.
          </p>
          <BannerBadges
            items={[
              { icon: <BannerGlyph name="shield" />, label: "Verified shops" },
              { icon: <BannerGlyph name="rupee" />, label: "Fee now, rest at pickup" },
            ]}
          />
        </div>
      </PhotoBanner>
      <div className="flex flex-col gap-5 px-5 py-7 sm:px-10 sm:py-10">
        <div className="flex justify-center rounded-2xl bg-mist py-5 md:hidden">
          <Brand />
        </div>
        <Suspense fallback={<p className="text-lg text-navy/70">Loading the form…</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
