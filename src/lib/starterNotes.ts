import type { Note } from '../types/note.ts';

export function getStarterNotes(): Note[] {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString();
  const yesterday = new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString();
  const lastWeek = new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString();

  return [
    {
      id: 'welcome-to-folio',
      title: 'Welcome to Folio',
      folder: '',
      tags: ['guide', 'workflow'],
      createdAt: lastWeek,
      updatedAt: now,
      content: `# Welcome to Folio

Folio is a local-first Markdown notebook and personal wiki designed for clear thinking, fast linking, and durable plain-text files.

## Core Capabilities

- **Live Split View**: Edit raw Markdown on the left and read formatted prose on the right.
- **Wiki-Style Links**: Connect notes using \`[[Note Title]]\` syntax—try clicking [[Knowledge Architecture]] or [[Markdown Reference]].
- **Create on Demand**: Unresolved links like [[Reading List]] appear with a subtle dashed underline. Click one to create that note immediately.
- **Folders & Tags**: Organize notes in nested folders or filter across the entire vault with tags like #workflow or #architecture.
- **Portable Exports**: Download any note as a clean \`.md\` file or a standalone \`.html\` document.

## Quick Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| \`⌘/Ctrl + K\` | Focus instant vault search |
| \`⌘/Ctrl + N\` | Create a new note |
| \`⌘/Ctrl + \\\` | Toggle distraction-free mode |
| \`[[\` in Editor | Open wiki-link autocomplete |

> Plain text scales effortlessly. Every note in Folio stays readable, searchable, and under your control.
`,
    },
    {
      id: 'knowledge-architecture',
      title: 'Knowledge Architecture',
      folder: 'Projects',
      tags: ['architecture', 'workflow'],
      createdAt: yesterday,
      updatedAt: earlier,
      content: `# Knowledge Architecture

A personal knowledge base works best when structure emerges gradually rather than all at once.

## Principles

1. **Keep notes atomic**: One clear idea per note makes linking and reuse straightforward.
2. **Prefer links over deep trees**: Folders group broad areas (\`Projects\`, \`Reference\`), while [[Wiki Links]] capture cross-cutting relationships.
3. **Review backlinks**: Check the **Backlinks** section below any note to uncover unexpected connections.

## Current Initiatives

- [x] Establish local Markdown storage with YAML frontmatter
- [x] Support GitHub Flavored Markdown tables and task checklists
- [ ] Curate initial entries in [[Reading List]]
- [ ] Document API patterns in [[Systems Design Checklist]]

Related: [[Welcome to Folio]] · [[Evergreen Notes]]
`,
    },
    {
      id: 'evergreen-notes',
      title: 'Evergreen Notes',
      folder: 'Reference',
      tags: ['writing', 'methodology'],
      createdAt: lastWeek,
      updatedAt: yesterday,
      content: `# Evergreen Notes

Evergreen notes are written to accumulate value over time—unlike ephemeral meeting jottings or daily logs.

## Four Habits

- **Concept-oriented**: Title notes as assertions or clear topics rather than dates.
- **Densely linked**: Connect new concepts back to [[Knowledge Architecture]] and related reference pages.
- **Continuously refactored**: Split large notes when distinct ideas start competing for space.
- **Written for future you**: Summarize key takeaways in your own words.

### Example Note Template

\`\`\`markdown
# Concept Title

Short summary of the core insight in two sentences.

## Key Evidence
- Observation or source reference

## Connections
- [[Related Concept]]
\`\`\`
`,
    },
    {
      id: 'markdown-reference',
      title: 'Markdown Reference',
      folder: 'Reference',
      tags: ['guide', 'markdown'],
      createdAt: lastWeek,
      updatedAt: lastWeek,
      content: `# Markdown Reference

Folio supports standard CommonMark along with GitHub Flavored Markdown (GFM) extensions and wiki links.

## Formatting Examples

### Text & Lists
You can write **bold**, *italic*, ~~strikethrough~~, and \`inline code\` effortlessly.

- Bullet item one
  - Nested bullet item
- [x] Completed task item
- [ ] Pending task item

### Code Blocks

\`\`\`typescript
interface WikiLink {
  target: string;
  alias?: string;
}

export function formatWikiLink(link: WikiLink): string {
  return link.alias ? \`[[\${link.target}|\${link.alias}]]\` : \`[[\${link.target}]]\`;
}
\`\`\`

### Tables

| Syntax | Output | Purpose |
| :--- | :--- | :--- |
| \`[[Title]]\` | Internal link | Opens or creates a note |
| \`[[Title|Label]]\` | Aliased link | Custom display text |
| \`#tag\` | Topic tag | Cross-folder filtering |

Back to [[Welcome to Folio]].
`,
    },
    {
      id: 'systems-design-checklist',
      title: 'Systems Design Checklist',
      folder: 'Projects/Engineering',
      tags: ['architecture', 'engineering'],
      createdAt: yesterday,
      updatedAt: earlier,
      content: `# Systems Design Checklist

A lightweight pre-implementation review list before shipping new components.

## Reliability & Data Integrity

- [x] Validate all file paths against the vault root boundary
- [x] Sanitize rendered Markdown output before mounting in the DOM
- [ ] Add periodic archive export script
- [ ] Benchmark search index latency at 2,000+ notes

## Notes & Context

See [[Knowledge Architecture]] for how engineering notes link back to broader project goals, and [[Markdown Reference]] for syntax conventions.
`,
    },
  ];
}

export const STARTER_FOLDERS: string[] = [
  'Projects',
  'Projects/Engineering',
  'Reference',
];
