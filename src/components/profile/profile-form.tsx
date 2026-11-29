"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveProfileAction } from "@/actions/profile.actions";
import type { ActionResult } from "@/actions/result";
import { FormMessage } from "@/components/projects/field";
import { Button } from "@/components/ui/button";
import type { ProfileTag, ProfileView } from "@/lib/profile/service";
import {
  AcademicFields,
  AlertsField,
  InterestFields,
  LinkFields,
  SkillFields,
  useProfileDraft,
} from "./profile-fields";

const SAVE_FAILED = "Não foi possível salvar agora. Tente de novo.";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-5 rounded-2xl bg-surface p-5 shadow-card sm:p-7">
      <h2 className="text-[1.2rem] font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Página "Meu perfil": todas as partes do perfil num formulário só. */
export function ProfileForm({
  initial,
  courses,
  areaTags,
  alertsEnabled,
}: {
  initial: ProfileView;
  courses: { id: string; name: string }[];
  areaTags: ProfileTag[];
  /** Mostra a opção dos alertas por e-mail só quando eles estão ligados (EMAIL_ALERTS_ENABLED, D65). */
  alertsEnabled: boolean;
}) {
  const router = useRouter();
  const draft = useProfileDraft(initial, Object.fromEntries(areaTags.map((t) => [t.id, t.name])));
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setSaved(false);
    setMessage(null);
    if (Object.keys(draft.validate()).length > 0) {
      setMessage("Revise os campos destacados.");
      return;
    }
    setPending(true);
    let res: ActionResult<null>;
    try {
      res = await saveProfileAction(draft.toInput());
    } catch {
      res = { ok: false, error: "RULE", message: SAVE_FAILED };
    }
    setPending(false);
    if (!res.ok) {
      draft.setErrors(res.fieldErrors ?? {});
      setMessage(res.message);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <Section title="Seus estudos">
        <AcademicFields draft={draft} courses={courses} />
      </Section>
      <Section title="Interesses e bolsa">
        <InterestFields draft={draft} areaTags={areaTags} />
      </Section>
      <Section title="Já sei e quero aprender">
        <SkillFields draft={draft} />
      </Section>
      <Section title="Links">
        <LinkFields draft={draft} />
      </Section>
      {alertsEnabled && (
        <Section title="Alertas">
          <AlertsField draft={draft} />
        </Section>
      )}
      <FormMessage message={message} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Salvando…" : "Salvar perfil"}
        </Button>
        <p role="status" className="font-semibold text-ink">
          {saved ? "Perfil salvo." : ""}
        </p>
      </div>
    </form>
  );
}
