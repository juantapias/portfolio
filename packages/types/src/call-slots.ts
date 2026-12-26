/**
 * Horarios que se ofrecen en /videollamada/. Los comparten la web (para pintarlos) y el
 * admin (que quita los ocupados en Google Calendar y valida la reserva).
 */
export const CALL_SCHEDULE = {
  /** 1 = lunes … 5 = viernes */
  weekdays: [1, 2, 3, 4, 5],
  /** Hora de inicio, en hora Colombia */
  hours: [9, 10, 11, 12, 14, 15, 16],
  /** Cuántos días hábiles se muestran, desde mañana */
  days: 10,
  /** Duración del evento en Google Calendar */
  minutes: 30,
  /** Días sin llamadas (MM-DD): festivos de fecha fija en Colombia */
  closed: ['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'],
}

/** Colombia es UTC-5 todo el año (sin horario de verano) */
const COLOMBIA_OFFSET_HOURS = 5

/** Instantes disponibles, en orden, a partir de mañana (hora Colombia) */
export function getCallSlots(now = new Date()): Date[] {
  const today = new Date(now.getTime() - COLOMBIA_OFFSET_HOURS * 3_600_000)
  const slots: Date[] = []
  for (let offset = 1, days = 0; days < CALL_SCHEDULE.days; offset++) {
    const day = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate() + offset
      )
    )
    if (!CALL_SCHEDULE.weekdays.includes(day.getUTCDay())) continue
    if (CALL_SCHEDULE.closed.includes(day.toISOString().slice(5, 10))) continue
    days++
    for (const hour of CALL_SCHEDULE.hours) {
      slots.push(
        new Date(day.getTime() + (hour + COLOMBIA_OFFSET_HOURS) * 3_600_000)
      )
    }
  }
  return slots
}
