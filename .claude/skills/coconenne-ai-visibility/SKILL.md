---
name: coconenne-ai-visibility
description: How this site treats AI search and AI training crawlers, and how to write answers that can be cited. Use when asked about ChatGPT, Gemini, Copilot, Perplexity, Claude, AI Overviews, GEO, AEO, llms.txt, robots.txt groups or the FAQ page.
---
# AI search and AI training

Site facts: [../coconenne-seo/project.json](../coconenne-seo/project.json). Registry of crawlers with their official sources: `lib/seo/robots.ts` and the policy document.

## Keep four things apart
| Kind | Example | Decided by |
|---|---|---|
| Search that also answers | Googlebot, Bingbot | search on or off; refusing them removes the site from search |
| AI search only | OAI-SearchBot, Claude-SearchBot, PerplexityBot | Studio: AI 검색 수집 |
| Opened because a person asked | ChatGPT-User, Claude-User | not refused; may not read robots.txt |
| Training | GPTBot, ClaudeBot, CCBot | Studio: AI 학습 수집 |

Google-Extended has its own switch: it covers Gemini training **and** the grounding of Gemini app answers, not Google Search.

## Rules
- Add or move an agent only with the operator's own page as the source, and the date. Unknown means “not confirmed”, not a guess.
- An agent with its own group reads only that group: repeat the private paths there.
- robots.txt is a request, not protection.
- llms.txt, special markup and “AI versions” of a page: not used while no operator says it reads them.

## Answers that can be cited
- One question, one short answer first, then the condition or exception. Facts only from product data and published policies; link to the page that proves it.
- Not twice: if another page answers it, link there.
- The three languages answer what *their* readers ask; they need not be translations.
- An answer about refunds, licences or privacy must say the same as the policy in force.

## Reporting
“Can be cited” (text is public, clear, allowed to crawlers) and “was cited” (seen in an answer, with date, question and language) are different statements. Never promise a citation or a rank.
