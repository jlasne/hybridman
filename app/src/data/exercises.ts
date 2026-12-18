// Exercise library. Rep ranges, increments and cues are our default suggestions,
// to be validated or replaced by Diogo (see docs/diogo-v1-inputs.md).

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'bench' | 'rack' | 'pullupbar' | 'dipbar' | 'sandbag' | 'rower'
export type Pattern = 'squat' | 'hinge' | 'lunge' | 'hpush' | 'vpush' | 'hpull' | 'vpull' | 'core' | 'conditioning' | 'quad' | 'glute' | 'calf' | 'fly' | 'raise' | 'biceps' | 'triceps' | 'plyo'
export type LoadType = 'weight' | 'bodyweight' | 'time'

export interface Exercise {
  id: string
  name: string
  pattern: Pattern
  equipment: Equipment[]
  loadType: LoadType
  increment: number // kg per step, reps per step for bodyweight, seconds for time
  compound: boolean
  muscles: string[]
  cues: string[]
  video?: string
  poster?: string
}

export const PATTERN_LABEL: Record<Pattern, string> = {
  squat: 'Squat',
  hinge: 'Hinge',
  lunge: 'Single leg',
  hpush: 'Horizontal push',
  vpush: 'Vertical push',
  hpull: 'Horizontal pull',
  vpull: 'Vertical pull',
  core: 'Core',
  conditioning: 'Conditioning',
  quad: 'Quads',
  glute: 'Glutes',
  calf: 'Calves',
  fly: 'Chest fly',
  raise: 'Shoulder raise',
  biceps: 'Biceps',
  triceps: 'Triceps',
  plyo: 'Jumps',
}

