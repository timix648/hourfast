// Cheap phones are often minutes off. Countdowns and "paid at" times compare the server's
// timestamps with now, so take now from the server's clock: the Date header on each answer.
let offset = 0;

/** Called with each answer's Date header. It has whole seconds only, so ignore differences under 2 s. */
export function noteServerDate(header: string | null) {
  const t = header ? Date.parse(header) : NaN;
  if (Number.isNaN(t)) return;
  const d = t - Date.now();
  if (Math.abs(d - offset) > 2000) offset = d;
}

/** Now, by the server's clock. */
export const serverNow = () => Date.now() + offset;
