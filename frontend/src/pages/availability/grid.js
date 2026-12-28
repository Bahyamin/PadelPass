// Pure helpers of the availability page: days, labels, and which slots can
// start a booking. No React here, so they are easy to test.

export const BOOKING_WINDOW_DAYS = 14;
export const DURATIONS = [60, 90];
const SLOT_MINUTES = 30;

export const toDay = (date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

// Today and the next 14 days, as "YYYY-MM-DD" (RULE-03).
export function nextDays(today = new Date()) {
  const days = [];
  for (let i = 0; i <= BOOKING_WINDOW_DAYS; i++) {
    const date = new Date(today);
    date.setDate(date.getDate() + i);
    days.push(toDay(date));
  }
  return days;
}

const asDate = (day) => new Date(`${day}T12:00:00`);

// "Monday 14 December"
export const longDay = (day) =>
  asDate(day).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

// { weekday: "Mon", date: "14 Dec" }
export const shortDay = (day) => ({
  weekday: asDate(day).toLocaleDateString('en-GB', { weekday: 'short' }),
  date: asDate(day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  }),
});

// "19:00" + 90 -> "20:30"
export function addMinutes(time, minutes) {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export const COURT_TYPES = { INDOOR: 'Indoor', OUTDOOR: 'Outdoor' };

// True when the court is free from `start` for `duration` minutes: every
// 30-minute slot of that time is FREE in the grid (FR-08, FR-09).
export function fits(court, start, duration) {
  const index = court.slots.findIndex((s) => s.time === start);
  if (index < 0) return false;
  const needed = duration / SLOT_MINUTES;
  const slots = court.slots.slice(index, index + needed);
  return slots.length === needed && slots.every((s) => s.status === 'FREE');
}

// A slot can start a booking when the shortest duration fits.
export const canStart = (court, start) => fits(court, start, DURATIONS[0]);

// How many courts can start a booking at `time`.
export const freeCourts = (grid, time) =>
  grid.courts.filter((court) => canStart(court, time)).length;

// The first time of the day where at least one court can be booked, or null.
export const firstFreeTime = (grid) =>
  grid.slots.find((time) => freeCourts(grid, time) > 0) ?? null;

// The first time that is not past yet: where the grid opens on screen.
export const firstUpcomingTime = (grid) =>
  grid.slots.find((time, i) =>
    grid.courts.some((court) => court.slots[i]?.status !== 'PAST'),
  ) ?? null;

export const euros = (cents) => `€${(cents / 100).toFixed(2)}`;
export const toCents = (price) => Math.round(Number(price) * 100);
