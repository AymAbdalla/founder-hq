# The friendly look

Asked for by Aym on Dec 25, 2026: a friendlier, fuller look that is not noisy. He picked direction A
("Friendly and full") from a mockup, then the colour theme Graphite and yellow as the main one, with
all four themes and the light or dark choice in Settings. Built on the local branch
`friendly-look-themes`, on top of `scratch-pad-box` and the focus timer fixes.

The spec is not changed by this build. Wording proposed for it, waiting for Aym's yes:

> Appearance. Settings offers four colour themes (Graphite and yellow by default, Paper and ink,
> Forest and amber, Berry) and a light or dark choice: follow my device, light, or dark. Both are
> remembered on the device. Text keeps a contrast of at least 4.5 to 1 in every combination, and
> late, done and priority states never rely on colour alone.

The Do next card on Today (below) is also not in the spec yet.

## What was built

1. **Themes and light or dark.** Four themes, each in light and dark. Every colour is written once in
   `src/app/globals.css` as `light-dark(<light>, <dark>)`. Settings has an Appearance section: Theme
   (four choices with a small preview) and Light or dark (Follow my device, Light, Dark). The choices
   are two cookies, `hq-scheme` and `hq-theme`, read by the root layout, so the first paint is already
   right. With no `hq-theme` cookie the device decides. A light or dark choice made with the old
   button is kept. The button left the side menu and the phone's top bar. No database change.
2. **Colours and type on every page.** Headings use Bricolage Grotesque, served from the app
   (`src/app/fonts`, SIL Open Font License). Tiles have an outline in place of a shadow. Late and
   overdue take the theme's signal colour, always beside the word.
3. **Today.** A Do next card comes first: the one most urgent task (overdue before due today before
   undated, then priority, then the oldest date), why it is first in words, its project and priority,
   and two buttons, Start focus and Mark done. The High priority tile is no longer filled. Project
   cards carry a band in the project's colour and their counts as chips.
4. **Projects.** A card on the Projects list shows the project's description, how far along it is
   ("2 of 7 done" and a bar) and its next step. On a project's page Pause, Archive and Delete are in a
   More menu; Resume and Reopen stay outside it.
5. **Daily.** A rule's Edit and Delete show only after Edit rules is pressed.

## Choices kept from the plan

- The add box keeps its options visible.
- The done grid stays a full year.
- The only new displays are the Do next card and the project progress bars.

## Limits

- `light-dark()` needs a browser from 2024 or later (Safari 17.5, Chrome 123, Firefox 120). An older
  browser would show the page without its colours.
- The app icons and the installed app's splash colour are still the navy ones from the look before.
