import { describe, expect, it } from "vitest";
import {
  addHighlight,
  findHighlight,
  joinPieces,
  makeHighlight,
  parseHighlight,
  parseHighlightList,
  removeHighlights,
  sameSpot,
  resolveOffset,
  snapToWords,
} from "@/lib/highlights";

const A = {};
const B = {};

describe("joinPieces / resolveOffset", () => {
  const pieces = [
    { text: "Hello ", block: A },
    { text: "world", block: A },
    { text: "Second paragraph", block: B },
  ];
  const { text, starts } = joinPieces(pieces);
  const lens = pieces.map((p) => p.text.length);

  it("separates blocks with a newline and keeps text inside a block together", () => {
    expect(text).toBe("Hello world\nSecond paragraph");
    expect(starts).toEqual([0, 6, 12]);
  });

  it("maps offsets to pieces", () => {
    expect(resolveOffset(starts, lens, 2, "start")).toEqual({ index: 0, offset: 2 });
    expect(resolveOffset(starts, lens, 6, "start")).toEqual({ index: 1, offset: 0 });
    expect(resolveOffset(starts, lens, 5, "end")).toEqual({ index: 0, offset: 5 });
  });

  it("treats the newline between blocks as the end of one and the start of the next", () => {
    // start on the newline -> beginning of the next block; end just after the newline -> end of the previous block
    expect(resolveOffset(starts, lens, 11, "start")).toEqual({ index: 2, offset: 0 });
    expect(resolveOffset(starts, lens, 12, "end")).toEqual({ index: 1, offset: 5 });
    expect(resolveOffset(starts, lens, text.length, "end")).toEqual({ index: 2, offset: 16 });
    expect(resolveOffset(starts, lens, text.length, "start")).toBeNull();
  });
});

describe("makeHighlight", () => {
  const text = "  The quick brown fox jumps over the lazy dog.  ";

  it("trims whitespace at the edges and records context", () => {
    const h = makeHighlight("q", text, 0, text.length, 1000)!;
    expect(h.quote).toBe("The quick brown fox jumps over the lazy dog.");
    expect(h.t).toBe(1000);
    const mid = makeHighlight("q", text, text.indexOf("brown"), text.indexOf("fox") + 3)!;
    expect(mid.quote).toBe("brown fox");
    expect(mid.prefix.endsWith("quick ")).toBe(true);
    expect(mid.suffix.startsWith(" jumps")).toBe(true);
  });

  it("refuses an empty or oversized selection", () => {
    expect(makeHighlight("q", "   ", 0, 3)).toBeNull();
    expect(makeHighlight("q", "abc", 2, 2)).toBeNull();
    expect(makeHighlight("q", "x".repeat(3000), 0, 3000)).toBeNull();
    expect(makeHighlight("q", "x".repeat(1001), 0, 1001)).toBeNull();
  });

  it("gives different ids", () => {
    expect(makeHighlight("q", "abc", 0, 3)!.id).not.toBe(makeHighlight("q", "abc", 0, 3)!.id);
  });
});

const spot = (text: string, h: Parameters<typeof findHighlight>[1]) => {
  const f = findHighlight(text, h);
  return f && { start: f.start, end: f.end };
};

describe("findHighlight: the quote itself", () => {
  it("finds the quote", () => {
    const text = "alpha beta gamma";
    const h = makeHighlight("q", text, 6, 10)!;
    expect(spot(text, h)).toEqual({ start: 6, end: 10 });
  });

  it("uses the surrounding words to pick the right one of several", () => {
    const text = "red apple here. green apple there. blue apple again.";
    const second = text.indexOf("apple", text.indexOf("green"));
    const h = makeHighlight("q", text, second, second + 5)!;
    expect(spot(text, h)).toEqual({ start: second, end: second + 5 });
    // still the right one when text before it changed a little
    const edited = "A red apple here. green apple there. blue apple again.";
    const found = spot(edited, h)!;
    expect(edited.slice(found.start - 6, found.end)).toBe("green apple");
  });

  it("returns null when the passage is gone", () => {
    const h = makeHighlight("q", "alpha beta gamma", 6, 10)!;
    expect(spot("something else entirely", h)).toBeNull();
  });
});

