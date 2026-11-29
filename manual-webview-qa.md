# Manual Telegram WebView QA

Purpose: verify behavior that desktop/Android/iPhone Playwright emulation cannot fully confirm. This checklist is for a real Telegram Mini App session on physical devices.

## Test record

- Build / commit:
- App URL:
- Test date and local time:
- iPhone model / iOS version:
- Telegram iOS version:
- Android device / Android version:
- Telegram Android version:
- Tester:
- Result: PASS / FAIL / BLOCKED

Use a test account or a backed-up test dataset. Do not delete or overwrite personal injection records while testing. Record screenshots or a short screen recording for every failure, with private data obscured.

## 1. Safe area, notches and scrolling

1. Open the Mini App from the Telegram chat on the physical device.
2. Check the top title, bottom navigation, primary action and modal close controls against the status bar, Dynamic Island/notch and home indicator.
3. Scroll the catalogue, injection journal and chart to their ends; open and close a compound card and the injection modal.
4. Rotate the device where supported, then return to portrait.

Acceptance:
- No text, button or chart control is hidden behind system areas.
- No horizontal page scroll appears.
- Bottom navigation and modal controls remain reachable.
- Closing a modal restores a usable scroll position and focus/touch interaction.

## 2. Keyboard, viewport and diary form

1. Open the diary or injection form and focus each text/number field.
2. Show and hide the software keyboard; switch between numeric and text keyboard where available.
3. Scroll while the keyboard is open, dismiss it, and navigate back to the chart.

Acceptance:
- Focused fields remain visible and editable.
- The page does not jump to an unrelated position.
- The chart does not retain a stale height or become clipped after the keyboard closes.
- No modal is trapped behind the keyboard or system controls.

## 3. Chart pointer, slider and scrubbing

1. Open the history screen and select the chart tab.
2. Move the chart cursor slowly, quickly, and diagonally with one finger.
3. Start dragging on the slider, move beyond its visual track while keeping the finger down, and release outside the control.
4. Repeat after scrolling the page and after changing the visible date range.

Acceptance:
- The selected time and displayed concentration stay synchronized.
- The slider continues tracking while the pointer is captured, including movement outside the slider bounds.
- Releasing the finger always ends the interaction; no stuck dragging state remains.
- Vertical page scrolling remains possible when the gesture is not an intentional chart drag.

## 4. Rendering performance

1. On a lower-powered or older supported Android device, scrub across the full visible chart range for at least 15 seconds.
2. Repeat near dense clusters of injection events.
3. Switch compounds and date ranges, then scrub again.

Acceptance:
- No persistent freezing, severe lag or unresponsive controls.
- The cursor does not visibly drift away from the finger.
- The page remains interactive after rapid repeated movement.
- Any throttled redraw is visually smooth enough to track time accurately.

## 5. Offline and synchronization recovery

Use a test account with a backed-up dataset and a safe test record.

1. Open the Mini App online and wait for the sync status to settle.
2. Enable airplane mode, then make one harmless test-only change or add a clearly marked test record.
3. Observe the sync status; navigate between screens and reopen the app while still offline if the app supports it.
4. Restore the network and wait for synchronization to finish.
5. Confirm the test change appears once, with no duplicate record or unresolved endless spinner.
6. Confirm the app reports an error or pending state honestly while offline; do not interpret local persistence as confirmed cloud sync.

Acceptance:
- Offline use does not leave an endless “checking synchronization” state.
- Local changes remain available as pending/local data.
- Reconnection resumes synchronization and gives a final success or actionable error state.
- No duplicate injection record or silent overwrite appears.

## 6. Telegram BackButton and app lifecycle

1. Open a compound detail card, then an entry modal, then the chart.
2. Use Telegram's visible BackButton where present and the device back gesture/button where supported.
3. Background Telegram, return to the chat, and reopen the Mini App.

Acceptance:
- Back closes the topmost modal/detail before leaving the current screen.
- The Mini App does not unexpectedly close while a modal should be dismissed.
- Returning to the app does not lose saved records or leave the interface frozen.
- The Telegram chat remains accessible after closing the Mini App.

## Final result

| Section | iPhone | Android | Notes / evidence |
|---|---|---|---|
| Safe area and scrolling | PASS / FAIL / BLOCKED | PASS / FAIL / BLOCKED | |
| Keyboard and viewport | PASS / FAIL / BLOCKED | PASS / FAIL / BLOCKED | |
| Pointer and slider | PASS / FAIL / BLOCKED | PASS / FAIL / BLOCKED | |
| Rendering performance | PASS / FAIL / BLOCKED | PASS / FAIL / BLOCKED | |
| Offline / online sync | PASS / FAIL / BLOCKED | PASS / FAIL / BLOCKED | |
| Telegram BackButton | PASS / FAIL / BLOCKED | PASS / FAIL / BLOCKED | |

Do not mark physical-device QA as passed based only on Playwright browser profiles or desktop browser testing.
