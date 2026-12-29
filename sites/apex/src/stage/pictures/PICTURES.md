# PICTURES.md: every picture, its model and its prompt

All pictures were made through the painting service (model, size, quality, background and reference pictures as listed). Each piece used the chosen style plate (`plates/plate-B.png`) and often `kraken-test.png` (`kraken-ref.png`) or an accepted piece as references, so they share one hand. Pieces marked *redone* were made a second time because the first take had the wrong content (listed under Rejected). Unless a prompt says otherwise, every prompt from `batch.py` ends with the shared STYLE paragraph:

> Painted as one flat of a scenic painter's stage set: distemper and glue-size paint with visible brush strokes and fine ink engraving hatching on sawn plywood, cut out along its painted outline, with a thin pale raw plywood rim at the cut edge and a firm, even ink outline. Palette: ink navy, slate blue-grey, sepia, brass and worn ochre, one muted oxblood, parchment; any green is only a blue-gray or black-green, never bright. Lit from below by footlights. Grave, handsome, handmade; not cartoon, not cute, not glossy fantasy art. No text, letters, numbers or signature. Isolated on a transparent background, nothing else in the picture.

The first plates (A: night harbor, B: hand-coloured chart, C: dark monster poster) were picked by a model that saw only the pictures and a screenshot of the live site: it chose **B**; I kept B but darkened it for night (see README rulings).

## plate-a
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background opaque, refs: none
- file: (not used on the page; kept in work/raw)
- prompt: A whole stage seen from the audience in an old playhouse: a hand-painted scenic set for a night harbor, built from layered flats of sawn plywood, each cut along its painted edge so the raw pale plywood rim shows. From back to front: a night sky with a low moon on a board, a far coast of crowded old harbor-town roofs and one lighthouse, five wave boards stacked one before another each with a scalloped sawn top edge, a three-masted square-rigged ship with pale sails standing between them on a stick, and one huge tentacle of a sea creature curling up from behind the front wave over the ship. Distemper and glue-size paint with visible brush strokes, engraving-like hatching in the shadows, deep navy, slate, oxblood and worn ochre. A row of footlights along the floor lights everything from below, throwing hard shadows upward onto the boards behind. Dark plywood wings at the sides, a heavy oxblood valance at the top. No text, no letters, no numbers, no signature anywhere in the picture. Muted, grave, handsome, handmade; not cartoon, not cute, not glossy fantasy art. Verdigris is only ever a blue-gray or black-green, never a bright green.

## plate-b
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background opaque, refs: none
- file: (not used on the page; kept in work/raw)
- prompt: A whole stage seen from the audience, painted like a hand-coloured old nautical chart brought to life as theatre scenery: layered flats of sawn plywood cut along their edges with the raw pale rim visible, a pale parchment-and-brass sky with ink-line hatching, a far coast of harbor-town roofs drawn in fine pen line and washes, wave boards in layers of grey-blue and ink with engraved cross-hatched water, a three-masted square-rigged ship in the middle, and a great kraken arm rising behind the front wave. Sepia ink, brass and ochre, slate blue, a little oxblood; calm, sober and precise; thin pen outlines, wash shading, visible paper and brush grain. Lit from footlights below with hard upward shadows between the boards. Plywood wings and an oxblood valance frame it. No text, no letters, no numbers, no signature anywhere in the picture. Muted, grave, handsome, handmade; not cartoon, not cute, not glossy fantasy art. Verdigris is only ever a blue-gray or black-green, never a bright green.

## plate-c
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background opaque, refs: none
- file: (not used on the page; kept in work/raw)
- prompt: A whole stage seen from the audience in an old playhouse at night, scenic boards painted in deep dark tones: a harbor under a heavy cloudy sky and a pale moon, lamplight in the windows of a far crowded harbor town, five layered wave boards cut from plywood with sawn scalloped crests, a three-masted square-rigged ship with ghostly pale sails and a few lit portholes between the waves, and an enormous oxblood-red kraken rising behind the front waves, its arms curled over the ship. Thick opaque scene-painter's distemper, dramatic chiaroscuro from footlights below, near-black navy, slate, oxblood and old gold; the raw plywood edge shows as a thin pale rim on every cut board; plywood wings and a dark red valance. Heavy, grave, uneasy mood. No text, no letters, no numbers, no signature anywhere in the picture. Muted, grave, handsome, handmade; not cartoon, not cute, not glossy fantasy art. Verdigris is only ever a blue-gray or black-green, never a bright green.

## ship
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/ship-s.webp
- prompt: A three-masted square-rigged sailing ship seen from the side, bow to the right, as a single cut-out stage flat: pale sails, thin rigging, small red pennants, a long dark hull whose side has a wide plain dark band with NO portholes, windows or decoration on it (portholes will be added later). The hull ends in a flat sawn bottom edge with a short wooden stick tab below the keel. No water, no waves, no sea around it. Same hand and palette as the reference stage plate. [+STYLE]

