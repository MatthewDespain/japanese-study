# G.3D.9 — Grammar entry spacing

The Add/Edit Grammar dialog inherits the Vocabulary entry form's control sizes and general layout. This checkpoint changes only external spacing and separators in the Grammar left pane, and replaces the JLPT dropdown with five colored, optional, mutually exclusive checkboxes. It does not resize existing textboxes, fonts, toolbar icons, or buttons.

## Grammar-specific spacing settings

Edit `src/features/grammar/library/styles/grammarLibrary.css`, near the end, in the commented **Grammar-only spacing and separators** block. All values use CSS pixels.

| Variable | Meaning | G.3D.8 | G.3D.9 |
|---|---|---:|---:|
| `--grammar-entry-gap` | Gap between Grammar, English meaning, Formation, Description, Example sentences, JLPT | 28px | 12px |
| `--grammar-heading-gap` | Gap between Grammar details title and helper text | 6px | 4px |
| `--grammar-heading-margin` | Below the title/helper block | 14px | 8px |
| `--grammar-label-gap` | Field label to input/control | 3px top level, 5px nested | 2px |
| `--grammar-section-gap` | Between items within each section | 10px | 6px |
| `--grammar-editor-gap` | Within added rule/example cards and rule heading | 10px | 6px |
| `--grammar-editor-padding` | Inner space around added rule/example cards | 12px | 8px |
| `--grammar-jlpt-gap` | Gap between the five JLPT checkboxes | n/a | 5px |

## G.3D.10 — Separator and JLPT alignment settings

The separators above Formation, Description and Example sentences are restored. All G.3D.9 spacing values remain intact. The restored lines use a compact 6px top padding rather than the earlier 14px.

| Variable | Current value | Purpose |
|---|---|---|
| `--grammar-section-divider` | `1px solid var(--color-border)` | Separator thickness, style and color |
| `--grammar-divider-padding` | `6px` | Space below each separator |
| `--grammar-jlpt-option-padding-inline` | `4px` | Inset from each JLPT choice's left/right edge |

To remove the lines, set `--grammar-section-divider: none;` and `--grammar-divider-padding: 0px;` in that same block. The JLPT choices use `justify-content:space-between` to align the checkbox left and the colored level badge right, without resizing the controls. The expanded library example list retains its list semantics but uses no visual bullets or left indentation.

## Preserved dimensions and other spacing

- Grammar, meaning and formation controls: 36px height, 14px text, 20px line height, 7px vertical/9px horizontal input padding.
- Description: same autosizing behavior (one extra line), 6px vertical/9px horizontal padding. Examples: same 36px min-height and 7px/9px padding.
- Section and main field labels: 13px; example number: 12px. Formatting toolbar icon size and button sizes unchanged.
- The format toolbar's existing 4px inter-button spacing and description heading's existing 8px gap remain unchanged.
- Modal width and main header/footer layout remain in `src/features/vocabulary/library/styles/entryForm.css`. That stylesheet is shared by Vocabulary and Grammar; edits there affect both. Change the grammar-only variables instead for just Grammar.
- The design can still scroll as necessary when rules/examples are added, descriptions expand, or the screen is small.
- JLPT choices use native checkboxes (one or none checked), the existing Grammar badge palette, and existing Vocabulary POS control styles. All five are in one row at normal dialog widths, wrapping only on very narrow screens if needed.

Avoid moving the stylesheet or changing its import path; previous Windows installations have failed when CSS paths were relocated.
