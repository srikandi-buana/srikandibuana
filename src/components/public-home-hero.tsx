import { excerptFromRichHtml } from "@/lib/rich-text";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HeroRibbon } from "@/components/hero-ribbon";
import type { PublicSiteSettings } from "@/lib/site-settings-schema";

export function PublicHomeHero({
  settings,
  user = null,
}: {
  settings: PublicSiteSettings;
  /** Identitas pengunjung yang sudah masuk (null = tamu). */
  user?: { name: string; home: string } | null;
}) {
  const hero = settings.hero;
  const image = hero.imageAssetId
    ? `/api/public-site/banner/${hero.imageAssetId}`
    : hero.imageUrl || "/images/hero-pemanen.jpg";
  const actions = (
    <div className="sb-action-group mt-7 flex flex-wrap items-center gap-2.5">
      {user ? (
        <Link href={user.home} className="sb-btn sb-btn-primary !min-h-11 !px-5 text-[12.5px] ring-1 ring-inset ring-white/20">
          Buka ruang kerja <ArrowRight size={15} />
        </Link>
      ) : settings.features.membershipInterest ? (
        <Link href={hero.primaryHref || "/gabung"} className="sb-btn sb-btn-primary !min-h-11 !px-5 text-[12.5px] ring-1 ring-inset ring-white/20">
          {hero.primaryLabel} <ArrowRight size={15} />
        </Link>
      ) : null}
      <Link href={hero.secondaryHref || "/profil"} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-5 py-3 text-[12.5px] font-bold text-white backdrop-blur-sm transition hover:bg-white/15">
        {hero.secondaryLabel}
      </Link>
    </div>
  );
  const copy = (
    <>
      <div className="flex items-center gap-3">
        <span className="h-px w-9 bg-[var(--sb-accent-300)]" aria-hidden />
        <span className="text-[10.5px] font-bold uppercase tracking-[0.24em] text-[var(--sb-accent-200)]">{hero.eyebrow}</span>
      </div>
      <h1 className="mt-4 font-display text-[38px] leading-[1.02] tracking-[-0.03em] text-white sm:text-[50px] lg:text-[60px] min-[2560px]:text-[72px] min-[3840px]:text-[82px]">
        <span className="block">{hero.title || settings.identity.siteName}</span>
        <span className="mt-1 block text-[var(--sb-accent-200)]">{hero.subtitle}</span>
      </h1>
      <p className="mt-5 max-w-[48ch] text-[14px] leading-relaxed text-[var(--sb-primary-100)] sm:text-[15px]">{excerptFromRichHtml(hero.description, 300)}</p>
      {settings.profileContent.heroCredit ? <p className="mt-2 text-[10px] italic leading-relaxed text-[var(--sb-primary-200)]">Keterangan visual: {settings.profileContent.heroCredit}</p> : null}
      {actions}
    </>
  );

  if (hero.variant === "split") {
    return (
      <section className="relative overflow-hidden bg-[var(--sb-primary-950)]">
        <div className="sb-shell grid min-h-[clamp(430px,58dvh,860px)] items-center gap-8 py-[clamp(1.75rem,4.5vh,3.5rem)] lg:grid-cols-[1fr_0.95fr] lg:gap-12">
          <div className="relative z-10 max-w-[620px]">{copy}</div>
          <div className="relative min-h-[clamp(260px,42dvh,640px)] overflow-hidden rounded-[24px] border border-white/15 shadow-[0_30px_70px_-35px_rgba(0,0,0,.8)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt={hero.imageAlt} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: hero.imagePositionX + "% " + hero.imagePositionY + "%" }} fetchPriority="high" />
            <div className="absolute inset-0 bg-gradient-to-tr from-[var(--sb-primary-950)]/25 via-transparent to-white/10" />
          </div>
        </div>
        <HeroRibbon id="landing" />
      </section>
    );
  }

  if (hero.variant === "editorial") {
    return (
      <section className="relative overflow-hidden bg-[var(--sb-primary-50)] py-[clamp(1.75rem,4.5vh,3.5rem)]">
        <div className="sb-shell grid items-center gap-8 lg:grid-cols-[1fr_0.9fr]">
          <div className="relative z-10 rounded-[22px] bg-[var(--sb-primary-950)] px-6 py-8 shadow-[0_20px_50px_-30px_rgba(0,0,0,.55)] sm:px-10 sm:py-12">
            {copy}
          </div>
          <div className="relative min-h-[clamp(280px,46dvh,680px)] overflow-hidden rounded-[22px] border-[8px] border-white shadow-[0_18px_45px_-28px_rgba(14,39,24,.45)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt={hero.imageAlt} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: hero.imagePositionX + "% " + hero.imagePositionY + "%" }} fetchPriority="high" />
            <div className="absolute bottom-4 left-4 rounded-full bg-white/90 px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[.18em] text-[var(--sb-primary-900)]">Srikandi Buana</div>
          </div>
        </div>
        <HeroRibbon id="landing" />
      </section>
    );
  }

  if (hero.variant === "minimal") {
    return (
      <section className="bg-white py-[clamp(1.5rem,3.8vh,3rem)]">
        <div className="sb-shell">
          <div className="grid overflow-hidden rounded-[22px] bg-[var(--sb-primary-950)] lg:grid-cols-[1.1fr_.9fr]">
            <div className="flex flex-col justify-center px-6 py-9 sm:px-10 sm:py-12">{copy}</div>
            <div className="relative min-h-[clamp(190px,38dvh,560px)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt={hero.imageAlt} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: hero.imagePositionX + "% " + hero.imagePositionY + "%" }} fetchPriority="high" />
              <div className="absolute inset-0 bg-gradient-to-r from-[var(--sb-primary-950)]/35 to-transparent" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative isolate flex min-h-[clamp(430px,64dvh,1000px)] flex-col overflow-hidden bg-[var(--sb-primary-950)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt={hero.imageAlt} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: hero.imagePositionX + "% " + hero.imagePositionY + "%" }} fetchPriority="high" decoding="async" />
      <div className="absolute inset-0 bg-[linear-gradient(96deg,rgba(6,28,16,0.94)_0%,rgba(7,32,18,0.88)_34%,rgba(8,38,21,0.62)_52%,rgba(9,44,24,0.14)_72%,rgba(9,44,24,0)_100%)]" aria-hidden />
      <div className="absolute inset-x-0 top-0 h-28 bg-[linear-gradient(to_bottom,rgba(4,20,11,0.55),rgba(4,20,11,0))]" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-[linear-gradient(to_top,rgba(6,30,17,0.62),rgba(6,30,17,0))]" aria-hidden />
      <div className="sb-shell relative flex min-h-[clamp(300px,44dvh,760px)] flex-1 flex-col justify-center pb-[clamp(1.75rem,4.5vh,3.5rem)] pt-[clamp(1.75rem,4.5vh,3.5rem)]">
        <div className="max-w-[640px]" data-contrast-bg="var(--sb-primary-950)">{copy}</div>
      </div>
      <HeroRibbon id="landing" />
    </section>
  );
}