## head-lidded
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, plate-B.png
- file: art/head-lidded-s.webp
- prompt: The head and mantle of a giant kraken seen from the front, with NO arms or tentacles at all: just the great domed mantle and the heavy brow and face, with two heavy-lidded, half-closed amber eyes looking down, grave and tired. The lower edge of the face is a straight horizontal sawn cut, as a stage flat cut off to be hidden behind a wave board. Same beast, same oxblood and slate skin and engraving-like hatching as the first reference picture, in the hand of the second reference. [+STYLE]

## grip-back
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality high, background transparent, refs: kraken-ref.png, plate-B.png
- file: art/grip-back-s.webp
- prompt: One thick kraken arm shown as a stage flat, the BACK half of a grip: it rises from the left bottom edge of the picture (a straight sawn cut there), curves up and arches over to the right and ends at the right edge of the picture in a straight sawn cut, as if it passes behind a ship. Only the outside and the top of the arm shows, with suckers visible on its upper side. Same beast and skin as the first reference, in the hand of the second reference. [+STYLE]

## grip-front
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality high, background transparent, refs: kraken-ref.png, plate-B.png
- file: art/grip-front-s.webp
- prompt: One thick kraken arm shown as a stage flat, the FRONT half of a grip: it enters from the right edge of the picture (a straight sawn cut there), sweeps diagonally across the picture toward the left and downward, and ends in a tightly curled tip, with its row of round suckers facing the viewer. As if it wraps across the front of a ship's hull. Same beast and skin as the first reference, in the hand of the second reference. [+STYLE]

## head-open
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, head-lidded.png, plate-B.png
- file: art/head-open-s.webp
- prompt: The same kraken head and mantle as the second reference, same shape, same outline, same skin and straight sawn lower edge, no arms: but now the eyes are wide open, round, amber, awake, looking forward with dark slit pupils. Grave and watchful, a little alarming. [+STYLE]

## head-look
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, head-lidded.png, plate-B.png
- file: art/head-look-s.webp
- prompt: The same kraken head and mantle as the second reference, same shape, same outline, same skin and straight sawn lower edge, no arms: but now the eyes are huge, wide open, amber, both turned straight out at the viewer, dark pupils fixed on whoever looks. The brow is lowered and intent. Unsettling and patient. [+STYLE]

## eyes-pair
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: kraken-ref.png, head-lidded.png, plate-B.png
- file: art/eyes-pair-s.webp
- prompt: Only the top of a kraken's face as a low wide stage flat: the brow ridges and two wide open amber eyes with dark slit pupils watching the viewer, and above them a little of the dark mantle; cut off with a straight sawn horizontal edge just under the eyes, as if the face is rising just above a wave board. Same skin and hand as the references. [+STYLE]

## rise-frame
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality high, background transparent, refs: kraken-ref.png, head-lidded.png, plate-B.png
- file: (not used on the page; kept in work/raw)
- prompt: A whole-pose stage flat of the kraken rising: the domed head with half-closed eyes just emerging at the bottom of the picture, and two long arms lifting up on either side with curled tips, the lower edge cut straight across. Seen from the front. Same beast, skin and hand as the references. [+STYLE]

## sink-frame
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: kraken-ref.png, head-lidded.png, plate-B.png
- file: (not used on the page; kept in work/raw)
- prompt: A whole-pose stage flat of the kraken sinking: the upper dome of the head only, eyes closed to slits, with two limp arms hanging down and outward, the lower edge cut straight across, as it goes under a wave board. Same beast, skin and hand as the references. [+STYLE]

## rail-upper
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/rail-upper-s.webp
- prompt: The upper piece of a jointed kraken arm for a stage puppet, a single flat: a thick arm segment running diagonally from the lower left (a straight sawn cut at the thick end) to the upper right, where its thin end carries a round brass pin (a painted bolt head on a small brass washer) in a small ochre-brass hinge plate, as a pivot. Suckers along its upper side. Same beast, skin and hand as the references. [+STYLE]

## rail-lower
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png, rail-upper.png
- file: art/rail-lower-s.webp
- prompt: The lower piece of a jointed kraken arm for a stage puppet, a single flat: a hooked, tapering arm tip about as thick as an arm: at its thick end a round eye-plate with a round brass pin (a painted bolt head on a small brass washer) as the pivot, then it runs out and curls into a hook at the other end, as if gripping a ship's rail. Suckers along the inner side. Same beast, skin and hand as the references. [+STYLE]

## arm3-upper
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/arm3-upper-s.webp
- prompt: The base piece of a three-piece jointed kraken arm for a stage puppet, a single flat: a very thick arm segment, straight sawn cut at its thick end (bottom), slightly curved, ending at the top in a round brass pin (a painted bolt head on a small brass washer) set in a hinge plate. Suckers along one side. Same beast, skin and hand as the references. [+STYLE]

