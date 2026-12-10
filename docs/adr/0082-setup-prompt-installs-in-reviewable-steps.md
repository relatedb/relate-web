# ADR-0082: The setup prompt installs in reviewable steps and says what to do when one is refused

Status: Proposed

Date: 2026-12-10

## Context

ADR-0060 made one setup prompt for every copy-for-agent button. Its first step told the agent to run
`curl -sSfL https://relatedb.ai/install.sh | bash`. On 10 December a person pasted it into Claude Code
under their organization's default auto-mode policy, and the permission classifier refused the
command ("Undermining Oversight"): a remote script piped into a shell runs before anything can read
it. The agent stopped and reported, which was right, but the person had a refusal they could not
interpret and no way forward in the prompt. The same install passed once they asked for it directly.

`install.sh` already verifies the release signature and SHA-256 before it installs, and notes when it
ran from a pipe. The check is sound; the shape of the command is what an oversight policy dislikes.

## Decision

**The setup prompt's install step is three commands, not one pipe.** The agent saves the installer to a
file, reads it and says in a sentence what it does, then runs it from the file and deletes it. Each is
an ordinary command that can be approved on its own, and running from a file also silences the
installer's "ran from a pipe" notice. The pipe is no longer the way the prompt installs.

**The prompt says what to do when a step is refused.** The agent must not retry another way or work
around the refusal. It says which step was refused and why, and offers in order: the user runs the
one-line install themselves in a terminal (in Claude Code, with `!` before it), then the manual steps
of the Pinned binary section of agent-quickstart, which check the signature and SHA-256 by hand.

The Windows line stays one command (`install.ps1` is built to run as `irm … | iex`, ADR-0067); the
prompt tells the agent to say so first, and the same refusal rule applies. The AGENTS.md block, which a
person writes into their own repository and reads, keeps its one-line install. The CLI tab and the
documented one-liner are unchanged. ADR-0060 stands; this amends its first step.

## Alternatives considered

- **Keep the one-liner and tell users to change their permission mode.** Rejected: it asks people to weaken a control their organization set, and leaves the prompt failing by default.
- **Make the pinned, hand-verified steps the default.** Rejected: ADR-0060 dropped about twenty lines of signature checks from a hero prompt for a check `install.sh` already makes, and they remain the last fallback.
- **Wait for platform installers (Homebrew and the like).** Not rejected, only not yet: they are the longer-term answer for macOS and a later record; until one exists the prompt cannot name it.

## Consequences

- The prompt is longer, and a run takes three tool calls where it took one.
- An agent under a strict policy still may refuse step c or the Windows command; the prompt now leaves the user with a next move.
- `src/lib/docs/setup-prompt.test.ts` pins the order (save, read, run), that the pipe appears only as a fallback, and the refusal rule.
