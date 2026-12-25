import type { Exercise } from './types.ts';

// Frozen IDs and muscle data keep existing workouts and CSV imports linked.
const originalCatalog: readonly Exercise[] = [
  {
    "id": "flat-barbell-bench-press",
    "name": "Flat Barbell Bench Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Barbell, Flat Bench",
    "isBodyweight": false,
    "aliases": [
      "bench press",
      "bench press (barbell)",
      "bb bench"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "incline-barbell-bench-press",
    "name": "Incline Barbell Bench Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Barbell, Incline Bench",
    "isBodyweight": false,
    "aliases": [
      "incline bench press",
      "incline bench press (barbell)"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-flat-bench-press",
    "name": "Dumbbell Flat Bench Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dumbbells, Flat Bench",
    "isBodyweight": false,
    "aliases": [
      "dumbbell bench press",
      "bench press (dumbbell)",
      "db bench"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "incline-dumbbell-press",
    "name": "Incline Dumbbell Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Dumbbells, Incline Bench",
    "isBodyweight": false,
    "aliases": [
      "incline dumbbell bench press",
      "incline bench press (dumbbell)",
      "incline db press"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-flyes",
    "name": "Cable Flyes",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-fly",
    "name": "Single-Arm Cable Chest Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dips-chest",
    "name": "Chest Dips (Bodyweight)",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dip Station",
    "isBodyweight": true,
    "aliases": [
      "dip",
      "dips",
      "chest dips"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-dips-chest",
    "name": "Weighted Chest Dips",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dip Belt / Weight Plate, Dip Station",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "pec-deck-fly",
    "name": "Pec Deck Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Pec Deck Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-pec-deck-fly",
    "name": "Single-Arm Pec Deck Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Pec Deck Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "incline-dumbbell-fly",
    "name": "Incline Dumbbell Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Dumbbells, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "flat-dumbbell-fly",
    "name": "Flat Dumbbell Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Dumbbells, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "decline-barbell-bench-press",
    "name": "Decline Barbell Bench Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Barbell, Decline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "decline-dumbbell-press",
    "name": "Decline Dumbbell Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dumbbells, Decline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-chest-press",
    "name": "Machine Chest Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Chest Press Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "incline-machine-press",
    "name": "Incline Machine Chest Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Incline Chest Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "decline-machine-press",
    "name": "Decline Machine Chest Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Decline Chest Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "low-to-high-cable-fly",
    "name": "Low-to-High Cable Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "high-to-low-cable-fly",
    "name": "High-to-Low Cable Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-bench-press",
    "name": "Smith Machine Flat Bench Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Smith Machine, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-incline-press",
    "name": "Smith Machine Incline Bench Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Smith Machine, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-pullover",
    "name": "Dumbbell Pullover",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Dumbbell, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "svend-press",
    "name": "Plate Svend Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "standing-cable-press",
    "name": "Standing Cable Chest Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "neutral-grip-dumbbell-press",
    "name": "Neutral Grip Dumbbell Bench Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dumbbells, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "push-ups",
    "name": "Push-Ups (Bodyweight)",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-push-ups",
    "name": "Weighted Push-Ups",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Weight Plate / Vest",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-floor-press",
    "name": "Kettlebell Floor Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "double-kettlebell-floor-press",
    "name": "Double Kettlebell Floor Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-push-up",
    "name": "Kettlebell Push-Up (Bodyweight)",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Kettlebells, Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-floor-press",
    "name": "Dumbbell Floor Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "decline-push-ups",
    "name": "Decline Push-Ups (Bodyweight)",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Bodyweight, Chair / Step",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "incline-push-ups",
    "name": "Incline Push-Ups (Bodyweight)",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Bodyweight, Wall / Bench",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "ring-push-ups",
    "name": "Gymnastic Ring Push-Ups (Bodyweight)",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Gymnastic Rings",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "ring-dips",
    "name": "Gymnastic Ring Dips (Bodyweight)",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Gymnastic Rings",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-chest-press",
    "name": "Resistance Band Chest Press",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Resistance Band, Anchor",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-chest-fly",
    "name": "Resistance Band Chest Fly",
    "primaryMuscle": "Chest",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Resistance Band, Anchor",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "barbell-row",
    "name": "Barbell Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "pull-ups",
    "name": "Pull-Ups (Bodyweight)",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Pull-Up Bar",
    "isBodyweight": true,
    "aliases": [
      "pull up",
      "pull-up",
      "pullup"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-pull-ups",
    "name": "Weighted Pull-Ups",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Dip Belt / Weight Plate, Pull-Up Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "lat-pulldown",
    "name": "Cable Lat Pulldown",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "aliases": [
      "lat pulldown (cable)",
      "pulldown"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-cable-row",
    "name": "Seated Cable Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "aliases": [
      "cable row",
      "seated cable row",
      "seated cable rows"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-row",
    "name": "Single-Arm Dumbbell Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Dumbbell, Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "t-bar-row",
    "name": "Machine T-Bar Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "T-Bar Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "deadlift",
    "name": "Barbell Conventional Deadlift",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "aliases": [
      "deadlift (barbell)",
      "conventional deadlift"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "chest-supported-dumbbell-row",
    "name": "Chest-Supported Dumbbell Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Dumbbells, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "chest-supported-t-bar-row",
    "name": "Chest-Supported T-Bar Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "T-Bar Row Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "neutral-grip-lat-pulldown",
    "name": "Cable Neutral-Grip Lat Pulldown",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "close-grip-lat-pulldown",
    "name": "Cable Close-Grip Lat Pulldown",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-lat-pulldown",
    "name": "Single-Arm Cable Lat Pulldown",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "straight-arm-pulldown",
    "name": "Straight-Arm Cable Pulldown",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-row",
    "name": "Single-Arm Seated Cable Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "meadows-row",
    "name": "Meadows Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Landmine / Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seal-row",
    "name": "Barbell Seal Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell, Elevated Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "pendlay-row",
    "name": "Barbell Pendlay Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "yates-row",
    "name": "Barbell Underhand Yates Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-bent-over-row",
    "name": "Smith Machine Bent-Over Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Smith Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "rack-pull",
    "name": "Barbell Rack Pull",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Barbell, Power Rack",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-lat-pulldown",
    "name": "Plate-Loaded Lat Pulldown Machine",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Lat Pulldown Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-seated-row",
    "name": "Seated Machine Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Row Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-machine-row",
    "name": "Single-Arm Machine Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Row Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "chin-ups",
    "name": "Chin-Ups (Bodyweight)",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Pull-Up Bar",
    "isBodyweight": true,
    "aliases": [
      "chin up",
      "chin-up",
      "chinup"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-chin-ups",
    "name": "Weighted Chin-Ups",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Dip Belt / Weight Plate, Pull-Up Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "inverted-row",
    "name": "Inverted Row (Bodyweight)",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell / Smith Machine",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-inverted-row",
    "name": "Weighted Inverted Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell / Smith Machine, Weight Vest / Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-gorilla-row",
    "name": "Kettlebell Gorilla Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-kettlebell-row",
    "name": "Single-Arm Kettlebell Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-renegade-row",
    "name": "Kettlebell Renegade Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-high-pull",
    "name": "Kettlebell High Pull",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-snatch",
    "name": "Kettlebell Snatch",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "ring-inverted-row",
    "name": "Gymnastic Ring Inverted Row (Bodyweight)",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Gymnastic Rings",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-bent-over-row",
    "name": "Resistance Band Bent-Over Row",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-lat-pulldown",
    "name": "Resistance Band Lat Pulldown",
    "primaryMuscle": "Back",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Resistance Band, Anchor",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "overhead-press",
    "name": "Barbell Overhead Press (OHP)",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "aliases": [
      "ohp",
      "overhead press (barbell)",
      "military press"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-shoulder-press",
    "name": "Dumbbell Shoulder Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "aliases": [
      "shoulder press (dumbbell)",
      "db shoulder press"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "lateral-raises",
    "name": "Dumbbell Lateral Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "aliases": [
      "lateral raise (dumbbell)",
      "db lateral raise",
      "side raise"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "face-pulls",
    "name": "Cable Face Pull",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "reverse-pec-deck",
    "name": "Reverse Pec Deck Fly",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Pec Deck Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-reverse-pec-deck-fly",
    "name": "Single-Arm Reverse Pec Deck Fly",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Pec Deck Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "front-raises",
    "name": "Dumbbell Front Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "arnold-press",
    "name": "Dumbbell Arnold Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-lateral-raise",
    "name": "Cable Lateral Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-lateral-raise-standard",
    "name": "Single-Arm Cable Lateral Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-lateral-raise",
    "name": "Single-Arm Cable Lateral Raise (Behind-the-Back)",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-shoulder-press",
    "name": "Machine Overhead Shoulder Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Shoulder Press Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-lateral-raise",
    "name": "Machine Lateral Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Lateral Raise Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-shoulder-press",
    "name": "Smith Machine Overhead Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Smith Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-dumbbell-lateral-raise",
    "name": "Seated Dumbbell Lateral Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Dumbbells, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-rear-delt-fly",
    "name": "Cable Rear Delt Fly",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-rear-delt-fly",
    "name": "Single-Arm Cable Rear Delt Fly",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-rear-delt-fly",
    "name": "Dumbbell Rear Delt Fly",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "chest-supported-rear-delt-raise",
    "name": "Chest-Supported Dumbbell Rear Delt Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Dumbbells, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-front-raise",
    "name": "Cable Front Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "plate-front-raise",
    "name": "Plate Front Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "lean-away-cable-lateral-raise",
    "name": "Lean-Away Cable Lateral Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "barbell-upright-row",
    "name": "Barbell Upright Row",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-upright-row",
    "name": "Cable Upright Row",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "lu-raise",
    "name": "Dumbbell Lu Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Dumbbells / Weight Plates",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-overhead-press",
    "name": "Kettlebell Overhead Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "double-kettlebell-strict-press",
    "name": "Double Kettlebell Strict Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-clean-and-press",
    "name": "Kettlebell Clean and Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-push-press",
    "name": "Kettlebell Push Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-halo",
    "name": "Kettlebell Halo",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-upright-row",
    "name": "Kettlebell Upright Row",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "pike-push-ups",
    "name": "Pike Push-Ups (Bodyweight)",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "elevated-pike-push-ups",
    "name": "Feet-Elevated Pike Push-Ups (Bodyweight)",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Bodyweight, Chair / Box",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "handstand-push-ups",
    "name": "Handstand Push-Ups against Wall (Bodyweight)",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Bodyweight, Wall",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-pull-apart",
    "name": "Resistance Band Pull-Apart",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-face-pull",
    "name": "Resistance Band Face Pull",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Resistance Band, Anchor",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-overhead-press",
    "name": "Resistance Band Overhead Press",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-lateral-raise",
    "name": "Resistance Band Lateral Raise",
    "primaryMuscle": "Shoulders",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "barbell-curl",
    "name": "Barbell Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "aliases": [
      "bicep curl (barbell)",
      "bb curl"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-curl",
    "name": "Dumbbell Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "aliases": [
      "bicep curl (dumbbell)",
      "db curl"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hammer-curl",
    "name": "Dumbbell Hammer Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "incline-dumbbell-curl",
    "name": "Incline Dumbbell Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "preacher-curl",
    "name": "EZ-Bar Preacher Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "EZ Bar, Preacher Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-preacher-curl",
    "name": "Single-Arm Dumbbell Preacher Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbell, Preacher Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-curl",
    "name": "Cable Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-curl",
    "name": "Single-Arm Cable Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "ez-bar-curl",
    "name": "EZ Bar Bicep Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "EZ Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "bayesian-cable-curl",
    "name": "Bayesian Cable Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "spider-curl",
    "name": "EZ-Bar Spider Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "EZ Bar, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "concentration-curl",
    "name": "Dumbbell Concentration Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbell, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "scott-curl-machine",
    "name": "Machine Preacher Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Preacher Curl Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-hammer-curl",
    "name": "Cable Rope Hammer Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "zottman-curl",
    "name": "Dumbbell Zottman Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "reverse-barbell-curl",
    "name": "Reverse Grip Barbell Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-high-cable-curl",
    "name": "Overhead High Cable Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "drag-curl",
    "name": "Barbell Drag Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "incline-hammer-curl",
    "name": "Incline Dumbbell Hammer Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cross-body-hammer-curl",
    "name": "Dumbbell Cross-Body Hammer Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-bicep-curl",
    "name": "Kettlebell Horn Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-hammer-curl",
    "name": "Kettlebell Hammer Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "ring-bicep-curl",
    "name": "Gymnastic Ring Bicep Curl (Bodyweight)",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Gymnastic Rings",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-bicep-curl",
    "name": "Resistance Band Bicep Curl",
    "primaryMuscle": "Biceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "close-grip-bench-press",
    "name": "Close-Grip Barbell Bench Press",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Barbell, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "tricep-pushdown",
    "name": "Cable Tricep Pushdown",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "aliases": [
      "tricep pushdown (cable)",
      "triceps pushdown",
      "cable tricep pushdown"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "overhead-tricep-extension",
    "name": "Cable Overhead Tricep Extension",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-overhead-tricep-extension",
    "name": "Single-Arm Cable Overhead Tricep Extension",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-overhead-tricep-extension",
    "name": "Dumbbell Overhead Tricep Extension",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Dumbbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "skull-crushers",
    "name": "Barbell / EZ-Bar Skull Crushers",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "EZ Bar, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dips-tricep",
    "name": "Tricep Dips (Bodyweight)",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Dip Station",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-dips-tricep",
    "name": "Weighted Tricep Dips",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Dip Belt / Weight Plate, Dip Station",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-rope-pushdown",
    "name": "Cable Rope Tricep Pushdown",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "straight-bar-tricep-pushdown",
    "name": "Straight Bar Cable Tricep Pushdown",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "overhead-rope-cable-extension",
    "name": "Overhead Cable Rope Extension",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-cable-pushdown",
    "name": "Single-Arm Cable Tricep Pushdown",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "katana-tricep-extension",
    "name": "Cable Katana Tricep Extension",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-skull-crushers",
    "name": "Dumbbell Skull Crushers",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-dumbbell-overhead-extension",
    "name": "Single-Arm Overhead Tricep Extension (Dumbbell)",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Dumbbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-tricep-extension",
    "name": "Machine Tricep Extension",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Tricep Extension Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-dip-machine",
    "name": "Seated Dip Machine",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Dip Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "jm-press",
    "name": "Barbell JM Press",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Barbell, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "tate-press",
    "name": "Dumbbell Tate Press",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Dumbbells, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-tricep-kickback",
    "name": "Cable Tricep Kickback",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "diamond-push-ups",
    "name": "Diamond Push-Ups (Bodyweight)",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-diamond-push-ups",
    "name": "Weighted Diamond Push-Ups",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Weight Plate / Vest",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-overhead-triceps-extension",
    "name": "Kettlebell Overhead Triceps Extension",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-skull-crusher",
    "name": "Kettlebell Skull Crusher",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Kettlebell, Flat Bench / Floor",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "bench-dips-bodyweight",
    "name": "Chair / Bench Dips (Bodyweight)",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Chest"
    ],
    "equipment": "Chair / Bench, Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "ring-triceps-extension",
    "name": "Gymnastic Ring Triceps Extension (Bodyweight)",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Gymnastic Rings",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-triceps-pushdown",
    "name": "Resistance Band Triceps Pushdown",
    "primaryMuscle": "Triceps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Resistance Band, Anchor",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "barbell-squat",
    "name": "Barbell Back Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Barbell, Squat Rack",
    "isBodyweight": false,
    "aliases": [
      "squat",
      "squat (barbell)",
      "back squat"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "front-squat",
    "name": "Barbell Front Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Barbell, Squat Rack",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "leg-press",
    "name": "Machine Leg Press",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Leg Press Machine",
    "isBodyweight": false,
    "aliases": [
      "sled leg press"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "leg-extension",
    "name": "Machine Leg Extension",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Leg Extension Machine",
    "isBodyweight": false,
    "aliases": [
      "leg extension (machine)",
      "leg extensions"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-extension",
    "name": "Single-Leg Machine Leg Extension",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Leg Extension Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "walking-lunges",
    "name": "Dumbbell Walking Lunges",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "bulgarian-split-squat",
    "name": "Bodyweight Bulgarian Split Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Bodyweight, Bench",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hack-squat",
    "name": "Machine Hack Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Hack Squat Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "goblet-squat",
    "name": "Dumbbell Goblet Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Dumbbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-squat",
    "name": "Smith Machine Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Smith Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "pendulum-squat",
    "name": "Machine Pendulum Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Pendulum Squat Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "belt-squat",
    "name": "Machine Belt Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Belt Squat Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "sissy-squat",
    "name": "Sissy Squat (Bodyweight)",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Sissy Squat Bench / Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-sissy-squat",
    "name": "Weighted Sissy Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Sissy Squat Bench, Dumbbell / Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-press",
    "name": "Machine Single-Leg Press",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Leg Press Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-bulgarian-split-squat",
    "name": "Dumbbell Bulgarian Split Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Dumbbells, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-bulgarian-split-squat",
    "name": "Smith Machine Bulgarian Split Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Smith Machine, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "safety-bar-squat",
    "name": "Safety Bar Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Safety Squat Bar, Squat Rack",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "zercher-squat",
    "name": "Zercher Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Barbell, Squat Rack",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "barbell-reverse-lunge",
    "name": "Barbell Reverse Lunge",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-step-up",
    "name": "Dumbbell Step-Up",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Dumbbells, Plyo Box / Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hack-squat-reverse",
    "name": "Reverse Hack Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Hack Squat Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "heel-elevated-goblet-squat",
    "name": "Heel-Elevated Goblet Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Dumbbell, Slant Board / Plates",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-goblet-squat",
    "name": "Kettlebell Goblet Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "double-kettlebell-front-squat",
    "name": "Double Kettlebell Front Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-walking-lunge",
    "name": "Kettlebell Walking Lunge",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-cossack-squat",
    "name": "Kettlebell Cossack Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-step-up",
    "name": "Kettlebell Step-Up",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebells, Box / Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "bodyweight-squats",
    "name": "Air Squats (Bodyweight)",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "pistol-squat",
    "name": "Pistol Squat / Single-Leg Squat (Bodyweight)",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "chair-step-ups-bodyweight",
    "name": "Step-Ups (Bodyweight)",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Bodyweight, Chair / Step",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-squat",
    "name": "Resistance Band Squat",
    "primaryMuscle": "Quads",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "romanian-deadlift",
    "name": "Barbell Romanian Deadlift",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "aliases": [
      "rdl",
      "romanian deadlift (barbell)"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "lying-leg-curl",
    "name": "Machine Lying Leg Curl",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Calves"
    ],
    "equipment": "Leg Curl Machine",
    "isBodyweight": false,
    "aliases": [
      "leg curl (machine)",
      "lying leg curls"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-lying-curl",
    "name": "Single-Leg Machine Leg Curl",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Calves"
    ],
    "equipment": "Leg Curl Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-leg-curl",
    "name": "Machine Seated Leg Curl",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Calves"
    ],
    "equipment": "Leg Curl Machine",
    "isBodyweight": false,
    "aliases": [
      "seated leg curl (machine)",
      "seated leg curls"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "stiff-leg-deadlift",
    "name": "Barbell Stiff-Leg Deadlift",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-romanian-deadlift",
    "name": "Dumbbell Romanian Deadlift",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "aliases": [
      "db rdl",
      "romanian deadlift (dumbbell)"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-romanian-deadlift",
    "name": "Single-Leg Dumbbell RDL",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-romanian-deadlift",
    "name": "Smith Machine Romanian Deadlift",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Smith Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "good-morning",
    "name": "Barbell Good Morning",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "safety-bar-good-morning",
    "name": "Safety Bar Good Morning",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Safety Squat Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "glute-ham-raise",
    "name": "Glute Ham Raise (Bodyweight)",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "GHR Bench",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-glute-ham-raise",
    "name": "Weighted Glute Ham Raise",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "GHR Bench, Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "standing-cable-leg-curl",
    "name": "Standing Cable Leg Curl",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Calves"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "standing-machine-leg-curl",
    "name": "Standing Machine Leg Curl",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Calves"
    ],
    "equipment": "Standing Leg Curl Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "nordic-hamstring-curl",
    "name": "Nordic Hamstring Curl (Bodyweight)",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Calves"
    ],
    "equipment": "Nordic Bench / Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-nordic-hamstring-curl",
    "name": "Weighted Nordic Hamstring Curl",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Calves"
    ],
    "equipment": "Nordic Bench, Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hyperextension-hamstrings",
    "name": "45-Degree Hyperextension (Bodyweight)",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "45-Degree Hyper Bench",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-hyperextension",
    "name": "Weighted 45-Degree Hyperextension",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "45-Degree Hyper Bench, Weight Plate / Dumbbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "trap-bar-deadlift",
    "name": "Trap Bar Deadlift",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Trap Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-swing",
    "name": "Kettlebell Two-Hand Swing",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "aliases": [
      "kb swing",
      "kettlebell two-hand swing"
    ],
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-arm-kettlebell-swing",
    "name": "Single-Arm Kettlebell Swing",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-romanian-deadlift",
    "name": "Kettlebell Romanian Deadlift",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-kettlebell-rdl",
    "name": "Single-Leg Kettlebell Romanian Deadlift",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-deadlift-bodyweight",
    "name": "Single-Leg Deadlift (Bodyweight)",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "band-good-morning",
    "name": "Resistance Band Good Morning",
    "primaryMuscle": "Hamstrings",
    "secondaryMuscles": [
      "Glutes"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hip-thrust",
    "name": "Barbell Hip Thrust",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Barbell, Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-kickback",
    "name": "Cable Kickback",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "glute-bridge",
    "name": "Barbell Glute Bridge",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-hip-thrust",
    "name": "Dumbbell Hip Thrust",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Dumbbell, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-hip-thrust",
    "name": "Smith Machine Hip Thrust",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Smith Machine, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-hip-thrust",
    "name": "Plate-Loaded Hip Thrust Machine",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Hip Thrust Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hip-abduction-machine",
    "name": "Seated Hip Abduction Machine",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Hip Abduction Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-pull-through",
    "name": "Cable Pull-Through",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-hip-abduction",
    "name": "Standing Cable Hip Abduction",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "frog-pumps",
    "name": "Dumbbell Frog Pumps",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Dumbbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-glute-bridge",
    "name": "Single-Leg Glute Bridge (Bodyweight / Dumbbell)",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Bodyweight / Dumbbell",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "45-degree-hyperextension-glutes",
    "name": "45-Degree Hyperextension (Glute Rounded Back)",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "45-Degree Hyper Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "curtsy-lunge",
    "name": "Dumbbell Curtsy Lunge",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "lateral-band-walk",
    "name": "Lateral Monster Band Walk",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Resistance Band",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "machine-hip-adduction",
    "name": "Seated Hip Adduction Machine",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Hip Adduction Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-sumo-deadlift",
    "name": "Kettlebell Sumo Deadlift",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-hip-thrust",
    "name": "Kettlebell Hip Thrust",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Kettlebell, Bench / Couch",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "bodyweight-glute-bridge",
    "name": "Glute Bridge (Bodyweight)",
    "primaryMuscle": "Glutes",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Bodyweight, Floor",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "standing-calf-raise",
    "name": "Machine Standing Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Calf Raise Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-calf-raise",
    "name": "Machine Seated Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Seated Calf Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "leg-press-calf-raise",
    "name": "Machine Leg Press Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Leg Press Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-standing-calf-raise",
    "name": "Smith Machine Standing Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Smith Machine, Calf Block",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "donkey-calf-raise",
    "name": "Machine Donkey Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Hamstrings"
    ],
    "equipment": "Donkey Calf Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-dumbbell-calf-raise",
    "name": "Single-Leg Dumbbell Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Dumbbell, Elevated Step",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "tibialis-raise",
    "name": "Tibialis Anterior Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Wall / Tib Bar / Bodyweight",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "plate-loaded-seated-calf-raise",
    "name": "Plate-Loaded Seated Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Plate-Loaded Calf Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hack-squat-calf-raise",
    "name": "Machine Hack Squat Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Hack Squat Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-dumbbell-calf-raise",
    "name": "Seated Dumbbell Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Dumbbells, Flat Bench, Calf Block",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-standing-calf-raise",
    "name": "Kettlebell Standing Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-kettlebell-calf-raise",
    "name": "Single-Leg Kettlebell Calf Raise",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Kettlebell, Step",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "bodyweight-calf-raise",
    "name": "Standing Calf Raise (Bodyweight)",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "single-leg-calf-raise-bodyweight",
    "name": "Single-Leg Standing Calf Raise (Bodyweight)",
    "primaryMuscle": "Calves",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Bodyweight, Step",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-crunch",
    "name": "Cable Crunch",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hanging-leg-raise",
    "name": "Hanging Leg Raise (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Pull-Up Bar",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-hanging-leg-raise",
    "name": "Weighted Hanging Leg Raise",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Pull-Up Bar, Dumbbell / Ankle Weights",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "ab-wheel-rollout",
    "name": "Ab Wheel Rollout",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Ab Wheel",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "plank",
    "name": "Plank (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-plank",
    "name": "Weighted Plank",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "decline-sit-up",
    "name": "Decline Bench Weighted Sit-Up (Plate-Loaded)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Decline Bench, Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hanging-knee-raise",
    "name": "Hanging Knee Raise (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Pull-Up Bar",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-hanging-knee-raise",
    "name": "Weighted Hanging Knee Raise",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Pull-Up Bar, Dumbbell / Ankle Weights",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "captain-chair-leg-raise",
    "name": "Captain's Chair Leg Raise",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Captain's Chair Station",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "pallof-press",
    "name": "Cable Pallof Press",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-woodchopper",
    "name": "Cable Woodchopper",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dragon-flag",
    "name": "Dragon Flag (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Flat Bench / Bodyweight",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-dragon-flag",
    "name": "Weighted Dragon Flag",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Flat Bench, Ankle Weights / Dumbbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "russian-twist",
    "name": "Weighted Russian Twist",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Weight Plate / Dumbbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-machine-ab-crunch",
    "name": "Seated Machine Ab Crunch",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Ab Crunch Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "rotary-torso-machine",
    "name": "Rotary Torso Machine",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Rotary Torso Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "toes-to-bar",
    "name": "Toes to Bar (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Pull-Up Bar",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-toes-to-bar",
    "name": "Weighted Toes to Bar",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Pull-Up Bar, Ankle Weights",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-kneeling-crunch",
    "name": "Rope Kneeling Cable Crunch",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "turkish-get-up",
    "name": "Turkish Get-Up",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-windmill",
    "name": "Kettlebell Windmill",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-russian-twist",
    "name": "Kettlebell Russian Twist",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-suitcase-carry",
    "name": "Kettlebell Suitcase Carry",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-around-the-world",
    "name": "Kettlebell Around the World (Slingshot)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "l-sit",
    "name": "L-Sit Hold (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Triceps"
    ],
    "equipment": "Bodyweight, Floor / Parallettes",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "hollow-body-hold",
    "name": "Hollow Body Hold (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Bodyweight, Floor",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dead-bug",
    "name": "Dead Bug (Bodyweight)",
    "primaryMuscle": "Core",
    "secondaryMuscles": [
      "Quads"
    ],
    "equipment": "Bodyweight, Floor",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "barbell-shrug",
    "name": "Barbell Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-shrug",
    "name": "Dumbbell Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "behind-the-back-barbell-shrug",
    "name": "Behind-the-Back Barbell Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "trap-bar-shrug",
    "name": "Trap Bar Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Trap Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "smith-machine-shrug",
    "name": "Smith Machine Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Smith Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-shrug",
    "name": "Cable Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "chest-supported-dumbbell-shrug",
    "name": "Incline Chest-Supported Dumbbell Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Dumbbells, Incline Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "farmer-walk",
    "name": "Farmer's Walk (Dumbbell / Trap Bar)",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Dumbbells / Trap Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "overhead-barbell-shrug",
    "name": "Overhead Barbell Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-shrug",
    "name": "Kettlebell Shrug",
    "primaryMuscle": "Traps",
    "secondaryMuscles": [
      "Forearms"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "wrist-curl",
    "name": "Barbell / Dumbbell Wrist Curl",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell / Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "reverse-wrist-curl",
    "name": "Barbell / Dumbbell Reverse Wrist Curl",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell / Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "standing-behind-back-wrist-curl",
    "name": "Behind-the-Back Barbell Wrist Curl",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Barbell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "plate-pinch-hold",
    "name": "Plate Pinch Hold",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Weight Plates",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "wrist-roller",
    "name": "Wrist Roller Extension & Curl",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Wrist Roller, Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-wrist-curl",
    "name": "Cable Wrist Curl",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "reverse-cable-curl",
    "name": "Reverse Cable Curl",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Cable Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-radial-deviation",
    "name": "Dumbbell Hammer Wrist Raise (Radial Deviation)",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Biceps"
    ],
    "equipment": "Dumbbells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dead-hang",
    "name": "Dead Hang (Bodyweight)",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Pull-Up Bar",
    "isBodyweight": true,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "weighted-dead-hang",
    "name": "Weighted Dead Hang",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Back"
    ],
    "equipment": "Dip Belt / Weight Plate, Pull-Up Bar",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "farmers-carry-plate",
    "name": "Plate Pinch Carry",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Weight Plates",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-farmers-walk",
    "name": "Kettlebell Farmer's Walk",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Kettlebells",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "kettlebell-bottoms-up-press",
    "name": "Kettlebell Bottoms-Up Press",
    "primaryMuscle": "Forearms",
    "secondaryMuscles": [
      "Shoulders"
    ],
    "equipment": "Kettlebell",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "plate-lying-neck-flexion",
    "name": "Lying Neck Flexion (Plate-Loaded)",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Weight Plate, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "plate-lying-neck-extension",
    "name": "Lying Neck Extension (Plate-Loaded)",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Weight Plate, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "plate-lying-lateral-neck-flexion",
    "name": "Lying Lateral Neck Flexion (Plate-Loaded)",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Weight Plate, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "seated-neck-harness-extension",
    "name": "Seated Neck Harness Extension",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Neck Harness, Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "standing-neck-harness-extension",
    "name": "Standing Neck Harness Extension",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Neck Harness, Weight Plate",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-neck-flexion",
    "name": "Cable Neck Flexion",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Cable Machine, Head Harness",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-neck-extension",
    "name": "Cable Neck Extension",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine, Head Harness",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "cable-lateral-neck-flexion",
    "name": "Cable Lateral Neck Flexion",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Cable Machine, Head Harness",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "four-way-neck-machine-flexion",
    "name": "4-Way Neck Machine Flexion",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "4-Way Neck Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "four-way-neck-machine-extension",
    "name": "4-Way Neck Machine Extension",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "4-Way Neck Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "four-way-neck-machine-lateral",
    "name": "4-Way Neck Machine Lateral Flexion",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "4-Way Neck Machine",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "dumbbell-seated-neck-extension",
    "name": "Seated Dumbbell Neck Extension",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Dumbbell, Flat Bench",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "isometrics-neck-flexion",
    "name": "Manual Isometric Neck Flexion",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Core"
    ],
    "equipment": "Towel / Bodyweight",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "isometrics-neck-extension",
    "name": "Manual Isometric Neck Extension",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Towel / Bodyweight",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  },
  {
    "id": "wrestlers-bridge",
    "name": "Wrestler's Neck Bridge",
    "primaryMuscle": "Neck",
    "secondaryMuscles": [
      "Traps"
    ],
    "equipment": "Exercise Mat / Bodyweight",
    "isBodyweight": false,
    "isCustom": false,
    "archivedAt": null
  }
];

const commonIds = new Set([
  'flat-barbell-bench-press',
  'incline-barbell-bench-press',
  'dumbbell-flat-bench-press',
  'incline-dumbbell-press',
  'cable-flyes',
  'single-arm-cable-fly',
  'dips-chest',
  'weighted-dips-chest',
  'pec-deck-fly',
  'flat-dumbbell-fly',
  'machine-chest-press',
  'smith-machine-bench-press',
  'push-ups',
  'kettlebell-floor-press',
  'dumbbell-floor-press',
  'ring-push-ups',
  'ring-dips',
  'band-chest-press',
  'barbell-row',
  'pull-ups',
  'weighted-pull-ups',
  'lat-pulldown',
  'seated-cable-row',
  'dumbbell-row',
  't-bar-row',
  'deadlift',
  'chest-supported-dumbbell-row',
  'chest-supported-t-bar-row',
  'straight-arm-pulldown',
  'machine-seated-row',
  'chin-ups',
  'inverted-row',
  'kettlebell-gorilla-row',
  'single-arm-kettlebell-row',
  'ring-inverted-row',
  'band-bent-over-row',
  'overhead-press',
  'dumbbell-shoulder-press',
  'lateral-raises',
  'face-pulls',
  'reverse-pec-deck',
  'front-raises',
  'cable-lateral-raise',
  'single-arm-cable-lateral-raise-standard',
  'machine-shoulder-press',
  'dumbbell-rear-delt-fly',
  'kettlebell-overhead-press',
  'kettlebell-clean-and-press',
  'kettlebell-halo',
  'pike-push-ups',
  'band-face-pull',
  'band-overhead-press',
  'barbell-curl',
  'dumbbell-curl',
  'hammer-curl',
  'incline-dumbbell-curl',
  'preacher-curl',
  'cable-curl',
  'ez-bar-curl',
  'concentration-curl',
  'ring-bicep-curl',
  'close-grip-bench-press',
  'tricep-pushdown',
  'overhead-tricep-extension',
  'dumbbell-overhead-tricep-extension',
  'skull-crushers',
  'dips-tricep',
  'cable-rope-pushdown',
  'ring-triceps-extension',
  'barbell-squat',
  'front-squat',
  'leg-press',
  'leg-extension',
  'walking-lunges',
  'bulgarian-split-squat',
  'hack-squat',
  'goblet-squat',
  'smith-machine-squat',
  'dumbbell-bulgarian-split-squat',
  'kettlebell-goblet-squat',
  'double-kettlebell-front-squat',
  'kettlebell-walking-lunge',
  'bodyweight-squats',
  'pistol-squat',
  'chair-step-ups-bodyweight',
  'band-squat',
  'romanian-deadlift',
  'lying-leg-curl',
  'seated-leg-curl',
  'dumbbell-romanian-deadlift',
  'trap-bar-deadlift',
  'kettlebell-swing',
  'kettlebell-romanian-deadlift',
  'single-leg-deadlift-bodyweight',
  'hip-thrust',
  'cable-kickback',
  'glute-bridge',
  'hip-abduction-machine',
  'single-leg-glute-bridge',
  'kettlebell-sumo-deadlift',
  'standing-calf-raise',
  'seated-calf-raise',
  'cable-crunch',
  'hanging-leg-raise',
  'ab-wheel-rollout',
  'plank',
  'hanging-knee-raise',
  'russian-twist',
  'seated-machine-ab-crunch',
  'turkish-get-up',
  'kettlebell-windmill',
  'hollow-body-hold',
  'barbell-shrug',
  'dumbbell-shrug',
  'farmer-walk',
  'wrist-curl',
  'reverse-wrist-curl',
  'dead-hang',
  'plate-lying-neck-flexion',
  'plate-lying-neck-extension',
]);

export const BUILTIN_EXERCISES = originalCatalog.filter((e) => commonIds.has(e.id));
export const RETIRED_EXERCISES = new Map(
  originalCatalog.filter((e) => !commonIds.has(e.id)).map((e) => [e.id, e])
);