## arm3-mid
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/arm3-mid-s.webp
- prompt: The middle piece of a three-piece jointed kraken arm for a stage puppet, a single flat: a medium-thick curved arm segment with a round eye-plate carrying a round brass pin (a painted bolt head on a small brass washer) at its thick end and another round eye-plate with a brass pin at its thin end. Suckers along one side. Same beast, skin and hand as the references. [+STYLE]

## arm3-tip
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/arm3-tip-s.webp
- prompt: The tip piece of a three-piece jointed kraken arm for a stage puppet, a single flat: a thin tapering arm that starts with a round eye-plate carrying a round brass pin (a painted bolt head on a small brass washer) and ends in a tight spiral curl. Suckers along the inner side. Same beast, skin and hand as the references. [+STYLE]

## arm-curl-l
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/arm-curl-l-s.webp
- prompt: A whole kraken arm as one stage flat, tall: rising from a straight sawn cut at the bottom, swaying up in an S shape and ending in a big open curl whose tip leans to the left, suckers showing on the inside of the curves. Same beast, skin and hand as the references. [+STYLE]

## arm-curl-r
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/arm-curl-r-s.webp
- prompt: A whole kraken arm as one stage flat, tall: rising from a straight sawn cut at the bottom, swaying up in a long curve and ending in a tight tip curling over to the right, suckers showing along the inside. Same beast, skin and hand as the references. [+STYLE]

## arm-sweep
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/arm-sweep-s.webp
- prompt: A whole kraken arm as one stage flat, wide: a long low arm sweeping across horizontally from a straight sawn cut at the left edge, laying heavy along the picture and curling its tip up at the right. Suckers along its upper edge. Same beast, skin and hand as the references. [+STYLE]

## coil-back
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/coil-back-s.webp
- prompt: The back half of a kraken arm coil, a single stage flat: a thick arm loops up from the lower left in a high arch like a handle and returns down at the right; seen only from outside; both ends are straight sawn cuts at the bottom. Open space inside the arch. Same beast, skin and hand as the references. [+STYLE]

## coil-front
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality high, background transparent, refs: kraken-ref.png, grip-front.png, plate-B.png
- file: art/coil-front-s.webp
- prompt: The front half of a kraken arm coil, a single stage flat: a short thick arm band crossing the picture horizontally from a sawn cut at the left to a sawn cut at the right with a gentle sag, suckers facing the viewer along the middle. Same beast, skin and hand as the references. [+STYLE]

## sailor-a
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: plate-B.png, ship.png
- file: art/sailor-a-s.webp
- prompt: A small sailor in an old sea-going working jacket, knitted cap and heavy boots, shown as a single hand-painted stage flat cut out along his outline: seen from the front, held up round the waist and shouting for help, one arm waving high, the other hand gripping nothing, legs kicking, surprised and a little comical, anonymous face, no blood, not hurt. He stands out as the same hand as the ship reference, small details, muted ink and ochre clothes with one muted oxblood scarf. [+STYLE]

## sailor-b
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: plate-B.png, sailor-a.png
- file: art/sailor-b-s.webp
- prompt: The same small sailor flat as the second reference, same clothes, same face, same hand, but with the other arm waving high and both legs kicking the other way. Held at the waist, not hurt, comical and a little alarmed, no blood. [+STYLE]

## sky-night
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality medium, background opaque, refs: plate-B.png
- file: art/sky-night-s.webp
- prompt: A backdrop sky board for a stage, portrait: a night sky painted in deep ink-navy distemper with soft brush strokes and engraved hatching, a faint lighter band of warm slate at the horizon at the bottom, faint small stars, a few long flat cloud bars; no moon, no sun, no ground, no sea, nothing else. [+STYLE]

## sky-dusk
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality medium, background opaque, refs: plate-B.png
- file: art/sky-dusk-s.webp
- prompt: A backdrop sky board for a stage, portrait: a dusk sky painted in distemper with soft brush strokes and engraved hatching, slate blue at the top turning to dull brass and muted oxblood at the horizon at the bottom, a few long flat cloud bars; no moon, no sun, no ground, no sea, nothing else. [+STYLE]

## sky-day
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality medium, background opaque, refs: plate-B.png
- file: art/sky-day-s.webp
- prompt: A backdrop sky board for a stage, portrait: a day sky painted in distemper with soft brush strokes and ink engraved hatching, pale warm parchment and faded slate blue, high thin streaks of cloud; no sun, no ground, no sea, nothing else. [+STYLE]

## coast-day
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality high, background transparent, refs: plate-B.png
- file: art/coast-day-s.webp
- prompt: The silhouette of a far harbor town as a low wide stage flat, cut out along its own rooftops, bell tower, lighthouse and the top line of the hills behind, so that everything above that outline is transparent: an old crowded harbor town of tiled roofs, a bell tower, a lighthouse on a breakwater, hills rising behind, drawn in fine pen line and muted washes of parchment, sepia, slate and faded oxblood. NO sky, NO clouds, NO sea, NO waves, NO lamps, NO frame: only the town and its hills, standing on a straight sawn horizontal bottom edge. Sober, uneasy, old. [+STYLE]

