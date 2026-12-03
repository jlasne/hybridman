// Exercise library. Rep ranges, increments and cues are our default suggestions,
// to be validated or replaced by Diogo (see docs/diogo-v1-inputs.md).

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'bench' | 'rack' | 'pullupbar' | 'sandbag' | 'rower'
export type Pattern = 'squat' | 'hinge' | 'lunge' | 'hpush' | 'vpush' | 'hpull' | 'vpull' | 'core' | 'conditioning'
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
}

export const EXERCISES: Exercise[] = [
  // Squat
  { id: 'back-squat', name: 'Back Squat', pattern: 'squat', equipment: ['barbell', 'rack'], loadType: 'weight', increment: 5, compound: true, muscles: ['Quads', 'Glutes', 'Core'], cues: ['Bar on upper back, feet shoulder width', 'Break at hips and knees together', 'Drive up through mid-foot, chest proud'] },
  { id: 'leg-press', name: 'Leg Press', pattern: 'squat', equipment: ['machine'], loadType: 'weight', increment: 10, compound: true, muscles: ['Quads', 'Glutes'], cues: ['Feet mid-platform, hip width', 'Lower until knees reach 90°', 'Keep lower back on the pad'] },
  { id: 'goblet-squat', name: 'Goblet Squat', pattern: 'squat', equipment: ['dumbbell'], loadType: 'weight', increment: 2, compound: true, muscles: ['Quads', 'Glutes', 'Core'], cues: ['Hold the dumbbell at your chest', 'Elbows track inside the knees', 'Sit down between your heels'] },
  // Hinge
  { id: 'deadlift', name: 'Deadlift', pattern: 'hinge', equipment: ['barbell'], loadType: 'weight', increment: 5, compound: true, muscles: ['Hamstrings', 'Glutes', 'Back'], cues: ['Bar over mid-foot, shins close', 'Brace, then push the floor away', 'Lock out with glutes, not lower back'] },
  { id: 'rdl', name: 'Romanian Deadlift', pattern: 'hinge', equipment: ['barbell'], loadType: 'weight', increment: 5, compound: true, muscles: ['Hamstrings', 'Glutes'], cues: ['Soft knees, push hips back', 'Bar slides down the thighs', 'Stop when hamstrings stretch, then drive hips in'] },
  { id: 'db-rdl', name: 'Dumbbell RDL', pattern: 'hinge', equipment: ['dumbbell'], loadType: 'weight', increment: 2, compound: true, muscles: ['Hamstrings', 'Glutes'], cues: ['Dumbbells close to the legs', 'Hips back, flat back', 'Squeeze glutes at the top'] },
  { id: 'leg-curl', name: 'Leg Curl', pattern: 'hinge', equipment: ['machine'], loadType: 'weight', increment: 5, compound: false, muscles: ['Hamstrings'], cues: ['Pad just above the heels', 'Curl fast, lower in 3 seconds', 'Hips stay on the pad'] },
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
  { id: 'db-press', name: 'Dumbbell Shoulder Press', pattern: 'vpush', equipment: ['dumbbell'], loadType: 'weight', increment: 2, compound: true, muscles: ['Shoulders', 'Triceps'], cues: ['Dumbbells at ear height', 'Press up, slight arc in', 'Control the way down'] },
  // Horizontal pull
  { id: 'barbell-row', name: 'Barbell Row', pattern: 'hpull', equipment: ['barbell'], loadType: 'weight', increment: 2.5, compound: true, muscles: ['Back', 'Biceps'], cues: ['Hinge to 45°, flat back', 'Pull to the belly button', 'Pause, then lower with control'] },
  { id: 'cable-row', name: 'Seated Cable Row', pattern: 'hpull', equipment: ['cable'], loadType: 'weight', increment: 5, compound: true, muscles: ['Back', 'Biceps'], cues: ['Chest tall, slight lean', 'Elbows drive back', 'Squeeze the shoulder blades'] },
  { id: 'db-row', name: 'One-arm Dumbbell Row', pattern: 'hpull', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: true, muscles: ['Back', 'Biceps'], cues: ['Hand and knee on the bench', 'Pull the elbow to the hip', 'No torso twist'] },
  // Vertical pull
  { id: 'pull-up', name: 'Pull-up', pattern: 'vpull', equipment: ['pullupbar'], loadType: 'bodyweight', increment: 1, compound: true, muscles: ['Lats', 'Biceps'], cues: ['Hands just wider than shoulders', 'Chest to the bar', 'Full hang between reps'] },
  { id: 'lat-pulldown', name: 'Lat Pulldown', pattern: 'vpull', equipment: ['cable'], loadType: 'weight', increment: 5, compound: true, muscles: ['Lats', 'Biceps'], cues: ['Thighs locked under the pad', 'Pull the bar to the upper chest', 'Control it back up'] },
  { id: 'db-pullover', name: 'Dumbbell Pullover', pattern: 'vpull', equipment: ['dumbbell', 'bench'], loadType: 'weight', increment: 2, compound: false, muscles: ['Lats', 'Chest'], cues: ['Lie across the bench', 'Arms long, slight bend', 'Pull the dumbbell over your chest'] },
  // Core
  { id: 'plank', name: 'Plank', pattern: 'core', equipment: ['bodyweight'], loadType: 'time', increment: 5, compound: false, muscles: ['Core'], cues: ['Elbows under shoulders', 'Squeeze glutes and quads', 'Breathe behind the brace'] },
  { id: 'hanging-knee', name: 'Hanging Knee Raise', pattern: 'core', equipment: ['pullupbar'], loadType: 'bodyweight', increment: 1, compound: false, muscles: ['Core'], cues: ['Dead hang, no swing', 'Knees to chest', 'Lower in 2 seconds'] },
  // Conditioning
  { id: 'row-erg', name: 'Row Erg', pattern: 'conditioning', equipment: ['rower'], loadType: 'time', increment: 30, compound: false, muscles: ['Full body'], cues: ['Legs, hips, then arms', 'Arms, hips, then legs on return', 'Ratio 1 second drive, 2 seconds return'], video: '/media/row.mp4', poster: '/media/row.jpg' },
]

