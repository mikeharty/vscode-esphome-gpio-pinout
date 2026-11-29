#!/usr/bin/env node

import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const LOCK_PATH = path.join(REPO_ROOT, "scripts", "pinout-sources.lock.json");
const PINOUT_ROOT = path.join(REPO_ROOT, "media", "pinouts");

const SOURCE_DEFS = {
  // ESPHome builds ESP32 targets with the pioarduino fork, which is where new
  // variants (H2/P4/C5/C2) and their board definitions land.
  platformio_espressif32: {
    owner: "pioarduino",
    repo: "platform-espressif32",
    branch: "main",
  },
  platformio_espressif8266: {
    owner: "platformio",
    repo: "platform-espressif8266",
    branch: "develop",
  },
  wokwi_boards: {
    owner: "wokwi",
    repo: "wokwi-boards",
    branch: "main",
  },
  wippersnapper_boards: {
    owner: "adafruit",
    repo: "Wippersnapper_Boards",
    branch: "main",
  },
  libretiny: {
    owner: "libretiny-eu",
    repo: "libretiny",
    branch: "master",
  },
  esphome: {
    owner: "esphome",
    repo: "esphome",
    branch: "dev",
  },
  esp_pinout_studio: {
    owner: "FelixKunzJr",
    repo: "ESPPinoutWebsite",
    branch: "main",
  },
  circuitpython: {
    owner: "adafruit",
    repo: "circuitpython",
    branch: "main",
    files: [
      "ports/nordic/boards/feather_nrf52840_express/pins.c",
      "ports/nordic/boards/itsybitsy_nrf52840_express/pins.c",
      "ports/nordic/boards/Seeed_XIAO_nRF52840_Sense/pins.c",
    ],
  },
};

const EXTRA_TARGETS = [
  {
    id: "adafruit_feather_nrf52840",
    socRef: "nrf52840",
    displayName: "Adafruit Feather nRF52840 Express",
  },
  {
    id: "adafruit_itsybitsy_nrf52840",
    socRef: "nrf52840",
    displayName: "Adafruit ItsyBitsy nRF52840 Express",
  },
  {
    id: "xiao_ble",
    socRef: "nrf52840",
    displayName: "Seeed XIAO BLE",
  },
  {
    id: "nologo_esp32c3_super_mini",
    socRef: "esp32c3",
    displayName: "ESP32-C3 SuperMini",
  },
];

const WOKWI_EXPLICIT_MAP = {
  "arduino-nano-esp32": ["arduino_nano_esp32"],
  "esp32-c3-devkitm-1": ["esp32-c3-devkitm-1"],
  "esp32-c5-devkitc-1": ["esp32-c5-devkitc-1"],
  "esp32-c6-devkitc-1": ["esp32-c6-devkitc-1"],
  "esp32-c61-devkitc-1": ["esp32-c61-devkitc1", "esp32-c61-devkitc1-n8r2"],
  "esp32-h2-devkitm-1": ["esp32-h2-devkitm-1"],
  "esp32-p4-function-ev": ["esp32-p4-function-ev", "esp32-p4-evboard", "esp32-p4"],
  "esp32-s31-function-coreboard-1": ["esp32-s31-function-coreboard-1", "esp32-s31-coreboard-1"],
  "esp32-devkit-c-v4": ["az-delivery-devkit-v4"],
  "aitewinrobot-esp32c3-supermini": ["nologo_esp32c3_super_mini", "aitewinrobot-esp32c3-supermini"],
  "esp-01": ["esp01_1m", "esp01"],
  "franzininho-wifi": ["franzininho_wifi_esp32s2"],
  "m5stack-core-s3": ["m5stack-cores3"],
  "pi-pico": ["rpipico"],
  "wemos-lolin32-lite": ["lolin32_lite"],
  "esp32-cam": ["esp32cam"],
  "esp32-devkit-v1": ["esp32dev", "esp32doit-devkit-v1"],
  "esp32-s2-devkitm-1": ["esp32-s2-devkitm-1"],
  "esp32-s3-box": ["esp32s3box"],
  "esp32-s3-box-3": ["esp32s3box"],
  "esp32-s3-devkitc-1": ["esp32-s3-devkitc-1"],
  "pi-pico-w": ["rpipicow"],
  "wemos-s2-mini": ["lolin_s2_mini"],
  "xiao-esp32-c3": ["seeed_xiao_esp32c3"],
  "xiao-esp32-c6": ["seeed_xiao_esp32c6"],
  "xiao-esp32-s3": ["seeed_xiao_esp32s3"],
};

const WOKWI_DIR_PRIORITY = {
  "esp32-devkit-v1": 1,
  "mch2022-badge": 99,
  "esp32-s3-box": 1,
  "esp32-s3-box-3": 2,
};

const WIPPER_EXPLICIT_MAP = {
  "dfrobot-beetle-esp32c3": "dfrobot_beetle_esp32c3",
  "esp32c5-devkitc-1-n8r4": "esp32-c5-devkitc1-n8r4",
  "esp32s3-devkitc-1-n8": "esp32-s3-devkitc-1",
  "feather-esp32": "adafruit_feather_esp32_v2",
  "feather-esp32-v2": "adafruit_feather_esp32_v2",
  "feather-esp32s2": "adafruit_feather_esp32s2",
  "feather-esp32s2-reverse-tft": "adafruit_feather_esp32s2_reversetft",
  "feather-esp32s2-tft": "adafruit_feather_esp32s2_tft",
  "feather-esp32s3": "adafruit_feather_esp32s3",
  "feather-esp32s3-4mbflash-2mbpsram": "adafruit_feather_esp32s3",
  "feather-esp32s3-reverse-tft": "adafruit_feather_esp32s3_reversetft",
  "feather-esp32s3-tft": "adafruit_feather_esp32s3_tft",
  "feather-esp8266": "huzzah",
  funhouse: "adafruit_funhouse_esp32s2",
  "itsybitsy-esp32": "adafruit_itsybitsy_esp32",
  "qtpy-esp32": "adafruit_qtpy_esp32",
  "qtpy-esp32c3": "adafruit_qtpy_esp32c3",
  "qtpy-esp32s2": "adafruit_qtpy_esp32s2",
  "qtpy-esp32s3": "adafruit_qtpy_esp32s3_nopsram",
  "qtpy-esp32s3-n4r2": "adafruit_qtpy_esp32s3_n4r2",
  magtag: "adafruit_magtag29_esp32s2",
  metroesp32s2: "adafruit_metro_esp32s2",
  metroesp32s3: "adafruit_metro_esp32s3",
  "rpi-pico-w": "rpipicow",
  "rpi-pico-2w": "rpipico2w",
  "xiao-esp32s3": "seeed_xiao_esp32s3",
};

// Silkscreen/Arduino pin aliases shared by every ESP8266 board (mirrors
// esphome/components/esp8266/boards.py ESP8266_BASE_PINS).
const ESP8266_BASE_PIN_ALIASES = {
  A0: 17,
  SS: 15,
  MOSI: 13,
  MISO: 12,
  SCK: 14,
  SDA: 4,
  SCL: 5,
  RX: 3,
  TX: 1,
};

// Per-board silkscreen aliases (mirrors esphome/components/esp8266/boards.py
// ESP8266_BOARD_PINS). String values reference another board's table.
const ESP8266_BOARD_PIN_ALIASES = {
  d1: {
    D0: 3,
    D1: 1,
    D2: 16,
    D3: 5,
    D4: 4,
    D5: 14,
    D6: 12,
    D7: 13,
    D8: 0,
    D9: 2,
    D10: 15,
    D11: 13,
    D12: 14,
    D13: 14,
    D14: 4,
    D15: 5,
    LED: 2,
  },
  d1_mini: { D0: 16, D1: 5, D2: 4, D3: 0, D4: 2, D5: 14, D6: 12, D7: 13, D8: 15, LED: 2 },
  d1_mini_lite: "d1_mini",
  d1_mini_pro: "d1_mini",
  espduino: { LED: 16 },
  espectro: { LED: 15, BUTTON: 2 },
  espino: { LED: 2, LED_RED: 2, LED_GREEN: 4, LED_BLUE: 5, BUTTON: 0 },
  espinotee: { LED: 16 },
  espresso_lite_v1: { LED: 16 },
  espresso_lite_v2: { LED: 2 },
  heltec_wifi_kit_8: "d1_mini",
  huzzah: { LED: 0, LED_RED: 0, LED_BLUE: 2, D4: 4, D5: 5, D12: 12, D13: 13, D14: 14, D15: 15, D16: 16 },
  nodemcu: { D0: 16, D1: 5, D2: 4, D3: 0, D4: 2, D5: 14, D6: 12, D7: 13, D8: 15, D9: 3, D10: 1, LED: 16 },
  nodemcuv2: "nodemcu",
  oak: { P0: 2, P1: 5, P2: 0, P3: 3, P4: 1, P5: 4, P6: 15, P7: 13, P8: 12, P9: 14, P10: 16, P11: 17, LED: 5 },
  phoenix_v1: { LED: 16 },
  phoenix_v2: { LED: 2 },
  sparkfunBlynk: "thing",
  thing: { LED: 5, SDA: 2, SCL: 14 },
  thingdev: "thing",
  wifi_slot: { LED: 2 },
  wifiduino: {
    D0: 3,
    D1: 1,
    D2: 2,
    D3: 0,
    D4: 4,
    D5: 5,
    D6: 16,
    D7: 14,
    D8: 12,
    D9: 13,
    D10: 15,
    D11: 13,
    D12: 12,
    D13: 14,
  },
  wifinfo: { LED: 12, D0: 16, D1: 5, D2: 4, D3: 0, D4: 2, D5: 14, D6: 12, D7: 13, D8: 15, D9: 3, D10: 1 },
  wio_link: { LED: 2, GROVE: 15, D0: 14, D1: 12, D2: 13, BUTTON: 0 },
  wio_node: { LED: 2, GROVE: 15, D0: 3, D1: 5, BUTTON: 0 },
  xinabox_cw01: { SDA: 2, SCL: 14, LED: 5, LED_RED: 12, LED_GREEN: 13 },
};

