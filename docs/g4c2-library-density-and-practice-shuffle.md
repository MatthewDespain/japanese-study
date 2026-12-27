# G.4C.2 — Library density, Grammar details, and repeatable shuffle

## Density
- Both Library sliders: min 20px, max 100px, step 2px, default 70px.
- Shared configuration and interpolation: `src/shared/library/rowDensity.ts`.
- Existing 40–100px summary typography and padding formula retained. Below 40px, summary font scale descends to 0.7, padding is bounded at zero, and tags/expansion buttons shrink. Row height is a target: ruby, wrapped text and multiple tags can require taller rows without clipping.
- Grammar details use a separate density scale from 0.75 (20px) through 1 (70px) to 1.15 (100px), allowing the expanded text, padding and gaps to respond to the entire slider range. Default body text 13px, heading 14px.
- Grammar's slider state is page-local and shared across Library and Practice, so the same font sizes apply after switching tabs. The flashcard itself is not resized.

## Grammar details
- Shared CSS in `src/features/grammar/library/styles/grammarDetails.css`. It is imported by GrammarEntryDetails and therefore used by both Library and Practice.
- Example pairs retain DOM order, Japanese/English pairing, and accessible list semantics. Flex line collection uses intrinsic max-content widths: two short examples share the row; if either language of an example exceeds its half-width slot, it uses a full row. Narrow panes collapse naturally to one column (minimum preferred column size 220px). No fixed character threshold or measurement-driven rerender.
- The existing Grammar form styling is untouched; the two previously customized 12px values are preserved in the updated stylesheet.

## Shuffle
- Removed redundant transient seen-card tracking. Practice now uses its existing studied-card set to protect previous explicit study encounters (navigation, flashcard reveal, submitted quiz answer). A shuffle alone neither marks a card studied nor exhausts the remaining pool.
- The active slot still participates in the shuffle, as previously approved. Other studied slots remain fixed. Only disable Shuffle if fewer than two movable cards remain, or when no active session/card exists.
- The shared state transition and availability predicate live in `src/shared/study/engine/session.ts`; Review scheduling, storage, and quiz history are unchanged.

## Verification
- Regression: 76/76 suites, 2,598/2,598 assertions.
- Test 25 consecutive shuffles in a three-card pool and 12 after progressing through a card; no artificial exhaustion or progress changes.
- Manual browser verification recommended: 20, 40, 70 and 100px row density, multi-tag/ruby rows, expanded examples with long Japanese and long English, narrower panes, Practice detail parity, and shuffle in each module.
