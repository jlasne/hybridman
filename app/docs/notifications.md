# Coach messages

Hybridman's smart local notifications, v1.8. Full design: `notif/spec.md` (v1.7 workflow). This page is the short version.

Code:
- `src/engine/nudge.ts`: the engine. Pure, tested by `npm run test:nudge`.
- `src/engine/nudgeCopy.ts`: the copy deck, generated. Do not edit it by hand.
- `src/native.ts`: the Android side (channels, permission, rebuild, taps, the shade).
- `src/App.tsx`: the events (opens, taps, rebuild).
- `src/screens/Profile.tsx`: the settings.

## Principles

- One message a day at most, between 7:00 AM and 9:00 PM. Rest days stay quiet.
- Each message comes from a real situation: a session today, a session left open, a comeback, a week done, a race close.
- A health coach's voice. No guilt, no streaks, no "last chance".
- Every message explains itself. Profile shows what the coach learned, and a tap says why the message came then.
- Nothing leaves the phone.

## Timing

The founder's brief: learn when this member uses the app, and send at that time.

- Signals: each app open (launch and each return to the front) and each session start tap.
- Usual time: a weighted median, recent days count more. It is read per weekday first, then weekdays or weekends, then
  all days.
- Send time: 45 min before the usual start.
  - New member: 45 min before the last visit.
  - Early bird (usual start before 7:45 AM): the note comes at 7:00 PM the evening before.
  - Habit formed (6 weeks, 75% of sessions started on time): the note only comes on days the member runs late.
- A visit that answers a message is not used as a habit sample. Messages cannot teach themselves.
- Fixed time: the member picks a time, 7:00 AM to 9:00 PM, in 15 min steps.

## Situations

33 situations, 143 templates. The main ones:
- Session today: strength, easy run, intervals, run-walk.
- Session left open, once a week. The comeback ladder: 3 steps, then it stops.
- First week, setup guide, plan fit.
- Week start, deload, new block, taper, race week.
- Countdowns, race eve, race day, the day after.
- Week done and the Sunday recap.
- Check-ins, on their own channel.

## Settings

Profile, "Coach messages". 3 controls:
1. On or off. Turning it on asks for the phone's permission.
2. Timing: Smart (learns your usual time) or Fixed time.
3. Sunday recap.

Under the timing: the learned times ("We learned you usually train around 6:45 AM on weekdays.") and the next message.
"What the coach knows" lists the next 3 messages, each with its time and why.

Old saves: v1.4 reminders `{ on, hour, minute, weekly }` load unchanged.
- On stays on.
- The 8:00 default, or a time before 7:00, becomes Smart.
- Any other time stays as the Fixed time.

## Android

- 2 channels:
  - Training: importance 3.
  - Check-ins: importance 2, silent.
  - Both private on the lock screen.
- Inexact alarms only (`isExactNotification: false`), so the app never opens the "Alarms & reminders" page.
  `SCHEDULE_EXACT_ALARM` is removed from the manifest.
- A rebuild never asks for the permission. Only the onboarding switch, the Today prompt and the Profile switch ask.
  Support replies (Reception) use the same permission.
- Rebuilds run one at a time, 800 ms after a change. Each one:
  - records deliveries;
  - cancels a fixed id range (yesterday to today + 15);
  - schedules the next 14 days in one call.
- A tap opens the right screen (Today, Dashboard, the numbers guide, Profile training days). It is counted even on a
  cold start.
- Web build: everything no-ops.

## Privacy

- Training data only. No body, food or weight words in any message: a lock screen can be public.
- The usage log is stored on the phone, in `AppState.nudge`:
  - 42 days of opens and starts;
  - the last 60 messages;
  - tap counts.
- It travels with backups.
- It never goes to support metadata or any server.
