"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/projects/field";
import { errorsFor, type FieldErrors, withoutFieldError } from "@/components/projects/form-errors";
import { TagCombobox } from "@/components/tags/tag-combobox";
import { addTagRef, tagRefKey } from "@/components/tags/tag-refs";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fromZodError } from "@/lib/domain-errors";
import type { ProfileTag, ProfileView } from "@/lib/profile/service";
import { CATEGORY_LABELS, type ProjectCategory } from "@/lib/projects/labels";
import type { TagRef } from "@/lib/validation/opportunity";
import {
  PROFICIENCY_LABELS,
  PROFICIENCY_LEVELS,
  PROFILE_LINK_MAX,
  PROFILE_TAGS_MAX,
  type ProficiencyLevel,
  type ProfileInput,
  profileSchema,
} from "@/lib/validation/profile";
import { PROJECT_CATEGORIES } from "@/lib/validation/project";

type Values = {
  courseId: string;
  semester: string;
  preferredCategories: ProjectCategory[];
  prefersPaidScholarship: boolean;
  interests: TagRef[];
  knownSkills: TagRef[];
  /** Nível de cada tag de "Já sei", pela chave de `tagRefKey`; sem entrada vale 1. */
  levels: Record<string, ProficiencyLevel>;
  wantToLearn: TagRef[];
  emailAlertsEnabled: boolean;
  githubUrl: string;
  linkedinUrl: string;
  lattesUrl: string;
  portfolioUrl: string;
};

const LINKS = [
  { field: "githubUrl", label: "GitHub" },
  { field: "linkedinUrl", label: "LinkedIn" },
  { field: "lattesUrl", label: "Lattes" },
  { field: "portfolioUrl", label: "Portfólio" },
] as const;

const refs = (tags: ProfileTag[]): TagRef[] => tags.map((t) => ({ id: t.id }));

function fromView(view: ProfileView): Values {
  return {
    courseId: view.courseId ?? "",
    semester: view.currentSemester ? String(view.currentSemester) : "",
    preferredCategories: view.preferredCategories,
    prefersPaidScholarship: view.prefersPaidScholarship,
    interests: refs(view.interests),
    knownSkills: refs(view.knownSkills),
    levels: Object.fromEntries(view.knownSkills.map((t) => [tagRefKey({ id: t.id }), t.level])),
    wantToLearn: refs(view.wantToLearn),
    emailAlertsEnabled: view.emailAlertsEnabled,
    githubUrl: view.githubUrl ?? "",
    linkedinUrl: view.linkedinUrl ?? "",
    lattesUrl: view.lattesUrl ?? "",
    portfolioUrl: view.portfolioUrl ?? "",
  };
}

/**
 * Rascunho do perfil compartilhado pelo onboarding e pela página "Meu perfil". O onboarding não mostra os links e
 * não os envia: assim também não apaga um link gravado em outra aba depois que a página abriu.
 */
export function useProfileDraft(initial: ProfileView, extraTagNames: Record<string, string> = {}) {
  const [values, setValues] = useState(() => fromView(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const tagNames = {
    ...extraTagNames,
    ...Object.fromEntries(
      [...initial.interests, ...initial.knownSkills, ...initial.wantToLearn].map((t) => [t.id, t.name]),
    ),
  };

  function set<K extends keyof Values>(field: K, value: Values[K], errorField: string = field) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => withoutFieldError(prev, errorField));
  }

  /** Com `links: false` (onboarding, que não os mostra) os links não vão, e o servidor os mantém. */
  function toInput({ links = true }: { links?: boolean } = {}): ProfileInput {
    const base: ProfileInput = {
      courseId: values.courseId || null,
      currentSemester: values.semester.trim() === "" ? null : Number(values.semester),
      preferredCategories: values.preferredCategories,
      prefersPaidScholarship: values.prefersPaidScholarship,
      interests: values.interests,
      knownSkills: values.knownSkills.map((tag) => ({ tag, level: values.levels[tagRefKey(tag)] ?? 1 })),
      wantToLearn: values.wantToLearn,
      emailAlertsEnabled: values.emailAlertsEnabled,
    };
    if (!links) return base;
    const { githubUrl, linkedinUrl, lattesUrl, portfolioUrl } = values;
    return { ...base, githubUrl, linkedinUrl, lattesUrl, portfolioUrl };
  }

  /** Confere no navegador com o mesmo schema do servidor e mostra os erros por campo; `{}` quando válido. */
  function validate(opts: { links?: boolean } = {}): FieldErrors {
    const parsed = profileSchema.safeParse(toInput(opts));
    const found = parsed.success ? {} : fromZodError(parsed.error).fieldErrors;
    setErrors(found);
    return found;
  }

  return { values, errors, setErrors, set, toInput, validate, tagNames };
}

export type ProfileDraft = ReturnType<typeof useProfileDraft>;

const legend = "text-[0.95rem] font-semibold text-ink";

