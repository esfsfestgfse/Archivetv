# RealSignal Cast

A local casting companion exclusively for [RealSignal](https://esfsfestgfse.github.io/Archivetv/the_dial_desktop.html). Signal owns the channels, guide, program selection and Next behavior. The companion connects the selected display and plays the actual program Signal sends, including its current position when available.

## Start and connect

1. Install Node.js 22+ if needed, or use the existing Codex runtime on this PC. No package install or build is needed.
2. Double-click **Start RealSignal Cast.cmd**. Choose your Nest Hub or another Cast display from the device list.
3. Open RealSignal, press its **Cast** button, and choose **Connect to Nest Hub**. The companion defaults to `http://127.0.0.1:8787` when it runs on the same PC. If needed, enter the LAN address printed by the start script.
4. Keep the small casting window open while watching. Signal becomes the remote after the display reports ready. Browse/tune/Next in Signal; playback controls are also available on the display and companion.
5. Choose **End casting** to return to local playback. Closing the casting window also ends its connection.

Use **Browser Cast** in Signal for its original Chromecast connection instead. The local companion doesn't require Chrome's Cast discovery or an Android app. All standard Signal content discovery still happens inside Signal.

## Playback

Direct MP4/audio/HLS media uses the local streaming proxy. It preserves byte ranges and rewrites HLS playlists. Formats still depend on your display. Known public YouTube, Vimeo and OK embeds use the providers' own embedded players; a provider may restrict playback on Cast hardware, and embed runtimes without a clock cannot transfer a precise position. The companion does not download protected streams, bypass DRM, or replace subscription apps.

If the Nest Hub browser blocks autoplay, direct video/audio automatically switches to Google's native Cast player with the same program and resume position. Signal still owns channel selection and Next. In native playback, open the guide in Signal and use the companion or Signal remote; the custom on-screen guide belongs to the web player. Interactive channels without transferable media continue on the PC.

The PC must stay awake, and the display must be reachable on the home network. The receiver acknowledges actual playback rather than treating a send or page load as success. Program/session IDs prevent old load/ended events from advancing the new channel.

## Settings and troubleshooting

The current default display is `192.168.1.99` (Texas Tea RGS display). Use device discovery or enter a local IPv4 address. Device selection is saved in `data/settings.json`. End an active cast before switching displays.

The start script accepts `-Port 8787`, `-DeviceAddress ADDRESS`, and `-NoBrowser`. Stop the companion before changing the start-script options. A raw terminal start is `node server.cjs`. Environment variables `SIGNAL_CAST_PORT`, `SIGNAL_CAST_DEVICE`, `SIGNAL_CAST_ADDRESS`, and `SIGNAL_CAST_DATA_DIR` override defaults. For developing the Signal source, `SIGNAL_CAST_SOURCE` can point to the repository root and mounts its public assets under `/signal/`; production uses the published app.

If the small window is blocked, allow that user-initiated popup and press Connect again. The HTTPS app exchanges origin-checked messages with the local window; it never needs broad cross-origin control access. API writes reject other origins. Keep the companion on your home LAN rather than exposing its port publicly.

Run **Stop RealSignal Cast.ps1** to stop a process started by the launcher. It checks the recorded process path first. Source/media availability and hardware compatibility can vary. This is a Cast session, so Google Assistant, another cast, or a reboot can replace it; reconnect from Signal.

## Development

Run `node --test` in this folder, then from the repository root run `node scripts/test-nest-cast-sender.cjs`, `node scripts/check-cast-contract.js`, and `node scripts/test-cast-runtime.js`. HLS.js is pinned and bundled with its license under `public/vendor/`.
