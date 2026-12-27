# BLD Ninja

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/simonkellly/bld-ninja/pages.yml?style=for-the-badge)
![GitHub Last Commit](https://img.shields.io/github/last-commit/simonkellly/bld-ninja?style=for-the-badge)
![GitHub License](https://img.shields.io/github/license/simonkellly/bld-ninja?style=for-the-badge)

![BLD Ninja logo](https://simonkellly.github.io/bld-ninja/bldninja-logo-v1.svg)

This is a work in progress 3BLD trainer. It is designed to be used with a smart cube to analyse solves and identify places to improve.
This is a more fully featured replacement for my previous trainer [BLD Tools](https://github.com/simonkellly/bld-tools).

Check it out [here](https://simonkellly.github.io/bld-ninja/)

<details>
  <summary>Screenshots</summary>

  ![Timer Screenshot](https://simonkellly.github.io/bld-ninja/timer-screenshot.webp)
  ![Timer Screenshot](https://simonkellly.github.io/bld-ninja/solve-screenshot.webp)
</details>

## Planned features

- [X] Standard timer functionality
- [X] DNF Analysis
- [X] In solve case timing
- [X] Alg sheets built from your solves, with letter schemes and CSV export
- [X] See which algs differ from the default sheet, and train any group of cases from the sheet
- [ ] Alg sheet importing
- [X] Reconstruction export
- [X] Fully featured alg trainer

Smart cube support comes from the [btcube-web](https://github.com/simonkellly/btcube-web) library (QiYi, GAN and MoYu cubes).

## Development

This project is built with the [Bun](https://bun.sh) javascript runtime.

![Bun Badge](https://img.shields.io/badge/Bun-000000.svg?style=for-the-badge&logo=Bun&logoColor=white)
![Vite Badge](https://img.shields.io/badge/Vite-646CFF.svg?style=for-the-badge&logo=Vite&logoColor=white)
![Typescript Badge](https://img.shields.io/badge/TypeScript-3178C6.svg?style=for-the-badge&logo=TypeScript&logoColor=white)
![React Badge](https://img.shields.io/badge/React-61DAFB.svg?style=for-the-badge&logo=React&logoColor=black)
![Bluetooth Badge](https://img.shields.io/badge/Bluetooth-0082FC.svg?style=for-the-badge&logo=Bluetooth&logoColor=white)
![Tailwind Badge](https://img.shields.io/badge/Tailwind%20CSS-06B6D4.svg?style=for-the-badge&logo=Tailwind-CSS&logoColor=white)

To install dependencies:

```bash
bun install
```

To run:

```bash
bun run dev
```

To run tests:

```bash
bun test
```

## Moving timer history between builds

1. In the source app, open **Timer → Sessions → Solve data** by tapping the session name. Choose **Back up JSON**. On iOS, save to **iCloud Drive** or another location outside the app. In a browser, keep the downloaded file.
2. Before replacing the development build, choose **Restore JSON** in that build and select the saved file. Check the date and counts, then tap **Cancel**. Keep the file until you have verified the transfer.
3. In the destination build, choose **Restore JSON**, select that file and tap **Import solves**. Check the import summary and session counts. Both builds need the backup feature.

The versioned JSON contains timer sessions, archives, scrambles, results, move timestamps and analysis. Imports match sessions by name and mode. They preserve existing results and skip solves with the same timestamp, mode, scramble and elapsed time, even if a solve has since been archived. A failed database import rolls back the entire merge.

Backups are manual, unencrypted files. They exclude trainer attempts, algorithm sheets, cube connections and preferences. **Export CSV** creates a spreadsheet summary with raw times in milliseconds and a separate result column for penalties. Only JSON supports restore.

## iOS app

Safari has no Web Bluetooth, so the iOS version is a native app built with [Capacitor](https://capacitorjs.com).
It runs the same React code in a native shell and talks to the cube through CoreBluetooth
([@capacitor-community/bluetooth-le](https://github.com/capacitor-community/bluetooth-le)).
`src/lib/cube/native-bluetooth.ts` adapts that plugin to the slice of the Web Bluetooth API that btcube-web uses,
so cube protocols, scramble tracking and solve analysis are shared with the website.

On phones (the iOS app, or any browser narrower than 768px) the app uses a touch layout in `src/mobile`:
a tab bar (Timer, Solves, Trainer, Insights), a full-screen hold-to-start / tap-to-stop timer that keeps the screen awake,
and bottom sheets for the cube connection, sessions and trainer setup. The desktop layout is unchanged.

Requirements: macOS with Xcode 16 or newer (an Apple developer account is needed to install on a device).

```bash
bun install
bun run ios:sync   # build the web bundle with relative paths and copy it into ios/
bun run ios:open   # open the Xcode project, pick your team under Signing, then Run
```

`bun run ios:run` builds, syncs and launches on a connected device or simulator.
Bluetooth only works on a real device, not in the simulator.

Notes:

- The app keeps its own data (solves, sessions, alg attempts) on the device; it is not shared with the website.
- Cubes are found with the in-app scanner. QiYi cubes derive their MAC address from their name, GAN and MoYu cubes
  advertise it; if a cube doesn't, the app asks for it once and remembers it.
- The last cube reconnects automatically when the app launches or returns to the foreground.

