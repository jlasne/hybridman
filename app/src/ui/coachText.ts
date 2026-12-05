// Coach messages: the engine (engine/nudge.ts) writes clock times as 24-hour "6:45" and "19:00". The app shows US
// 12-hour times ("8:00 AM"), so every line from the engine passes through here before it reaches the screen.
// The push copy itself holds no clock times (spec 8.1).

/** "6:45" -> "6:45 AM", "19:00" -> "7:00 PM", "12:30" -> "12:30 PM". A time already followed by AM or PM is left alone. */
export const ampm = (h: number, m: number) => `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`

/** Every H:MM in an engine line, in US 12-hour form. */
export const usTimes = (text: string) =>
  text.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s?[AP]M)/g, (_, h: string, m: string) => ampm(Number(h), Number(m)))
