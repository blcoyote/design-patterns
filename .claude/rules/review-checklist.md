# Self-review checklist

Run this before opening a PR and before pushing a fix for review findings. Each item is a class of finding Copilot raised that our own review had missed (PR 68 took five Copilot rounds). `.github/copilot-instructions.md` lists what Copilot checks; this file adds what our review kept missing.

## 1. Does the example do what it says?

- Walk every flow or step against the pattern it teaches, not just against the code. Ask whether a practitioner would call it correct: is the outbox write in the same transaction as the business write? Does one request load at most once on a cache-aside miss (concurrent misses may each load unless the code coalesces them)? Does every call that expects an answer get a return hop?
- The diagram and the steps tell the same story. Each step's highlights and packets show exactly the calls its text describes, in the order the text gives. Every node and edge the diagram draws, or that a description says is called, is used by at least one step. For example, the Order API drew an edge to a payment service that no step ever called.
- Check that each borrowed or referenced region contains the exact code the step text describes, not just a neighbouring part of the same pattern.

## 2. Does new code match its sibling?

- When you add something that mirrors existing code (a validator, registry, page, cross-ref resolver), open the sibling and diff the two. Every check, guard and edge case the sibling has must be present or deliberately left out with a one-line reason. Examples: duplicate ids, ids colliding across namespaces, `Number.isInteger` on indices, empty-registry assertions.
- Validators reject what the renderer cannot handle: duplicate or colliding ids, out-of-range or non-integer indices, dangling references.

## 3. UI: accessibility and layout

- Interactive widgets use the full ARIA pattern: tabs need `role="tab"` with `aria-selected` and `aria-controls`, plus a `role="tabpanel"` it points to. Check keyboard behaviour too.
- Selection or details panels handle every selectable thing, or restrict selection to the things they can describe.
- Check the page in the browser at 320, 768 and 1280px for horizontal overflow, including shared chrome (the header) that the change adds to.

## 4. Docs match the code

- Any README, CLAUDE.md or doc comment the change touches still describes the code exactly. This includes mechanism names, where data comes from, and what derives what.

## 5. Review your own fixes

- A fix for a review finding is new code: run sections 1–4 on it again. Most later Copilot rounds were about the previous round's fix.
- Fix every finding of a review in one push instead of one push per finding.
- For a recurring class of finding, add a guardrail test or lint rule rather than relying on review.

## When to stop

Fix high- and medium-severity findings. Answer low-severity findings and false positives with a reply (cite the code or the trace) instead of a push. A new push only for a nit starts another round.
