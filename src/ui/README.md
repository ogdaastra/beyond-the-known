# src/ui

DOM-based interface over the canvas: HUD, journal, menus, settings, accessibility.
`hud.ts` (M0) provides the debug readout (F3) and an accessible notification stack.

## Performance report

Open `?debug` or press F3. Choose Copy performance report or press Shift+F3 with the
readout visible. The snapshot includes browser and GPU details when available. If clipboard
access is blocked, copy from the selected text box. Nothing is uploaded.

## Pause and settings

Use Journal from the pause menu or press J during play. The configured journal keys
apply immediately. Tab opens it only with pointer lock so keyboard navigation remains
available. The view reads recorded observations by region with their types.
Select at least two entries, even across regions, then choose Connect observations.
A match refreshes earned insights and annotations and requests a checkpoint.
A live status announces a new insight or confirms the selection cleared. It gives no hints
and resets when the selection changes or the journal reopens.
Escape returns to the previous layer. No unearned content or author links are listed.

Open with Escape, the bound pause key or the Pause button. The native dialog keeps focus
inside the active layer. Escape cancels key capture, goes back one layer or resumes.
Rebind each key independently using physical keyboard codes. Shared keys require
confirmation. Reset bindings restores the initial InputService mapping.

Settings register the version 2 `settings` section before the initial restore. Changes apply
immediately and request an autosave. Motion reduction defaults to the browser preference
and stops the temporary camera orbit and HUD animation. The input adapter applies sensitivity
and inversion, the render service supplies the camera and the audio service receives volume.
Sound captions control the HUD descriptions of water and positional cues. Story subtitles control sound descriptions in the opening, reader and journal.
Version 1 saves migrate with field overlays off. Settings, bindings and story progress carry over.
A fresh diagnostic session (`?debug`) starts with sound captions and the investigation visible.

## Proving grounds

Click the canvas for mouse look. Walk forward from spawn to the cyan receiver and use
the displayed interaction key. Mock content records the observation in the active slot.
The player camera also runs with `?debug`. Use `?debug&orbit` for the passive overview.

With mock content, hold the scan binding (Q by default) for one second while the receiver
is focused. Listening and scanning work independently. Each new record saves a checkpoint.

While a target is in focus, the notification stack grows upward above the
reticle. This leaves the action label and scan progress clear even with large
text. Outside focus the stack returns to the lower corner.

Identical system captions share one row with a running count until four seconds
after the last arrival. Every sound still plays. Discoveries and insights
always keep their own rows.

## Mouse look

Click the canvas to look around. While the pointer is captured, the two corner
controls leave the view. Captions, gameplay feedback and persistent save warnings
remain available. Release the pointer with Escape to reach the pause menu and
Saves. Without pointer lock the controls remain available by mouse or keyboard.

## Control hints

Enable Control hints in Settings to see the current movement, scanner, listening and swimming
keys before mouse look. Use the dismiss button by mouse or keyboard to hide
them for this save. Pause and select Settings → Control hints to bring them
back. The strip gives way to focused actions, mouse look, menus, the debug
readout and expanded or warning save controls. This is off by default.

## Long journals

Jump to section moves keyboard focus to a recorded region or to earned insights.
Numbers in this menu count the player's own entries. The selection count and
Connect observations stay outside the scrolling pages. Moving between sections
keeps every check until a submission or closing the journal.

Each region counts recorded entries with earned annotations once. From Insights,
use a region's update button to revisit the first such entry. Clear returns
focus to the first selected observation without submitting or requesting a save.

On taller displays the initial hints explain mouse look and Escape alongside
the current interaction and journal bindings. Short displays keep the compact
strip. Settings group the controls for view, reading, motion and sound.

Expanded Saves shows the local timestamp and elapsed minutes and seconds
of the stored checkpoint. After a confirmed successful import, Download
previous save exports the displaced slot verbatim until the next successful
import or reload. Use Export save beforehand for a durable backup.

## Slice sessions

Pause shows the running build and whether resuming will request mouse look.
The separate /blind-test.html sheet is for the facilitator. Use it only after
its release checklist passes.
Print a fresh copy per session. No observations leave the browser.

The regional headings count only observations in the current save. A sound
caption names the region when the ambient pitch changes on crossing.

## Title

On the default route the title holds simulation and autosaves until a choice.
Continue restores the local checkpoint. New game carries settings forward, offers
a download and requires confirmation to replace an existing save. The write checks
the revision shown at the title. Debug, range and material review still start directly.

New game leads into a self-paced opening with optional automatic timing,
captioned sound and a reduced-motion presentation. Skip or press Escape to play.
Continue bypasses the sequence. Replay opening in Pause returns to that menu.
The opening and regional cards use the active story collection.

## Investigation and arrivals

The current question appears at the top of the journal (J). Settings → Show investigation
during play also keeps it on screen during movement. Both views use one prompt updated by goal events.
Gameplay selects the first unfinished question from the active story. The HUD
displays the current text with a chapter and the recorded fraction of a
multi-part survey. Regional arrivals wait until the title and opening release
the clock.

## Field reader

Record an observation to see a paged reader without losing mouse look or
movement. Each page advances at reading speed. R moves ahead, closes on the
last page or reopens the last observation. Rebinding R takes precedence.
Captions follow the story subtitle setting. The journal retains the full record.
While the reader is open on compact screens, the investigation moves to the
opposite corner. The notification stack follows the height of the question
as text wraps, leaving both the question and the page visible.
If a passage is taller than the window, the reader splits it at line breaks
and shows a part number. R and automatic reading both finish those parts
before moving to the next passage. The progress strip tracks whole passages.

## Story record

Open the journal to the last recorded moment. Only chapters with observations
appear, with unsorted finds in Field notes. Each chapter follows the player's
own discovery order and shows elapsed time. Show evidence returns to its exact
checkbox and Jump to section returns to Story record without losing selections.
Expand a recorded chapter title for its summary. Both follow the story collection.

Music volume and Preview music in Settings adjust the score independently.
Older settings default to 65 percent. Sound captions cover the score as well.

## Graphics

Pause and choose Settings to switch the scene between Low, Medium and High.
The preset description uses the renderer's scale and maximum view distance.
Low caps display area at 1080p before applying 75 percent scale. Menus and
captions retain their own text size. The camera angle stays independent.
The active slot remembers both choices and older saves default to Medium.

## Field sequence

A completed physical interaction starts a sequence of captioned pages on
the existing reader. The score accompanies the sequence. Movement remains
available, R advances or replays, and Pause suspends the reading timer.
The journal's section picker keeps the full sequence and follow-up prompt
available, including after restore. The existing saved physical state
determines availability. Reading it has no effect on gameplay.

The title uses an original illustration of the coast at dusk and a hand-drawn wordmark. Its image sits behind the controls. It decodes asynchronously,
never blocks New game or Continue, and leaves a CSS sky if loading fails.
The title and its image are removed together before field controls resume.
