import { oid64 } from "../src/index.ts";

export interface Converter {
  id: string;
  title: string;
  description: string;
  sourceLabel: string;
  sourceHint: string;
  encodedHint: string;
  example: string;
  encode: (value: string) => string;
  decode: (value: string) => string;
}

export const converters: readonly Converter[] = [
  {
    id: "objectid",
    title: "MongoDB ObjectId",
    description: "The same 12 bytes, in 16 URL-safe characters.",
    sourceLabel: "ObjectId",
    sourceHint: "24 hex characters, either case",
    encodedHint: "16 characters · standard base64url",
    example: "581653766c5dbc10f0aceb55",
    encode: (value) => oid64.fromObjectId(value),
    decode: (value) => oid64.toObjectId(value),
  },
  {
    id: "uuid",
    title: "UUID",
    description: "A shorter UUID, with every bit preserved.",
    sourceLabel: "UUID",
    sourceHint: "36 characters with dashes, or 32 hex characters",
    encodedHint: "22 characters · oid64 format, not standard base64url",
    example: "6d2bb408-3176-42d3-b473-3d251f19569f",
    encode: (value) => oid64.fromUUID(value),
    decode: (value) => oid64.toUUID(value),
  },
  {
    id: "integer",
    title: "Integer",
    description: "Whole numbers across JavaScript’s safe integer range.",
    sourceLabel: "Decimal integer",
    sourceHint: "0 to 9,007,199,254,740,991, without separators",
    encodedHint: "1 to 9 characters · numeric base 64",
    example: "6083061",
    encode: (value) => {
      if (!/^\d+$/.test(value))
        throw new Error("Enter a non-negative whole number using digits only.");
      const number = Number(value);
      if (!Number.isSafeInteger(number)) {
        throw new Error("This exceeds 9,007,199,254,740,991. Use the BigInt converter below.");
      }
      return oid64.fromInt(number);
    },
    decode: (value) => String(oid64.toInt(value)),
  },
  {
    id: "bigint",
    title: "BigInt",
    description: "Larger integers, without losing precision.",
    sourceLabel: "Decimal BigInt",
    sourceHint: "Non-negative digits; an optional trailing n is accepted",
    encodedHint: "Variable length · numeric base 64",
    example: "1234567890123456789",
    encode: (value) => {
      if (!/^\d+n?$/.test(value)) {
        throw new Error("Enter non-negative decimal digits, optionally followed by n.");
      }
      return oid64.fromBigInt(BigInt(value.replace(/n$/, "")));
    },
    decode: (value) => String(oid64.toBigInt(value)),
  },
];