export const byId = (id: string) => EXERCISES.find((e) => e.id === id)!

export type EquipmentSetup = 'gym' | 'home' | 'dumbbells'

export const SETUP_EQUIPMENT: Record<EquipmentSetup, Equipment[]> = {
  gym: ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'bench', 'rack', 'pullupbar', 'sandbag', 'rower'],
  home: ['barbell', 'dumbbell', 'bodyweight', 'bench', 'rack', 'pullupbar'],
  dumbbells: ['dumbbell', 'bodyweight', 'bench'],
}

export const SETUP_LABEL: Record<EquipmentSetup, string> = {
  gym: 'Full gym',
  home: 'Home gym',
  dumbbells: 'Dumbbells only',
}

// Preference order per pattern: first available wins
export const PATTERN_PREF: Record<Pattern, string[]> = {
  squat: ['back-squat', 'leg-press', 'goblet-squat'],
  hinge: ['rdl', 'db-rdl', 'leg-curl'],
  lunge: ['sandbag-lunge', 'db-lunge', 'bulgarian', 'reverse-lunge'],
  hpush: ['bench', 'db-bench', 'push-up'],
  vpush: ['ohp', 'db-press'],
  hpull: ['barbell-row', 'cable-row', 'db-row'],
  vpull: ['pull-up', 'lat-pulldown', 'db-pullover'],
  core: ['plank', 'hanging-knee'],
  conditioning: ['row-erg'],
}

export const available = (ex: Exercise, eq: Equipment[]) => ex.equipment.every((e) => eq.includes(e))

export function pickFor(pattern: Pattern, eq: Equipment[], prefer?: string[]): Exercise {
  const order = prefer ?? PATTERN_PREF[pattern]
  for (const id of order) {
    const ex = byId(id)
    if (ex && available(ex, eq)) return ex
  }
  return EXERCISES.find((e) => e.pattern === pattern && available(e, eq)) ?? byId(PATTERN_PREF[pattern][PATTERN_PREF[pattern].length - 1])
}

export function alternatives(ex: Exercise, eq: Equipment[]): { ex: Exercise; ok: boolean }[] {
  return EXERCISES.filter((e) => e.pattern === ex.pattern && e.id !== ex.id).map((e) => ({ ex: e, ok: available(e, eq) }))
}