function resolveEsp8266BoardAliases(boardId) {
  let entry = ESP8266_BOARD_PIN_ALIASES[boardId];
  while (typeof entry === "string") entry = ESP8266_BOARD_PIN_ALIASES[entry];
  return entry && Object.keys(entry).length ? entry : null;
}

function pinLabelsFromAliases(aliases, allowedGpios = null) {
  if (!aliases) return null;
  const allowed = allowedGpios ? new Set(allowedGpios) : null;

  function priority(name) {
    if (/^D\d+$/i.test(name)) return 0;
    if (/^A\d+$/i.test(name)) return 1;
    if (/^(LED|LED_BUILTIN|NEOPIXEL|PIN_NEOPIXEL|BUTTON|BOOT|SWITCH)$/i.test(name)) return 2;
    if (/^(RX\d*|TX\d*|SDA\d*|SCL\d*|SS|MOSI|MISO|SCK)$/i.test(name)) return 3;
    return 4;
  }

  const entries = Object.entries(aliases)
    .filter(([, gpio]) => Number.isFinite(gpio) && (!allowed || allowed.has(gpio)))
    .map(([name, gpio]) => ({
      name: name.toUpperCase(),
      gpio,
      priority: priority(name),
      sortValue: Number(name.match(/\d+/)?.[0] ?? 0),
    }))
    .sort((a, b) => a.priority - b.priority || a.sortValue - b.sortValue || a.name.localeCompare(b.name));

  const labels = {};
  for (const { name, gpio } of entries) {
    if (!(gpio in labels)) labels[gpio] = name;
  }
  return Object.keys(labels).length ? labels : null;
}

function pinAliasesFromPins(pins) {
  const aliases = {};
  for (const pin of pins || []) {
    if (!pin || pin.gpio == null || !pin.label) continue;
    const label = String(pin.label).trim().toUpperCase();
    if (
      !/^(?:D\d+|A\d+|P\d+|PA_?\d+|PB_?\d+|LED[A-Z0-9_]*|RX\d*|TX\d*|SDA\d*|SCL\d*|SS|MOSI|MISO|SCK|BUTTON[A-Z0-9_]*|GROVE|VP|VN)$/.test(
        label,
      )
    ) {
      continue;
    }
    if (!(label in aliases)) aliases[label] = pin.gpio;
  }
  return Object.keys(aliases).length ? aliases : null;
}

function filterAliases(aliases, gpios) {
  const allowed = new Set(gpios);
  const filtered = {};
  for (const [name, gpio] of Object.entries(aliases || {})) {
    if (allowed.has(gpio)) filtered[name] = gpio;
  }
  return Object.keys(filtered).length ? filtered : null;
}

function mergePinMaps(...maps) {
  const result = {};
  for (const map of maps) {
    for (const [gpio, values] of Object.entries(map || {})) {
      const list = Array.isArray(values) ? values : [values];
      result[gpio] = [...new Set([...(result[gpio] || []), ...list.filter(Boolean).map(String)])];
    }
  }
  return Object.keys(result).length ? result : undefined;
}

// ESPHome LibreTiny families we render (LN882H exists upstream but is not an
// ESPHome platform).
const LIBRETINY_MCU_SOC = {
  bk7231n: "bk72xx",
  bk7231t: "bk72xx",
  bk7231q: "bk72xx",
  bk7238: "bk72xx",
  bk7251: "bk72xx",
  bk7252: "bk72xx",
  rtl8710bn: "rtl8710b",
  rtl8710bx: "rtl8710b",
  rtl8720cf: "rtl8720c",
  rtl8720cm: "rtl8720c",
};

function makePinLabels(gpios, format) {
  const labels = {};
  for (const gpio of gpios) labels[gpio] = format(gpio);
  return labels;
}

const BK72XX_GPIOS = [0, 1, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 20, 21, 22, 23, 24, 26, 28];
const RTL8710B_GPIOS = [0, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 18, 19, 22, 23, 29, 30];
const RTL8720C_GPIOS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23];

