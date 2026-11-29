import type { Metadata } from "next";
import { Shell } from "@/components/layout/shell";
import { ProfileForm } from "@/components/profile/profile-form";
import { getEnv } from "@/env";
import { requireAuthPage } from "@/lib/auth/guards";
import { getProfile } from "@/lib/profile/service";
import { listCourses } from "@/lib/projects/queries";
import { listAreaTags } from "@/lib/tags/service";

export const metadata: Metadata = { title: "Meu perfil · Vértice", robots: { index: false } };

// Depende da sessão.
export const dynamic = "force-dynamic";

/** Perfil do estudante (RF12): só o próprio usuário vê e edita; não há rota pública para ele (RNF04). */
export default async function PerfilPage() {
  const user = await requireAuthPage("/perfil");
  const [profile, courses, areaTags] = await Promise.all([
    getProfile(user),
    listCourses(user.institutionId),
    listAreaTags(user.institutionId),
  ]);
  return (
    <Shell className="mt-8 max-w-[760px]">
      <h1 className="text-[1.75rem] leading-tight font-extrabold text-ink">Meu perfil</h1>
      <p className="mt-2 text-ink-2">Só você vê o seu perfil. Ele já vem preenchido nas suas candidaturas.</p>
      <div className="mt-6">
        <ProfileForm
          initial={profile}
          courses={courses}
          areaTags={areaTags}
          alertsEnabled={getEnv().EMAIL_ALERTS_ENABLED}
        />
      </div>
    </Shell>
  );
}
