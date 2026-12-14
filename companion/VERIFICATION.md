# Verification — 14 December 2026

Test device: Google Nest Hub, Texas Tea RGS display, Fuchsia Chrome 152. This is a casting companion; the device firmware has not been changed.

## Physical playback

- Signal-selected Archive video played through the web receiver with sound enabled, advancing time, decoded frames and 854×480 video.
- The Hub browser's physical-gesture requirement was reproduced during a resumed program. The automatic native Cast fallback then played the same Archive source with sound enabled.
- A repeat cast resumed ARCA EasyCare Certified 100 at Charlotte (1998) from Signal's 161.73-second offset; the native receiver advanced beyond 181 seconds without a physical tap.
- End casting returned the same program/source to Signal at the last confirmed position (92.90 seconds in the earlier session).
- Signal's guide opened during native playback and tuned CH 51, Super Bowl III: Jets vs Colts (1969). The native player advanced; companion pause/resume changed the physical receiver state.
- Closing or ending the popup invalidates its controller session. Reconnect uses a fresh popup navigation and nonce. Stale programs, controller leases and receiver launches are rejected.

## Automated checks

The companion, actual desktop/mobile sender IIFE, popup transport, guide, watching shell and YouTube/OK/Vimeo runtime suites pass. HTML syntax, the existing Cast protocol contract and simulated CAF runtime checks pass. The tests include resume metadata, native autoplay fallback, live-clock confirmation, stale reports, replacement media ownership and commands crossing channel changes.

Provider fixture tests simulate documented player events; they do not establish that every provider video plays on this Nest Hub. Archive video and native playback were physically tested. HLS support is implemented with bundled HLS.js and proxy rewriting; hardware codec and provider restrictions still apply.

## DashCast and complete-guide update

Version 1.0.1 keeps the DashCast player when autoplay requires a physical tap. Automatic native fallback is disabled in normal operation. Sender, bridge and display preserve all 289 guide entries, including channel 999. In a browser using the real display script and styles, the guide rendered all 289 rows; scrolling reached the maximum offset and made the final channel visible. Regression tests cover the full guide, final-channel tuning and remaining in DashCast after an autoplay-block report.
