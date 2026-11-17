"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { applyToOpportunityAction } from "@/actions/application.actions";
import type { ActionResult } from "@/actions/result";
import { ConfirmSubmitDialog } from "@/components/projects/confirm-submit-dialog";
import { Field, FormMessage } from "@/components/projects/field";
import { errorsFor, type FieldErrors, withoutFieldError } from "@/components/projects/form-errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { applySummary } from "@/lib/applications/apply-summary";
import { ANSWER_MAX, applySchema, PROFILE_LINK_MAX } from "@/lib/validation/application";

const QUESTION_ADDED = "Este processo passou a ter uma pergunta. Recarregue a página para responder.";

export type ApplyFormInitial = { courseId: string; currentSemester: string; profileLink: string };

type Requirements = { minSemester: number | null; maxSemester: number | null; targetCourseIds: string[] };

/** Requisitos não atendidos viram aviso: quem decide é a equipe do projeto. */
function warnings(
  req: Requirements,
  courseId: string,
  semester: string,
  courseNames: Record<string, string>,
): string[] {
  const out: string[] = [];
  const n = Number(semester);
  if (semester && req.minSemester !== null && n < req.minSemester) {
    out.push(`O processo pede a partir do ${req.minSemester}º período.`);
  }
  if (semester && req.maxSemester !== null && n > req.maxSemester) {
    out.push(`O processo pede até o ${req.maxSemester}º período.`);
  }
  if (courseId && req.targetCourseIds.length > 0 && !req.targetCourseIds.includes(courseId)) {
    out.push(`O processo é voltado a: ${req.targetCourseIds.map((id) => courseNames[id] ?? id).join(", ")}.`);
  }
  return out;
}

export function ApplyForm({
  opportunitySlug,
  opportunityTitle,
  question,
  courses,
  initial,
  requirements,
}: {
  opportunitySlug: string;
  opportunityTitle: string;
  question: string | null;
  courses: { id: string; name: string }[];
  initial: ApplyFormInitial;
  requirements: Requirements;
}) {
  const router = useRouter();
  const [courseId, setCourseId] = useState(initial.courseId);
  const [semester, setSemester] = useState(initial.currentSemester);
  const [profileLink, setProfileLink] = useState(initial.profileLink);
  const [answer, setAnswer] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const submitButton = useRef<HTMLButtonElement>(null);

  // O erro de um campo sai assim que ele é editado; o resto espera o próximo envio.
  const edit =
    <T,>(field: string, set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setErrors((prev) => withoutFieldError(prev, field));
    };

  const courseNames = Object.fromEntries(courses.map((c) => [c.id, c.name]));
  const notices = warnings(requirements, courseId, semester, courseNames);

  // Período vazio vai como undefined, para o servidor responder "Informe o seu período."
  const input = {
    opportunitySlug,
    courseId,
    currentSemester: semester.trim() === "" ? undefined : Number(semester),
    profileLink,
    answerText: question ? answer : undefined,
  };

  /**
   * Com dados válidos, pede confirmação antes de gravar (D54). Com erro, envia direto: o servidor devolve os erros
   * por campo, como antes, e nada é gravado.
   */
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const valid = applySchema.safeParse(input).success && !(question && answer.trim() === "");
    if (valid) {
      setMessage(null);
      setConfirming(true);
    } else {
      void send();
    }
  }

  async function send() {
    if (pending) return;
    setPending(true);
    setMessage(null);
    let res: ActionResult<{ opportunitySlug: string }>;
    try {
      res = await applyToOpportunityAction(input);
    } catch {
      res = { ok: false, error: "RULE", message: "Não foi possível enviar agora. Tente de novo." };
    }
    if (!res.ok) {
      // Recusa que só o servidor conhece (ex.: pergunta criada depois): o erro aparece no formulário.
      setConfirming(false);
      setErrors(res.fieldErrors ?? {});
      // Sem campo de resposta na tela, o erro dele não apareceria em lugar nenhum.
      setMessage(!question && res.fieldErrors?.answerText ? QUESTION_ADDED : res.message);
      setPending(false);
      return;
    }
    // Em sucesso o envio continua "pendente" até a navegação, para evitar clique duplo.
    router.push(`/minhas-candidaturas?enviada=${encodeURIComponent(res.data.opportunitySlug)}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <section className="space-y-5 rounded-2xl bg-surface p-5 shadow-card sm:p-7">
        <h2 className="text-[1.2rem] font-bold text-ink">Seu perfil</h2>
        <div className="grid gap-5 sm:grid-cols-6">
          <Field label="Curso" errors={errorsFor(errors, "courseId")} className="sm:col-span-4">
            {(p) => (
              <Select value={courseId} onValueChange={edit("courseId", setCourseId)}>
                <SelectTrigger {...p} className="w-full">
                  <SelectValue placeholder="Escolha o curso" />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
          <Field label="Período" errors={errorsFor(errors, "currentSemester")} className="sm:col-span-2">
            {(p) => (
              <Input
                {...p}
                type="number"
                inputMode="numeric"
                min={1}
                max={12}
                value={semester}
                onChange={(e) => edit("currentSemester", setSemester)(e.target.value)}
                className="tabular-nums"
              />
            )}
          </Field>
          <Field
            label="Link de perfil"
            optional
            hint="LinkedIn, GitHub, Lattes ou portfólio."
            errors={errorsFor(errors, "profileLink")}
            className="sm:col-span-6"
          >
            {(p) => (
              <Input
                {...p}
                type="url"
                value={profileLink}
                onChange={(e) => edit("profileLink", setProfileLink)(e.target.value)}
                maxLength={PROFILE_LINK_MAX}
                placeholder="https://"
              />
            )}
          </Field>
        </div>
        {notices.length > 0 && (
          <ul
            role="status"
            className="space-y-1 rounded-xl border border-urgent-ink/25 bg-urgent-soft px-3.5 py-2.5 text-sm text-urgent-ink"
          >
            {notices.map((n) => (
              <li key={n}>{n} Você ainda pode se candidatar; a equipe decide.</li>
            ))}
          </ul>
        )}
      </section>

      {question && (
        <section className="rounded-2xl bg-surface p-5 shadow-card sm:p-7">
          <Field
            label={question}
            hint={
              <span className="tabular-nums">
                {answer.length}/{ANSWER_MAX}
              </span>
            }
            errors={errorsFor(errors, "answerText")}
          >
            {(p) => (
              <Textarea
                {...p}
                value={answer}
                onChange={(e) => edit("answerText", setAnswer)(e.target.value)}
                maxLength={ANSWER_MAX}
                rows={5}
              />
            )}
          </Field>
        </section>
      )}

      <p className="text-sm text-ink-2">A equipe do projeto verá seu nome, e-mail, curso, período, link e resposta.</p>
      <FormMessage message={message} />
      <Button ref={submitButton} type="submit" size="lg" disabled={pending}>
        {pending ? "Enviando…" : "Enviar candidatura"}
      </Button>
      <ConfirmSubmitDialog
        open={confirming}
        title="Confirmar candidatura"
        description="Confira o que a equipe do projeto vai receber, junto com seu nome e e-mail."
        items={applySummary({
          opportunityTitle,
          courseName: courseNames[courseId] ?? "",
          semester: Number(semester),
          profileLink: profileLink.trim() || null,
          question,
          answer: answer.trim() || null,
        })}
        note="Depois de enviada, a candidatura só pode ser retirada, não editada."
        confirmLabel="Confirmar e enviar"
        pending={pending}
        returnFocusTo={submitButton}
        onConfirm={send}
        onCancel={() => setConfirming(false)}
      />
    </form>
  );
}
