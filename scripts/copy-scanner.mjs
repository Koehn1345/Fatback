// Puts the barcode decoder in public/, so the app serves the version that matches the installed library.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

copyFileSync(fileURLToPath(import.meta.resolve("zxing-wasm/reader/zxing_reader.wasm")), new URL("../public/zxing_reader.wasm", import.meta.url));
