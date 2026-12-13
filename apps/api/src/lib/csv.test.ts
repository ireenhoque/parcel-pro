import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CSV_BOM,
  csvFilename,
  escapeCsvField,
  toCsv,
  toCsvRow,
} from "./csv.js";

describe("CSV serialization", () => {
  it("exposes a UTF-8 BOM for spreadsheet compatibility", () => {
    assert.equal(CSV_BOM, "\uFEFF");
  });

  it("leaves ordinary values unchanged", () => {
    assert.equal(escapeCsvField("Dhaka"), "Dhaka");
    assert.equal(escapeCsvField(120), "120");
    assert.equal(escapeCsvField(true), "true");
  });

  it("renders nullish values as empty cells", () => {
    assert.equal(escapeCsvField(null), "");
    assert.equal(escapeCsvField(undefined), "");
  });

  it("renders dates as ISO-8601 timestamps", () => {
    assert.equal(
      escapeCsvField(new Date("2026-12-13T10:20:30.000Z")),
      "2026-12-13T10:20:30.000Z"
    );
  });

  it("quotes commas, quotes, and line breaks", () => {
    assert.equal(escapeCsvField("Dhaka, Bangladesh"), '"Dhaka, Bangladesh"');
    assert.equal(escapeCsvField('He said "hello"'), '"He said ""hello"""');
    assert.equal(escapeCsvField("line one\nline two"), '"line one\nline two"');
    assert.equal(escapeCsvField("line one\r\nline two"), '"line one\r\nline two"');
  });

  it("neutralizes values that begin with spreadsheet formula characters", () => {
    for (const value of ["=SUM(A1:A2)", "+1+1", "-2+3", "@SUM(A1)"]) {
      assert.equal(escapeCsvField(value), `'${value}`);
    }
  });

  it("neutralizes formulas hidden behind leading whitespace", () => {
    assert.equal(escapeCsvField("  =1+1"), "'  =1+1");
    assert.equal(escapeCsvField("\t=1+1"), "'\t=1+1");
    assert.equal(escapeCsvField("\n=1+1"), "\"'\n=1+1\"");
  });

  it("neutralizes formula-like values even when they also need quoting", () => {
    assert.equal(escapeCsvField('=cmd,"x"'), '"\'=cmd,""x"""');
  });

  it("neutralizes negative numeric values before they reach a spreadsheet", () => {
    assert.equal(escapeCsvField(-5), "'-5");
  });

  it("builds comma-separated rows with CRLF line endings", () => {
    assert.equal(toCsvRow(["A", "B,C", null]), 'A,"B,C",');
    assert.equal(
      toCsv(["Name", "Note"], [["Asha", "x,y"], ["Rahim", "=1+1"]]),
      'Name,Note\r\nAsha,"x,y"\r\nRahim,\'=1+1\r\n'
    );
  });

  it("builds a dated, meaningful filename", () => {
    assert.equal(
      csvFilename("parcels", new Date("2026-12-13T23:59:00.000Z")),
      "parcels-2026-12-13.csv"
    );
  });
});
