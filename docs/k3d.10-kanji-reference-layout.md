# K.3D.10 — Reference layout and linked-entry refinements

- A linked entry outside the active filters is prepended as an extra row on page one. It is not counted as a matching entry and doesn't displace normal paginated results. The status text and separate return action are gone. Collapsing the extra entry clears it; search, folder assignments, filters and sort stay unchanged.
- Sibling component rows use wrapping flex layout. Expanded nodes occupy a separate full-width row to leave room for their nested children; nested sibling lists wrap in the same way.
- Stroke controls use two centered, compact rows (26px buttons): previous, play/pause, next; replay and speed. Speed toggles 1× and 0.5× without restarting playback. The two-column reference grid stretches the left panel and the right combined Information/Components column to equal height, including after nested expansion. The library retains its horizontal scrolling at narrow viewport widths.
- The correction registry labels 父's upper [1,2] group 八 and lower [3,4] group 乂. These apply only to exact unlabelled groups. Source: https://japanese-words.org/en/kanji/view/2417. The full installed KanjiVG dataset is not available to the development environment; manually check the exact groups in the user's dataset.
- No regenerated assets, migrations or dependency changes required.

Regression: npm test, npm run lint, npm run build, npm run check:architecture, npm run benchmark:test, npm run kanji:reference-ui:test. Manually verify linked-entry collapse, compact controls, speed toggle, horizontal component wrapping, nested tree, equal-height sections and 父 labels.
