// Journal visibility (DEC-090). Until an article is published nothing about the Journal is shown: no navigation item, no
// footer link, no homepage section, no address and no sitemap entry. There is no article storage yet, so the list is
// empty; the Studio-managed store replaces this constant together with the /journal pages. Pure module.
export const publishedArticles: readonly { slug: string }[] = [];
export const journalVisible = () => publishedArticles.length > 0;
