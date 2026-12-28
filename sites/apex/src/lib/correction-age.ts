/** A correction is shown for this many days after the edition that printed it. */
export const CORRECTION_DAYS = 7;

const DAY = 86_400_000;
/** Whole days from `date` ("YYYY-MM-DD") to `today`. */
export const ageDays = (date: string, today: string): number => Math.round((Date.parse(today) - Date.parse(date)) / DAY);

/** Whether a correction printed on `date` shows on `today` (both "YYYY-MM-DD", New York's day): printed, and under a week ago. */
export const showsOn = (date: string, today: string): boolean => ageDays(date, today) >= 0 && ageDays(date, today) < CORRECTION_DAYS;