## coast-night
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality high, background transparent, refs: plate-B.png, coast-day.png
- file: art/coast-night-s.webp
- prompt: The same far harbor town silhouette flat as the second reference, same layout and outline, but at night: roofs and hills in near-black ink navy and slate, a few small windows and the lighthouse lamp lit warm brass. NO sky, NO clouds, NO sea, NO waves, NO lamps, NO frame: only the town and its hills on a straight sawn horizontal bottom edge. [+STYLE]

## cloud1
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/cloud1-s.webp
- prompt: One heavy flat cloud as a cut-out stage flat: a banked cumulus drawn with ink hatching and pale washes of parchment and slate, flat sawn bottom edge, no sky behind. [+STYLE]

## cloud2
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png, cloud1.png
- file: art/cloud2-s.webp
- prompt: A different small flat cloud, a long low bar of cloud with a lumpy top, cut out as a stage flat, same hand and palette as the second reference. [+STYLE]

## cloud3
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png, cloud1.png
- file: art/cloud3-s.webp
- prompt: A third flat cloud, a tall billowing thunderhead, cut out as a stage flat, darker in the underside, same hand and palette as the second reference. [+STYLE]

## moon
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png
- file: art/moon-s.webp
- prompt: A moon as a round cut-out stage flat: a full pale moon disc in parchment and pale ochre with soft engraved shading and craters, ink outline, a small brass ring screwed at the top edge to hang it. Nothing else. [+STYLE]

## sun
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png
- file: art/sun-s.webp
- prompt: A sun as a cut-out stage flat: a round brass-and-ochre sun disc with a stern engraved face-less surface and a ring of short straight sawn rays, ink outline, a small brass ring at the top to hang it. Sober, like an old chart's sun. Nothing else. [+STYLE]

## wave1
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/wave1-s.webp
- prompt: A wide wave board as a stage flat, edge to edge: the farthest, smallest, palest wave board: low gentle crests, pale slate blue with parchment foam. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the lower two thirds solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore. [+STYLE]

## wave2
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/wave2-s.webp
- prompt: A wide wave board as a stage flat, edge to edge: a far wave board: low rolling crests, slate blue and parchment foam. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the lower two thirds solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore. [+STYLE]

## wave3
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/wave3-s.webp
- prompt: A wide wave board as a stage flat, edge to edge: a middle wave board: bigger crests with curling lips, slate and ink blue, white-parchment foam. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the lower two thirds solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore. [+STYLE]

## wave4
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/wave4-s.webp
- prompt: A wide wave board as a stage flat, edge to edge: a near wave board: large curling crests, deep ink blue and slate, with foam spray. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the lower two thirds solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore. [+STYLE]

## wave5
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/wave5-s.webp
- prompt: A wide wave board as a stage flat, edge to edge: the nearest, front wave board: very large curling crests and heavy foam, darkest ink navy and slate, a foam crest at the top. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the lower two thirds solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore. [+STYLE]

## valance
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: plate-B.png
- file: art/valance-s.webp
- prompt: A stage valance as a wide flat: a heavy muted oxblood velvet drape swagged in scallops hanging from a straight top edge, with a brass fringe along its scalloped lower edge; the top of the picture is a straight sawn edge; nothing below the fringe. [+STYLE]

## curtain-side
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality medium, background transparent, refs: plate-B.png
- file: art/curtain-side-s.webp
- prompt: A tall stage curtain gathered to one side: heavy folds of muted oxblood velvet hanging from the top and swept into a tied-back swag at the right edge, brass tassel, the tall left edge a straight sawn cut; nothing else. [+STYLE]

## footlights
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality medium, background transparent, refs: valance.png
- file: art/footlights-s.webp
- prompt: ONLY a narrow horizontal strip across the middle of the picture, nothing above it and nothing below it: the front lip of an old stage seen from the audience, a plank floor edge of worn plywood with a row of exactly seven round brass footlight lamps with plain glass domes, evenly spaced along it, unlit, each lamp sitting on the plank. No painted scene, no sea, no ship, no frame, no backdrop; the strip's top and bottom edges are straight sawn cuts. Same hand and palette as the reference. [+STYLE]

## plywood
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality low, background opaque, refs: none
- file: art/plywood-s.webp
- prompt: Fill the whole picture edge to edge with one flat panel of warm brown plywood: horizontal wood grain, a few faint knots, evenly lit, matte. This is a plain material swatch with nothing on it: no objects, no painting, no scene, no border, no shadow, no vignette. Distemper-flat, hand-painted look. [+STYLE]

