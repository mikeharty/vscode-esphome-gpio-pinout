const assert = require("assert");
const fs = require("fs");
const path = require("path");

const pinoutRoot = path.resolve(__dirname, "../../media/pinouts");

function readJson(relPath) {
  const abs = path.join(pinoutRoot, relPath);
  return JSON.parse(fs.readFileSync(abs, "utf8"));
}

suite("Pinout data integrity", () => {
  test("generated index covers exactly the configured board scope", () => {
    const index = readJson("index.json");
    const targets = readJson("targets.json");

    assert.strictEqual(index.schemaVersion, 4);
    assert.ok(Array.isArray(targets.all), "targets.all must be an array");

    const targetSet = new Set(targets.all);
    const covered = new Set([...Object.keys(index.boards || {}), ...Object.keys(index.boardSocAliases || {})]);

    assert.strictEqual(covered.size, targetSet.size, "Covered board ID count should match target scope count");

    for (const boardId of covered) {
      assert.ok(targetSet.has(boardId), `Unexpected out-of-scope board in index: ${boardId}`);
    }

    for (const boardId of targetSet) {
      assert.ok(covered.has(boardId), `Missing target board from index: ${boardId}`);
    }
  });

  test("all referenced board and SoC files exist", () => {
    const index = readJson("index.json");

    for (const relPath of Object.values(index.boards || {})) {
      const abs = path.join(pinoutRoot, relPath);
      assert.ok(fs.existsSync(abs), `Missing board definition: ${relPath}`);
    }

    for (const relPath of Object.values(index.soc || {})) {
      const abs = path.join(pinoutRoot, relPath);
      assert.ok(fs.existsSync(abs), `Missing SoC definition: ${relPath}`);
    }

    for (const [boardId, alias] of Object.entries(index.boardSocAliases || {})) {
      assert.ok(alias && alias.soc, `Missing boardSocAliases.soc for ${boardId}`);
      assert.ok(index.soc[alias.soc], `boardSocAliases references unknown soc '${alias.soc}' for ${boardId}`);
    }
  });

  test("new platform SoC definitions are present", () => {
    const index = readJson("index.json");
    for (const soc of [
      "esp32c2",
      "esp32c5",
      "esp32c61",
      "esp32h2",
      "esp32p4",
      "esp32s31",
      "rp2350",
      "bk72xx",
      "rtl8710b",
      "rtl8720c",
    ]) {
      assert.ok(index.soc[soc], `Missing SoC entry: ${soc}`);
      const def = readJson(index.soc[soc]);
      assert.ok(Array.isArray(def.gpios) && def.gpios.length > 0, `SoC ${soc} has no gpios`);
    }
  });

  test("ESP32-C61 boards map to the complete corrected SoC definition", () => {
    const index = readJson("index.json");
    const c61 = readJson(index.soc.esp32c61);

    for (const boardId of ["esp32-c61-devkitc1", "esp32-c61-devkitc1-n8r2"]) {
      assert.ok(index.boards[boardId], `${boardId} should have a Wokwi board layout`);
      const board = readJson(index.boards[boardId]);
      assert.strictEqual(board.socRef, "esp32c61", `${boardId} should map to ESP32-C61`);
    }

    assert.deepStrictEqual(
      c61.gpios,
      Array.from({ length: 30 }, (_, gpio) => gpio),
    );
    assert.ok(
      c61.pinIssues.some((issue) => issue.gpios?.includes(7)),
      "GPIO7 strapping warning missing",
    );
    assert.ok(
      c61.pinIssues.some((issue) => issue.gpios?.includes(21)),
      "GPIO21 SPI flash/PSRAM warning missing",
    );
    assert.ok(
      c61.pinIssues.some((issue) => issue.gpios?.includes(12) && issue.gpios?.includes(13)),
      "GPIO12/13 USB Serial/JTAG warning missing",
    );
  });

  test("Raspberry Pi Pico 2 boards use RP2350 pinouts", () => {
    const index = readJson("index.json");

    for (const boardId of ["rpipico2", "rpipico2w"]) {
      assert.ok(index.boards[boardId], `${boardId} board definition missing`);
      const board = readJson(index.boards[boardId]);
      assert.strictEqual(board.kind, "svg-board");
      assert.strictEqual(board.socRef, "rp2350");
      assert.ok(
        board.pins.some((pin) => pin.gpio === 28),
        `${boardId} should expose GPIO28`,
      );
    }
  });

  test("ESPHome RP2 catalog is covered with board-level aliases", () => {
    const index = readJson("index.json");
    const targets = readJson("targets.json");
    assert.ok(targets.boards.rp2.length > 100, "Expected the full ESPHome RP2 board catalog");
    assert.ok(index.boards.adafruit_feather, "Adafruit Feather RP2040 board definition missing");
    const feather = readJson(index.boards.adafruit_feather);
    assert.strictEqual(feather.socRef, "rp2040");
    assert.deepStrictEqual(
      feather.gpios,
      Array.from({ length: 30 }, (_, gpio) => gpio),
    );
    assert.strictEqual(feather.pinAliases.LED, 13);
    assert.strictEqual(feather.availability, "chip");
  });

  test("CircuitPython nRF52 definitions expose board aliases", () => {
    const index = readJson("index.json");
    for (const boardId of ["adafruit_feather_nrf52840", "adafruit_itsybitsy_nrf52840", "xiao_ble"]) {
      const board = readJson(index.boards[boardId]);
      assert.strictEqual(board.socRef, "nrf52840");
      assert.ok(board.gpios.length > 0, `${boardId} should have a broken-out GPIO subset`);
      assert.ok(board.pinAliases && Object.keys(board.pinAliases).length > 0, `${boardId} aliases missing`);
      assert.strictEqual(board.availability, "unknown");
      assert.ok(board.labelKind === "board-api");
      assert.strictEqual(board.provenance.source, "circuitpython");
    }
  });

  test("Espressif pin facts enrich SoC definitions", () => {
    const index = readJson("index.json");
    const s3 = readJson(index.soc.esp32s3);
    assert.ok(s3.pinCapabilities[1].includes("ADC1_CH0"));
    assert.ok(s3.pinCapabilities[1].includes("RTC"));
    assert.ok(s3.pinNotes[0].some((note) => note.includes("Boot role:")));
    assert.strictEqual(s3.provenance.source, "esp_pinout_studio");
  });

  test("LibreTiny board definitions carry GPIO subsets and aliases", () => {
    const index = readJson("index.json");
    assert.ok(index.boards["cb2s"], "cb2s board definition missing");
    const cb2s = readJson(index.boards["cb2s"]);
    assert.strictEqual(cb2s.kind, "soc-grid");
    assert.strictEqual(cb2s.socRef, "bk72xx");
    assert.ok(cb2s.gpios.includes(26), "cb2s should break out P26 (GPIO26)");
    assert.ok(!cb2s.gpios.includes(28), "cb2s should not break out P28");
    assert.ok(cb2s.pinAliases && Number.isFinite(cb2s.pinAliases.D1), "cb2s should expose D-style aliases");

    const soc = readJson(index.soc[cb2s.socRef]);
    const socGpios = new Set(soc.gpios);
    for (const gpio of cb2s.gpios) {
      assert.ok(socGpios.has(gpio), `cb2s GPIO${gpio} not present in ${cb2s.socRef} SoC grid`);
    }
  });

  test("esp8266 boards expose silkscreen pin aliases", () => {
    const index = readJson("index.json");
    const soc = readJson(index.soc.esp8266);
    assert.strictEqual(soc.pinAliases.RX, 3);
    assert.strictEqual(soc.pinAliases.TX, 1);
    assert.strictEqual(soc.pinAliases.A0, 17);

    const d1mini = index.boards.d1_mini ? readJson(index.boards.d1_mini) : index.boardSocAliases.d1_mini;
    assert.ok(d1mini, "d1_mini fallback entry missing");
    assert.strictEqual(d1mini.pinAliases.D1, 5);
    assert.strictEqual(d1mini.pinAliases.D4, 2);
    assert.strictEqual(d1mini.pinLabels[5], "D1");
  });

  test("SVG pin labels become parser aliases and physical board specs retain headers", () => {
    const index = readJson("index.json");
    const xiao = readJson(index.boards.seeed_xiao_esp32c3);
    assert.strictEqual(xiao.pinAliases.D1, 3);
    assert.strictEqual(xiao.pinAliases.D10, 10);

    const d1Mini = readJson(index.boards.d1_mini);
    assert.strictEqual(d1Mini.kind, "header-board");
    assert.strictEqual(d1Mini.headers.flatMap((header) => header.pins).find((pin) => pin.gpio === 5).label, "D1");
    assert.strictEqual(d1Mini.provenance.source, "esp_pinout_studio");
  });

  test("all pinAliases and pinLabels reference valid GPIO numbers", () => {
    const index = readJson("index.json");

    function checkAliases(owner, def, gpios) {
      const gpioSet = gpios ? new Set(gpios) : null;
      for (const [name, gpio] of Object.entries(def.pinAliases || {})) {
        assert.ok(Number.isFinite(gpio), `${owner} alias ${name} is not a number`);
      }
      for (const [gpio] of Object.entries(def.pinLabels || {})) {
        if (gpioSet) assert.ok(gpioSet.has(Number(gpio)), `${owner} label GPIO${gpio} outside its grid`);
      }
    }

    for (const [boardId, relPath] of Object.entries(index.boards)) {
      const def = readJson(relPath);
      checkAliases(boardId, def, def.kind === "soc-grid" ? def.gpios : null);
    }
    for (const [socId, relPath] of Object.entries(index.soc)) {
      const def = readJson(relPath);
      checkAliases(socId, def, def.gpios);
    }
  });

  test("board virtual GPIOs are unique even when aliases share a GPIO", () => {
    const index = readJson("index.json");
    const esp32cam = readJson(index.boards.esp32cam);
    assert.ok(esp32cam.virtualGpios.includes(25), "ESP32-CAM alias-only GPIO25 missing");
    for (const [boardId, relPath] of Object.entries(index.boards)) {
      const virtualGpios = readJson(relPath).virtualGpios || [];
      assert.strictEqual(new Set(virtualGpios).size, virtualGpios.length, `${boardId} has duplicate virtual GPIOs`);
    }
  });

  test("svg-board definitions reference existing SVG assets", () => {
    const index = readJson("index.json");

    for (const relPath of Object.values(index.boards || {})) {
      const def = JSON.parse(fs.readFileSync(path.join(pinoutRoot, relPath), "utf8"));
      if (def.kind !== "svg-board") continue;

      assert.ok(def.svgPath, `svg-board missing svgPath: ${def.id}`);
      const svgAbs = path.join(pinoutRoot, def.svgPath);
      assert.ok(fs.existsSync(svgAbs), `Missing SVG asset for ${def.id}: ${def.svgPath}`);
      assert.ok(
        def.sizeMm && Number.isFinite(def.sizeMm.width) && Number.isFinite(def.sizeMm.height),
        `Invalid sizeMm for ${def.id}`,
      );
      assert.ok(Array.isArray(def.pins) && def.pins.length > 0, `svg-board has no pins for ${def.id}`);
    }
  });
});
