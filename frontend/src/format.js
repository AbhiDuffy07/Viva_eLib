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