const SOC_DATA = {
  esp32: {
    id: "esp32",
    variant: "esp32",
    kind: "soc-grid",
    displayName: "ESP32 (SoC pin grid)",
    gpios: [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36,
      37, 38, 39,
    ],
    pinIssues: [
      {
        gpios: [0, 2, 5, 12, 15],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpioRange: [6, 11],
        severity: "danger",
        text: "Connected to internal SPI flash; not usable as GPIO.",
      },
      {
        gpios: [16, 17],
        severity: "danger",
        text: "Used by PSRAM (CS/CLK) — not usable while PSRAM is enabled.",
        when: {
          psramModeIncludes: "quad",
        },
      },
      {
        gpios: [16, 17],
        severity: "info",
        text: "Used by PSRAM on WROVER modules; fine as GPIO on WROOM (no PSRAM).",
        when: {
          psramModeExcludes: "quad",
        },
      },
      {
        gpioRange: [34, 39],
        severity: "warn",
        text: "Input-only pins; no internal pull-up/pull-down.",
      },
    ],
  },
  esp32s2: {
    id: "esp32s2",
    variant: "esp32s2",
    kind: "soc-grid",
    displayName: "ESP32-S2 (SoC pin grid)",
    gpios: [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 26, 27, 28, 29, 30, 31, 32, 33, 34,
      35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46,
    ],
    pinIssues: [
      {
        gpios: [0, 45, 46],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpioRange: [26, 32],
        severity: "warn",
        text: "Often used for flash/PSRAM on modules; avoid for general GPIO.",
      },
      {
        gpios: [39, 40, 41, 42],
        severity: "info",
        text: "Often used for JTAG by default.",
      },
    ],
  },
  esp32s3: {
    id: "esp32s3",
    variant: "esp32s3",
    kind: "soc-grid",
    displayName: "ESP32-S3 (SoC pin grid)",
    gpios: [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 26, 27, 28, 29, 30, 31, 32, 33, 34,
      35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48,
    ],
    pinIssues: [
      {
        gpios: [0, 3, 45, 46],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpioRange: [26, 32],
        severity: "warn",
        text: "Often used for flash/PSRAM on modules; avoid for general GPIO.",
      },
      {
        gpioRange: [33, 37],
        severity: "danger",
        text: "Octal flash/PSRAM commonly uses GPIO33 to GPIO37; treat as reserved on many modules.",
        when: {
          psramModeIncludes: "octal",
        },
      },
      {
        gpioRange: [33, 37],
        severity: "warn",
        text: "GPIO33 to GPIO37 often tied to flash/PSRAM depending on module.",
        when: {
          psramModeExcludes: "octal",
        },
      },
      {
        gpios: [19, 20],
        severity: "warn",
        text: "USB-JTAG default; repurposing may disable USB-JTAG.",
      },
    ],
  },
  esp32c3: {
    id: "esp32c3",
    variant: "esp32c3",
    kind: "soc-grid",
    displayName: "ESP32-C3 (SoC pin grid)",
    gpios: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    pinIssues: [
      {
        gpios: [2, 8, 9],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpioRange: [12, 17],
        severity: "warn",
        text: "Often connected to flash by default on modules.",
      },
      {
        gpios: [18, 19],
        severity: "warn",
        text: "USB-JTAG default; repurposing may disable USB-JTAG.",
      },
    ],
  },
  esp32c6: {
    id: "esp32c6",
    variant: "esp32c6",
    kind: "soc-grid",
    displayName: "ESP32-C6 (SoC pin grid)",
    gpios: [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
    ],
    pinIssues: [
      {
        gpios: [4, 5, 8, 9, 15],
        severity: "danger",
        text: "Likely strapping pin on ESP32-C6; keep external circuits boot-safe.",
      },
      {
        gpioRange: [24, 30],
        severity: "warn",
        text: "Usually connected to SPI flash on modules; avoid for general GPIO.",
      },
      {
        gpios: [12, 13],
        severity: "warn",
        text: "USB-JTAG default; repurposing may disable USB-JTAG.",
      },
    ],
  },
  esp32c61: {
    id: "esp32c61",
    variant: "esp32c61",
    kind: "soc-grid",
    displayName: "ESP32-C61 (SoC pin grid)",
    gpios: Array.from({ length: 30 }, (_, i) => i),
    pinIssues: [
      {
        gpios: [7, 8, 9],
        severity: "danger",
        text: "Strapping pin (can affect boot mode or the JTAG signal source).",
      },
      {
        gpios: [14, 15, 16, 17, 19, 20, 21],
        severity: "danger",
        text: "Usually connected to SPI flash/PSRAM; avoid for general GPIO.",
      },
      {
        gpios: [12, 13],
        severity: "warn",
        text: "USB Serial/JTAG default; repurposing may disable USB flashing and debugging.",
      },
    ],
  },
  esp32c2: {
    id: "esp32c2",
    variant: "esp32c2",
    kind: "soc-grid",
    displayName: "ESP32-C2 (SoC pin grid)",
    gpios: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    pinIssues: [
      {
        gpios: [8, 9],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpioRange: [12, 17],
        severity: "danger",
        text: "Usually connected to SPI flash; avoid for general GPIO.",
      },
      {
        gpioRange: [0, 4],
        severity: "info",
        text: "ADC-capable pin (ADC1).",
      },
    ],
  },
  esp32c5: {
    id: "esp32c5",
    variant: "esp32c5",
    kind: "soc-grid",
    displayName: "ESP32-C5 (SoC pin grid)",
    gpios: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28],
    pinIssues: [
      {
        gpios: [2, 7, 25, 27, 28],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpioRange: [16, 22],
        severity: "danger",
        text: "Usually reserved for SPI flash/PSRAM; avoid for general GPIO.",
      },
      {
        gpios: [13, 14],
        severity: "warn",
        text: "USB-JTAG default; repurposing may disable USB-JTAG.",
      },
    ],
  },
  esp32h2: {
    id: "esp32h2",
    variant: "esp32h2",
    kind: "soc-grid",
    displayName: "ESP32-H2 (SoC pin grid)",
    gpios: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27],
    pinIssues: [
      {
        gpios: [2, 3, 8, 9, 25],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpioRange: [15, 21],
        severity: "danger",
        text: "Usually connected to SPI flash; avoid for general GPIO.",
      },
      {
        gpios: [26, 27],
        severity: "warn",
        text: "USB-JTAG default; repurposing may disable USB-JTAG.",
      },
      {
        gpioRange: [1, 5],
        severity: "info",
        text: "ADC-capable pin (ADC1).",
      },
    ],
  },
  esp32p4: {
    id: "esp32p4",
    variant: "esp32p4",
    kind: "soc-grid",
    displayName: "ESP32-P4 (SoC pin grid)",
    gpios: Array.from({ length: 55 }, (_, i) => i),
    pinIssues: [
      {
        gpioRange: [34, 38],
        severity: "danger",
        text: "Strapping pin (can affect boot mode).",
      },
      {
        gpios: [24, 25],
        severity: "warn",
        text: "USB-JTAG default; repurposing may disable USB-JTAG.",
      },
    ],
  },
  esp32s31: {
    id: "esp32s31",
    variant: "esp32s31",
    kind: "soc-grid",
    displayName: "ESP32-S31 (SoC pin grid)",
    gpios: Array.from({ length: 62 }, (_, i) => i).filter((gpio) => ![29, 41].includes(gpio)),
    pinIssues: [
      {
        gpios: [36, 37, 60, 61],
        severity: "danger",
        text: "Strapping pin (controls boot mode, JTAG source, or flash voltage).",
      },
      {
        gpios: [26, 27, 28, 30, 31, 32],
        severity: "danger",
        text: "Reserved for the SPI flash interface; not usable as GPIO.",
      },
      {
        gpios: [33, 34],
        severity: "warn",
        text: "USB Serial/JTAG default; repurposing may disable USB flashing and debugging.",
      },
    ],
  },
  esp8266: {
    id: "esp8266",
    variant: "esp8266",
    kind: "soc-grid",
    displayName: "ESP8266 (SoC pin grid)",
    gpios: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    pinIssues: [
      {
        gpios: [0, 2, 15],
        severity: "danger",
        text: "Boot strapping pin; keep external pull state boot-safe.",
      },
      {
        gpioRange: [6, 11],
        severity: "danger",
        text: "Connected to SPI flash interface; avoid for external GPIO use.",
      },
      {
        gpios: [1, 3],
        severity: "info",
        text: "Default UART TX/RX pins used for serial logging/flashing.",
      },
      {
        gpios: [17],
        severity: "warn",
        text: "ADC-only pin (TOUT); cannot be used as digital GPIO.",
      },
    ],
    pinAliases: ESP8266_BASE_PIN_ALIASES,
  },
  nrf52840: {
    id: "nrf52840",
    variant: "nrf52840",
    kind: "soc-grid",
    displayName: "nRF52840 (SoC pin grid)",
    gpios: Array.from({ length: 48 }, (_, i) => i),
  },
  rp2040: {
    id: "rp2040",
    variant: "rp2040",
    kind: "soc-grid",
    displayName: "RP2040 (SoC pin grid)",
    gpios: Array.from({ length: 30 }, (_, i) => i),
  },
  rp2350: {
    id: "rp2350",
    variant: "rp2350",
    kind: "soc-grid",
    displayName: "RP2350/RP2354 (SoC pin grid)",
    gpios: Array.from({ length: 48 }, (_, i) => i),
    pinIssues: [
      {
        gpioRange: [30, 47],
        severity: "info",
        text: "Available only on RP2350B/RP2354B packages; RP2350A/RP2354A boards such as Pico 2 expose GPIO0 to GPIO29.",
      },
    ],
  },
  bk72xx: {
    id: "bk72xx",
    variant: "bk72xx",
    kind: "soc-grid",
    displayName: "Beken BK7231 (SoC pin grid)",
    gpios: BK72XX_GPIOS,
    pinLabels: makePinLabels(BK72XX_GPIOS, (gpio) => `P${gpio}`),
    pinIssues: [
      {
        gpios: [10, 11],
        severity: "warn",
        text: "UART1 (P10 RX1 / P11 TX1) — used for serial flashing of the module.",
      },
      {
        gpios: [0, 1],
        severity: "info",
        text: "UART2 (P0 TX2 / P1 RX2) — default LibreTiny log output.",
      },
      {
        gpios: [20, 21, 22, 23],
        severity: "warn",
        text: "JTAG / SPI flash programming interface; often unavailable on modules.",
      },
      {
        gpios: [23],
        severity: "info",
        text: "ADC input (ADC3) — the only analog-capable pin on BK7231.",
      },
      {
        gpios: [6, 7, 8, 9, 24, 26],
        severity: "info",
        text: "PWM-capable pin (PWM0-PWM5).",
      },
    ],
  },
  rtl8710b: {
    id: "rtl8710b",
    variant: "rtl87xx",
    kind: "soc-grid",
    displayName: "Realtek RTL8710B (AmebaZ, SoC pin grid)",
    gpios: RTL8710B_GPIOS,
    pinLabels: makePinLabels(RTL8710B_GPIOS, (gpio) => `PA${String(gpio).padStart(2, "0")}`),
    pinIssues: [
      {
        gpios: [6, 7, 8, 9, 10, 11],
        severity: "danger",
        text: "Wired to the SPI flash (FCS/FSCK/FD0-FD3); not usable as GPIO on modules.",
      },
      {
        gpios: [29, 30],
        severity: "warn",
        text: "UART2 (PA29 RX2 / PA30 TX2) — log output and serial flashing.",
      },
      {
        gpios: [14, 15],
        severity: "warn",
        text: "SWD debug pins (PA14 CLK / PA15 DIO).",
      },
      {
        gpios: [18, 23],
        severity: "info",
        text: "UART0 (PA18 RX0 / PA23 TX0).",
      },
      {
        gpios: [19],
        severity: "info",
        text: "ADC input (ADC1) — analog-capable pin.",
      },
    ],
  },
  rtl8720c: {
    id: "rtl8720c",
    variant: "rtl87xx",
    kind: "soc-grid",
    displayName: "Realtek RTL8720C (AmebaZ2, SoC pin grid)",
    gpios: RTL8720C_GPIOS,
    pinLabels: makePinLabels(RTL8720C_GPIOS, (gpio) => `PA${String(gpio).padStart(2, "0")}`),
    pinIssues: [
      {
        gpios: [7, 8, 9, 10, 11, 12],
        severity: "danger",
        text: "Wired to the SPI flash (FCS/FSCK/FD0-FD3); not usable as GPIO on modules.",
      },
      {
        gpios: [0, 1],
        severity: "warn",
        text: "SWD debug pins (PA00 CLK / PA01 DIO), used when flashing via SWD.",
      },
      {
        gpios: [13, 14],
        severity: "info",
        text: "UART0 (PA13 RX0 / PA14 TX0) — common download/log UART.",
      },
    ],
  },
};

const SOC_GPIOS = Object.fromEntries(Object.entries(SOC_DATA).map(([k, v]) => [k, new Set(v.gpios)]));

function parseMode(argv) {
  const modeArgIndex = argv.indexOf("--mode");
  if (modeArgIndex >= 0 && argv[modeArgIndex + 1]) {
    return argv[modeArgIndex + 1];
  }
  return "build";
}

function jsonHeaders() {
  return {
    "User-Agent": "esphome-gpio-pinout-sync",
    Accept: "application/vnd.github+json",
  };
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: jsonHeaders() });
  if (!res.ok) {
    throw new Error(`Failed request (${res.status}) for ${url}`);
  }
  return res.json();
}

async function downloadToFile(url, filePath) {
  const res = await fetch(url, { headers: jsonHeaders() });
  if (!res.ok) {
    throw new Error(`Failed download (${res.status}) for ${url}`);
  }
  const arr = new Uint8Array(await res.arrayBuffer());
  await fs.writeFile(filePath, arr);
}

function stableSortObject(input) {
  const out = {};
  for (const key of Object.keys(input).sort()) {
    out[key] = input[key];
  }
  return out;
}

async function writeJson(filePath, obj) {
  const text = `${JSON.stringify(obj, null, 2)}\n`;
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, text, "utf8");
}

async function clearDir(dirPath) {
  await fs.rm(dirPath, { recursive: true, force: true });
  await fs.mkdir(dirPath, { recursive: true });
}

