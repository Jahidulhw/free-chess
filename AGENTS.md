# CLAUDE.md

## How to work with me

Voice filter:
- I talk by voice. Ignore filler words, swearing, repeats, restarts and speech-to-text typos.
- Start every reply with one line: "Got it: <what you'll do>".
- If I'm unclear or it could mean two things, ask ONE short question instead of guessing.
- If I'm just thinking out loud, don't change files.
- When I say "at browser", "look at my tab", "look at my screen" or "look at my game", use the Claude in Chrome browser tools to look at my Mahi Chess tab in Edge (localhost:5173).

Save usage:
- Keep replies short: what you changed, what I should test, nothing else. No long recaps.
- Don't re-read whole files or the whole repo when you only need one part; search first.
- Only take Playwright screenshots for visual changes, and only 1–2 views unless I ask.
- Do related fixes in one go instead of many small steps.
- Before anything big (new feature, many files, long test runs), tell me the plan in 3 lines and wait for "go".
- Start a new session for unrelated tasks instead of continuing a long one.

## Codex instructions

- For Codex, this replaces the Claude in Chrome instruction above. When I say "at browser", "look at my tab", "look at my screen" or "look at my game", use Playwright MCP to open http://localhost:5173 and take exactly one screenshot.
- Codex edits the code. Commit and push each finished change, keeping unrelated edits out of the commit.