export function AcademicFields({ draft, courses }: { draft: ProfileDraft; courses: { id: string; name: string }[] }) {
  const { values, errors, set } = draft;
  function toggle(category: ProjectCategory, on: boolean) {
    const next = on
      ? [...values.preferredCategories, category]
      : values.preferredCategories.filter((c) => c !== category);
    set("preferredCategories", next);
  }
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-6">
        <Field label="Curso" optional errors={errorsFor(errors, "courseId")} className="sm:col-span-4">
          {(p) => (
            <Select value={values.courseId} onValueChange={(v) => set("courseId", v)}>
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
        <Field label="Período" optional errors={errorsFor(errors, "currentSemester")} className="sm:col-span-2">
          {(p) => (
            <Input
              {...p}
              type="number"
              inputMode="numeric"
              min={1}
              max={12}
              value={values.semester}
              onChange={(e) => set("semester", e.target.value, "currentSemester")}
              className="tabular-nums"
            />
          )}
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className={legend}>Que tipo de projeto você procura?</legend>
        <ul className="grid gap-2 sm:grid-cols-2">
          {PROJECT_CATEGORIES.map((c) => {
            const id = `categoria-${c}`;
            return (
              <li key={c} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={values.preferredCategories.includes(c)}
                  onCheckedChange={(v) => toggle(c, v === true)}
                />
                <Label htmlFor={id} className="font-normal text-ink">
                  {CATEGORY_LABELS[c]}
                </Label>
              </li>
            );
          })}
        </ul>
      </fieldset>
    </div>
  );
}

export function InterestFields({ draft, areaTags }: { draft: ProfileDraft; areaTags: ProfileTag[] }) {
  const { values, errors, set, tagNames } = draft;
  const chosen = new Set(values.interests.map(tagRefKey));
  const suggestions = areaTags.filter((t) => !chosen.has(tagRefKey({ id: t.id })));
  const full = values.interests.length >= PROFILE_TAGS_MAX;
  return (
    <div className="space-y-5">
      <TagCombobox
        label="Interesses"
        value={values.interests}
        onChange={(next) => set("interests", next)}
        max={PROFILE_TAGS_MAX}
        tagNames={tagNames}
        errors={errorsFor(errors, "interests")}
      />
      {suggestions.length > 0 && !full && (
        <div className="space-y-2">
          <p id="sugestoes-interesses" className="text-sm text-ink-2">
            Sugestões
          </p>
          <ul aria-labelledby="sugestoes-interesses" className="flex flex-wrap gap-1.5">
            {suggestions.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-label={`Adicionar ${t.name}`}
                  onClick={() =>
                    set("interests", addTagRef(values.interests, { id: t.id }, tagNames, PROFILE_TAGS_MAX))
                  }
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-surface px-3 text-sm text-ink hover:border-line-strong"
                >
                  <PlusIcon aria-hidden="true" className="size-3.5" />
                  {t.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className={legend}>Bolsa</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {[
            { value: false, label: "Indiferente" },
            { value: true, label: "Priorizo bolsa remunerada" },
          ].map((o) => (
            <label key={o.label} className="flex items-center gap-2 text-ink">
              <input
                type="radio"
                name="bolsa"
                checked={values.prefersPaidScholarship === o.value}
                onChange={() => set("prefersPaidScholarship", o.value)}
                className="size-4 accent-brand"
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function SkillFields({ draft }: { draft: ProfileDraft }) {
  const { values, errors, set, tagNames } = draft;
  return (
    <div className="space-y-5">
      <TagCombobox
        label="Já sei"
        value={values.knownSkills}
        onChange={(next) => set("knownSkills", next)}
        max={PROFILE_TAGS_MAX}
        tagNames={tagNames}
        errors={errorsFor(errors, "knownSkills")}
        itemExtra={(ref, name) => {
          const key = tagRefKey(ref);
          return (
            <select
              aria-label={`Nível em ${name}`}
              value={values.levels[key] ?? 1}
              onChange={(e) =>
                set("levels", { ...values.levels, [key]: Number(e.target.value) as ProficiencyLevel }, "knownSkills")
              }
              className="ml-1 h-7 rounded-md border border-line bg-surface px-1 text-sm text-ink"
            >
              {PROFICIENCY_LEVELS.map((n) => (
                <option key={n} value={n}>
                  {PROFICIENCY_LABELS[n]}
                </option>
              ))}
            </select>
          );
        }}
      />
      <TagCombobox
        label="Quero aprender"
        value={values.wantToLearn}
        onChange={(next) => set("wantToLearn", next)}
        max={PROFILE_TAGS_MAX}
        tagNames={tagNames}
        errors={errorsFor(errors, "wantToLearn")}
      />
    </div>
  );
}

export function AlertsField({ draft }: { draft: ProfileDraft }) {
  const { values, set } = draft;
  return (
    <div className="flex items-start gap-2.5">
      <Checkbox
        id="alertas-email"
        checked={values.emailAlertsEnabled}
        onCheckedChange={(v) => set("emailAlertsEnabled", v === true)}
        aria-describedby="alertas-email-dica"
        className="mt-0.5"
      />
      <div>
        <Label htmlFor="alertas-email" className="font-normal text-ink">
          Quero receber por e-mail processos novos compatíveis com meu perfil.
        </Label>
        <p id="alertas-email-dica" className="mt-0.5 text-sm text-ink-2">
          Você pode desligar quando quiser, aqui no perfil ou pelo link no próprio e-mail.
        </p>
      </div>
    </div>
  );
}

export function LinkFields({ draft }: { draft: ProfileDraft }) {
  const { values, errors, set } = draft;
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {LINKS.map(({ field, label }) => (
        <Field key={field} label={label} optional errors={errorsFor(errors, field)}>
          {(p) => (
            <Input
              {...p}
              type="url"
              value={values[field]}
              onChange={(e) => set(field, e.target.value)}
              maxLength={PROFILE_LINK_MAX}
              placeholder="https://"
            />
          )}
        </Field>
      ))}
    </div>
  );
}