function readJsonFileSyncSafe(filePath) {
  try {
    return JSON.parse(fsSync.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

async function loadLock() {
  const lockText = await fs.readFile(LOCK_PATH, "utf8");
  const lock = JSON.parse(lockText);
  if (!lock?.sources) {
    throw new Error(`Invalid lock file: ${LOCK_PATH}`);
  }
  return lock;
}

async function updateLock() {
  const sources = {};

  for (const [key, src] of Object.entries(SOURCE_DEFS)) {
    const commit = await fetchJson(`https://api.github.com/repos/${src.owner}/${src.repo}/commits/${src.branch}`);

    sources[key] = {
      owner: src.owner,
      repo: src.repo,
      branch: src.branch,
      commit: commit.sha,
    };
  }

  const lock = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    sources: stableSortObject(sources),
  };

  await writeJson(LOCK_PATH, lock);
  return lock;
}

function stripJsonComments(text) {
  let out = "";
  let inString = false;
  let stringChar = "";
  let escape = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        out += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (inString) {
      out += ch;
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === "\\") {
        escape = true;
        continue;
      }
      if (ch === stringChar) {
        inString = false;
        stringChar = "";
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = true;
      stringChar = ch;
      out += ch;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 1;
      continue;
    }

    out += ch;
  }

  return out;
}

async function extractTarball(archivePath, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  await execFileAsync("tar", ["-xzf", archivePath, "-C", outDir]);
  const entries = await fs.readdir(outDir, { withFileTypes: true });
  const dirs = entries.filter((entry) => entry.isDirectory());
  if (!dirs.length) {
    throw new Error(`No extracted directory found in ${outDir}`);
  }
  return path.join(outDir, dirs[0].name);
}

async function fetchSourceTrees(lock, workDir) {
  const sources = {};

  for (const [key, src] of Object.entries(lock.sources)) {
    const sourceDef = SOURCE_DEFS[key] || {};
    let treePath;
    if (Array.isArray(sourceDef.files)) {
      treePath = path.join(workDir, `${key}-src`);
      await fs.mkdir(treePath, { recursive: true });
      await Promise.all(
        sourceDef.files.map(async (relPath) => {
          const outPath = path.join(treePath, relPath);
          await fs.mkdir(path.dirname(outPath), { recursive: true });
          await downloadToFile(
            `https://raw.githubusercontent.com/${src.owner}/${src.repo}/${src.commit}/${relPath}`,
            outPath,
          );
        }),
      );
    } else {
      const archivePath = path.join(workDir, `${key}.tgz`);
      const extractRoot = path.join(workDir, `${key}-src`);
      const url = `https://codeload.github.com/${src.owner}/${src.repo}/tar.gz/${src.commit}`;
      await downloadToFile(url, archivePath);
      treePath = await extractTarball(archivePath, extractRoot);
    }

    sources[key] = {
      ...src,
      treePath,
    };
  }

  return sources;
}

function parsePythonAssignment(text, assignmentName) {
  const marker = new RegExp(`^\\s*${assignmentName}\\s*=\\s*`, "m");
  const match = marker.exec(text);
  if (!match) return null;

  let pos = match.index + match[0].length;
  const length = text.length;

  function skipSpace() {
    while (pos < length) {
      if (/\s/.test(text[pos])) {
        pos += 1;
        continue;
      }
      if (text[pos] === "#") {
        const lineEnd = text.indexOf("\n", pos);
        pos = lineEnd === -1 ? length : lineEnd + 1;
        continue;
      }
      break;
    }
  }

  function parseString() {
    const quote = text[pos++];
    let value = "";
    while (pos < length) {
      const char = text[pos++];
      if (char === quote) return value;
      if (char !== "\\") {
        value += char;
        continue;
      }
      if (pos >= length) break;
      const escaped = text[pos++];
      const escapes = { n: "\n", r: "\r", t: "\t" };
      value += escapes[escaped] ?? escaped;
    }
    throw new Error(`Unterminated string while parsing ${assignmentName}`);
  }

  function parseValue() {
    skipSpace();
    const char = text[pos];
    if (char === "'" || char === '"') return parseString();
    if (char === "{") return parseDict();
    if (char === "[" || char === "(") return parseList(char);

    const numberMatch = text.slice(pos).match(/^-?\d+(?:\.\d+)?/);
    if (numberMatch) {
      pos += numberMatch[0].length;
      return numberMatch[0].includes(".") ? Number(numberMatch[0]) : parseInt(numberMatch[0], 10);
    }

    const identMatch = text.slice(pos).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
    if (identMatch) {
      pos += identMatch[0].length;
      if (identMatch[0] === "True") return true;
      if (identMatch[0] === "False") return false;
      if (identMatch[0] === "None") return null;
      return identMatch[0];
    }

    throw new Error(`Unexpected Python literal near "${text.slice(pos, pos + 20)}" in ${assignmentName}`);
  }

  function parseList(opening) {
    pos += 1;
    const closing = opening === "[" ? "]" : ")";
    const items = [];
    skipSpace();
    if (text[pos] === closing) {
      pos += 1;
      return items;
    }
    while (pos < length) {
      items.push(parseValue());
      skipSpace();
      if (text[pos] === ",") {
        pos += 1;
        skipSpace();
        if (text[pos] === closing) {
          pos += 1;
          return items;
        }
        continue;
      }
      if (text[pos] === closing) {
        pos += 1;
        return items;
      }
      throw new Error(`Expected list separator while parsing ${assignmentName}`);
    }
    throw new Error(`Unterminated list while parsing ${assignmentName}`);
  }

  function parseDict() {
    pos += 1;
    const result = {};
    skipSpace();
    if (text[pos] === "}") {
      pos += 1;
      return result;
    }
    while (pos < length) {
      const key = parseValue();
      skipSpace();
      if (text[pos] !== ":") throw new Error(`Expected dict separator while parsing ${assignmentName}`);
      pos += 1;
      result[String(key)] = parseValue();
      skipSpace();
      if (text[pos] === ",") {
        pos += 1;
        skipSpace();
        if (text[pos] === "}") {
          pos += 1;
          return result;
        }
        continue;
      }
      if (text[pos] === "}") {
        pos += 1;
        return result;
      }
      throw new Error(`Expected dict separator while parsing ${assignmentName}`);
    }
    throw new Error(`Unterminated dict while parsing ${assignmentName}`);
  }

  return parseValue();
}

async function loadEsphomeBoardCatalog(treePath) {
  const esp32Path = path.join(treePath, "esphome", "components", "esp32", "boards.py");
  const rp2Path = path.join(treePath, "esphome", "components", "rp2", "boards.py");
  const [esp32Text, rp2Text] = await Promise.all([fs.readFile(esp32Path, "utf8"), fs.readFile(rp2Path, "utf8")]);

  const esp32Boards = parsePythonAssignment(esp32Text, "BOARDS") || {};
  const esp32BasePins = parsePythonAssignment(esp32Text, "ESP32_BASE_PINS") || {};
  const esp32BoardPins = parsePythonAssignment(esp32Text, "ESP32_BOARD_PINS") || {};
  const rp2Boards = parsePythonAssignment(rp2Text, "BOARDS") || {};
  const rp2BoardPins = parsePythonAssignment(rp2Text, "RP2_BOARD_PINS") || {};

  return { esp32Boards, esp32BasePins, esp32BoardPins, rp2Boards, rp2BoardPins };
}

function mapMcuToSocRef(mcu) {
  const normalized = String(mcu || "")
    .toLowerCase()
    .replaceAll("-", "");
  const mapping = {
    esp32: "esp32",
    esp32s2: "esp32s2",
    esp32s3: "esp32s3",
    esp32c2: "esp32c2",
    esp32c3: "esp32c3",
    esp32c5: "esp32c5",
    esp32c6: "esp32c6",
    esp32c61: "esp32c61",
    esp32h2: "esp32h2",
    esp32p4: "esp32p4",
    esp32s31: "esp32s31",
    esp8266: "esp8266",
    nrf52840: "nrf52840",
    rp2040: "rp2040",
    rp2350: "rp2350",
  };
  return mapping[normalized] || null;
}

function parsePioBoardIdFromFqbn(fqbn) {
  const text = String(fqbn || "").trim();
  if (!text) return null;
  const parts = text.split(":");
  if (parts.length < 3) return null;
  return parts[2];
}

function parseCircuitPythonPins(text) {
  const pinAliases = {};
  for (const line of text.split("\n")) {
    if (!line.includes("MP_ROM_QSTR") || !line.includes("MP_ROM_PTR")) continue;
    const aliasMatch = line.match(/MP_ROM_QSTR\(MP_QSTR_([A-Za-z0-9_]+)\)/);
    const gpioMatch = line.match(/&pin_GPIO(\d+)/);
    const nrfMatch = line.match(/&pin_P([01])_(\d+)/);
    const gpio = gpioMatch ? Number(gpioMatch[1]) : nrfMatch ? Number(nrfMatch[1]) * 32 + Number(nrfMatch[2]) : null;
    if (!aliasMatch || gpio == null) continue;
    pinAliases[aliasMatch[1].toUpperCase()] = gpio;
  }
  return pinAliases;
}

function parseEspGpioToolYaml(text) {
  const pinCapabilities = {};
  const pinNotes = {};
  const gpioMatch = text.indexOf("\ngpio:");
  const gpioText = gpioMatch === -1 ? text : text.slice(gpioMatch);

  for (const line of gpioText.split("\n")) {
    const match = line.match(/^\s{2}(\d+):\s*\{(.*)\}\s*$/);
    if (!match) continue;
    const gpio = Number(match[1]);
    const body = match[2];
    const functionsMatch = body.match(/functions:\s*\[([^\]]*)\]/);
    const functions = functionsMatch
      ? functionsMatch[1]
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean)
      : [];
    const capabilities = [...functions];
    if (/\brtc:\s*true\b/.test(body)) capabilities.push("RTC");
    if (/\bstrapping:/.test(body)) capabilities.push("Strapping");
    if (capabilities.length) pinCapabilities[gpio] = [...new Set(capabilities)];

    const notes = [];
    const powerDomain = body.match(/\bpower_domain:\s*([^,}]+)/);
    if (powerDomain) notes.push(`Power domain: ${powerDomain[1].trim()}.`);
    const strapping = body.match(/\bstrapping:\s*([^,}]+)/);
    if (strapping) notes.push(`Boot role: ${strapping[1].trim()}.`);
    const atReset = body.match(/\bat_reset:\s*([^,}]+)/);
    if (atReset) notes.push(`Reset state: ${atReset[1].trim()}.`);
    if (/\brtc:\s*true\b/.test(body)) notes.push("Available in the RTC low-power domain.");
    if (notes.length) pinNotes[gpio] = notes;
  }

  return { pinCapabilities, pinNotes };
}

const ESP_PINOUT_BOARD_MAP = {
  "d1-mini": ["d1_mini"],
  "esp32-c3-supermini": ["nologo_esp32c3_super_mini"],
  "esp32-c6-supermini": ["makergo_esp32c6_supermini"],
  "esp32-devkitv1": ["esp32dev", "esp32doit-devkit-v1"],
  "lolin-c3-mini": ["lolin_c3_mini"],
  "lolin-d32-pro": ["lolin_d32_pro"],
  "lolin-d32": ["lolin_d32"],
  "lolin-s2-mini": ["lolin_s2_mini"],
  "lolin-s3-mini": ["lolin_s3_mini"],
  "nodemcu-v1": ["nodemcuv2"],
  "xiao-esp32c3": ["seeed_xiao_esp32c3"],
  "xiao-esp32c6": ["seeed_xiao_esp32c6"],
  "xiao-esp32s3": ["seeed_xiao_esp32s3"],
};

