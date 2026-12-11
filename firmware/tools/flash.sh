#!/usr/bin/env bash
# Builds firmware/echo_pod and flashes it to the Echo Pod (Seeed XIAO nRF52840) over USB-C.
#   bash firmware/tools/flash.sh            # finds the pod's COM port by itself
#   bash firmware/tools/flash.sh COM10      # or name it
#   bash firmware/tools/flash.sh --build    # compile only (no pod needed)
# Needs Arduino IDE 2 with the "Seeed nRF52 Boards" package (see firmware/README.md).
# The project path has a space, which breaks the ARM build, so the sketch is copied to a temp folder first.
set -e
SRC="$(cd "$(dirname "$0")/../echo_pod" && pwd)"
TMP="${TEMP:-/tmp}/echo_pod_build/echo_pod"
CLI="/c/Program Files/Arduino IDE/resources/app/lib/backend/resources/arduino-cli.exe"
CFG="$USERPROFILE/.arduinoIDE/arduino-cli.yaml"
FQBN=Seeeduino:nrf52:xiaonRF52840

rm -rf "$TMP"; mkdir -p "$TMP"; cp "$SRC/echo_pod.ino" "$TMP/"
echo "Compiling..."
"$CLI" compile --config-file "$CFG" --fqbn "$FQBN" --output-dir "$TMP/build" "$TMP" 2>&1 | grep -E "error|Sketch uses|Global variables" || true
[ -f "$TMP/build/echo_pod.ino.zip" ] || { echo "Build failed."; exit 1; }
[ "$1" = "--build" ] && { echo "Built: $TMP/build"; exit 0; }

PORT="$1"
if [ -z "$PORT" ]; then
  # Seeed's USB vendor id is 2886 (XIAO nRF52840: product 8044 running, 0044 in the bootloader).
  PORT=$(powershell -NoProfile -Command "(Get-CimInstance Win32_SerialPort | Where-Object { \$_.PNPDeviceID -match 'VID_2886' } | Select-Object -First 1).DeviceID" | tr -d '\r')
fi
[ -n "$PORT" ] || { echo "No Echo Pod on USB. Plug it in (or double-tap its RST button) and run again."; exit 1; }
echo "Flashing to $PORT..."
"$CLI" upload --config-file "$CFG" --fqbn "$FQBN" -p "$PORT" --input-dir "$TMP/build" "$TMP" 2>&1 | grep -E "Device programmed|rror|Upgrading|Activating" || true
