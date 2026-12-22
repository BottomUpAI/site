Frozen copies of Nathan's Home and About pages (as on main Dec 21, About without its old
`timeline:` block, which the build now refuses), used by `npm run build:fixtures` so the browser and
screenshot tests judge layout and behavior, not his latest words: an edit that changes a page's
height must not hold back its own publishing (site#107). PR previews use the same build, so they
show these copies, not his edit. Update them only together with the screenshot baselines (the
"Update Visual Baselines" workflow), when the layout itself is meant to change.