describe("findHighlight: the same words in several places", () => {
  const q = "Restart the service after changing the config.";
  const sections = (redis = `Edit redis.conf. ${q} Done.`) => `## Nginx\nEdit nginx.conf. ${q} Done.\n\n## Redis\n${redis}\n\n## Postgres\nEdit pg.conf. ${q} Done.`;
  const nth = (text: string, n: number) => {
    let i = -1;
    for (let k = 0; k <= n; k++) i = text.indexOf(q, i + 1);
    return i;
  };

  it("highlights only the copy that was chosen, not every copy", () => {
    const t = sections();
    const h = makeHighlight("q", t, nth(t, 1), nth(t, 1) + q.length)!;
    expect(h.n).toBe(1);
    expect(spot(t, h)).toEqual({ start: nth(t, 1), end: nth(t, 1) + q.length });
  });

  it("still finds the chosen copy when text around it was edited", () => {
    const t = sections();
    const h = makeHighlight("q", t, nth(t, 1), nth(t, 1) + q.length)!;
    const edited = t.replace("Edit redis.conf.", "Edit the redis.conf file.");
    const found = spot(edited, h)!;
    expect(edited.slice(found.start - 30, found.start)).toContain("redis.conf");
    expect(edited.slice(found.start, found.end)).toBe(q);
  });

  it("does not hand the highlight to another copy when the chosen copy is deleted", () => {
    const t = sections();
    const h = makeHighlight("q", t, nth(t, 1), nth(t, 1) + q.length)!;
    expect(findHighlight(sections("Edit redis.conf. Done."), h)).toBeNull();
  });

  it("follows the chosen copy when it was reworded while another copy stays as it was", () => {
    const t = sections();
    const h = makeHighlight("q", t, nth(t, 1), nth(t, 1) + q.length)!;
    const edited = sections(`Edit redis.conf. Restart the service after changing the settings. Done.`);
    const found = findHighlight(edited, h)!;
    expect(found.moved).toBe(true);
    expect(edited.slice(found.start, found.end)).toBe("Restart the service after changing the settings.");
  });

  it("tells copies with exactly the same surroundings apart by their number", () => {
    const row = `| ${q} |`;
    const t = [row, row, row, row].join("\n");
    const at = (n: number) => {
      let i = -1;
      for (let k = 0; k <= n; k++) i = t.indexOf(q, i + 1);
      return i;
    };
    let items: ReturnType<typeof makeHighlight>[] = [];
    for (const n of [0, 1, 2, 3]) items = [...items, makeHighlight("q", t, at(n), at(n) + q.length, n + 1)!];
    expect(items.map((h) => h!.n)).toEqual([0, 1, 2, 3]);
    let kept: NonNullable<(typeof items)[number]>[] = [];
    for (const h of items) kept = addHighlight(kept, h!);
    expect(kept).toHaveLength(4);
    expect(kept.map((h) => spot(t, h)!.start)).toEqual([0, 1, 2, 3].map(at));
  });

  it("keeps the old rule for a highlight made before copies were numbered", () => {
    const old = { id: "o", r: "q" as const, quote: "same", prefix: "| ", suffix: " |", t: 1 };
    expect(addHighlight([old], { ...old, id: "n", n: 1 })).toHaveLength(1);
    expect(addHighlight([{ ...old, n: 0 }], { ...old, id: "n", n: 1 })).toHaveLength(2);
    expect(addHighlight([{ ...old, n: 1 }], { ...old, id: "n", n: 1 })).toHaveLength(1);
  });

  it("still finds a unique passage that was moved elsewhere", () => {
    const t = "Intro text here.\nBridge has no DNS so names fail.\nOther text.";
    const h = makeHighlight("q", t, t.indexOf("Bridge"), t.indexOf("fail.") + 5)!;
    const moved = "Intro text here.\nOther text.\nBridge has no DNS so names fail.";
    expect(spot(moved, h)).toEqual({ start: moved.indexOf("Bridge"), end: moved.indexOf("fail.") + 5 });
  });
});

