---
name: design-reference-ui
description: Research a real UI/layout reference on the web, extract concrete patterns, then implement the design in code. Use when the user asks to style/redesign a poor UI, wants a modern/better layout, asks to "get a design from online" or "browser get a design then add it", or gives a page/component that needs a stronger visual/layout direction.
---

# Design Reference UI

Use this skill when the user wants a better UI design for an existing page/component and expects you to research a reference before building.

## Workflow

1. **Understand the target**
   - Identify the exact page/component, user problem ("poor layout", cramped forms, unclear cards), and constraints (stack, existing design system, no broken flows).
   - Read the current code and styles before changing anything.

2. **Research a reference (browser/web)**
   - Use `websearch` first to find relevant, credible UI patterns (official design systems, product docs, real product examples, case studies).
   - Pick 2-4 references that match the problem (e.g. ward bed board, patient record, SOAP note form, admin table/cards).
   - If a page is useful, use `webfetch` to extract the specific layout ideas.
   - Do not copy proprietary UI/assets. Extract patterns only.

3. **Translate references into concrete rules**
   - Write down the patterns to apply (layout structure, hierarchy, spacing, card composition, form grouping, status legend, responsive behavior, empty states).
   - Mention which references informed the decisions in the final response.

4. **Implement in the existing system**
   - Reuse existing tokens/classes/components where possible (`btn`, panels, dialogs, form grids).
   - Fix structure first (grouping, labels, actions, hierarchy), then visual polish.
   - Prefer accessible patterns: labels, text+icon/status (not color-only), keyboard/focus-safe dialogs, responsive stacking.
   - For forms: group related fields, clear section headings, obvious primary action, compact but readable inputs, helpful empty/error states.
   - For dense cards/lists: make key info scannable (title, meta, status, primary action).

5. **Verify**
   - Run typecheck/lint relevant to touched files.
   - If a local dev server is available, smoke-check the route.
   - Report what references/patterns were used and what changed.
