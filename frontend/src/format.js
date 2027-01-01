const DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const RUPEES = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export const day = iso => DAY.format(new Date(`${iso}T00:00:00`));
export const rupees = paise => RUPEES.format(paise / 100);
export const copies = n => `${n} ${n === 1 ? 'copy' : 'copies'}`;

export function daysUntil(iso) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${iso}T00:00:00`) - today) / 86_400_000);
}

export function hours(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
}

export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const two = n => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

const WORDS_A_MINUTE = 230;
export const readingTime = words => hours(Math.max(1, words / WORDS_A_MINUTE) * 60);