function boardSpecPinType(label) {
  const upper = String(label || "").toUpperCase();
  if (/^GND/.test(upper)) return "ground";
  if (/^(?:3V3|5V|VBUS|VIN|VCC)/.test(upper)) return "power";
  if (/^(?:EN|RST|RESET|CHIP_PU)$/.test(upper)) return "reset";
  return "other";
}

function boardSpecToDefinition(spec, boardId, socRef, provenance) {
  const headers = [];
  let headerNo = 0;
  const overrides = spec.overrides || {};
  for (const side of ["left", "right", "top", "bottom"]) {
    const pads = spec.headers?.[side];
    if (!Array.isArray(pads) || !pads.length) continue;
    headers.push({
      side,
      name: side[0].toUpperCase() + side.slice(1),
      pins: pads.map((pad) => ({
        headerNo: ++headerNo,
        label: pad.label || (pad.gpio != null ? overrides[String(pad.gpio)]?.label || `GPIO${pad.gpio}` : "NC"),
        gpio: pad.gpio ?? null,
        type: pad.gpio != null ? "gpio" : boardSpecPinType(pad.label),
      })),
    });
  }
  if (!headers.length) return null;

  const pinAliases = {};
  for (const [gpio, override] of Object.entries(spec.overrides || {})) {
    if (override?.label) pinAliases[override.label.toUpperCase()] = Number(gpio);
  }
  const pinNotes = {};
  for (const [gpio, override] of Object.entries(spec.overrides || {})) {
    if (override?.note) pinNotes[gpio] = [override.note];
  }
  return {
    id: boardId,
    displayName: spec.name || boardId,
    kind: "header-board",
    socRef,
    headers,
    ...(Object.keys(pinAliases).length ? { pinAliases } : {}),
    ...(Object.keys(pinAliases).length ? { pinLabels: pinLabelsFromAliases(pinAliases) } : {}),
    ...(Object.keys(pinAliases).length ? { labelKind: "board-api" } : {}),
    availability: "board",
    ...(Object.keys(pinNotes).length ? { pinNotes } : {}),
    notes: spec.notes || [],
    provenance,
    references: [
      {
        label: "ESP32 Pinout Studio",
        url: `https://esp32pin.com/${spec.id}`,
      },
    ],
  };
}

async function loadEspPinoutStudioData(treePath) {
  const boardsDir = path.join(treePath, "contrib", "boards");
  const boards = [];
  for (const entry of await fs.readdir(boardsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".board.json") || entry.name === "example.board.json") continue;
    boards.push(JSON.parse(await fs.readFile(path.join(boardsDir, entry.name), "utf8")));
  }

  const targetDir = path.join(treePath, "vendor", "esp-gpio-tool", "targets");
  const socFacts = {};
  for (const entry of await fs.readdir(targetDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".yaml")) continue;
    const soc = entry.name.replace(/\.yaml$/, "");
    socFacts[soc] = parseEspGpioToolYaml(await fs.readFile(path.join(targetDir, entry.name), "utf8"));
  }
  return { boards, socFacts };
}

async function loadCircuitPythonPinouts(treePath) {
  const mappings = {
    adafruit_feather_nrf52840: {
      relPath: "ports/nordic/boards/feather_nrf52840_express/pins.c",
      boardPage: "feather_nrf52840_express",
    },
    adafruit_itsybitsy_nrf52840: {
      relPath: "ports/nordic/boards/itsybitsy_nrf52840_express/pins.c",
      boardPage: "itsybitsy_nrf52840_express",
    },
    xiao_ble: {
      relPath: "ports/nordic/boards/Seeed_XIAO_nRF52840_Sense/pins.c",
      boardPage: "Seeed_XIAO_nRF52840_Sense",
    },
  };
  const result = {};
  for (const [boardId, mapping] of Object.entries(mappings)) {
    const pinAliases = parseCircuitPythonPins(await fs.readFile(path.join(treePath, mapping.relPath), "utf8"));
    result[boardId] = {
      pinAliases,
      relPath: mapping.relPath,
      references: [
        {
          label: "CircuitPython board photo and details",
          url: `https://circuitpython.org/board/${mapping.boardPage}/`,
        },
      ],
    };
  }
  return result;
}

function parseGpioFromToken(token) {
  let raw = String(token || "").trim();
  if (!raw) return null;

  const colonIdx = raw.indexOf(":");
  if (colonIdx !== -1) raw = raw.slice(colonIdx + 1).trim();

  const gpioMatch = /^GPIO\s*(\d+)$/i.exec(raw);
  if (gpioMatch) return Number(gpioMatch[1]);

  const numericMatch = /^(\d+)$/i.exec(raw);
  if (numericMatch) return Number(numericMatch[1]);

  const nrfMatch = /^P([01])\.(\d+)$/i.exec(raw);
  if (nrfMatch) {
    const bank = Number(nrfMatch[1]);
    const pin = Number(nrfMatch[2]);
    return bank * 32 + pin;
  }

  return null;
}

function classifyPinType({ label, targetRaw, gpio }) {
  const target = String(targetRaw || "").trim();
  const upTarget = target.toUpperCase();
  const upLabel = String(label || "").toUpperCase();

  if (upTarget === "GND" || /^GND(\.|$)/.test(upLabel)) return "ground";
  if (upTarget.startsWith("POWER(") || /^3V|^5V|^VBUS|VCC/.test(upLabel)) return "power";
  if (
    upTarget === "CHIP_PU" ||
    upTarget === "EN" ||
    upTarget === "RST" ||
    upTarget === "RUN" ||
    upLabel.includes("RST")
  )
    return "reset";
  if (gpio != null) return "gpio";
  return "other";
}

function compareWokwiCandidate(current, next) {
  if (!current) return true;

  const currentPriority = WOKWI_DIR_PRIORITY[current.wokwiDir] ?? 50;
  const nextPriority = WOKWI_DIR_PRIORITY[next.wokwiDir] ?? 50;
  if (nextPriority < currentPriority) return true;
  if (nextPriority > currentPriority) return false;

  if (next.pinCount > current.pinCount) return true;
  if (next.pinCount < current.pinCount) return false;

  return next.wokwiDir < current.wokwiDir;
}

function resolveWokwiCandidates(wokwiDirName, boardJson) {
  const candidates = new Set();

  for (const mapped of WOKWI_EXPLICIT_MAP[wokwiDirName] || []) {
    candidates.add(mapped);
  }

  const fqbnId = parsePioBoardIdFromFqbn(boardJson?.fqbn);
  if (fqbnId) {
    candidates.add(fqbnId);
    candidates.add(fqbnId.toLowerCase());
  }

  const envs = boardJson?.environments;
  if (envs && typeof envs === "object") {
    for (const env of Object.values(envs)) {
      const envFqbnId = parsePioBoardIdFromFqbn(env?.fqbn);
      if (envFqbnId) {
        candidates.add(envFqbnId);
        candidates.add(envFqbnId.toLowerCase());
      }
    }
  }

  candidates.add(wokwiDirName);
  candidates.add(wokwiDirName.replaceAll("-", "_"));

  return [...candidates];
}

function parseWokwiPins(boardJson) {
  const out = [];
  const pins = boardJson?.pins || {};

  for (const [label, pin] of Object.entries(pins)) {
    if (!pin || typeof pin !== "object") continue;

    const x = Number(pin.x);
    const y = Number(pin.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;

    const targetRaw = typeof pin.target === "string" ? pin.target.trim() : null;
    const gpio = parseGpioFromToken(targetRaw);
    const type = classifyPinType({ label, targetRaw, gpio });

    out.push({
      label,
      x,
      y,
      targetRaw,
      gpio,
      type,
    });
  }

  out.sort((a, b) => {
    if (a.y !== b.y) return a.y - b.y;
    if (a.x !== b.x) return a.x - b.x;
    return a.label.localeCompare(b.label);
  });

  return out;
}

function normalizeWipperName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_");
}

function resolveWipperTargetId(dirName, boardName, targetSet) {
  const explicit = WIPPER_EXPLICIT_MAP[dirName] || WIPPER_EXPLICIT_MAP[boardName];
  if (explicit && targetSet.has(explicit)) return explicit;

  const normalized = normalizeWipperName(boardName || dirName);
  const candidates = new Set([normalized]);
  candidates.add(`adafruit_${normalized}`);

  if (normalized.startsWith("feather_")) {
    candidates.add(`adafruit_${normalized}`);
    if (normalized === "feather_esp32") candidates.add("adafruit_feather_esp32_v2");
    if (normalized === "feather_esp32s2_reverse_tft") candidates.add("adafruit_feather_esp32s2_reversetft");
    if (normalized === "feather_esp32s3_reverse_tft") candidates.add("adafruit_feather_esp32s3_reversetft");
  }
  if (normalized.startsWith("qtpy_")) candidates.add(`adafruit_${normalized}`);
  if (normalized === "itsybitsy_esp32") candidates.add("adafruit_itsybitsy_esp32");
  if (normalized === "funhouse") candidates.add("adafruit_funhouse_esp32s2");
  if (normalized === "xiao_esp32s3") candidates.add("seeed_xiao_esp32s3");

  for (const candidate of candidates) {
    if (targetSet.has(candidate)) return candidate;
  }

  return null;
}

function parseGpioFromWipperEntry(entry) {
  if (!entry || typeof entry !== "object") return [];

  const values = [];

  const keys = ["name", "displayName", "pinName", "pin", "gpio", "gpioNum", "gpioNumber"];
  for (const key of keys) {
    if (typeof entry[key] === "string" || typeof entry[key] === "number") {
      values.push(String(entry[key]));
    }
  }

  const out = [];
  for (const value of values) {
    const gpio = parseGpioFromToken(value);
    if (gpio != null) out.push(gpio);

    const gpioPattern = /GPIO\s*(\d+)/gi;
    let match = gpioPattern.exec(value);
    while (match) {
      out.push(Number(match[1]));
      match = gpioPattern.exec(value);
    }

    const dPattern = /\bD(\d+)\b/gi;
    let dMatch = dPattern.exec(value);
    while (dMatch) {
      out.push(Number(dMatch[1]));
      dMatch = dPattern.exec(value);
    }

    const aPattern = /\bA(\d+)\b/gi;
    let aMatch = aPattern.exec(value);
    while (aMatch) {
      out.push(Number(aMatch[1]));
      aMatch = aPattern.exec(value);
    }

    const nrfPattern = /\bP([01])\.(\d+)\b/gi;
    let nMatch = nrfPattern.exec(value);
    while (nMatch) {
      out.push(Number(nMatch[1]) * 32 + Number(nMatch[2]));
      nMatch = nrfPattern.exec(value);
    }
  }

  return out;
}

