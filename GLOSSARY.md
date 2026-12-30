# Muscle Lab

A local-first hypertrophy workout logger and progressive overload tracker designed for one-handed speed in the gym.

## Language

### Exercise Catalog

**Exercise**:
A distinct movement that can be logged during a **Session**, identified by a stable ID and mapped to one **Primary Muscle** and zero or more **Secondary Muscles**.
_Avoid_: Movement, lift, drill

**Built-in Exercise**:
An **Exercise** shipped with the app's curated catalog whose ID is frozen for backup and import compatibility. Deleting one hides it from pickers and the catalog while keeping past **Exercise Entries**, **Progress**, and **Effective Volume** intact.
_Avoid_: Default exercise, stock exercise

**Custom Exercise**:
An **Exercise** created by the lifter or auto-created from an unmapped **CSV Import**. Deleting one archives it so past **Exercise Entries** stay intact.
_Avoid_: User exercise, external exercise

**Muscle Group**:
One of the canonical anatomical categories (e.g., Chest, Back, Quads) used to filter **Exercises** and aggregate **Effective Volume**.
_Avoid_: Body part, muscle category

**Primary Muscle**:
The main **Muscle Group** targeted by an **Exercise**, credited 1.0 set per qualifying **Set**.
_Avoid_: Main muscle

**Secondary Muscle**:
An assisting **Muscle Group** worked by an **Exercise**, credited 0.5 sets per qualifying **Set**.
_Avoid_: Synergist, helper muscle

### Training & Logging

**Routine**:
A reusable ordered list of **Exercises**, each paired with a target working **Set** count, used to start a **Session**.
_Avoid_: Workout plan, program, split

**Session**:
A single workout instance containing a timestamp, optional duration, optional source **Routine** name, and one or more **Exercise Entries**.
_Avoid_: Workout, workout entry, log

**Active Session**:
The single **Session** currently in progress (at most one exists at a time), persisted continuously so an OS restart never loses logged **Sets**.
_Avoid_: Draft workout, live log

**Completed Session**:
A finalized **Session** included in history, **Progress** charts, **Personal Records**, and **Effective Volume**.
_Avoid_: Past workout, finished log

**Exercise Entry**:
One **Exercise** performed inside a **Session**, holding its ordered **Sets**, optional exercise note, and the weight unit (`kg` or `lbs`) used when logged.
_Avoid_: Workout log, exercise block

**Set**:
A single recorded effort within an **Exercise Entry** consisting of weight, reps, completion state, and category (**Working Set**, **Warmup Set**, **Failure Set**, or **Dropset**).
_Avoid_: Row, rep entry

**Working Set**:
A standard hypertrophy **Set** that counts toward **Effective Volume**, tonnage, and **Personal Records**.
_Avoid_: Normal set, regular set

**Warmup Set**:
A preparatory **Set** excluded from **Effective Volume**, tonnage, **Estimated 1RM**, and **Personal Records**.
_Avoid_: Prep set

**Failure Set**:
A **Set** taken to momentary muscular failure; counts as a qualifying **Working Set** for **Effective Volume**, tonnage, and **Personal Records**.
_Avoid_: Max set

**Dropset**:
A reduced-load continuation **Set** performed immediately after another **Set**; counts as a qualifying **Working Set** for **Effective Volume**, tonnage, and **Personal Records**.
_Avoid_: Drop set, strip set

**Ghost Value**:
A non-committed reference hint showing the previous **Completed Session**'s weight or reps for the same **Exercise** and **Set** index.
_Avoid_: Placeholder value, previous value

**Rest Timer**:
An automatic countdown started when a **Set** is marked complete, defaulting to the lifter's remembered duration for that **Exercise** (or global default).
_Avoid_: Countdown, break timer

**Rep-Typo Guard**:
A sanity check triggered before committing an implausible rep count (extreme absolute reps or sharp outlier against comparable **Sets** in the same **Exercise Entry**).
_Avoid_: Validation popup, rep warning

### Progression & Analytics

**Estimated 1RM (E1RM)**:
The Epley single-rep max estimate (`weight * (1 + reps / 30)`, or `weight` for 1 rep) calculated from a qualifying non-bodyweight **Set**.
_Avoid_: Projected max, 1RM

**Personal Record (PR)**:
A new all-time best on an **Exercise** compared against prior **Completed Sessions** (`1RM PR` for a heavier 1–2 rep lift, or `Rep PR` for a higher **Estimated 1RM** or bodyweight rep count). Never awarded without prior history or on **Warmup Sets**.
_Avoid_: Record, high score, PB

**Effective Volume**:
Total qualifying **Sets** accumulated per **Muscle Group**, counting 1.0 per **Primary Muscle** and 0.5 per **Secondary Muscle** and excluding **Warmup Sets**. Home uses the local Monday–Sunday week. Muscle coverage details use the selected period.
_Avoid_: Weekly sets, total sets

**Direct set share**:
The percentage of qualifying **Sets** in the selected period that target a **Muscle Group** as the **Primary Muscle**. Each set contributes once. Secondary work appears separately in the breakdown.

**Body Measurement**:
A dated anthropometric check-in storing optional bodyweight (canonical `kg`), body fat percentage, and up to 21 circumference tape readings across 13 anatomical sites (relaxed and flexed for biceps, forearms, thighs, and calves; canonical `cm`, displayed in `cm` or `in`) with anatomical landmark guides, bilateral symmetry deltas, and over-time comparisons.

### Data Portability

**Native Backup**:
A versioned Muscle Lab JSON archive containing all **Sessions**, **Body Measurements**, **Routines**, **Custom Exercises**, favorites, per-**Exercise** rest durations, persistent per-**Exercise** notes, and settings; restoring performs a confirmed replace-all.
_Avoid_: Full export, dump

**CSV Import**:
An additive, duplicate-checked import from a Hevy, Strong, or Muscle Lab CSV file; unmapped exercise names become **Custom Exercises**.
_Avoid_: Migration, CSV upload, Legacy Import
