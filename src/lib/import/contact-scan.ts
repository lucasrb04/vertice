export const CONTACT_PLACEHOLDER = "o contato do projeto";

const MAILTO_LINK = /\[[^\]]*\]\(mailto:[^)]*\)/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// Telefone brasileiro: DDD opcional (com ou sem parênteses) e 8 ou 9 dígitos, com hífen ou espaço opcionais.
const PHONE = /(^|[^\d/.,])((?:\(?\d{2}\)?[\s-]?)?9?\d{4}[\s-]?\d{4})(?!\d|[/.,]\d)/g;

/**
 * Tira e-mails e telefones de um texto que vai ficar público (D69). O comunicado vai à comunidade UNIFEI; na web
 * aberta, só o campo de contato do projeto sem responsável fica protegido pelo login. Devolve os e-mails achados para
 * a importação aproveitar o primeiro como contato quando a linha não traz um.
 */
export function stripPersonalContacts(text: string): { text: string; emails: string[]; changed: boolean } {
  const emails: string[] = [];
  const out = text
    .replace(MAILTO_LINK, (link) => {
      emails.push(link.slice(link.indexOf("mailto:") + 7, -1));
      return CONTACT_PLACEHOLDER;
    })
    .replace(EMAIL, (email) => {
      emails.push(email);
      return CONTACT_PLACEHOLDER;
    })
    .replace(PHONE, (_, before: string) => `${before}${CONTACT_PLACEHOLDER}`);
  return { text: out, emails, changed: out !== text };
}