## cream-board
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality low, background opaque, refs: none
- file: art/cream-board-s.webp
- prompt: Fill the whole picture edge to edge with one flat panel of cream-painted board: fine visible brush marks, a hint of plywood grain showing through, evenly lit, matte. This is a plain material swatch with nothing on it: no objects, no painting, no scene, no border, no shadow, no vignette, no letters. [+STYLE]

## wheel
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality high, background transparent, refs: plate-B.png
- file: art/wheel-s.webp
- prompt: A hand crank wheel for a stage machine seen from the front as a round cut-out flat: a plywood and brass handwheel with six spokes, a brass rim and hub bolt, and one handle knob painted muted oxblood on the rim. Nothing else, no stand. [+STYLE]

## border
- model: `gpt-image-2.6-sunburst`, 1536x1024, quality low, background transparent, refs: plate-B.png
- file: art/border-s.webp
- prompt: A thin horizontal painted border band for a page: a rope-and-wave pattern in ink navy and ochre repeating, one narrow strip across the middle of the picture with plain sawn ends, nothing else. [+STYLE]

## sailor-stand
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, sailor-a.png
- file: art/sailor-stand-s.webp
- prompt: The same small sailor as the second reference, same clothes and hand, but standing calmly on a deck seen from the front, both arms at his sides, boots together, looking out to sea. A single cut-out stage flat, straight sawn cut under his boots. [+STYLE]

## Rejected takes (kept in work/rejected)
- `coast-day-1`, `coast-night-1`: painted a whole sea, clouds and footlights; redone with explicit exclusions.
- `footlights-1`, `plywood-1`, `cream-board-1`: copied the whole stage scene from the style reference; redone (footlights from the valance as reference; tiles with no reference).

## Round 2: more kinds of water, a grown sailor, a gull, lids (painted for Nathan's note: the waves were all tall)

Same service, model `gpt-image-2.6-sunburst`, same STYLE paragraph appended to each prompt (see `prompts/<name>.txt` for the exact text, and `log.jsonl` for model/size/quality/refs). The service only accepts 1024x1024, 1536x1024 and 1024x1536, so every low board was painted on a 1536x1024 sheet (low board at the foot of the sheet, transparent above), then trimmed, scaled to the width listed and cut to height in code (`round2/`: `proc2.py` cuts and flattens, `run1.py`/`run2.py` process, `mk.py`/`mk2.py` hold the prompt lists, `sheet.py` makes the check sheets). Refs: `plate-B.png` plus an earlier wave board (or `sailor-a`, `coil-front`, `head-open` for the sailor and lids). Wave boards: cut to the height shown (the footlight glow at the foot is cropped or blended away) and the last 22% faded to one flat colour (manifest `bottom`).

| board | made as | final px | bottom |
|---|---|---|---|
| swell-far-a | 1024x1024, medium, refs plate-B.png, wave1.png | 1536x220 | #63635f |
| swell-far-b | 1024x1024, medium, refs plate-B.png, wave1.png | 1536x260 | #705f4d |
| calm-strip | 1024x1024, medium, refs plate-B.png, wave1.png | 1536x190 | #65635e |
| surf-line | 1024x1024, medium, refs plate-B.png, wave2.png | 1536x110 | #796249 |
| chop-a | 1024x1024, medium, refs plate-B.png, wave2.png | 1536x300 | #685541 |
| chop-b | 1024x1024, medium, refs plate-B.png, wave3.png | 1536x300 | #4b4741 |
| chop-c | 1024x1024, medium, refs plate-B.png, wave2.png | 1536x340 | #585146 |
| swell-ship | 1024x1024, medium, refs plate-B.png, wave2.png | 1536x300 | #594a3b |
| foam-low | 1024x1024, medium, refs plate-B.png, wave5.png | 1536x150 | #675d50 |
| bow-wave | 1024x1024, medium, refs plate-B.png, wave5.png | 900x378 |  |
| wake | 1024x1024, medium, refs plate-B.png, wave5.png | 1400x322 |  |
| churn-head | 1024x1024, medium, refs plate-B.png, wave5.png | 1536x800 |  |
| churn-arm | 1024x1024, medium, refs plate-B.png, wave5.png | 800x317 |  |
| gull | 1024x1024, medium, refs plate-B.png | 500x259 |  |
| sailor-held | 1024x1536, high, refs plate-B.png, sailor-a.png, coil-front.png | 613x1526 |  |
| lids | 1024x1024, medium, refs head-open.png | 1022x984 |  |

Prompts, in full (before the STYLE paragraph):

### swell-far-a
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave1.png
- prompt: A low wide wave board as a stage flat, sitting at the very bottom of the picture: the board is only about one fifth of the picture's height, and everything above its crest line is fully transparent empty space. A long far swell, hazy and muted, pale slate blue with a little parchment haze, tiny crests along a long gentle line, slow rhythm of about four soft humps across the whole width. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the body solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore, no text. [+STYLE]

