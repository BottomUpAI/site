// Nathan's words on a learning page, or none. The pages ask for an entry of
// the `learning` collection (src/content/learning) and pass it here with the
// page's plain label. A page whose entry is missing, or says `hide: true`,
// gets no paragraph and the label as its description: the council never
// writes his words, and a hidden hole leaves nothing behind.
export type WordsEntry = { data: { description: string; hide: boolean } };

export type Words = { description: string; show: boolean };

export function words(entry: WordsEntry | undefined, label: string): Words {
  if (entry === undefined || entry.data.hide) return { description: label, show: false };
  return { description: entry.data.description, show: true };
}
