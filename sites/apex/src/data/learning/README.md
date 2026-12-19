# The learning window's feed

`feed.json` here is the learning window's one source: an event stream emitted
by the boot-camp tooling (`tools/learning_feed.py`), checked against its schema
there, copied here by `tools/public_record.py publish --write`, and committed by
autopublish (`tools/autopublish/autopublish.sh`), which takes `feed.json` from
this folder and nothing else. Never written by hand.

While there is no `feed.json`, the apex builds no learning window
(`src/lib/learning-feed.mjs`). This folder existing is what tells the boot-camp
tooling the site has the window, so it starts copying the feed.
