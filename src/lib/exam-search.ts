type Searchable = { title: string; code: string };

/** Lower case without accents, so "kien truc" finds "Kiến trúc". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** Every word of the query is in the title, the code or the vendor's name. A code may be typed without its dashes. */
export function matchesExam(query: string, exam: Searchable, vendor: string) {
  const text = fold(`${exam.title} ${exam.code} ${vendor} ${exam.code.replace(/-/g, "")}`);
  return fold(query).split(/\s+/).every((word) => text.includes(word));
}
