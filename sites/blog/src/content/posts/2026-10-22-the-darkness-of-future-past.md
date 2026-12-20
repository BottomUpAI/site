---
title: "The Darkness of Future Past"
date: 2026-10-22
description: "To all the flashcard decks I've loved before..."
draft: true
---
_This post is postdated to provide coherent context on events in the recent past, before I really figured this site out._

I've been wanting to become a better engineer, scientist, and mathematician for some time, but recently it's become a bit of an obsession. This post will describe a bit of that journey.




How the notebooks, cards, drill and the tools around them came to be. Sources: the git logs of this repo and of `~/Projects/BottomUpLabs/notebooks` (which holds the history from Nov 4 on, and the whole system since Dec 5), the day files, the dated design notes in `docs/` and `docs/superpowers/specs/`, and the notebooks repo's `docs/` (`decks.md`, `dsa.md`, `predictions.md`) and `index.yaml` files. Counts appear only where a source states them. "Nathan" lines are what he did or decided; "Built" lines are what was made for him.

## Overview

It started as an ordinary Anki given (Oct 22) fed by reading cards from the `study` skill, and those were dropped on Nov 1 for a fresh start. Between Nov 4 and Nov 7 the shape changed for good. He worked einops and PyTorch tutorials as notebooks, cards became code that is run and checked (`exec-python-v1`, Nov 5), and on Nov 7 basic and cloze cards went. The same day the DSA atom notebooks began: Arrays 01 to 14 between Nov 7 and Dec 6, with cell cards checked by tests. Torch cards grew from ARENA 0.0, Bourke 00 and ARENA 0.2 (Nov 10 to 18), and on Nov 24 ARENA became a tour, with its learning moved into ML atom notebooks and component cards. Lean cards arrived Nov 30, along with one drill engine under every kind, one tracker and (Dec 1 to 3) one lesson contract. On Dec 5 the system moved to the public BottomUpLabs/notebooks repo. There it became one drill notebook for every kind, prose and design cards were removed, and every card had to have a notebook. ARENA became a capstone with a summer 2028 horizon. December added kinds and subjects: shaders (Dec 7), Lean lesson notebooks (Dec 8), Tensors 1, CNN ladder cards (Dec 10), Rust (Dec 15) and math cards (Dec 16). There were also difficulty ratings and a second pass through Arrays 03 to 14 (from Dec 6). Dec 16 and 17 set the card-writing rules (clear over short, what never how, pretests). Dec 18 was a big repair day: holds on unfinished notebooks, grades that are never lost or doubled, one way to reach Anki, any miss counting as Again, and second passes for NES 1, NES 2 and Rust 1.

---

## Oct 22

- Built: Anki becomes a daily given in the day files, with a Log section and `tools/stats.py` (commit `99d1754`).
