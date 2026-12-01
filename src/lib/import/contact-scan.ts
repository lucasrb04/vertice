const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
// Telefone brasileiro: DDD opcional (com ou sem parênteses) e 8 ou 9 dígitos, com hífen ou espaço opcionais.
const PHONE = /(^|[^\d/.,])(\(?\d{2}\)?[\s-]?)?9?\d{4}[\s-]?\d{4}(?!\d|[/.,]\d)/;

/**
 * E-mail ou telefone no meio do texto (D69). A importação só protege o campo de contato do projeto sem responsável;
 * um endereço copiado na descrição ficaria público. A prévia avisa para quem importa decidir.
 */
export function hasPersonalContact(text: string): boolean {
  return EMAIL.test(text) || PHONE.test(text);
}