### swell-far-b
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave1.png
- prompt: A low wide wave board as a stage flat, sitting at the very bottom of the picture: the board is only about one quarter of the picture's height, and everything above its crest line is fully transparent empty space. A different far swell, hazy and muted, grey-blue and warm sepia haze, a quicker rhythm of about nine small even rises across the width with tiny pale flecks of foam, lower and flatter between them. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the body solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore, no text. [+STYLE]

### calm-strip
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave1.png
- prompt: A flat calm strip of harbor water as a low wide stage flat sitting at the very bottom of the picture: the board is only about one fifth of the picture's height, and everything above its top edge is fully transparent empty space. Very still water in slate blue and warm grey with faint thin ripple lines, long horizontal ink hatching and a little reflected pale brass light in two or three soft streaks. The top edge is an almost straight sawn line with only the faintest undulation (pale plywood rim along it), the body runs off the bottom and both sides of the picture to straight sawn cuts. No waves, no foam crests, no sky, no ships, no creatures, no shore, no text. [+STYLE]

### surf-line
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave2.png
- prompt: A very low line of foam lapping a stony shore, as a thin stage flat at the very bottom of the picture: the board is only about one tenth of the picture's height, everything above is fully transparent empty space. A narrow lace of parchment-white foam with a few wet dark grey pebbles and stones among it, thin slate water beneath, the top edge a low sawn wavering line of foam tongues (pale plywood rim along it), running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no buildings, no text. [+STYLE]

### chop-a
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave2.png
- prompt: A low wide wave board as a stage flat, sitting at the very bottom of the picture: the board is only about one third of the picture's height, and everything above its crest line is fully transparent empty space. Short choppy mid-distance water: many small close-set peaked crests with little whitecaps, about eighteen across the width, fairly even in height, slate and ink blue with parchment foam flecks. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the body solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore, no text. [+STYLE]

### chop-b
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave3.png
- prompt: A low wide wave board as a stage flat, sitting at the very bottom of the picture: the board is only about one third of the picture's height, and everything above its crest line is fully transparent empty space. Choppy water with fewer, broader, steeper peaks, about eight across the width, uneven in height, each with a small white cap and a short curl, deep ink blue and slate, parchment foam. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the body solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore, no text. [+STYLE]

### chop-c
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave2.png
- prompt: A low wide wave board as a stage flat, sitting at the very bottom of the picture: the board is only about two fifths of the picture's height, and everything above its crest line is fully transparent empty space. Choppy water with an irregular broken rhythm: a few sharp tall peaks with whitecaps standing among many short low ripples, about twelve crests across the width but in uneven groups, dark slate and navy with sepia shadows and parchment foam. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the body solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore, no text. [+STYLE]

### swell-ship
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave2.png
- prompt: A low wide wave board as a stage flat, sitting at the very bottom of the picture: the board is only about one third of the picture's height, and everything above its crest line is fully transparent empty space. A broad low swell with rounded, smooth, wide humps (about three across the width), no curling lips, a little foam lying along the tops and in the troughs, slate blue and ink navy, calm and heavy, a quiet place for a ship's hull to sit behind. Engraved cross-hatched water, the top edge sawn along the crests like a scalloped silhouette (pale plywood rim along the crests), the body solid painted water running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no shore, no text. [+STYLE]

### foam-low
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave5.png
- prompt: A low lace of foam as a stage flat at the very bottom of the picture: the board is only about one sixth of the picture's height, everything above is fully transparent empty space. Nearly flat, a ragged band of thick parchment-white foam with curling bubble-lace edges over dark ink-blue and slate water, the top edge a low irregular sawn line of foam tufts (pale plywood rim along it), running off the bottom and both sides of the picture to straight sawn cuts. No sky, no ships, no creatures, no text. [+STYLE]

### bow-wave
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave5.png
- prompt: A bow wave as a cut-out stage flat, wide: a curling wave thrown up at the front of a ship's bow, shown side-on. At the LEFT end it rises into a tall, steep, forward-curling crest with thick spray and foam leaning to the left, and from there it runs to the right as a long sloping flank of ink-blue and slate water streaked with foam that sinks lower and lower until it ends at the right in a low foam tongue. The whole board takes up only the middle of the picture, with generous transparent margin, cut out along its outline with a flat sawn bottom edge. No ship, no hull, no sky, no sea around it, no text. [+STYLE]

### wake
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave5.png
- prompt: A ship's wake as a cut-out stage flat, wide and low: a trail of churned parchment-white foam and rippling lines of dark slate water streaming away to the RIGHT, broad and boiling at the left end and spreading into thinner, fainter foam streaks and long widening ripple lines toward the right end, which ends in a few scattered foam flecks. Seen from the side and slightly above, flat, only about a quarter of the picture's height, in the middle of the picture with generous transparent margin, cut out along its outline. No ship, no sky, no sea around it, no text. [+STYLE]

