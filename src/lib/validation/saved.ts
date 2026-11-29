import { z } from "zod";
import "./common"; // Mensagens do Zod em português

/** Salvar e remover dos salvos (D66). */
export const savedOpportunitySchema = z.object({ opportunityId: z.uuid() });
