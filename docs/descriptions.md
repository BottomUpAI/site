# Page descriptions

Every page on bottomuplabs.ai and its blog, wiki and notebooks hosts has a `<meta name="description">`: one or two plain sentences saying what a stranger will find there. It is what a search result and a shared link show under the title.

`packages/site-tools/check-descriptions.mjs` runs at the end of each site's `verify` and fails a built page that has none, has fewer than three words, repeats its title (with or without the site's name, ignoring case and punctuation), or runs over 200 characters. A redirect stub (a moved page's old address) is left alone.

Where they come from:

- A page of its own (Builds, Council, Timeline, About, the wiki's and blog's front pages) has a sentence written in its file.
- A generated page takes its sentence from its own data: a journal entry's day and summary, a study's answer, a wiki page's `description`, a notebook's first paragraph (or, with none, a sentence made from its title, subject and status), a subject's notebooks in order, a card's kind and notebook, an agent's name and office.
- Nathan's name appears only where the page really is about him: About's last line, the wiki's Darkdell page, and the learning pages, which are about his lessons.
