import { PAGES } from "./pages";

// The apex's page templates, for the column test (columns.spec.ts) and the tablet pictures (tablet.spec.ts): The templates are the pages of pages.ts, one agent page of each layout, and the learning pages
// (which pages.ts leaves to learning.spec.ts).
// `picture: false`: the column test visits it, but it has no tablet picture (the run's time budget: it repeats the frame of a template that has one).
export const TEMPLATES: { name: string; path: string; picture?: boolean }[] = [
  ...PAGES.filter((p) => !p.name.startsWith("agent page") && !p.name.startsWith("research study")).map((p) => (p.visual === false ? { ...p, picture: false } : p)),
  { name: "research study", path: PAGES.find((p) => p.name.startsWith("research study"))!.path },
  { name: "agent page (rook)", path: "/agents/rook/" },
  { name: "agent page (lintel)", path: "/agents/lintel/", picture: false },
  { name: "learning", path: "/learning/" },
  { name: "learning subject", path: "/learning/widgets/", picture: false },
  { name: "learning notebook", path: "/learning/widgets/01-first-widget/", picture: false },
  { name: "learning card", path: "/learning/card/1001/", picture: false },
  { name: "learning heartbeat", path: "/learning/heartbeat/", picture: false },
];

