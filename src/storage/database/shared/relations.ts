import { relations } from 'drizzle-orm/relations';
import { appointments, qrPasses, visitRecords, vehicles } from './schema';

export const appointmentsRelations = relations(appointments, ({ many }) => ({
  qrPasses: many(qrPasses),
  visitRecords: many(visitRecords),
  vehicles: many(vehicles),
}));

export const qrPassesRelations = relations(qrPasses, ({ one }) => ({
  appointment: one(appointments, {
    fields: [qrPasses.appointmentId],
    references: [appointments.id],
  }),
}));

export const visitRecordsRelations = relations(visitRecords, ({ one }) => ({
  appointment: one(appointments, {
    fields: [visitRecords.appointmentId],
    references: [appointments.id],
  }),
}));