export const EXERCISES: Exercise[] = [
  // Squat
  { id: 'back-squat', name: 'Back Squat', pattern: 'squat', equipment: ['barbell', 'rack'], loadType: 'weight', increment: 5, compound: true, muscles: ['Quads', 'Glutes', 'Core'], cues: ['Bar on upper back, feet shoulder width', 'Break at hips and knees together', 'Drive up through mid-foot, chest proud'], video: '/media/ex/back-squat.mp4', poster: '/media/ex/back-squat.jpg' },
  { id: 'leg-press', name: 'Leg Press', pattern: 'squat', equipment: ['machine'], loadType: 'weight', increment: 10, compound: true, muscles: ['Quads', 'Glutes'], cues: ['Feet mid-platform, hip width', 'Lower until knees reach 90°', 'Keep lower back on the pad'], video: '/media/ex/leg-press.mp4', poster: '/media/ex/leg-press.jpg' },
  { id: 'goblet-squat', name: 'Goblet Squat', pattern: 'squat', equipment: ['dumbbell'], loadType: 'weight', increment: 2, compound: true, muscles: ['Quads', 'Glutes', 'Core'], cues: ['Hold the dumbbell at your chest', 'Elbows track inside the knees', 'Sit down between your heels'] },
  // Hinge
  { id: 'deadlift', name: 'Deadlift', pattern: 'hinge', equipment: ['barbell'], loadType: 'weight', increment: 5, compound: true, muscles: ['Hamstrings', 'Glutes', 'Back'], cues: ['Bar over mid-foot, shins close', 'Brace, then push the floor away', 'Lock out with glutes, not lower back'] },
  { id: 'rdl', name: 'Romanian Deadlift', pattern: 'hinge', equipment: ['barbell'], loadType: 'weight', increment: 5, compound: true, muscles: ['Hamstrings', 'Glutes'], cues: ['Soft knees, push hips back', 'Bar slides down the thighs', 'Stop when hamstrings stretch, then drive hips in'] },
  { id: 'db-rdl', name: 'Dumbbell RDL', pattern: 'hinge', equipment: ['dumbbell'], loadType: 'weight', increment: 2, compound: true, muscles: ['Hamstrings', 'Glutes'], cues: ['Dumbbells close to the legs', 'Hips back, flat back', 'Squeeze glutes at the top'] },
  { id: 'leg-curl', name: 'Leg Curl', pattern: 'hinge', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Hamstrings'], cues: ['Pad just above the heels', 'Curl fast, lower in 3 seconds', 'Hips stay on the pad'], video: '/media/ex/leg-curl.mp4', poster: '/media/ex/leg-curl.jpg' },
  // Single leg
  { id: 'sandbag-lunge', name: 'Sandbag Walking Lunge', pattern: 'lunge', equipment: ['sandbag'], loadType: 'weight', increment: 5, compound: true, muscles: ['Quads', 'Glutes'], cues: ['Bag high on the shoulders, elbows up', 'Back knee kisses the floor', 'Drive through the front heel'], video: '/media/lunge.mp4', poster: '/media/lunge.jpg' },
  { id: 'db-lunge', name: 'Dumbbell Walking Lunge', pattern: 'lunge', equipment: ['dumbbell'], loadType: 'weight', increment: 2, compound: true, muscles: ['Quads', 'Glutes'], cues: ['Long stride, torso tall', 'Back knee just above the floor', 'Push through the front heel'], video: '/media/lunge.mp4', poster: '/media/lunge.jpg' },
  { id: 'bulgarian', name: 'Bulgarian Split Squat', pattern: 'lunge', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: true, muscles: ['Quads', 'Glutes'], cues: ['Rear foot on the bench', 'Drop straight down', 'Front knee tracks over the toes'] },
  { id: 'reverse-lunge', name: 'Reverse Lunge', pattern: 'lunge', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: false, muscles: ['Quads', 'Glutes'], cues: ['Step back, not sideways', 'Torso upright', 'Push back up through the front foot'] },
  // Horizontal push
  { id: 'bench', name: 'Bench Press', pattern: 'hpush', equipment: ['barbell', 'bench'], loadType: 'weight', increment: 2.5, compound: true, muscles: ['Chest', 'Triceps', 'Shoulders'], cues: ['Shoulder blades pinched, feet planted', 'Bar to lower chest', 'Press up and slightly back'] },
  { id: 'db-bench', name: 'Dumbbell Bench Press', pattern: 'hpush', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: true, muscles: ['Chest', 'Triceps'], cues: ['Dumbbells over the chest', 'Elbows at 45°', 'Press up and together'] },
  { id: 'push-up', name: 'Push-up', pattern: 'hpush', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Chest', 'Triceps', 'Core'], cues: ['Body in one line', 'Chest to fist height', 'Elbows at 45°'] },
  // Vertical push
  { id: 'ohp', name: 'Overhead Press', pattern: 'vpush', equipment: ['barbell'], loadType: 'weight', increment: 2.5, compound: true, muscles: ['Shoulders', 'Triceps'], cues: ['Squeeze glutes, ribs down', 'Press the bar past your face', 'Head through at the top'] },
  { id: 'db-press', name: 'Dumbbell Shoulder Press', pattern: 'vpush', equipment: ['dumbbell'], loadType: 'weight', increment: 2, compound: true, muscles: ['Shoulders', 'Triceps'], cues: ['Dumbbells at ear height', 'Press up, slight arc in', 'Control the way down'], video: '/media/ex/db-press.mp4', poster: '/media/ex/db-press.jpg' },
  // Horizontal pull
  { id: 'barbell-row', name: 'Barbell Row', pattern: 'hpull', equipment: ['barbell'], loadType: 'weight', increment: 2.5, compound: true, muscles: ['Back', 'Biceps'], cues: ['Hinge to 45°, flat back', 'Pull to the belly button', 'Pause, then lower with control'] },
  { id: 'cable-row', name: 'Seated Cable Row', pattern: 'hpull', equipment: ['cable'], loadType: 'weight', increment: 5, compound: true, muscles: ['Back', 'Biceps'], cues: ['Chest tall, slight lean', 'Elbows drive back', 'Squeeze the shoulder blades'], video: '/media/ex/cable-row.mp4', poster: '/media/ex/cable-row.jpg' },
  { id: 'db-row', name: 'One-arm Dumbbell Row', pattern: 'hpull', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: true, muscles: ['Back', 'Biceps'], cues: ['Hand and knee on the bench', 'Pull the elbow to the hip', 'No torso twist'] },
  // Vertical pull
  { id: 'pull-up', name: 'Pull-up', pattern: 'vpull', equipment: ['pullupbar'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Lats', 'Biceps'], cues: ['Hands just wider than shoulders', 'Chest to the bar', 'Full hang between reps'], video: '/media/ex/pull-up.mp4', poster: '/media/ex/pull-up.jpg' },
  { id: 'lat-pulldown', name: 'Lat Pulldown', pattern: 'vpull', equipment: ['cable'], loadType: 'weight', increment: 5, compound: true, muscles: ['Lats', 'Biceps'], cues: ['Thighs locked under the pad', 'Pull the bar to the upper chest', 'Control it back up'], video: '/media/ex/lat-pulldown.mp4', poster: '/media/ex/lat-pulldown.jpg' },
  { id: 'db-pullover', name: 'Dumbbell Pullover', pattern: 'vpull', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: false, muscles: ['Lats', 'Chest'], cues: ['Lie across the bench', 'Arms long, slight bend', 'Pull the dumbbell over your chest'] },
  // Core
  { id: 'plank', name: 'Plank', pattern: 'core', equipment: ['bodyweight'], loadType: 'time', increment: 5, compound: false, muscles: ['Core'], cues: ['Elbows under shoulders', 'Squeeze glutes and quads', 'Breathe behind the brace'] },
  { id: 'hanging-knee', name: 'Hanging Knee Raise', pattern: 'core', equipment: ['pullupbar'], loadType: 'bodyweight', increment: 1, compound: false, muscles: ['Core'], cues: ['Dead hang, no swing', 'Knees to chest', 'Lower in 2 seconds'] },
  // Conditioning
  { id: 'row-erg', name: 'Row Erg', pattern: 'conditioning', equipment: ['rower'], loadType: 'time', increment: 30, compound: false, muscles: ['Full body'], cues: ['Legs, hips, then arms', 'Arms, hips, then legs on return', 'Ratio 1 second drive, 2 seconds return'], video: '/media/row.mp4', poster: '/media/row.jpg' },
  // Filmed by Diogo
  { id: 'hack-squat', name: 'Hack Squat', pattern: 'squat', equipment: ['machine'], loadType: 'weight', increment: 5, compound: true, muscles: ['Quads', 'Glutes'], cues: ['Back flat on the pad, feet mid-platform', 'Lower until thighs pass parallel', 'Drive through the whole foot, knees track the toes'], video: '/media/ex/hack-squat.mp4', poster: '/media/ex/hack-squat.jpg' },
  { id: 'trap-bar-deadlift', name: 'Trap Bar Deadlift', pattern: 'hinge', equipment: ['barbell'], loadType: 'weight', increment: 5, compound: true, muscles: ['Glutes', 'Quads', 'Back'], cues: ['Stand centred in the bar, handles at mid-foot', 'Chest up, push the floor away', 'Hips and shoulders rise together'], video: '/media/ex/trap-bar-deadlift.mp4', poster: '/media/ex/trap-bar-deadlift.jpg' },
  { id: 'machine-shoulder-press', name: 'Machine Shoulder Press', pattern: 'vpush', equipment: ['machine'], loadType: 'weight', increment: 5, compound: true, muscles: ['Shoulders', 'Triceps'], cues: ['Handles at shoulder height, back on the pad', 'Press up without locking hard', 'Lower until hands reach chin level'], video: '/media/ex/machine-shoulder-press.mp4', poster: '/media/ex/machine-shoulder-press.jpg' },
  { id: 'incline-db-press', name: 'Incline Dumbbell Press', pattern: 'hpush', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: true, muscles: ['Upper chest', 'Shoulders', 'Triceps'], cues: ['Bench at 30°, shoulder blades pinched', 'Lower the dumbbells to upper-chest height', 'Press up and slightly in'], video: '/media/ex/incline-db-press.mp4', poster: '/media/ex/incline-db-press.jpg' },
  { id: 'chest-press-machine', name: 'Machine Chest Press', pattern: 'hpush', equipment: ['machine'], loadType: 'weight', increment: 5, compound: true, muscles: ['Chest', 'Triceps'], cues: ['Handles at mid-chest height', 'Press out, keep shoulders down', 'Control 2 seconds back to the stretch'], video: '/media/ex/chest-press-machine.mp4', poster: '/media/ex/chest-press-machine.jpg' },
  { id: 'incline-machine-press', name: 'Incline Machine Press', pattern: 'hpush', equipment: ['machine'], loadType: 'weight', increment: 5, compound: true, muscles: ['Upper chest', 'Shoulders'], cues: ['Seat so handles start at upper chest', 'Drive up and slightly forward', 'Stop just short of lockout'], video: '/media/ex/incline-machine-press.mp4', poster: '/media/ex/incline-machine-press.jpg' },
  { id: 'machine-row', name: 'Chest-supported Machine Row', pattern: 'hpull', equipment: ['machine'], loadType: 'weight', increment: 5, compound: true, muscles: ['Back', 'Rear delts', 'Biceps'], cues: ['Chest on the pad the whole set', 'Drive elbows back past the torso', 'Pause 1 second, lower slowly'], video: '/media/ex/machine-row.mp4', poster: '/media/ex/machine-row.jpg' },
  { id: 'machine-pulldown', name: 'Machine Pulldown', pattern: 'vpull', equipment: ['machine'], loadType: 'weight', increment: 5, compound: true, muscles: ['Lats', 'Biceps'], cues: ['Thighs locked under the pad', 'Pull elbows down to the ribs', 'Let the arms rise all the way for the stretch'], video: '/media/ex/machine-pulldown.mp4', poster: '/media/ex/machine-pulldown.jpg' },
  { id: 'single-arm-pulldown', name: 'Single-arm Pulldown', pattern: 'vpull', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Lats'], cues: ['Sit tall, lean slightly into the working side', 'Pull the elbow to the hip', 'Full stretch at the top of every rep'], video: '/media/ex/single-arm-pulldown.mp4', poster: '/media/ex/single-arm-pulldown.jpg' },
  { id: 'leg-extension', name: 'Leg Extension', pattern: 'quad', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Quads'], cues: ['Knee in line with the machine pivot', 'Kick up and squeeze 1 second', 'Lower in 3 seconds'], video: '/media/ex/leg-extension.mp4', poster: '/media/ex/leg-extension.jpg' },
  { id: 'hip-thrust', name: 'Hip Thrust', pattern: 'glute', equipment: ['machine'], loadType: 'weight', increment: 5, compound: true, muscles: ['Glutes', 'Hamstrings'], cues: ['Upper back on the pad, feet flat', 'Drive hips up until the body is straight', 'Chin tucked, ribs down at the top'], video: '/media/ex/hip-thrust.mp4', poster: '/media/ex/hip-thrust.jpg' },
  { id: 'calf-raise', name: 'Standing Calf Raise', pattern: 'calf', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Calves'], cues: ['Balls of the feet on the edge', 'Full stretch at the bottom, pause', 'Rise as high as you can, squeeze 1 second'], video: '/media/ex/calf-raise.mp4', poster: '/media/ex/calf-raise.jpg' },
  { id: 'pec-deck', name: 'Pec Deck', pattern: 'fly', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Chest'], cues: ['Elbows slightly bent and fixed', 'Bring the handles together in front', 'Open slowly to a deep stretch'], video: '/media/ex/pec-deck.mp4', poster: '/media/ex/pec-deck.jpg' },
  { id: 'cable-fly', name: 'Cable Fly', pattern: 'fly', equipment: ['cable'], loadType: 'weight', increment: 2.5, compound: false, muscles: ['Chest'], cues: ['Step forward, soft elbows', 'Hug a wide tree in front of the chest', 'Return slowly, feel the stretch'], video: '/media/ex/cable-fly.mp4', poster: '/media/ex/cable-fly.jpg' },
  { id: 'lateral-raise', name: 'Dumbbell Lateral Raise', pattern: 'raise', equipment: ['dumbbell'], loadType: 'weight', increment: 1, compound: false, muscles: ['Side delts'], cues: ['Slight lean forward, soft elbows', 'Raise out to shoulder height', 'Lower in 2 seconds, no swing'], video: '/media/ex/lateral-raise.mp4', poster: '/media/ex/lateral-raise.jpg' },
  { id: 'cable-lateral-raise', name: 'Cable Lateral Raise', pattern: 'raise', equipment: ['cable'], loadType: 'weight', increment: 2.5, compound: false, muscles: ['Side delts'], cues: ['Cable from low, behind the body', 'Lead with the elbow, out to the side', 'Tension all the way down'], video: '/media/ex/cable-lateral-raise.mp4', poster: '/media/ex/cable-lateral-raise.jpg' },
  { id: 'machine-lateral-raise', name: 'Machine Lateral Raise', pattern: 'raise', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Side delts'], cues: ['Pads on the outside of the elbows', 'Raise to shoulder height', 'Lower slowly, keep traps relaxed'], video: '/media/ex/machine-lateral-raise.mp4', poster: '/media/ex/machine-lateral-raise.jpg' },
  { id: 'rear-delt-fly', name: 'Rear Delt Fly', pattern: 'raise', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Rear delts', 'Upper back'], cues: ['Chest on the pad, arms long', 'Sweep the handles out and back', 'Pause, then return slowly'], video: '/media/ex/rear-delt-fly.mp4', poster: '/media/ex/rear-delt-fly.jpg' },
  { id: 'db-curl', name: 'Dumbbell Curl', pattern: 'biceps', equipment: ['dumbbell'], loadType: 'weight', increment: 1, compound: false, muscles: ['Biceps'], cues: ['Elbows pinned to the sides', 'Curl and turn the palms up', 'Lower in 2 seconds to full extension'], video: '/media/ex/db-curl.mp4', poster: '/media/ex/db-curl.jpg' },
  { id: 'incline-db-curl', name: 'Incline Dumbbell Curl', pattern: 'biceps', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 1, compound: false, muscles: ['Biceps'], cues: ['Bench at 45°, arms hang behind the body', 'Curl without moving the elbows forward', 'Full stretch at the bottom'], video: '/media/ex/incline-db-curl.mp4', poster: '/media/ex/incline-db-curl.jpg' },
  { id: 'hammer-curl', name: 'Hammer Curl', pattern: 'biceps', equipment: ['dumbbell'], loadType: 'weight', increment: 1, compound: false, muscles: ['Biceps', 'Forearms'], cues: ['Palms face each other', 'Curl to the shoulder, elbows fixed', 'Lower slowly'], video: '/media/ex/hammer-curl.mp4', poster: '/media/ex/hammer-curl.jpg' },
  { id: 'preacher-curl', name: 'Preacher Curl', pattern: 'biceps', equipment: ['machine'], loadType: 'weight', increment: 2.5, compound: false, muscles: ['Biceps'], cues: ['Armpits tight on the pad', 'Curl up without lifting the elbows', 'Stop just short of a full lockout at the bottom'], video: '/media/ex/preacher-curl.mp4', poster: '/media/ex/preacher-curl.jpg' },
  { id: 'triceps-pushdown', name: 'Triceps Pushdown', pattern: 'triceps', equipment: ['cable'], loadType: 'weight', increment: 2.5, compound: false, muscles: ['Triceps'], cues: ['Elbows pinned to the sides', 'Push down to full lockout', 'Let the forearms rise to 90°, no higher'], video: '/media/ex/triceps-pushdown.mp4', poster: '/media/ex/triceps-pushdown.jpg' },
  { id: 'skull-crusher', name: 'EZ-bar Skull Crusher', pattern: 'triceps', equipment: ['barbell', 'bench'], loadType: 'weight', increment: 2.5, compound: false, muscles: ['Triceps'], cues: ['Upper arms angled slightly back', 'Lower the bar behind the head', 'Extend without flaring the elbows'], video: '/media/ex/skull-crusher.mp4', poster: '/media/ex/skull-crusher.jpg' },
  { id: 'db-kickback', name: 'Dumbbell Kickback', pattern: 'triceps', equipment: ['dumbbell'], loadType: 'weight', increment: 1, compound: false, muscles: ['Triceps'], cues: ['Hinge forward, upper arm parallel to the floor', 'Extend the arm straight back', 'Squeeze 1 second at lockout'], video: '/media/ex/db-kickback.mp4', poster: '/media/ex/db-kickback.jpg' },
  { id: 'overhead-extension', name: 'Overhead Dumbbell Extension', pattern: 'triceps', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: false, muscles: ['Triceps'], cues: ['Sit tall, dumbbell held with both hands', 'Lower behind the head, elbows point up', 'Extend to full lockout'], video: '/media/ex/overhead-extension.mp4', poster: '/media/ex/overhead-extension.jpg' },
  // v1.8: the numbers guide asks pull-ups and dips (engine/guide.ts bwAnswer). No clip of their own yet: the negative
  // reuses the pull-up clip (the same bar, the lowering half), the dip and the bench dip show the dumbbell icon.
  { id: 'dip', name: 'Dip', pattern: 'hpush', equipment: ['dipbar'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Chest', 'Triceps', 'Shoulders'], cues: ['Lock out on the bars, shoulders down', 'Lean forward a little, lower until the shoulders reach elbow height', 'Press back up to a full lockout'] },
  { id: 'negative-pull-up', name: 'Negative Pull-up', pattern: 'vpull', equipment: ['pullupbar'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Lats', 'Biceps'], cues: ['Jump or step up, chin over the bar', 'Lower in 5 seconds to a full hang', 'Step back up, no swing'], video: '/media/ex/pull-up.mp4', poster: '/media/ex/pull-up.jpg' },
  { id: 'bench-dip', name: 'Bench Dip', pattern: 'triceps', equipment: ['bench'], loadType: 'bodyweight', increment: 1, compound: false, muscles: ['Triceps'], cues: ['Hands on the bench edge, legs long', 'Lower until the elbows reach 90°', 'Press up to straight arms'] },
  // v1.8 beta 6: "Bodyweight only" weeks (engine/away.ts). Last in the list and in no PATTERN_PREF, so the plans of the
  // other setups never pick them: only the bodyweight kit reaches them (pickFor's fallback), and swaps list them.
  { id: 'air-squat', name: 'Air Squat', pattern: 'squat', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Quads', 'Glutes'], cues: ['Feet shoulder width, arms forward', 'Sit back and down, chest up', 'Stand tall, squeeze the glutes'] },
  { id: 'single-leg-rdl', name: 'Single-leg RDL', pattern: 'hinge', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Hamstrings', 'Glutes'], cues: ['Soft knee on the standing leg', 'Hinge until the body is level, back leg long', 'Drive the hip forward to stand'] },
  { id: 'pike-push-up', name: 'Pike Push-up', pattern: 'vpush', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Shoulders', 'Triceps'], cues: ['Hips high, body in an upside-down V', 'Lower the head between the hands', 'Press back up to straight arms'] },
  { id: 'door-row', name: 'Doorframe Row', pattern: 'hpull', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Back', 'Biceps'], cues: ['Hold both sides of a sturdy doorframe', 'Lean back, arms long, feet close', 'Pull the chest to the frame, squeeze the shoulder blades'] },
  { id: 'prone-pull', name: 'Prone Pull', pattern: 'vpull', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: false, muscles: ['Lats', 'Upper back'], cues: ['Lie face down, arms long overhead', 'Lift the arms, pull the elbows to the ribs', 'Pause 1 second, reach back out'] },
  // Founder, Dec 18, 2026: calves and light jumps for hybrid athletes (docs/coaching/02-musculation.md MUS-03, MUS-17, MUS-20).
  // No clip yet: the set screen and the library show the gym photo. The calf raise starts at body weight, then takes a
  // dumbbell in hand at the top of its range (progress.ts ADDS_LOAD). The jumps are the 2-set primer of plan.ts.
  { id: 'single-leg-calf-raise', name: 'Single-leg Calf Raise', pattern: 'calf', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: false, muscles: ['Calves'], cues: ['Ball of one foot on a step, a hand on the wall', 'Lower the heel below the step, pause', 'Rise as high as you can, squeeze 1 second'] },
  { id: 'squat-jump', name: 'Squat Jump', pattern: 'plyo', equipment: ['bodyweight'], loadType: 'bodyweight', increment: 1, compound: false, muscles: ['Quads', 'Glutes', 'Calves'], cues: ['Quarter squat, arms back', 'Jump as high as you can', 'Land soft, reset, then the next rep'] },
  { id: 'pogo-hop', name: 'Pogo Hops', pattern: 'plyo', equipment: ['bodyweight'], loadType: 'time', increment: 5, compound: false, muscles: ['Calves'], cues: ['Stand tall, knees almost straight', 'Bounce on the balls of your feet', 'Quick and light on the ground'] },
]

export const byId = (id: string) => EXERCISES.find((e) => e.id === id)!

export type EquipmentSetup = 'gym' | 'home' | 'dumbbells' | 'bodyweight' // bodyweight: away periods only (engine/away.ts), never a profile setup

export const SETUP_EQUIPMENT: Record<EquipmentSetup, Equipment[]> = {
  gym: ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'bench', 'rack', 'pullupbar', 'dipbar', 'sandbag', 'rower'],
  home: ['barbell', 'dumbbell', 'bodyweight', 'bench', 'rack', 'pullupbar'],
  dumbbells: ['dumbbell', 'bodyweight', 'bench'],
  bodyweight: ['bodyweight'],
}

export const SETUP_LABEL: Record<EquipmentSetup, string> = {
  gym: 'Full gym',
  home: 'Home gym',
  dumbbells: 'Dumbbells only',
  bodyweight: 'Bodyweight',
}

// Preference order per pattern: first available wins
export const PATTERN_PREF: Record<Pattern, string[]> = {
  squat: ['back-squat', 'leg-press', 'hack-squat', 'goblet-squat'],
  hinge: ['rdl', 'db-rdl', 'leg-curl'],
  lunge: ['sandbag-lunge', 'db-lunge', 'bulgarian', 'reverse-lunge'],
  hpush: ['bench', 'db-bench', 'incline-db-press', 'chest-press-machine', 'push-up', 'dip'],
  vpush: ['ohp', 'db-press', 'machine-shoulder-press'],
  hpull: ['barbell-row', 'cable-row', 'machine-row', 'db-row'],
  vpull: ['pull-up', 'lat-pulldown', 'machine-pulldown', 'db-pullover', 'negative-pull-up'],
  core: ['plank', 'hanging-knee'],
  conditioning: ['row-erg'],
  quad: ['leg-extension'],
  glute: ['hip-thrust'],
  calf: ['calf-raise', 'single-leg-calf-raise'],
  fly: ['pec-deck', 'cable-fly'],
  raise: ['lateral-raise', 'cable-lateral-raise', 'machine-lateral-raise'],
  biceps: ['db-curl', 'hammer-curl', 'incline-db-curl', 'preacher-curl'],
  triceps: ['triceps-pushdown', 'overhead-extension', 'skull-crusher', 'db-kickback', 'bench-dip'],
  plyo: ['squat-jump', 'pogo-hop'],
}

export const available = (ex: Exercise, eq: Equipment[]) => ex.equipment.every((e) => eq.includes(e))

/** Every move of a pattern that fits the kit, in preference order. */
export function candidatesFor(pattern: Pattern, eq: Equipment[], prefer?: string[]): Exercise[] {
  const ids = [...new Set([...(prefer ?? []), ...PATTERN_PREF[pattern]])]
  return ids.map(byId).filter((e) => e && available(e, eq))
}

export function pickFor(pattern: Pattern, eq: Equipment[], prefer?: string[]): Exercise {
  const order = prefer ?? PATTERN_PREF[pattern]
  for (const id of order) {
    const ex = byId(id)
    if (ex && available(ex, eq)) return ex
  }
  return EXERCISES.find((e) => e.pattern === pattern && available(e, eq)) ?? byId(PATTERN_PREF[pattern][PATTERN_PREF[pattern].length - 1])
}

// Patterns with few moves borrow from the closest pattern, so every move offers a swap.
const RELATED: Partial<Record<Pattern, Pattern>> = { quad: 'squat', glute: 'hinge', calf: 'lunge', fly: 'hpush', raise: 'vpush', conditioning: 'core' }

export function alternatives(ex: Exercise, eq: Equipment[]): { ex: Exercise; ok: boolean }[] {
  const same = EXERCISES.filter((e) => e.pattern === ex.pattern && e.id !== ex.id)
  const rel = RELATED[ex.pattern]
  const more = same.length < 3 && rel ? EXERCISES.filter((e) => e.pattern === rel && e.id !== ex.id).slice(0, 3 - same.length) : []
  return [...same, ...more].map((e) => ({ ex: e, ok: available(e, eq) }))
}

/** Moves loaded with 1 dumbbell held in both hands: the weight is the whole dumbbell. */
const ONE_DUMBBELL = ['goblet-squat', 'db-pullover', 'overhead-extension']
/** Dumbbell moves logged per hand: 2 dumbbells, or 1 arm at a time. */
export const isPerHand = (ex: Exercise) => ex.equipment.includes('dumbbell') && !ex.equipment.includes('barbell') && !ONE_DUMBBELL.includes(ex.id)