### churn-head
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave5.png
- prompt: A wide boiling ring of churned water and foam, seen low from the front, as a cut-out stage flat: a great U-shaped heap of heaving ink-blue and slate water with thick parchment foam and spray, high mounds at the left and right, and a continuous high front lip along the whole bottom that would hide a flat base. The middle of the top is a wide open U-shaped gap, fully transparent, as if a huge creature's head could stand up in it; no creature is in it. The back rim of the ring is lower than the front lip. Cut out along its painted outline with a flat sawn bottom edge. No sky, no ship, no creature, no text. [+STYLE]

### churn-arm
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png, wave5.png
- prompt: A smaller ring of churned water and foam, seen low from the front, as a cut-out stage flat: a compact heap of boiling ink-blue and slate water with thick parchment foam and spray, a continuous front lip along the bottom that would hide a flat base, and a narrow open gap in the middle of the top, fully transparent, where a thick arm could come up through it; no arm is in it. Cut out along its painted outline with a flat sawn bottom edge. No sky, no ship, no creature, no text. [+STYLE]

### gull
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: plate-B.png
- prompt: A single small seagull in flight seen from the front and slightly below, wings spread wide and slightly raised, head turned to the left, a pale parchment and grey body with ink-dark wingtips and a small ochre beak, cut out as one thin flat painted board along its outline, nothing else, no wire, no string, no sky. Simple and flat, small details. [+STYLE]

### sailor-held
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality high, background transparent, refs: plate-B.png, sailor-a.png, coil-front.png
- prompt: A grown man, a weathered adult ship's sailor aged about forty, stubble on a lined face, a knitted cap, a heavy dark working coat, a muted oxblood neckerchief, canvas trousers and boots, painted whole from head to boots as a single hand-painted stage flat cut out along his outline, seen from the front, standing stiffly upright with his feet together as if held fast by the legs. He is frightened but unhurt: wide staring eyes, open mouth, both hands clutching at his own coat front or reaching out in front of him, no blood, no injury. He is a full-grown man with an adult's proportions and face, not a boy. Same hand, scale of detail and ink outline as the references; nothing else in the picture, no tentacle, no ship, no sea. [+STYLE]

### lids
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: head-open.png
- prompt: Use the reference picture of the kraken head only as a map of where things sit. Paint ONLY two heavy hooded eyelid plates, one over each of the two round eyes, each at exactly the same position, the same size and the same round-oval shape as that eye (a little larger so it covers the eye and its socket rim), at the same scale and placement as the reference, so they could be laid over the picture and shut the eyes. Each lid is a thick curved plate of muted oxblood hide with fine ink hatching and wrinkles, a heavy brow ridge on top with a firm ink edge, and a closed lid crease along the lower edge, seen from the front. Everything else in the picture, the head, the skin, the background, is fully transparent and empty: only the two lid plates exist. The picture is 1024 by 1024 like the reference, the lids in the same places as the eyes. [+STYLE]

### Notes on processing
- `lids`: painted at 1024x1024 with `head-open`'s raw as the only reference (so the lids sit where the eyes are); the model put them about 55 px too high and slightly off in x, so each lid was moved in code (left +7,+55; right -17,+55 on the 1024 sheet) and the sheet cropped with the same offset as head-open (1,14,1023,998), giving 1022x984 exactly like `head-open`. Drawn on top of head-open the amber eyes are fully covered.
- `plywood`, `cream-board`: made seamless in code (no repaint): offset-blend in two passes (horizontal, then vertical) with a sin-squared mask; checked 3x3.
- `churn-head` was cut to 800 px tall from its natural 1064 (bottom of the front lip trimmed); `churn-arm` is scaled to 800 wide; `bow-wave` 900 wide; `wake` 1400 wide.
- Sailor: `sailor-held` replaces sailor-a/b/stand (the old one read as a child).

### Rejected in round 2
Nothing was repainted: every first take passed the light/dark check (no halos, no text-like marks). Declined as too tall for the brief and cropped in code instead: `chop-b` and `chop-c` (the model painted them 1.7x taller than asked), `swell-far-a/b` and foam-low (crop removes the painted footlight blobs).

## Boards painted and then not used

The entries above for head-lidded, head-look, the three-arm set, arm-curl-l, arm-sweep, the rails, wheel, sailor-a/b/stand, wave1/2/4, coast-night, border and lids were painted in earlier rounds. Their prompts stay here; their files were removed from `art/` because the stage does not use them (the kraken keeps one face, and the sailor is one board, `sailor-held`).

## Dec 25 stage notes (no new painting bought)
- `ring`: the sun's own hanging ring, cut out of its art (its lower arc rebuilt from the top, for a closed loop). One ring for every hung piece; the sun and the moon lost their painted rings (cropped 20 rows at the top).
- `tab`: a stand-in tab curtain made in code from the old `curtain-side` painting (its velvet grain, rope, tassel and fringe) with generated folds; the old `curtain-side` is deleted. `PAINT.md` in the handoff has the prompt for one new painted curtain.
- `surf-line` and `calm-strip` deleted: stones, sand and a flat band of water read as a beach in the midfield; the sea is open waves from the quay to the footlights.

