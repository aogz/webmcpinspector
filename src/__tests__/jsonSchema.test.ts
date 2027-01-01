import { describe, expect, it } from "vitest";
import { exampleFor, schemaProblems, startingArgs, validate } from "../shared/jsonSchema";

const schema = {
  type: "object",
  properties: {
    guests: { type: "integer", minimum: 1, maximum: 8 },
    date: { type: "string", format: "date" },
    seating: { type: "string", enum: ["inside", "terrace"] },
    tags: { type: "array", items: { type: "string" }, uniqueItems: true },
  },
  required: ["guests", "date"],
};

describe("validate", () => {
  it("accepts a valid value", () => {
    expect(validate({ guests: 2, date: "2026-11-20", seating: "terrace" }, schema)).toEqual([]);
  });

  it("reports every problem with its path", () => {
    const errors = validate({ guests: 0, seating: "roof", tags: ["a", "a"] }, schema);
    expect(errors.map((e) => e.path)).toEqual(expect.arrayContaining(["$", "$.guests", "$.seating", "$.tags"]));
    expect(errors.find((e) => e.message.includes('"date"'))).toBeTruthy();
  });

  it("treats integers as numbers but not the reverse", () => {
    expect(validate(2, { type: "number" })).toEqual([]);
    expect(validate(2.5, { type: "integer" })).toHaveLength(1);
  });

  it("checks formats and patterns", () => {
    expect(validate("tomorrow", { type: "string", format: "date" })).toHaveLength(1);
    expect(validate("abc", { type: "string", pattern: "^[0-9]+$" })).toHaveLength(1);
  });
});

describe("schemaProblems", () => {
  it("flags required properties that do not exist", () => {
    expect(schemaProblems({ type: "object", properties: {}, required: ["x"] })).toHaveLength(1);
  });

  it("flags unknown types and empty enums", () => {
    expect(schemaProblems({ type: "object", properties: { a: { type: "str" }, b: { enum: [] } } })).toHaveLength(2);
  });
});

describe("exampleFor", () => {
  it("builds a value that satisfies the schema", () => {
    const example = exampleFor(schema) as Record<string, unknown>;
    expect(example.seating).toBe("inside");
    expect(validate(example, schema)).toEqual([]);
  });
});

describe("startingArgs", () => {
  const text = (description: string, more = {}) => ({ type: "string", description, ...more });

  it("fills only the required values, so optional filters don't narrow the result", () => {
    const args = startingArgs(schema);
    expect(Object.keys(args).sort()).toEqual(["date", "guests"]);
    expect(validate(args, schema)).toEqual([]);
  });

  it("takes an example from the description when it fits the schema", () => {
    const dish = (more = {}) => startingArgs({ type: "object", properties: { dish: text('The dish, e.g. "pizza".', more) }, required: ["dish"] });
    expect(dish()).toEqual({ dish: "pizza" });
    expect(dish({ pattern: "^[0-9]+$" })).toEqual({});
  });

  it("searches for something, and leaves what it can't guess empty", () => {
    const properties = { query: text("What to look for"), orderId: text("The order"), ids: { type: "array", items: { type: "string" } } };
    expect(startingArgs({ type: "object", properties, required: ["query", "orderId", "ids"] })).toEqual({ query: "test" });
  });

  it("goes into nested objects and survives odd schemas", () => {
    const ask = { type: "object", properties: { query: text("The question"), topic: text("Optional") }, required: ["query"] };
    expect(startingArgs({ type: "object", properties: { ask }, required: ["ask", "gone"] })).toEqual({ ask: { query: "test" } });
    expect(startingArgs(undefined)).toEqual({});
  });
});
