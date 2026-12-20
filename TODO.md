# Editorial launch checklist

## Before launch

- [x] Limit DatoCMS drafts to preview builds. Check the public calendar, event pages, metadata and generated routes against published content.
- [ ] Show the overall or category rank supplied by the race API. Verify that tied riders share a rank, including across pages.
- [ ] Keep the selected season when following a rider link from historical race results.
- [ ] Restore mobile access to Race calendar, How it works and Newsletter in the main navigation.
- [ ] Investigate the homepage hydration warning seen in development. It did not reproduce in the production build.

## Design and accessibility

- [x] Underline race names and give the whole calendar row visible feedback on press and keyboard focus. Keep links free of arrow icons.
- [x] Increase small labels and photo credits to at least 12px on mobile.
- [x] Distinguish completed races with results from upcoming races with open registration.
- [ ] Reserve space for loading results and standings to reduce layout shifts.
- [ ] Check keyboard navigation, focus visibility and text contrast across the site, including both homepage photos.

## After launch

- [ ] Add rider search to the leaderboard.
- [ ] Add personalized social previews for shared rider profiles.
- [ ] Feature the next race during the active season.