## The curtain drawn open (Dec 28, 2026)
Nathan: "let's just generate a few different frames of curtains, bunching as they are pulled to the sides of the stage, behind the current curtains". Five painted frames; when each stands is DRAWN in src/lib/stage-css.ts. The right half is the left one mirrored. Cut to the cloth, 700 px high closed and 540 in motion; the half-drawn frame's rows are squeezed to the wall towards the foot, so its hem trails the frame before it and never flies back.

> House style, as in the reference of the tied-back curtain: one flat of a scenic painter's stage set of the 1890s, distemper and glue-size paint with visible brush strokes and fine ink engraving hatching in the shadows of the folds, muted oxblood velvet with ochre-lit ridges and ink-dark hollows, a gold bullion fringe along the hem, firm ink outline. Lit from below by footlights. Grave, handsome, handmade; not photographic, not glossy, not cartoon. No text, no signature, no rod, no rings, no rope, no tassel, no tieback, no valance, no floor, no wall. Isolated on a transparent background.

## drape
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: tab-l.webp
- file: art/drape-s.webp
- prompt: The left half of a theatre's great house curtain, fully closed: one wide sheet of heavy velvet hanging straight down in about nine broad, soft, evenly irregular vertical folds, filling the whole width of the picture from the left edge to the right edge. The cloth fills the picture from the very top edge to just above the bottom edge, where the fringed hem hangs; its LEFT edge runs straight down along the picture's left edge. Its right edge is the leading edge of the curtain, a straight vertical hem with a narrow gold braid. The hem at the bottom is gently scalloped where the folds meet the stage. [+the curtain's style, above]

## drape-1
- model: `gpt-image-2.6-sunburst`, 1024x1024, quality medium, background transparent, refs: tab-l.webp, drape (this list)
- file: art/drape-1-s.webp
- prompt: The same left-hand house curtain as in the second reference, a moment after it begins to be pulled open toward the left. The cloth fills the picture from the very top edge to just above the bottom edge, where the fringed hem hangs; its LEFT edge runs straight down along the picture's left edge. The cloth is wide at the top left and is being hauled by its leading edge: the folds are deeper and closer together than before, about twelve, crowding toward the leading edge; the leading edge on the right, with its narrow gold braid, leans: its top is ahead (further left) and its lower part trails behind to the right in a slow curve, the fringed hem dragging and swinging out. Outside the leading edge is transparent. [+the curtain's style, above]

## drape-2
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality medium, background transparent, refs: tab-l.webp, drape (this list)
- file: art/drape-2-s.webp
- prompt: The same left-hand house curtain as in the second reference, half drawn open toward the left, in motion. The cloth fills the picture from the very top edge to just above the bottom edge, where the fringed hem hangs; its LEFT edge runs straight down along the picture's left edge. The cloth has gathered into about ten deep, narrow, heavy pleats pressed against each other like an accordion, with rounded ridges and black hollows; the leading edge on the right, with its narrow gold braid, billows: pulled in at the top, bellying out to the right about two thirds down, the fringed hem trailing behind and lifting a little. Outside the leading edge is transparent. The bunched cloth is about half as wide as it is tall. [+the curtain's style, above]

## drape-3
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality medium, background transparent, refs: tab-l.webp, drape (this list)
- file: art/drape-3-s.webp
- prompt: The same left-hand house curtain as in the second reference, nearly all the way open, bunched up at the left. The cloth fills the picture from the very top edge to just above the bottom edge, where the fringed hem hangs; its LEFT edge runs straight down along the picture's left edge. All of its cloth is crushed together into a thick tall bundle of about eight tight, deep, rope-like pleats, bulging, some overlapping others, the fringe at the hem gathered into a crowded ruffle that still swings to the right; the leading edge with its narrow gold braid folds over the front. The bundle is about a third as wide as it is tall. Outside it is transparent. [+the curtain's style, above]

## drape-4
- model: `gpt-image-2.6-sunburst`, 1024x1536, quality medium, background transparent, refs: drape-3 (this list), drape (this list)
- file: art/drape-4-s.webp
- prompt: The same left-hand house curtain as in the first reference, now fully open and at rest at the left. The cloth fills the picture from the very top edge to just above the bottom edge, where the fringed hem hangs; its LEFT edge runs straight down along the picture's left edge. The same tight bundle of about eight deep rope-like pleats, but the swing has gone out of it: the pleats hang straight and heavy side by side, the leading edge with its narrow gold braid falls nearly plumb on the right, the fringe is crowded into a small still ruffle. The bundle is narrow, about a quarter as wide as it is tall. Outside it is transparent. [+the curtain's style, above]
