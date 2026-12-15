import {
  CombatLogAnalyzer,
  type CombatLogAnalysisResult,
} from "@hearth-and-trail/shared/combat-log";

export type WorkerInputMessage =
  | { type: "analyze-file"; file: File }
  | { type: "analyze-text"; text: string };

export type WorkerOutputMessage =
  | {
      type: "progress";
      bytesRead: number;
      totalBytes: number;
      linesParsed: number;
      encountersFound: number;
    }
  | { type: "done"; result: CombatLogAnalysisResult }
  | { type: "error"; message: string };

const CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB slices

self.addEventListener("message", async (event: MessageEvent<WorkerInputMessage>) => {
  try {
    if (event.data.type === "analyze-text") {
      const analyzer = new CombatLogAnalyzer();
      const text = event.data.text;
      analyzer.feedChunk(text);
      const result = analyzer.finalize();
      const out: WorkerOutputMessage = { type: "done", result };
      self.postMessage(out);
      return;
    }

    const file = event.data.file;
    const referenceYear =
      typeof file.lastModified === "number" && file.lastModified > 0
        ? new Date(file.lastModified).getFullYear()
        : undefined;
    const analyzer = new CombatLogAnalyzer({ referenceYear });
    const totalBytes = file.size;
    let offset = 0;

    while (offset < totalBytes) {
      const end = Math.min(offset + CHUNK_BYTES, totalBytes);
      const sliceText = await file.slice(offset, end).text();
      analyzer.feedChunk(sliceText);
      offset = end;

      const progress: WorkerOutputMessage = {
        type: "progress",
        bytesRead: offset,
        totalBytes,
        linesParsed: analyzer.getLinesParsed(),
        encountersFound: analyzer.getEncounterCount(),
      };
      self.postMessage(progress);
    }

    const result = analyzer.finalize();
    const done: WorkerOutputMessage = { type: "done", result };
    self.postMessage(done);
  } catch (err) {
    const out: WorkerOutputMessage = {
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(out);
  }
});
