# K.3D.13 — Reference data attribution centralization

- Removed duplicate attribution footers from individual Kanji reference panels (including any future reuse of those panels in study formats).
- Kanji Library's description now includes the module-colored question-mark help button "Data sources & licenses", using the same `study-help-button` and shared `ModalDialog` as the Review help. It closes via Got it, X or Escape, restores focus, and does not request reference data.
- Settings includes a permanent Data Sources & Licenses section, not restricted to development mode.
- Edit the names, creators, URLs, licenses and adaptation descriptions in `src/shared/reference/dataSources.ts`. Shared `DataSourcesList` renders these from the registry, and `DataSourcesDialog` uses the same list in the library. Future data sources can be added to the aggregate Settings list without importing any feature or reference-provider implementation.
- The existing `public/kanji-reference/ATTRIBUTION.md` remains available, with descriptions refreshed to reflect frequency metadata and component/stroke-number data. No generated assets are changed.
- Verification: npm test; npm run lint; npm run build; npm run check:architecture; npm run benchmark:test; npm run kanji:reference-ui:test (31 checks). Manually verify Help opens/closes, both sources and links appear in Settings, and no repeated footer appears on expanded entries.
