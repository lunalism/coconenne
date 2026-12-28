# Texts, projects and pictures in Studio
Decisions: DEC-117 to DEC-119. Code: `lib/content`, `lib/admin/content*.ts`, `app/[locale]/studio`, migration 25.

## Who changes what
| In Studio, without a deploy | In the code |
|---|---|
| Home page and site texts, notice, search titles (Korean, English, Japanese) | Layout, colours, type, spacing, animation |
| Projects: add, order, show on the home page, hide, pictures, links | The built-in Mellow page and its interactive scenes |
| Titles, subtitles and descriptions of products, series, colours | PDF previews and covers made from the source files |
| Sale links, prices shown, sale state, one or many | Which platforms are allowed |
| Pictures and short videos | Upload limits |
| Policies, seller details, languages | A new kind of page |
| Product pages on the store: address, versions, prices, free samples | Which month or diary uses which version |

## How a change reaches visitors
1. The database keeps a new version and answers Studio.
2. The action expires the names of the stored pages that used it (`lib/cache/refresh.ts`), and again four seconds later.
3. Studio reads the visitor's page until it carries the new mark, and says so. If it does not within the time, Studio says that too and offers a retry. The published version is safe in the database either way.

A planned publication has no timer of its own. The database answers with it once its time has come; stored pages know when the next one is due and end then, and a page that is already open asks once at that moment.

## If something fails
| Failure | What happens |
|---|---|
| Migration 25 is missing | The approved texts from the code; Studio says that the migration is missing |
| The database does not answer | Stored pages stay; new ones fall back to the per-request page |
| Expiring fails | Studio shows it, with a retry; otherwise the age of the page ends it (one day) |

## Adding a field
Add it to `lib/content/fields.ts` and its approved text to `defaults.ts`, then read it where the page shows it. No migration is needed: the database checks size and shape, the server checks the fields.
