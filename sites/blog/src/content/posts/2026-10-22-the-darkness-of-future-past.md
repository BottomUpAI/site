---
title: "The Darkness of Future Past"
date: 2026-10-22
description: "A brief history, backfilled, of what I've tried so far."
draft: true
---
_This post is postdated to provide coherent context on events in the recent past, before I really figured this site out._

I've been wanting to become a better engineer, scientist, and mathematician for some time, but recently it's become a bit of an obsession. This post will describe a bit of that journey.

On January 1, 2027, I will enter my sixteenth year as a professional software engineer. My career, so far, has been undistinguished. I have a difficult history with [[Mathematics]]. I never prepared for coding or system design or behavioral interviews. My belief was that if I did good work, was polite and agreeable, was loyal, and behaved with integrity, that I would never hurt for finding a job.

That was, of course, very naïve of me.

In reality, I have worked at three different companies, all small, none household names.

I was at my first job for four years. That company has never had more than ten employees, and everyone I worked with in my time there - which ended 11 years ago - is either still working there or is deceased.

I was at my second job for almost five years. It is a small news company in New Jersey, and I was one of only three engineers in my time there.

My third job, where I've now been for over six years, has seen significantly better engineering from me, and I've worked on several different teams in different capacities. But it is a small civic tech company, a bit of a boutique type, and it has been struggling the past couple of years as a result of the capriciousness and recklessness of the government.

In March of 2025, I found a paper, [Simulation Intelligence: Towards a New Generation of Scientific Methods](https://arxiv.org/abs/2112.03235), which I devoured. It reawakened a lot of ambitions in myself that had laid largely dormant for some years. I wanted to be better.

But I didn't really know _how_ to become better, and so for a while I flailed around ineffectively:
- I bought more books on technology from Manning, O'Reilly, No Starch Press, et al. I'd bought many books before, and read many books, but I felt... incomplete. Unsatisfied. I didn't feel like they helped me grow, even when I thought the book was wonderful! It felt like cramming, and I was generally either bored or simply didn't seem to retain the information.
- I subscribed to LeetCode and a few other services along those lines. By `$DEITY`, I was going to **git gud**! I was going to be reversing linked lists in my sleep! I was gonna write red-black trees until they were black and blue! But I didn't feel like I learned much.
- I checked out graduate and doctoral programs at colleges, but none were near enough, none were cheap enough, and I didn't really have any idea how that was going to work either personally or professionally. And I wasn't sure I'd even be admitted, what degree would be best, etc.
- I checked out flashcards, but I could tell almost immediately that they weren't working for me. I couldn't meaningfully evaluate my own responses. They provided scant functionality for line-level or DSA problems. I could feel that it just wasn't the right approach.

The only thing that really seemed to work was [[MathAcademy]].

That was a bit of a shock to me, of course, but I felt I understood _why_ it worked - as I've documented on that wiki page.


It started as an ordinary Anki given (Oct 22) fed by reading cards from the `study` skill, and those were dropped on Nov 1 for a fresh start. Between Nov 4 and Nov 7 the shape changed for good. He worked einops and PyTorch tutorials as notebooks, cards became code that is run and checked (`exec-python-v1`, Nov 5), and on Nov 7 basic and cloze cards went. The same day the DSA atom notebooks began: Arrays 01 to 14 between Nov 7 and Dec 6, with cell cards checked by tests. Torch cards grew from ARENA 0.0, Bourke 00 and ARENA 0.2 (Nov 10 to 18), and on Nov 24 ARENA became a tour, with its learning moved into ML atom notebooks and component cards. Lean cards arrived Nov 30, along with one drill engine under every kind, one tracker and (Dec 1 to 3) one lesson contract. On Dec 5 the system moved to the public BottomUpLabs/notebooks repo. There it became one drill notebook for every kind, prose and design cards were removed, and every card had to have a notebook. ARENA became a capstone with a summer 2028 horizon. December added kinds and subjects: shaders (Dec 7), Lean lesson notebooks (Dec 8), Tensors 1, CNN ladder cards (Dec 10), Rust (Dec 15) and math cards (Dec 16). There were also difficulty ratings and a second pass through Arrays 03 to 14 (from Dec 6). Dec 16 and 17 set the card-writing rules (clear over short, what never how, pretests). Dec 18 was a big repair day: holds on unfinished notebooks, grades that are never lost or doubled, one way to reach Anki, any miss counting as Again, and second passes for NES 1, NES 2 and Rust 1.

---

## Oct 22

- Built: Anki becomes a daily given in the day files, with a Log section and `tools/stats.py` (commit `99d1754`).
