# /council/ (ship-3c)

Data: the council feed (today's turns by office, days), activity (hands at work now by role, queue by office), incidents (open, by office), and the agents' data (which agent belongs to which office).

1. Idea 1, general arrangement (`council/idea-1.png`): the ship cut away, a room for each office, lamp lit for a turn filed today, a crate for each open queue item. KEPT: ten-second test passes ("a ship's rooms, the lit ones are working"), and the rooms are the agents' pages, so the list that was already there becomes the picture and the map for the agents' pages.
2. Idea 2, the watch dial (`council/idea-2.png`): a 24 h ring, one lane per office, a lamp at each turn's time. DROPPED: pretty, but it re-draws Home's watch and bells and the page's own "today" lanes.
3. Idea 3, lamp calendar (`council/idea-3.png`): office rows by seven days of lamps. DROPPED: it is the page's own almanac and lanes again; it says nothing new and has no way to the agents.

Built: the existing list (links unchanged, same nav, ul, li, a, span) is laid out as the ship, aft to fore (Small Council aft, Goldentooth Works fore on the lower deck); `src/scripts/council-deck.ts` lights it from the feeds already read (an old or missing feed lights nothing; only colours and a bar change, never a size).
