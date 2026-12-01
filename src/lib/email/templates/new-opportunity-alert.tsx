import { Link, Section, Text } from "@react-email/components";
import type { MatchResult } from "@/lib/matching/engine";
import { EmailLayout, linkStyle, paragraph } from "./layout";

export type AlertItem = {
  title: string;
  projectName: string;
  url: string;
  score: number;
  /** Nulo = inscrições contínuas (D69). */
  deadline: string | null;
  reasons: MatchResult["reasons"];
};

export type NewOpportunityAlertProps = {
  studentName: string;
  items: AlertItem[];
  profileUrl: string;
  unsubscribeUrl: string;
};

const muted = { ...paragraph, margin: "0 0 4px", fontSize: "14px", color: "#57534e" } as const;
const small = { margin: "0 0 8px", fontSize: "12px", lineHeight: "1.5", color: "#78716c" } as const;

export function NewOpportunityAlertEmail({ studentName, items, profileUrl, unsubscribeUrl }: NewOpportunityAlertProps) {
  const intro =
    items.length === 1
      ? "Um processo novo combina com o seu perfil:"
      : `${items.length} processos novos combinam com o seu perfil:`;
  return (
    <EmailLayout preview={items.length === 1 ? `Novo processo compatível: ${items[0].title}` : intro}>
      <Text style={paragraph}>Olá, {studentName}.</Text>
      <Text style={paragraph}>{intro}</Text>
      {items.map((item) => (
        <Section key={item.url} style={{ margin: "0 0 16px" }}>
          <Text style={{ ...paragraph, margin: "0 0 4px", fontWeight: 700 }}>
            <Link href={item.url} style={linkStyle}>
              {item.title}
            </Link>
          </Text>
          <Text style={muted}>
            {`${item.projectName} · ${item.score}% compatível · ${item.deadline ? `inscrições até ${item.deadline}` : "inscrições contínuas"}`}
          </Text>
          {item.reasons.map((reason) => (
            <Text key={reason.text} style={muted}>
              {reason.type === "WARNING" ? `Atenção: ${reason.text}` : reason.text}
            </Text>
          ))}
        </Section>
      ))}
      <Text style={small}>
        Você recebe este e-mail porque pediu alertas de processos compatíveis no Vértice.{" "}
        <Link href={profileUrl} style={linkStyle}>
          Ajustar meu perfil
        </Link>{" "}
        ·{" "}
        <Link href={unsubscribeUrl} style={linkStyle}>
          Desligar estes alertas
        </Link>
      </Text>
    </EmailLayout>
  );
}
