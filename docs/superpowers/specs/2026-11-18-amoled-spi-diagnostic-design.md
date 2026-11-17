# AMOLED SPI Diagnostic Design

## Goal

Make the existing TK0196M106 AMOLED display render the already designed Task screen UI. The current firmware boots successfully, but the panel remains black.

## Evidence

- The panel is TK0196M106 with a CO5300 controller, at 368 x 448 resolution.
- The current firmware starts LVGL and the panel component without a reported runtime error.
- The supplied vendor example uses single-line SPI for panel commands and pixel data. The current AMOLED build enables QSPI.
- The existing initialization command sequence matches the supplied vendor example, so this diagnostic changes the transport mode only.

## Design

Build and flash a diagnostic firmware that preserves the current AMOLED target, application, and LVGL UI. Change only the AMOLED bus configuration in `firmware/task-display/main/display.c` to use the vendor example's single-line SPI mode on SCK and D0, with the existing chip select, clock, and initialization sequence.

The screen contents remain the previously designed Task UI. Do not add a color-bar or solid-color screen, and do not change `main.c`, screen layout, copy, fonts, touch behavior, or task interactions.

## Validation

- Compile the ESP-IDF firmware for the AMOLED 368 x 448 target.
- Flash the build to the connected ESP32-S3 and confirm the flash hash.
- Read serial startup logs and check for panel or LVGL errors.
- Visually confirm that the existing Task UI appears on the display.
- If the display remains black, stop changing UI code and continue with reset timing, signal capture, and hardware-level diagnosis.

## Scope

This is a transport-mode diagnostic. The touch controller remains unsupported by the current application firmware and is not part of this change.
