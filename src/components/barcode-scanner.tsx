"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeBarcode } from "@/lib/barcode";
import { FormError, TextField, useError } from "./fields";

/** Pause between looks, so the phone stays cool. */
const SCAN_EVERY_MS = 100;

/** Loaded when the scanner first opens. Works the same in every browser, unlike the built-in BarcodeDetector. */
async function loadDetector() {
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  // The decoder is served by this app instead of a public CDN.
  prepareZXingModule({ overrides: { locateFile: (path: string) => (path.endsWith(".wasm") ? "/zxing_reader.wasm" : path) } });
  return new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
}

function cameraProblem(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") return "Camera access is off for this site. Allow it in your browser's settings, or type the number below.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found. Type the number below.";
  return "The camera couldn't start. Close other apps using it and try again, or type the number below.";
}

export function BarcodeScanner({ onCode }: { onCode: (code: string) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {problem ? <p className="rounded-xl bg-bg p-4 text-muted">{problem}</p> : <Camera onCode={onCode} onProblem={setProblem} />}
      <TypedCode onCode={onCode} />
    </div>
  );
}

function Camera({ onCode, onProblem }: { onCode: (code: string) => void; onProblem: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef({ onCode, onProblem });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    handlers.current = { onCode, onProblem };
  });

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;

    async function start() {
      if (!navigator.mediaDevices) throw new Error("No camera support");
      const [detector, opened] = await Promise.all([
        loadDetector(),
        navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then((s) => {
          stream = s;
          if (stopped) stop();
          return s;
        }),
      ]);
      const element = video.current;
      if (stopped || !element) return;
      element.srcObject = opened;
      await element.play();
      setReady(true);

      let last: string | null = null;
      while (!stopped) {
        if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !document.hidden) {
          const [found] = await detector.detect(element);
          const code = normalizeBarcode(found?.rawValue);
          // Two matching reads in a row, so a blurry frame can't pick the wrong product.
          if (code && code === last) {
            if (!stopped) handlers.current.onCode(code);
            return;
          }
          if (found) last = code;
        }
        await new Promise((resolve) => setTimeout(resolve, SCAN_EVERY_MS));
      }
    }

    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    // iPhones pause the camera while the app is in the background.
    const resume = () => !document.hidden && void video.current?.play().catch(() => {});
    document.addEventListener("visibilitychange", resume);
    start().catch((error) => {
      stop();
      if (!stopped) handlers.current.onProblem(cameraProblem(error));
    });
    return () => {
      stopped = true;
      stop();
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

  return (
    <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-black">
      <video ref={video} playsInline muted aria-label="Camera" className="size-full object-cover" />
      <div aria-hidden className="absolute inset-x-8 top-1/2 h-28 -translate-y-1/2 rounded-xl border-2 border-white/80" />
      <p role="status" className="absolute inset-x-0 bottom-3 text-center text-sm font-medium text-white">
        {ready ? "Hold the barcode inside the box" : "Starting the camera…"}
      </p>
    </div>
  );
}

function TypedCode({ onCode }: { onCode: (code: string) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useError();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const code = normalizeBarcode(text);
    if (code) onCode(code);
    else setError("That isn't a valid barcode. Type every digit printed under the bars, including the small ones at the ends.");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField label="Or type the number" inputMode="numeric" autoComplete="off" enterKeyHint="search" value={text} onChange={setText} />
      <FormError>{error}</FormError>
      <button className="btn-quiet" disabled={!text.trim()}>
        Look up
      </button>
    </form>
  );
}
