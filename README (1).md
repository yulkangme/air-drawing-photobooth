# Air Drawing Photo Booth

A single-page React app that turns your index finger into a paintbrush: draw in the air over your webcam feed, and it captures a photo the moment you make a fist. Built for a talk on AI-assisted ("vibe coding") development at **Women Who Code Seoul**.

## What it does

1. Tracks your index fingertip via webcam using MediaPipe Hands.
2. Draws a line following your fingertip as long as your hand stays open.
3. Detects when you close your fist (held for a short debounce window, so it doesn't trigger on a stray twitch) and starts a 3-2-1 countdown.
4. Merges the live video frame and the drawing canvas into a single flattened image and lets you save it — like a modern, gesture-controlled take on old-school photo-booth stickers.

## How it's built

- **Hand tracking**: `@mediapipe/hands`, using landmark 8 (index fingertip) as the brush position.
- **Two layers**: a mirrored webcam video layer (`react-webcam`) and a transparent canvas layer drawn on top, both flipped consistently so the drawing tracks your hand naturally.
- **Capture**: on countdown-end, the hidden canvas re-draws the video frame and the drawing layer together (un-mirroring the pixels so the saved image matches what you actually see) and exports a PNG.
- **Look and feel**: a warm beige, minimal UI that keeps the focus on the webcam feed and the drawing rather than on UI chrome.

## Run it

```bash
npm install react-webcam @mediapipe/hands @mediapipe/camera_utils
```

Drop `AirDrawingPhotoBooth.tsx` into a React project (Vite/CRA: replace `src/App.tsx`; Next.js App Router: add `'use client';` at the top of the file, since it uses the webcam and canvas browser APIs).

## Background

This project was built with AI-assisted ("vibe coding") tools as an exploration of rapid prototyping — going from a feature spec to a working interactive demo without hand-writing every line. It was presented at Women Who Code Seoul as a talk on the process, tradeoffs, and lessons learned from building this way.
