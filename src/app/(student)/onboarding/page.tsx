import type { Metadata } from "next";
import { Shell } from "@/components/layout/shell";
import { OnboardingWizard } from "@/components/profile/onboarding-wizard";
import { getEnv } from "@/env";
import { requireAuthPage } from "@/lib/auth/guards";
import { safeNextPath } from "@/lib/auth/next-path";
import { getProfile } from "@/lib/profile/service";
import { listCourses } from "@/lib/projects/queries";
import { listAreaTags } from "@/lib/tags/service";

export const metadata: Metadata = { title: "Monte seu perfil · Vértice", robots: { index: false } };

// Depende da sessão.
export const dynamic = "force-dynamic";

/** Onboarding do primeiro login (D57). Sempre acessível: o cartão do painel também leva para cá. */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const user = await requireAuthPage("/onboarding");
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(Array.isArray(rawNext) ? rawNext[0] : rawNext);
  const [profile, courses, areaTags] = await Promise.all([
    getProfile(user),
    listCourses(user.institutionId),
    listAreaTags(user.institutionId),
  ]);
  return (
    <Shell className="mt-8 max-w-[760px]">
      <h1 className="text-[1.75rem] leading-tight font-extrabold text-ink">Monte seu perfil</h1>
      <p className="mt-2 text-ink-2">Leva menos de um minuto. Se você só vai publicar processos, pode pular.</p>
      <div className="mt-6">
        <OnboardingWizard
          initial={profile}
          courses={courses}
          areaTags={areaTags}
          next={next}
          alertsEnabled={getEnv().EMAIL_ALERTS_ENABLED}
        />
      </div>
    </Shell>
  );
}
