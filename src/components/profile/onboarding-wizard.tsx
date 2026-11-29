"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { saveProfileAction, skipOnboardingAction } from "@/actions/profile.actions";
import type { ActionResult } from "@/actions/result";
import { FormMessage } from "@/components/projects/field";
import { Button } from "@/components/ui/button";
import type { ProfileTag, ProfileView } from "@/lib/profile/service";
import { cn } from "@/lib/utils";
import { AcademicFields, AlertsField, InterestFields, SkillFields, useProfileDraft } from "./profile-fields";

const FAILED = "Não foi possível salvar agora. Tente de novo.";
const REVIEW = "Revise os campos destacados.";

type Step = 1 | 2 | 3;

const STEPS: { n: Step; title: string; fields: string[] }[] = [
  { n: 1, title: "Seus estudos", fields: ["courseId", "currentSemester", "preferredCategories"] },
  { n: 2, title: "Interesses e bolsa", fields: ["interests", "prefersPaidScholarship"] },
  { n: 3, title: "Já sei e quero aprender", fields: ["knownSkills", "wantToLearn", "emailAlertsEnabled"] },
];

/** Primeiro passo com erro em algum dos seus campos (ou subcaminhos), ou null. */
function stepWithError(errors: Record<string, string[]>): Step | null {
  const keys = Object.keys(errors);
  const step = STEPS.find((s) => keys.some((k) => s.fields.some((f) => k === f || k.startsWith(`${f}.`))));
  return step?.n ?? null;
}

function StepIndicator({ step }: { step: Step }) {
  return (
    <ol className="flex flex-wrap gap-1.5 rounded-2xl bg-surface p-1.5 shadow-card sm:w-fit">
      {STEPS.map(({ n, title }) => (
        <li
          key={n}
          aria-current={n === step ? "step" : undefined}
          className={cn(
            "flex items-center gap-2.5 rounded-xl px-3.5 py-2 font-semibold",
            n === step ? "bg-ipe text-on-ipe" : "text-ink-2",
          )}
        >
          <span
            className={cn(
              "grid size-6 place-items-center rounded-full text-sm tabular-nums",
              n === step ? "bg-ink text-surface" : "bg-fact text-ink-2",
            )}
          >
            {n}
          </span>
          {title}
        </li>
      ))}
    </ol>
  );
}

/**
 * Onboarding em 3 passos (PRD RF02, D57). Nada é gravado até "Concluir", que grava o perfil inteiro (links
 * inclusive, que vêm do perfil atual); "Pular por enquanto" só marca o onboarding como feito. Os dois seguem
 * para `next`, que já passou por `safeNextPath`.
 */
export function OnboardingWizard({
  initial,
  courses,
  areaTags,
  next,
  alertsEnabled,
}: {
  initial: ProfileView;
  courses: { id: string; name: string }[];
  areaTags: ProfileTag[];
  next: string;
  /** Mostra a opção dos alertas por e-mail só quando eles estão ligados (EMAIL_ALERTS_ENABLED, D65). */
  alertsEnabled: boolean;
}) {
  const router = useRouter();
  const draft = useProfileDraft(initial, Object.fromEntries(areaTags.map((t) => [t.id, t.name])));
  const [step, setStep] = useState<Step>(1);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const headings = useRef<Record<Step, HTMLHeadingElement | null>>({ 1: null, 2: null, 3: null });
  const moved = useRef(false);

  // Ao trocar de passo, o foco vai para o título do novo passo; ao abrir a página, não.
  useEffect(() => {
    if (moved.current) headings.current[step]?.focus();
  }, [step]);

  function go(to: Step) {
    moved.current = true;
    setMessage(null);
    setStep(to);
  }

  /** Com erro num passo já visto, fica (ou volta) nele e anuncia o erro, como o formulário do perfil. */
  function stopAtError(wrong: Step) {
    if (wrong !== step) go(wrong);
    setMessage(REVIEW);
  }

  function handleContinue() {
    const wrong = stepWithError(draft.validate({ links: false }));
    if (wrong !== null && wrong <= step) return stopAtError(wrong);
    go((step + 1) as Step);
  }

  async function run(action: () => Promise<ActionResult<null>>) {
    if (pending) return;
    setPending(true);
    setMessage(null);
    let res: ActionResult<null>;
    try {
      res = await action();
    } catch {
      res = { ok: false, error: "RULE", message: FAILED };
    }
    if (!res.ok) {
      draft.setErrors(res.fieldErrors ?? {});
      const wrong = stepWithError(res.fieldErrors ?? {});
      if (wrong !== null && wrong !== step) go(wrong);
      setMessage(res.message);
      setPending(false);
      return;
    }
    // Em sucesso continua "pendente" até a navegação, para evitar clique duplo.
    router.push(next);
    router.refresh();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step < 3) return handleContinue();
    const wrong = stepWithError(draft.validate({ links: false }));
    if (wrong !== null) return stopAtError(wrong);
    void run(() => saveProfileAction(draft.toInput({ links: false })));
  }

  const heading = (n: Step, title: string) => (
    <h2
      ref={(el) => {
        headings.current[n] = el;
      }}
      tabIndex={-1}
      className="text-[1.2rem] font-bold text-ink outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {title}
    </h2>
  );

  return (
    <div className="space-y-6">
      <StepIndicator step={step} />
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <section hidden={step !== 1} className="space-y-5 rounded-2xl bg-surface p-5 shadow-card sm:p-7">
          {heading(1, STEPS[0].title)}
          <AcademicFields draft={draft} courses={courses} />
        </section>
        <section hidden={step !== 2} className="space-y-5 rounded-2xl bg-surface p-5 shadow-card sm:p-7">
          {heading(2, STEPS[1].title)}
          <InterestFields draft={draft} areaTags={areaTags} />
        </section>
        <section hidden={step !== 3} className="space-y-5 rounded-2xl bg-surface p-5 shadow-card sm:p-7">
          {heading(3, STEPS[2].title)}
          <SkillFields draft={draft} />
          {alertsEnabled && <AlertsField draft={draft} />}
        </section>
        <FormMessage message={message} />
        <div className="flex flex-wrap items-center gap-3">
          {step > 1 && (
            <Button type="button" variant="outline" size="lg" onClick={() => go((step - 1) as Step)}>
              Voltar
            </Button>
          )}
          <Button type="submit" size="lg" disabled={pending}>
            {step < 3 ? "Continuar" : pending ? "Salvando…" : "Concluir"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={pending}
            onClick={() => run(skipOnboardingAction)}
            className="sm:ml-auto"
          >
            Pular por enquanto
          </Button>
        </div>
      </form>
    </div>
  );
}
