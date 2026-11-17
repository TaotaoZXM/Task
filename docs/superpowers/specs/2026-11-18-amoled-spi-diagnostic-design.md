# AMOLED SPI Diagnostic Design

## Goal

Make the existing TK0196M106 AMOLED display render the already designed Task screen UI. The current firmware boots successfully, but the panel remains black.

## Evidence

- The panel is TK0196M106 with a CO5300 controller, at 368 x 448 resolution.
- The current firmware starts LVGL and the panel component without a reported runtime error.
- The generic TK0204 example uses an SPD2010 panel driver and its own initialization sequence, which does not match the CO5300 controller.
- The TK0196M106 reference uses single-line SPI for commands and QSPI for pixel data. The command opcode is 0x02; pixel writes use 0x32.
- The existing firmware uses the generic SPD2010 initialization sequence and brightness value, rather than the TK0196M106 sequence.

## Design

Build and flash a diagnostic firmware that preserves the current AMOLED target, application, and LVGL UI. In `firmware/task-display/main/display.c`, send the TK0196M106 CO5300 initialization sequence over single-line SPI and retain QSPI for pixel writes. Do not run the SPD2010 default initialization sequence.

The screen contents remain the previously designed Task UI. Do not add a color-bar or solid-color screen, and do not change `main.c`, screen layout, copy, fonts, touch behavior, or task interactions.

## Validation

- Compile the ESP-IDF firmware for the AMOLED 368 x 448 target.
- Flash the build to the connected ESP32-S3 and confirm the flash hash.
- Read serial startup logs and check for panel or LVGL errors.
- Visually confirm that the existing Task UI appears on the display.
- If the display remains black, keep the UI unchanged and continue with reset timing and signal-level diagnosis.

## Scope

This is a transport-mode diagnostic. The touch controller remains unsupported by the current application firmware and is not part of this change.
