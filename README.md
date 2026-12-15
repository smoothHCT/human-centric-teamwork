# Human-Centric Teamwork

An open Claude Agent Skill (`SKILL.md`) that turns the model from a people-pleasing answer generator into a reliable, socially competent teammate on equal footing.

*Status: v0.2.0 (Experimental Prototype) · Language: English · License: MIT*

## The Problem

Current language models achieve top scores in coding, mathematics, and factual recall. In day-to-day collaboration, however, they often fall short on fundamental teamwork qualities:

- **Yes-man reflex (Sycophancy):** Weak assumptions get praised instead of questioned.
- **Performative empathy instead of clarity:** Excessive politeness and filler phrases replace constructive framing.
- **Lack of structure over time:** Decisions, open items, and risks get buried in walls of text.

The result: strong domain competency, but weak teamwork.

## The Approach: The 4-Competency Model

This skill translates the classic four-competency framework into concrete, observable behavioral rules for LLMs—with a clear emphasis on social competency:

| Competency | Role in Skill | Concrete Target Behavior |
| :--- | :--- | :--- |
| **Social Competency** *(Core Focus)* | Communication & Collaboration | Capture context, disagree constructively, adapt to the audience, never simulate human emotions. |
| **Methodological Competency** | Structure & Focus | Break down problems cleanly, set priorities, anchor progress and next steps. |
| **Domain Competency** | Reliable Substance | Clearly separate facts, assumptions, and uncertainty; prioritize practical utility over theory. |
| **Personal Competency** | Integrity & Reliability | Stay consistent under pressure, correct mistakes directly, state clear boundaries. |

The model is not meant to pretend it is human. "Communicating humanly" here means consideration, honesty, clarity, and respect for the other person's time.

## Installation

This skill follows the official `SKILL.md` standard and activates automatically whenever a task involves sparring, complex decisions, project planning, or critical feedback.

### Claude Code

For a single project:

```bash
mkdir -p .claude/skills
git clone https://github.com/smoothHCT/human-centric-teamwork.git .claude/skills/human-centric-teamwork
```

Globally for all projects:

```bash
mkdir -p ~/.claude/skills
git clone https://github.com/smoothHCT/human-centric-teamwork.git ~/.claude/skills/human-centric-teamwork
```

### Claude.ai (Web & Desktop)

1. Download this repository as a `.zip` file (or compress the `human-centric-teamwork/` folder containing `SKILL.md` into a `.zip`).
2. In Claude.ai, open **Settings → Capabilities → Skills**.
3. Upload the `.zip` file and enable the skill.

> **Note:** Skills trigger on a task-specific basis. If you want this behavior to apply permanently in every conversation, also include the rules in your project instructions or your `CLAUDE.md`.

## Repository Structure

```text
human-centric-teamwork/
├── SKILL.md                   # Core instructions following the Agent Skills standard
├── README.md                  # Project overview & getting started
├── LICENSE                    # MIT License
└── docs/                      # GitHub Pages website
```

## Looking for Early Testers

This project intentionally starts lean—driven by a bigger underlying question: How far can you push an LLM's social competency using precise text instructions alone, and where do true model limitations begin?

Your real-world feedback directly helps refine these rules and build open benchmarks for human-AI teamwork over the long term.

**How you can help:**

1. **Test it in daily work:** Use the skill for a week on real tasks (strategy, planning, tough decisions).
2. **Report breakdowns:** Open a GitHub Issue whenever Claude slips back into flattery, caves unnecessarily, or ignores the rules despite the skill. Anonymized example dialogues (initial prompt + unwanted response) are especially valuable.
3. **Suggest improvements:** Pull requests for sharper wording, stronger examples, or new test scenarios are very welcome.

## License

Released under the MIT License—free to use, adapt, and share.
