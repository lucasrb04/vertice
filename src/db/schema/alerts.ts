import { index, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { opportunities } from "./opportunities";
import { users } from "./users";

// Alertas de processo compatível já enviados (D63). O índice único impede repetir o par mesmo com duas execuções
// ao mesmo tempo: o script reserva a linha antes de enviar e a apaga se o provedor recusar.
export const opportunityAlertDeliveries = pgTable(
  "opportunity_alert_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("opportunity_alert_deliveries_user_opp_idx").on(t.userId, t.opportunityId),
    index("opportunity_alert_deliveries_user_sent_idx").on(t.userId, t.sentAt),
  ],
);
