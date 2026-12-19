/**
 * Which version of a fair picture to show: night when the fair starts at or after sunset on that date, otherwise day.
 * Sunset is worked out per date (NOAA formula), and Asia/Jerusalem gives summer or winter time, so no season rule is needed.
 */
import { TZ } from './dates';

const rad = Math.PI / 180;
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const minutes = (hour: string): number => Number(hour.slice(0, 2)) * 60 + Number(hour.slice(3, 5));

/** Minutes after midnight on an Israeli clock. Tel Aviv by default; the whole country is within a few minutes of it. */
export function sunset(day: string, lat = 32.08, lng = 34.78): number {
  const century = (Date.parse(`${day}T12:00:00Z`) / 864e5 + 2440587.5 - 2451545) / 36525;
  const meanLng = ((280.46646 + 36000.76983 * century) % 360) * rad;
  const anomaly = (357.52911 + 35999.05029 * century) * rad;
  const orbit = 0.016708634 - 42.037e-6 * century;
  const centre = (1.914602 - 0.004817 * century) * Math.sin(anomaly) + 0.019993 * Math.sin(2 * anomaly) + 0.000289 * Math.sin(3 * anomaly);
  const sunLng = meanLng + (centre - 0.00569) * rad;
  const tilt = (23.43929 - 0.0130042 * century) * rad;
  const height = Math.asin(Math.sin(tilt) * Math.sin(sunLng));
  const y = Math.tan(tilt / 2) ** 2;
  const clockShift =
    (4 / rad) *
    (y * Math.sin(2 * meanLng) - 2 * orbit * Math.sin(anomaly) + 4 * orbit * y * Math.sin(anomaly) * Math.cos(2 * meanLng) - (y * y * Math.sin(4 * meanLng)) / 2 - 1.25 * orbit * orbit * Math.sin(2 * anomaly));
  const angle = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(height)) - Math.tan(lat * rad) * Math.tan(height)) / rad;
  return minutes(clock.format(Date.parse(`${day}T00:00:00Z`) + (720 - 4 * lng - clockShift + 4 * angle) * 6e4));
}

/** `start` is "18:00", or empty while the producer has not set an hour yet (then it is day). */
export const dayOrNight = (day: string | null | undefined, start: string | null | undefined): 'day' | 'night' =>
  day && start && minutes(start) >= sunset(day) ? 'night' : 'day';
