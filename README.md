# K66 Amapiano Log Drum Lab

A local-first Web Audio workstation for shaping and performing original Amapiano log drums. No install or build step is required: serve the repository and open `index.html` in a modern browser.

## Create and perform

- Trigger the 4×4 pads by touch, mouse, or keyboard (`1–4`, `Q–R`, `A–F`, `Z–V`).
- Edit the FM voice with factory or saved presets, root-note and pitch envelopes, FM ratios, sub mix, filter, harmonics, saturation, and other controls.
- Program 16-, 32-, or 64-step patterns with velocity, probability, gate, microtiming, glide, accents, and ratchets.
- Generate editable Amapiano grooves, copy and paste patterns, and undo or redo edits.
- Use pad modes for notes, octaves, presets, pattern triggers, fills, muting, and performance FX.
- Record browser-supported live output or render the active pattern to a PCM WAV file.

## Local data and audio

Presets, patterns, tempo, and sound settings are stored in this browser's local storage. Audio is synthesized on-device after the first user interaction; there are no external audio or AI services. Live recording depends on the browser's `MediaRecorder` support. If offline rendering is unavailable, the WAV export control reports that limitation instead of producing a placeholder file.