describe("occurrence number and generations", () => {
  it("is kept by parseHighlight when it is a whole number from 0 to 9999, dropped otherwise", () => {
    const base = { id: "a", r: "q", quote: "q", prefix: "", suffix: "", t: 1 };
    expect(parseHighlight({ ...base, n: 3 })?.n).toBe(3);
    for (const n of [-1, 10000, 1.5, "2", null, Infinity]) expect(parseHighlight({ ...base, n })).toEqual(base);
  });
});

describe("list handling", () => {
  const h1 = makeHighlight("q", "one two three", 0, 3, 1)!;
  const h2 = makeHighlight("q", "one two three", 4, 7, 2)!;

  it("adds, ignores duplicates and removes", () => {
    let items = addHighlight([], h1);
    items = addHighlight(items, h2);
    expect(items).toHaveLength(2);
    expect(addHighlight(items, { ...h1, id: "other" })).toHaveLength(2);
    expect(removeHighlights(items, [h1.id]).map((x) => x.id)).toEqual([h2.id]);
  });

  it("keeps at most 50, newest last", () => {
    let items: ReturnType<typeof addHighlight> = [];
    for (let i = 0; i < 55; i++) items = addHighlight(items, makeHighlight("q", `word${i}`, 0, `word${i}`.length, i)!);
    expect(items).toHaveLength(50);
    expect(items[49].quote).toBe("word54");
    expect(items[0].quote).toBe("word5");
  });
});

describe("parseHighlightList", () => {
  it("round-trips what the database holds", () => {
    const h = makeHighlight("e", "one two three", 4, 7, 5)!;
    expect(parseHighlightList(JSON.parse(JSON.stringify([h])))).toEqual([h]);
  });

  it("survives garbage, and keeps one of two with the same id", () => {
    expect(parseHighlightList(null)).toEqual([]);
    expect(parseHighlightList("not a list")).toEqual([]);
    expect(parseHighlightList({})).toEqual([]);
    const ok = { id: "b", r: "q", prefix: "", suffix: "", t: 1 };
    const list = parseHighlightList([1, null, { ...ok, id: "a", quote: "  " }, { ...ok, quote: "ok" }, { ...ok, quote: "dup" }]);
    expect(list.map((i) => i.quote)).toEqual(["ok"]);
  });
});

describe("parseHighlight (one highlight from somewhere untrusted)", () => {
  const good = { id: "a1", r: "q", quote: "hello", prefix: "say ", suffix: " now", t: 1 };
  it("accepts a well-formed highlight and drops unknown fields", () => {
    expect(parseHighlight({ ...good, evil: "x" })).toEqual(good);
  });
  it("refuses anything else", () => {
    for (const bad of [null, "x", 5, [], {}, { ...good, quote: "   " }, { ...good, id: "" }, { ...good, t: "1" }, { ...good, t: NaN }, { ...good, prefix: "x".repeat(65) }, { ...good, quote: "q".repeat(1001) }, { ...good, r: "x" }, { ...good, r: undefined }]) {
      expect(parseHighlight(bad)).toBeNull();
    }
  });
});

describe("snapToWords / makeHighlight", () => {
  const text = "Containers cannot reach each other by name.";
  it("takes a word cut in two whole, at either end", () => {
    const start = text.indexOf("ntainers");
    const end = text.indexOf("other") + 2;
    expect(text.slice(...Object.values(snapToWords(text, start, end)) as [number, number])).toBe("Containers cannot reach each other");
  });
  it("leaves a selection that already ends on word edges alone", () => {
    const start = text.indexOf("cannot");
    expect(snapToWords(text, start, start + "cannot".length)).toEqual({ start, end: start + 6 });
  });
  it("works with Vietnamese letters", () => {
    const vi = "Mạng bridge không có DNS nội bộ.";
    const h = makeHighlight("q", vi, vi.indexOf("ông có"), vi.indexOf("DNS") + 2)!;
    expect(h.quote).toBe("không có DNS");
  });
  it("cuts Chinese and Japanese by words, not by the whole run of characters", () => {
    const zh = "我们今天学习网络桥接和容器的名字解析。";
    const h = makeHighlight("q", zh, zh.indexOf("天学"), zh.indexOf("天学") + 2)!;
    expect(h.quote.length).toBeLessThan(zh.length / 2);
    expect(h.quote).toContain("天学");
  });
  it("does not widen a selection that already stops on a word edge", () => {
    const t = "alpha beta gamma";
    expect(snapToWords(t, 6, 10)).toEqual({ start: 6, end: 10 });
  });
  it("trims spaces before widening", () => {
    const h = makeHighlight("q", text, text.indexOf(" each ot"), text.indexOf("other") + 2)!;
    expect(h.quote).toBe("each other");
  });
});

