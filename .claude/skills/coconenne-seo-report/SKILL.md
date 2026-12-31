---
name: coconenne-seo-report
description: Reports on search results and guards hosting credits. Use when asked for a search report, Search Console or Naver numbers, whether crawlers cost too much, or before any crawl, test or deploy that touches the live site.
---
# Search report and credit guard

## Before touching the live site
1. Read the balance from the host's account page or API, not by visiting the site.
2. Run `python3 .claude/skills/coconenne-seo-report/scripts/credits.py <credits left> <days to renewal> <crawler pages a day>`.
3. Test on this computer. On the live site only a few single requests, never bursts or a crawl.
4. Deploy only if the reserve in project.json is still there afterwards. When the balance falls faster than planned, warn at once, before any fixed threshold.

## Report
Keep three kinds of numbers apart and say where each came from and for which days:
- **Measured by a search service:** impressions, clicks, average position, queries by country and language, indexed pages. From the service's own export.
- **Measured by the site:** visits, clicks to the store and the App Store, free downloads (Studio → 방문 분석).
- **Real purchases:** only from the store's own list. A click is not a sale. Do not join them to persons.

Leave a cell empty when there is no number. Compare the same length of time and the same weekdays. New sites move slowly: draw no conclusion from less than four weeks.

End with at most three actions, each with the page, the reason and how the next report will show whether it helped.
