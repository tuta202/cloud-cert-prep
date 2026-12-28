import { describe, expect, it } from "vitest";
import { exportCard, fileName, LIMITS, parseCards, questionCard, toAnki, toQuizlet, type StudyRow } from "../src/lib/flashcards";

const row = (over: Partial<StudyRow>): StudyRow => ({ id: "1", number: 1, question_text: "Which?", options: ["A. One", "B. Two"], correct_answers: ["B"], explanation: "Because.", ...over });

describe("reading a deck", () => {
  it("reads what Quizlet exports: a tab, one card a line", () => {
    expect(parseCards("S3\tObject storage\r\nEC2\tVirtual servers\r\n")).toEqual({
      cards: [{ front: "S3", back: "Object storage" }, { front: "EC2", back: "Virtual servers" }],
      skipped: 0,
    });
  });

  it("splits typed lines at the first separator and joins the lines below to the card", () => {
    expect(parseCards("IAM, users, roles\nVPC, a network\nwith subnets").cards).toEqual([{ front: "IAM", back: "users, roles" }, { front: "VPC", back: "a network\nwith subnets" }]);
    expect(parseCards("a;b", "semicolon").cards).toEqual([{ front: "a", back: "b" }]);
    expect(parseCards("a;b\tc", "auto").cards).toEqual([{ front: "a;b", back: "c" }]);
  });

  it("keeps quotes that are part of a term", () => {
    expect(parseCards('"Shared" model\tWho does what\nB\t"x" or "y"').cards).toEqual([{ front: '"Shared" model', back: "Who does what" }, { front: "B", back: '"x" or "y"' }]);
  });

  it("reads an Anki plain text export with its header lines, quoted fields and HTML", () => {
    const file = '#separator:tab\n#html:true\n#tags column:3\nS3<br>bucket\t"Holds <b>objects</b>\nwith ""keys"" &amp; data"\taws storage\n<div>a</div>\t&lt;id&gt;<img src="x.png">\t';
    expect(parseCards(file)).toEqual({
      cards: [{ front: "S3\nbucket", back: 'Holds objects\nwith "keys" & data' }, { front: "a", back: "<id>[image]" }],
      skipped: 0,
    });
  });

  it("leaves angle brackets alone when the file does not say it is HTML", () => {
    expect(parseCards("arn\tarn:aws:iam::<account>:root").cards[0].back).toBe("arn:aws:iam::<account>:root");
  });

  it("counts what does not make a card", () => {
    expect(parseCards("a\t\nb\tc\n\td")).toEqual({ cards: [{ front: "b", back: "c" }], skipped: 2 });
    expect(parseCards(`a\t${"x".repeat(LIMITS.back + 1)}`)).toEqual({ cards: [], skipped: 1 });
    expect(parseCards("q\ta\n".repeat(LIMITS.cards + 3)).skipped).toBe(3);
    expect(parseCards("")).toEqual({ cards: [], skipped: 0 });
  });
});

describe("cards from questions", () => {
  it("takes an option's own letter off and marks the right ones", () => {
    expect(questionCard(row({})).choices).toEqual([{ label: "A", text: "One", right: false }, { label: "B", text: "Two", right: true }]);
    expect(questionCard(row({ options: ["B. kept", "plain"] })).choices.map((c) => c.text)).toEqual(["B. kept", "plain"]);
  });

  it("writes a question and a grouped question as two sides", () => {
    expect(exportCard(row({}))).toEqual({ front: "Which?\n\nA. One\nB. Two", back: "B. Two\n\nBecause." });
    const grouped = exportCard(row({ options: ["group1:Encrypts | Yes, No", "group2:blank1 | S3, EC2"], correct_answers: ["group1:Yes", "group2:S3"] }));
    expect(grouped).toEqual({ front: "Which?\n\n1. Encrypts (Yes / No)\n2. Row 2 (S3 / EC2)", back: "1: Yes\n2: S3\n\nBecause." });
  });
});

describe("writing a deck", () => {
  const cards = [{ front: 'Use `aws_s3`?\n"yes" <b>\tok', back: "**Sure** [doc](https://x.test/a) ![d](https://x.test/i.png)" }];

  it("writes an Anki file that reads back", () => {
    const file = toAnki(cards, "My\tdeck", true);
    expect(file.startsWith("#separator:tab\n#html:true\n#deck:My deck\n")).toBe(true);
    expect(file).toContain("<code>aws_s3</code>");
    expect(file).toContain("&lt;b&gt;");
    expect(file).toContain("<b>Sure</b>");
    expect(parseCards(file).cards).toEqual([{ front: 'Use aws_s3?\n"yes" <b> ok', back: "Sure doc [image]" }]);
  });

  it("writes plain text as it is for Anki and for Quizlet", () => {
    const plain = [{ front: "a **b**\nc", back: "<d>" }];
    expect(parseCards(toAnki(plain, "d", false)).cards).toEqual([{ front: "a **b**\nc", back: "<d>" }]);
    expect(toQuizlet(plain, false)).toBe("a **b** / c\t<d>\n");
  });

  it("puts each Quizlet card on one line with one tab", () => {
    expect(toQuizlet(cards, true)).toBe('Use aws_s3? / "yes" <b> ok\tSure doc (https://x.test/a) https://x.test/i.png\n');
  });

  it("names the file after the deck", () => {
    expect(fileName("AZ-900: câu sai!", "anki")).toBe("AZ-900-câu-sai-anki.txt");
    expect(fileName("///", "quizlet")).toBe("cards-quizlet.txt");
  });
});