describe("findHighlight", () => {
  const text = "Bridge is the default network. Containers on the default bridge cannot reach each other by name, because it has no DNS.";
  const start = text.indexOf("the default bridge");
  const h = makeHighlight("q", text, start, text.indexOf(" by name"))!;

  it("finds an unchanged passage exactly", () => {
    expect(findHighlight(text, h)).toEqual({ start, end: start + h.quote.length, moved: false });
  });

  it("finds a passage where a word was changed", () => {
    const edited = text.replace("cannot reach", "cannot find");
    const found = findHighlight(edited, h)!;
    expect(found.moved).toBe(true);
    expect(edited.slice(found.start, found.end)).toBe("the default bridge cannot find each other");
  });

  it("finds a passage whose first words were rewritten, from the words around it", () => {
    const edited = text.replace("the default bridge cannot", "a plain bridge can't");
    const found = findHighlight(edited, h)!;
    expect(found).not.toBeNull();
    expect(edited.slice(found.start, found.end)).toBe("a plain bridge can't reach each other");
  });

  it("gives up when the passage was rewritten completely", () => {
    const edited = text.replace("the default bridge cannot reach each other", "networks made by hand are a different story");
    expect(findHighlight(edited, h)).toBeNull();
  });

  it("does not guess for short quotes", () => {
    const list = "set the value, get the value, put the value, let the value";
    const short = makeHighlight("q", list, list.indexOf("put"), list.indexOf("put") + "put the value".length)!;
    expect(findHighlight(list.replace("put the value, ", ""), short)).toBeNull();
  });

  it("does not move a deleted list item's highlight to the item next to it", () => {
    const steps = "Step one: install the package with npm.\nStep two: install the package with pip.\nStep three: install the package with cargo.";
    const two = makeHighlight("q", steps, steps.indexOf("Step two"), steps.indexOf("pip.") + 4)!;
    expect(findHighlight(steps.replace("Step two: install the package with pip.\n", ""), two)).toBeNull();
    const reworded = steps.replace("with pip", "using pip");
    const found = findHighlight(reworded, two)!;
    expect(reworded.slice(found.start, found.end)).toBe("Step two: install the package using pip.");
  });

  it("does not move a deleted command's highlight to the same command next to it", () => {
    const cmds = "Run docker network create mynet to make a bridge. Run docker network create other to make a bridge. Done.";
    const first = makeHighlight("q", cmds, 0, cmds.indexOf(" Run docker network create other"))!;
    expect(findHighlight(cmds.replace("Run docker network create mynet to make a bridge. ", ""), first)).toBeNull();
  });

  it("follows a passage whose last word changed (a negation removed)", () => {
    const t = "The host network has no isolation and ports are not mapped at all.";
    const hl = makeHighlight("q", t, t.indexOf("has no"), t.indexOf(" at all"))!;
    const edited = t.replace("are not mapped", "are mapped");
    const found = findHighlight(edited, hl)!;
    expect(edited.slice(found.start, found.end)).toBe("has no isolation and ports are mapped");
  });
});

describe("regions", () => {
  it("keep the highlights of one block apart from the same words in another", () => {
    const q = makeHighlight("q", "use a cache", 0, 11, 1)!;
    const e = makeHighlight("e", "use a cache", 0, 11, 2)!;
    expect(sameSpot(q, e)).toBe(false);
    expect(addHighlight([q], e)).toHaveLength(2);
    expect(q.r).toBe("q");
    expect(e.r).toBe("e");
  });
});
