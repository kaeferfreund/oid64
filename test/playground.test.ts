import { describe, expect, test } from "bun:test";
import { converters } from "../site/converters.ts";

const integer = converters.find((converter) => converter.id === "integer")!;
const bigint = converters.find((converter) => converter.id === "bigint")!;

describe("playground decimal parsing", () => {
  test("retains the full safe-integer boundary", () => {
    const maximum = "9007199254740991";
    expect(integer.decode(integer.encode(maximum))).toBe(maximum);
  });

  test.each(["9007199254740992", "9007199254740993", "9".repeat(400)])(
    "rejects unsafe integers before any rounded value can be encoded: %s",
    (value) => {
      expect(() => integer.encode(value)).toThrow("BigInt converter");
    },
  );

  test.each(["", "-1", "1.5", "1e3", "0x10", "1,000", "12n", "Infinity"])(
    "rejects non-decimal integer notation: %s",
    (value) => {
      expect(() => integer.encode(value)).toThrow("digits only");
    },
  );

  test("zero is a valid value in both numeric converters", () => {
    expect(integer.encode("0")).toBe("A");
    expect(integer.decode("A")).toBe("0");
    expect(bigint.encode("0n")).toBe("A");
    expect(bigint.decode("A")).toBe("0");
  });

  test("BigInt never passes through Number, with or without a literal suffix", () => {
    const decimal = "123456789012345678901234567890123456789012345678901234567890";
    const encoded = bigint.encode(decimal);
    expect(bigint.encode(`${decimal}n`)).toBe(encoded);
    expect(bigint.decode(encoded)).toBe(decimal);
  });

  test.each(["", "-1n", "1.5", "1e3", "0x10", "1,000", "n", "12nn"])(
    "rejects non-decimal BigInt notation: %s",
    (value) => {
      expect(() => bigint.encode(value)).toThrow("decimal digits");
    },
  );
});
