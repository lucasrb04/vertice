import { index, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { opportunities } from "./opportunities";
import { users } from "./users";

// Processos salvos pelo estudante para ver depois no painel (RF14, D66). Amplia o D17, que só previa o
// "Já me inscrevi". O índice único deixa salvar de novo, ou em duas abas ao mesmo tempo, sem duplicar.
export const savedOpportunities = pgTable(
  "saved_opportunities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("saved_opportunities_user_opp_idx").on(t.userId, t.opportunityId),
    index("saved_opportunities_user_created_idx").on(t.userId, t.createdAt),
  ],
);
