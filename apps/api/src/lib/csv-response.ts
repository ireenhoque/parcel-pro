import type { Response } from "express";

import {
  CSV_BOM,
  csvFilename,
  toCsvRow,
  type CsvExportPlan,
} from "./csv.js";

const writeChunk = async (res: Response, chunk: string): Promise<void> => {
  if (res.destroyed || res.writableEnded) return;

  if (res.write(chunk)) return;

  await new Promise<void>((resolve) => {
    const done = (): void => {
      res.off("drain", done);
      res.off("close", done);
      res.off("error", done);
      resolve();
    };

    res.once("drain", done);
    res.once("close", done);
    res.once("error", done);
  });
};

/**
 * Stream a CSV export to the response using batched query results.
 * Headers must be set here only after the export plan has been validated so a
 * bad filter can still produce a normal JSON error response.
 */
export const sendCsvExport = async (
  res: Response,
  plan: CsvExportPlan,
  filenamePrefix: string
): Promise<void> => {
  res.status(200);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${csvFilename(filenamePrefix)}"`
  );
  res.setHeader("Cache-Control", "no-store");
  res.flushHeaders();

  await writeChunk(res, CSV_BOM);
  await writeChunk(res, `${toCsvRow(plan.headers)}\r\n`);

  for await (const rows of plan.batches) {
    if (res.destroyed || res.writableEnded) return;
    if (rows.length === 0) continue;
    await writeChunk(res, `${rows.map(toCsvRow).join("\r\n")}\r\n`);
  }

  if (!res.destroyed && !res.writableEnded) {
    res.end();
  }
};