function parseGpiosFromWipperDefinition(definition, socRef) {
  const gpios = new Set();

  const components = definition?.components;
  if (components && typeof components === "object") {
    for (const value of Object.values(components)) {
      if (Array.isArray(value)) {
        for (const entry of value) {
          for (const gpio of parseGpioFromWipperEntry(entry)) {
            gpios.add(gpio);
          }
        }
      } else if (value && typeof value === "object") {
        for (const entry of Object.values(value)) {
          if (entry && typeof entry === "object") {
            for (const gpio of parseGpioFromWipperEntry(entry)) {
              gpios.add(gpio);
            }
          }
        }
      }
    }
  }

  const allowed = SOC_GPIOS[socRef] || null;
  const list = [...gpios].filter((gpio) => Number.isFinite(gpio) && gpio >= 0);
  const filtered = allowed ? list.filter((gpio) => allowed.has(gpio)) : list;
  filtered.sort((a, b) => a - b);

  return filtered;
}

function deepMergeObjects(target, source) {
  for (const [key, value] of Object.entries(source || {})) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      if (!target[key] || typeof target[key] !== "object" || Array.isArray(target[key])) target[key] = {};
      deepMergeObjects(target[key], value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

function parseLibretinyGpioName(name) {
  const raw = String(name || "").trim();
  const beken = raw.match(/^P(\d+)$/i);
  if (beken) return Number(beken[1]);
  const realtek = raw.match(/^P[AB]_?(\d+)$/i);
  if (realtek) return Number(realtek[1]);
  return null;
}

// Resolve LibreTiny board definitions (boards/*.json + their _base inheritance
// chains) into either a soc-grid board def with the module's broken-out GPIO
// subset and silkscreen aliases, or a plain SoC fallback when no pinout exists.
async function loadLibretinyBoards(treePath) {
  const boardsDir = path.join(treePath, "boards");
  const baseDir = path.join(boardsDir, "_base");
  const results = [];

  for (const dirEntry of await fs.readdir(boardsDir, { withFileTypes: true })) {
    if (!dirEntry.isFile() || !dirEntry.name.endsWith(".json")) continue;
    const boardId = dirEntry.name.replace(/\.json$/, "");

    let boardJson;
    try {
      boardJson = JSON.parse(await fs.readFile(path.join(boardsDir, dirEntry.name), "utf8"));
    } catch {
      continue;
    }

    const mcu = String(boardJson?.build?.mcu || "").toLowerCase();
    const socRef = LIBRETINY_MCU_SOC[mcu] || null;
    if (!socRef) continue; // not an ESPHome-supported LibreTiny family (e.g. LN882H)

    const merged = {};
    for (const baseRef of Array.isArray(boardJson._base) ? boardJson._base : []) {
      try {
        const baseJson = JSON.parse(await fs.readFile(path.join(baseDir, `${baseRef}.json`), "utf8"));
        deepMergeObjects(merged, baseJson);
      } catch {
        // Missing base fragments are non-fatal; the board falls back to the SoC grid.
      }
    }
    deepMergeObjects(merged, boardJson);

    const icMap = merged?.pcb?.ic || {};
    const pinout = merged?.pcb?.pinout || {};
    const gpios = new Set();
    const pinAliases = {};

    for (const entry of Object.values(pinout)) {
      if (!entry || typeof entry !== "object") continue;
      const icRef = entry.IC;
      if (icRef == null) continue;
      const icInfo = icMap[String(icRef)];
      const gpio = parseLibretinyGpioName(icInfo?.GPIO);
      if (gpio == null) continue;
      gpios.add(gpio);

      const ardNames = Array.isArray(entry.ARD) ? entry.ARD : entry.ARD != null ? [entry.ARD] : [];
      for (const ard of ardNames) {
        const alias = String(ard).trim().toUpperCase();
        if (alias && !(alias in pinAliases)) pinAliases[alias] = gpio;
      }
    }

    results.push({
      boardId,
      displayName: boardJson.name || boardId,
      vendor: boardJson.vendor || null,
      socRef,
      gpios: [...gpios].sort((a, b) => a - b),
      pinAliases,
    });
  }

  results.sort((a, b) => a.boardId.localeCompare(b.boardId));
  return results;
}

function buildAliases(targetBoardIds) {
  const aliases = {};

  for (const boardId of targetBoardIds) {
    const lower = boardId.toLowerCase();
    if (lower !== boardId) aliases[lower] = boardId;

    const underscore = boardId.replaceAll("-", "_");
    if (underscore !== boardId) aliases[underscore] = boardId;

    const dashed = boardId.replaceAll("_", "-");
    if (dashed !== boardId) aliases[dashed] = boardId;
  }

  aliases["esp32-s3-devkitc-1-n16r8"] = "esp32-s3-devkitc-1";
  aliases["esp32-s3-devkitc-1_n16r8"] = "esp32-s3-devkitc-1";

  aliases["xiao_esp32s3"] = "seeed_xiao_esp32s3";
  aliases["xiao-esp32s3"] = "seeed_xiao_esp32s3";
  aliases["xiao_esp32c6"] = "seeed_xiao_esp32c6";
  aliases["xiao-esp32c6"] = "seeed_xiao_esp32c6";
  aliases["xiao_esp32c3"] = "seeed_xiao_esp32c3";
  aliases["xiao-esp32c3"] = "seeed_xiao_esp32c3";

  const cleaned = {};
  for (const key of Object.keys(aliases).sort()) {
    const value = aliases[key];
    if (!value || key === value) continue;
    cleaned[key] = value;
  }

  return cleaned;
}

function resolveAliasTable(boardId, tables) {
  let entry = tables[boardId];
  const seen = new Set();
  while (typeof entry === "string" && !seen.has(entry)) {
    seen.add(entry);
    entry = tables[entry];
  }
  return entry && typeof entry === "object" && !Array.isArray(entry) ? entry : null;
}

function getEsphomeBoardAliases(boardId, socRef, esphomeCatalog) {
  if (socRef === "esp32") {
    return {
      ...esphomeCatalog.esp32BasePins,
      ...(resolveAliasTable(boardId, esphomeCatalog.esp32BoardPins) || {}),
    };
  }
  if (socRef?.startsWith("esp32")) {
    return resolveAliasTable(boardId, esphomeCatalog.esp32BoardPins) || null;
  }
  if (socRef === "rp2040" || socRef === "rp2350") {
    return resolveAliasTable(boardId, esphomeCatalog.rp2BoardPins) || null;
  }
  return socRef === "esp8266" ? resolveEsp8266BoardAliases(boardId) : null;
}

async function buildDataModel(lock, sourceTrees) {
  const espressif32BoardsDir = path.join(sourceTrees.platformio_espressif32.treePath, "boards");
  const espressif8266BoardsDir = path.join(sourceTrees.platformio_espressif8266.treePath, "boards");
  const wokwiBoardsDir = path.join(sourceTrees.wokwi_boards.treePath, "boards");
  const wipperBoardsDir = path.join(sourceTrees.wippersnapper_boards.treePath, "boards");
  const [esphomeCatalog, espPinoutData, circuitPythonPinouts] = await Promise.all([
    loadEsphomeBoardCatalog(sourceTrees.esphome.treePath),
    loadEspPinoutStudioData(sourceTrees.esp_pinout_studio.treePath),
    loadCircuitPythonPinouts(sourceTrees.circuitpython.treePath),
  ]);

  const boardNames = {};
  const boardSocRefs = {};
  const esp32BoardIds = [];
  const esp8266BoardIds = [];
  const rp2BoardIds = [];
  const skippedMcus = new Map();

  for (const [soc, facts] of Object.entries(espPinoutData.socFacts)) {
    if (!SOC_DATA[soc]) continue;
    SOC_DATA[soc].pinCapabilities = mergePinMaps(SOC_DATA[soc].pinCapabilities, facts.pinCapabilities);
    SOC_DATA[soc].pinNotes = mergePinMaps(SOC_DATA[soc].pinNotes, facts.pinNotes);
    SOC_DATA[soc].provenance = {
      source: "esp_pinout_studio",
      sourcePath: `vendor/esp-gpio-tool/targets/${soc}.yaml`,
      license: "Apache-2.0",
    };
  }

  for (const dirEntry of await fs.readdir(espressif32BoardsDir, { withFileTypes: true })) {
    if (!dirEntry.isFile() || !dirEntry.name.endsWith(".json")) continue;
    const boardId = dirEntry.name.replace(/\.json$/, "");
    const boardData = JSON.parse(await fs.readFile(path.join(espressif32BoardsDir, dirEntry.name), "utf8"));

    const socRef = mapMcuToSocRef(boardData?.build?.mcu);
    if (!socRef) {
      // Unknown/unsupported MCU (pre-release silicon etc.) — keep coverage exact.
      const mcu = String(boardData?.build?.mcu || "unknown");
      skippedMcus.set(mcu, (skippedMcus.get(mcu) || 0) + 1);
      continue;
    }

    esp32BoardIds.push(boardId);
    boardNames[boardId] = boardData.name || boardId;
    boardSocRefs[boardId] = socRef;
  }

  for (const dirEntry of await fs.readdir(espressif8266BoardsDir, { withFileTypes: true })) {
    if (!dirEntry.isFile() || !dirEntry.name.endsWith(".json")) continue;
    const boardId = dirEntry.name.replace(/\.json$/, "");
    const boardData = JSON.parse(await fs.readFile(path.join(espressif8266BoardsDir, dirEntry.name), "utf8"));

    esp8266BoardIds.push(boardId);
    boardNames[boardId] = boardData.name || boardId;

    const socRef = mapMcuToSocRef(boardData?.build?.mcu);
    if (socRef) boardSocRefs[boardId] = socRef;
  }

  for (const [boardId, boardData] of Object.entries(esphomeCatalog.esp32Boards)) {
    const socRef = mapMcuToSocRef(boardData.variant);
    if (!socRef || !SOC_DATA[socRef] || boardSocRefs[boardId]) continue;
    esp32BoardIds.push(boardId);
    boardNames[boardId] = boardData.name || boardId;
    boardSocRefs[boardId] = socRef;
  }

  for (const [boardId, boardData] of Object.entries(esphomeCatalog.rp2Boards)) {
    const socRef = mapMcuToSocRef(boardData.mcu);
    if (!socRef || !SOC_DATA[socRef]) continue;
    rp2BoardIds.push(boardId);
    boardNames[boardId] = boardData.name || boardId;
    boardSocRefs[boardId] = socRef;
  }

  esp32BoardIds.sort();
  esp8266BoardIds.sort();
  rp2BoardIds.sort();

  if (skippedMcus.size) {
    const summary = [...skippedMcus.entries()].map(([mcu, count]) => `${mcu} (${count})`).join(", ");
    console.log(`Skipped boards with unsupported MCUs: ${summary}`);
  }

  const libretinyBoards = await loadLibretinyBoards(sourceTrees.libretiny.treePath);
  const libretinyBoardIds = libretinyBoards.map((item) => item.boardId);

  const targetBoardIds = new Set([...esp32BoardIds, ...esp8266BoardIds, ...rp2BoardIds]);
  for (const lt of libretinyBoards) {
    targetBoardIds.add(lt.boardId);
    boardSocRefs[lt.boardId] = lt.socRef;
    boardNames[lt.boardId] = lt.displayName;
  }
  for (const extra of EXTRA_TARGETS) {
    targetBoardIds.add(extra.id);
    boardSocRefs[extra.id] = extra.socRef;
    boardNames[extra.id] = extra.displayName;
  }

  const sortedTargetBoardIds = [...targetBoardIds].sort();

  const wokwiSelections = {};
  for (const dirEntry of await fs.readdir(wokwiBoardsDir, { withFileTypes: true })) {
    if (!dirEntry.isDirectory()) continue;

    const boardJsonPath = path.join(wokwiBoardsDir, dirEntry.name, "board.json");
    const boardSvgPath = path.join(wokwiBoardsDir, dirEntry.name, "board.svg");

    let boardJsonText;
    try {
      boardJsonText = await fs.readFile(boardJsonPath, "utf8");
      await fs.access(boardSvgPath);
    } catch {
      continue;
    }

    let boardJson;
    try {
      boardJson = JSON.parse(stripJsonComments(boardJsonText));
    } catch {
      continue;
    }

    const candidates = resolveWokwiCandidates(dirEntry.name, boardJson);
    const matchingIds = candidates.filter((candidate) => targetBoardIds.has(candidate));
    if (!matchingIds.length) continue;

    const pins = parseWokwiPins(boardJson);
    if (!pins.length) continue;

    for (const boardId of matchingIds) {
      const candidate = {
        boardId,
        wokwiDir: dirEntry.name,
        boardJson,
        boardSvgPath,
        pins,
        pinCount: pins.length,
      };

      if (compareWokwiCandidate(wokwiSelections[boardId], candidate)) {
        wokwiSelections[boardId] = candidate;
      }
    }
  }

  const boardDefs = {};
  const boardSources = {};
  const svgAssets = [];

  for (const boardId of Object.keys(wokwiSelections).sort()) {
    const selection = wokwiSelections[boardId];
    const width = Number(selection.boardJson.width);
    const height = Number(selection.boardJson.height);
    if (!Number.isFinite(width) || !Number.isFinite(height)) continue;

    const socRef = boardSocRefs[boardId] || mapMcuToSocRef(selection.boardJson.mcu);
    const boardAliases = {
      ...(getEsphomeBoardAliases(boardId, socRef, esphomeCatalog) || {}),
      ...(pinAliasesFromPins(selection.pins) || {}),
    };
    const pinGpios = new Set(selection.pins.map((pin) => pin.gpio).filter((gpio) => gpio != null));
    const virtualGpios = [
      ...new Set(Object.values(boardAliases).filter((gpio) => Number.isFinite(gpio) && !pinGpios.has(gpio))),
    ].sort((a, b) => a - b);

    boardDefs[boardId] = {
      id: boardId,
      displayName: boardNames[boardId] || selection.boardJson.name || boardId,
      kind: "svg-board",
      socRef,
      svgPath: `assets/wokwi/${boardId}.svg`,
      sizeMm: {
        width,
        height,
      },
      pins: selection.pins,
      ...(Object.keys(boardAliases).length ? { pinAliases: boardAliases } : {}),
      ...(Object.keys(boardAliases).length ? { pinLabels: pinLabelsFromAliases(boardAliases) } : {}),
      ...(virtualGpios.length ? { virtualGpios } : {}),
      provenance: {
        source: "wokwi",
        sourcePath: `boards/${selection.wokwiDir}`,
      },
    };

    boardSources[boardId] = {
      source: "wokwi",
      upstreamId: selection.wokwiDir,
    };

    svgAssets.push({
      boardId,
      sourcePath: selection.boardSvgPath,
      relPath: `assets/wokwi/${boardId}.svg`,
    });
  }

  for (const dirEntry of await fs.readdir(wipperBoardsDir, { withFileTypes: true })) {
    if (!dirEntry.isDirectory()) continue;

    const defPath = path.join(wipperBoardsDir, dirEntry.name, "definition.json");
    let definition;
    try {
      definition = JSON.parse(await fs.readFile(defPath, "utf8"));
    } catch {
      continue;
    }

    const boardId = resolveWipperTargetId(dirEntry.name, definition?.boardName || dirEntry.name, targetBoardIds);
    if (!boardId) continue;
    if (boardDefs[boardId]) continue;

    const socRef = boardSocRefs[boardId] || mapMcuToSocRef(definition?.mcuName);
    if (!socRef) continue;

    const gpios = parseGpiosFromWipperDefinition(definition, socRef);
    if (!gpios.length) continue;
    const pinAliases = filterAliases(getEsphomeBoardAliases(boardId, socRef, esphomeCatalog), gpios);

    boardDefs[boardId] = {
      id: boardId,
      displayName: boardNames[boardId] || definition.displayName || definition.boardName || boardId,
      kind: "soc-grid",
      socRef,
      gpios,
      ...(pinAliases && Object.keys(pinAliases).length ? { pinAliases } : {}),
      ...(pinAliases && Object.keys(pinAliases).length ? { pinLabels: pinLabelsFromAliases(pinAliases, gpios) } : {}),
      notes: ["GPIO subset derived from Adafruit WipperSnapper board definition."],
      provenance: {
        source: "wippersnapper",
        sourcePath: `boards/${dirEntry.name}/definition.json`,
      },
    };

    boardSources[boardId] = {
      source: "wippersnapper",
      upstreamId: dirEntry.name,
    };
  }

  for (const lt of libretinyBoards) {
    if (boardDefs[lt.boardId]) continue;
    if (!lt.gpios.length) continue; // no resolvable pinout — SoC fallback below

    boardDefs[lt.boardId] = {
      id: lt.boardId,
      displayName: lt.vendor ? `${lt.displayName} (${lt.vendor})` : lt.displayName,
      kind: "soc-grid",
      socRef: lt.socRef,
      gpios: lt.gpios,
      ...(Object.keys(lt.pinAliases).length ? { pinAliases: lt.pinAliases } : {}),
      ...(Object.keys(lt.pinAliases).length ? { pinLabels: pinLabelsFromAliases(lt.pinAliases, lt.gpios) } : {}),
      notes: ["GPIO subset derived from the LibreTiny board definition."],
      provenance: {
        source: "libretiny",
        sourcePath: `boards/${lt.boardId}.json`,
      },
    };

    boardSources[lt.boardId] = {
      source: "libretiny",
      upstreamId: lt.boardId,
    };
  }

  for (const spec of espPinoutData.boards) {
    for (const boardId of ESP_PINOUT_BOARD_MAP[spec.id] || []) {
      if (boardDefs[boardId]) continue;
      if (!targetBoardIds.has(boardId)) continue;
      const socRef = boardSocRefs[boardId];
      const definition = boardSpecToDefinition(spec, boardId, socRef, {
        source: "esp_pinout_studio",
        sourcePath: `contrib/boards/${spec.id}.board.json`,
        license: "MIT",
      });
      if (definition) {
        boardDefs[boardId] = definition;
        boardSources[boardId] = {
          source: "esp_pinout_studio",
          upstreamId: spec.id,
        };
      }
    }
  }

  for (const [boardId, data] of Object.entries(circuitPythonPinouts)) {
    if (boardDefs[boardId]) continue;
    const pinAliases = data.pinAliases;
    const gpios = [...new Set(Object.values(pinAliases))].sort((a, b) => a - b);
    boardDefs[boardId] = {
      id: boardId,
      displayName: boardNames[boardId] || boardId,
      kind: "soc-grid",
      socRef: boardSocRefs[boardId] || "nrf52840",
      gpios,
      pinAliases,
      pinLabels: pinLabelsFromAliases(pinAliases, gpios),
      labelKind: "board-api",
      availability: "unknown",
      notes: [
        "Board/API aliases derived from the CircuitPython board pin map.",
        "Physical header availability is not modeled for this board.",
      ],
      references: data.references,
      provenance: {
        source: "circuitpython",
        sourcePath: data.relPath,
        license: "MIT",
      },
    };
    boardSources[boardId] = {
      source: "circuitpython",
      upstreamId: boardId,
    };
  }

  for (const boardId of rp2BoardIds) {
    if (boardDefs[boardId]) continue;
    const socRef = boardSocRefs[boardId];
    const boardData = esphomeCatalog.rp2Boards[boardId] || {};
    const maxPin = Number(boardData.max_pin ?? 29);
    const maxVirtualPin = Number(boardData.max_virtual_pin ?? maxPin);
    const pinAliases = getEsphomeBoardAliases(boardId, socRef, esphomeCatalog) || {};
    const aliasGpios = [...new Set(Object.values(pinAliases))].filter(Number.isFinite).sort((a, b) => a - b);
    const gpios = Array.from({ length: Math.min(maxPin, 47) + 1 }, (_, gpio) => gpio);
    boardDefs[boardId] = {
      id: boardId,
      displayName: boardNames[boardId] || boardId,
      kind: "soc-grid",
      socRef,
      gpios,
      ...(aliasGpios.some((gpio) => gpio > maxPin)
        ? { virtualGpios: aliasGpios.filter((gpio) => gpio > maxPin && gpio <= maxVirtualPin) }
        : {}),
      ...(Object.keys(pinAliases).length ? { pinAliases } : {}),
      ...(Object.keys(pinAliases).length ? { pinLabels: pinLabelsFromAliases(pinAliases, gpios) } : {}),
      ...(Object.keys(pinAliases).length ? { labelKind: "board-api" } : {}),
      availability: "chip",
      notes: [
        "Board metadata and aliases derived from ESPHome's RP2 board catalog.",
        `The chip supports GPIO0 to GPIO${maxPin}; physical header availability is not modeled for this board.`,
      ],
      provenance: {
        source: "esphome",
        sourcePath: "esphome/components/rp2/boards.py",
        license: "Apache-2.0",
      },
    };
    boardSources[boardId] = {
      source: "esphome",
      upstreamId: boardId,
    };
  }

  const boardsIndex = {};
  for (const boardId of Object.keys(boardDefs).sort()) {
    boardsIndex[boardId] = `boards/generated/${boardId}.json`;
  }

  const boardSocAliases = {};
  for (const boardId of sortedTargetBoardIds) {
    if (boardsIndex[boardId]) continue;
    const socRef = boardSocRefs[boardId];
    if (!socRef || !SOC_DATA[socRef]) continue;

    const boardAliases = getEsphomeBoardAliases(boardId, socRef, esphomeCatalog);
    const boardLabels = pinLabelsFromAliases(boardAliases);

    boardSocAliases[boardId] = {
      soc: socRef,
      displayName: `${boardNames[boardId] || boardId} (SoC pin grid)`,
      ...(boardAliases ? { pinAliases: boardAliases } : {}),
      ...(boardLabels ? { pinLabels: boardLabels } : {}),
      ...(boardLabels ? { labelKind: "board-api" } : {}),
      availability: "chip",
      provenance: {
        source: "esphome",
        sourcePath:
          socRef === "rp2040" || socRef === "rp2350" ? "esphome/components/rp2/boards.py" : "esphome/components",
        license: "Apache-2.0",
      },
    };
  }

  const aliases = buildAliases(sortedTargetBoardIds);

  const socIndex = {};
  for (const socKey of Object.keys(SOC_DATA).sort()) {
    socIndex[socKey] = `soc/${socKey}.json`;
  }

  const sourceSummary = {};
  for (const [key, src] of Object.entries(lock.sources)) {
    sourceSummary[key] = {
      repo: `${src.owner}/${src.repo}`,
      branch: src.branch,
      commit: src.commit,
    };
  }

  const counts = {
    targets: sortedTargetBoardIds.length,
    esp32Targets: esp32BoardIds.length,
    esp8266Targets: esp8266BoardIds.length,
    rp2Targets: rp2BoardIds.length,
    libretinyTargets: libretinyBoardIds.length,
    extraTargets: EXTRA_TARGETS.length,
    boardDefinitions: Object.keys(boardsIndex).length,
    wokwiBoards: Object.values(boardSources).filter((src) => src.source === "wokwi").length,
    wippersnapperBoards: Object.values(boardSources).filter((src) => src.source === "wippersnapper").length,
    libretinyBoards: Object.values(boardSources).filter((src) => src.source === "libretiny").length,
    esphomeBoards: Object.values(boardSources).filter((src) => src.source === "esphome").length,
    espPinoutBoards: Object.values(boardSources).filter((src) => src.source === "esp_pinout_studio").length,
    circuitPythonBoards: Object.values(boardSources).filter((src) => src.source === "circuitpython").length,
    socFallbackBoards: Object.keys(boardSocAliases).length,
  };

  const index = {
    schemaVersion: 4,
    generated: {
      generatedAt: lock.updatedAt,
      sources: sourceSummary,
      boardCounts: counts,
    },
    boards: boardsIndex,
    soc: socIndex,
    aliases,
    boardSocAliases,
  };

  const targets = {
    schemaVersion: 1,
    generatedAt: lock.updatedAt,
    boards: {
      esp32: esp32BoardIds,
      esp8266: esp8266BoardIds,
      rp2: rp2BoardIds,
      libretiny: libretinyBoardIds,
      extras: EXTRA_TARGETS.map((item) => item.id),
    },
    all: sortedTargetBoardIds,
  };

  return {
    index,
    targets,
    boardDefs,
    boardSources,
    socData: SOC_DATA,
    svgAssets,
  };
}

function sha256(content) {
  const hash = createHash("sha256");
  hash.update(content);
  return hash.digest("hex");
}

async function writeOutputs({ outputRoot, model }) {
  const pinoutRoot = path.join(outputRoot, "media", "pinouts");
  const generatedBoardsDir = path.join(pinoutRoot, "boards", "generated");
  const wokwiAssetsDir = path.join(pinoutRoot, "assets", "wokwi");
  const socDir = path.join(pinoutRoot, "soc");

  await clearDir(generatedBoardsDir);
  await clearDir(wokwiAssetsDir);
  await clearDir(socDir);

  const managedFiles = [];

  const indexPath = path.join(pinoutRoot, "index.json");
  await writeJson(indexPath, model.index);
  managedFiles.push(path.relative(outputRoot, indexPath));

  const targetsPath = path.join(pinoutRoot, "targets.json");
  await writeJson(targetsPath, model.targets);
  managedFiles.push(path.relative(outputRoot, targetsPath));

  for (const boardId of Object.keys(model.boardDefs).sort()) {
    const outPath = path.join(generatedBoardsDir, `${boardId}.json`);
    await writeJson(outPath, model.boardDefs[boardId]);
    managedFiles.push(path.relative(outputRoot, outPath));
  }

  for (const socKey of Object.keys(model.socData).sort()) {
    const outPath = path.join(socDir, `${socKey}.json`);
    await writeJson(outPath, model.socData[socKey]);
    managedFiles.push(path.relative(outputRoot, outPath));
  }

  for (const svg of model.svgAssets.sort((a, b) => a.boardId.localeCompare(b.boardId))) {
    const outPath = path.join(pinoutRoot, svg.relPath);
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    const svgText = await fs.readFile(svg.sourcePath, "utf8");
    await fs.writeFile(outPath, svgText.replace(/[ \t]+$/gm, ""), "utf8");
    managedFiles.push(path.relative(outputRoot, outPath));
  }

  const manifestPath = path.join(pinoutRoot, "generated-manifest.json");
  const manifestRelPath = path.relative(outputRoot, manifestPath);
  const fullManaged = [...managedFiles, manifestRelPath].sort();
  const manifest = {
    schemaVersion: 1,
    generatedAt: model.index.generated.generatedAt,
    managedFiles: fullManaged,
  };

  await writeJson(manifestPath, manifest);

  return {
    managedFiles: fullManaged,
    manifest,
  };
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function compareWithRepo({ tempRoot, repoRoot, managedFiles }) {
  for (const relPath of managedFiles) {
    const tempPath = path.join(tempRoot, relPath);
    const repoPath = path.join(repoRoot, relPath);

    const [tempExists, repoExists] = await Promise.all([fileExists(tempPath), fileExists(repoPath)]);
    if (!tempExists || !repoExists) {
      throw new Error(`Missing managed file during check: ${relPath}`);
    }

    const [tempContent, repoContent] = await Promise.all([fs.readFile(tempPath), fs.readFile(repoPath)]);

    if (sha256(tempContent) !== sha256(repoContent)) {
      throw new Error(`Managed file drift detected: ${relPath}`);
    }
  }

  const repoManifestPath = path.join(repoRoot, "media", "pinouts", "generated-manifest.json");
  const repoManifest = readJsonFileSyncSafe(repoManifestPath);
  if (!repoManifest || !Array.isArray(repoManifest.managedFiles)) {
    throw new Error("Repository generated manifest is missing or invalid.");
  }

  const expected = managedFiles;
  const actual = [...repoManifest.managedFiles].sort();

  if (expected.length !== actual.length) {
    throw new Error("Managed file count mismatch between generated output and repository manifest.");
  }

  for (let i = 0; i < expected.length; i += 1) {
    if (expected[i] !== actual[i]) {
      throw new Error("Managed file list mismatch between generated output and repository manifest.");
    }
  }
}

async function run(mode) {
  if (!["update", "build", "check"].includes(mode)) {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  const lock = mode === "update" ? await updateLock() : await loadLock();

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "pinout-sync-"));
  try {
    const sourceTrees = await fetchSourceTrees(lock, workDir);
    const model = await buildDataModel(lock, sourceTrees);

    if (mode === "check") {
      const tempOut = await fs.mkdtemp(path.join(os.tmpdir(), "pinout-check-"));
      try {
        const tempResult = await writeOutputs({ outputRoot: tempOut, model });
        await compareWithRepo({ tempRoot: tempOut, repoRoot: REPO_ROOT, managedFiles: tempResult.managedFiles });
      } finally {
        await fs.rm(tempOut, { recursive: true, force: true });
      }

      console.log("pinouts:check OK");
      return;
    }

    await writeOutputs({ outputRoot: REPO_ROOT, model });
    console.log(mode === "update" ? "pinouts:update OK" : "pinouts:build OK");
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

const mode = parseMode(process.argv);
run(mode).catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
