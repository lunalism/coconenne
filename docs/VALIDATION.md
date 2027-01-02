# Documentation validation
2026-12-06. Initial package only.
## 2027-01-02 · Figures, evidence, states and storage of Studio, and the whole regression on that code (local, DEC-195)

- **Seen first, on the code before:** twelve volumes with links of their own gave 62 versions and 4 sets instead of 64 and 6, and twelve “미검증”; an ended sale said “판매 중단”; other buckets were in the whole without a name.
- **New tests:** unit LINK-U-06 to 09, MEDIA-U-06, CATALOG-U, OPEN-05 extended; browser LINKS-05; real PostgreSQL VIS-06 (2,300 files in one bucket, an unknown bucket, four widths) and STOP-01 (list of products and first page during a stop).
- **Changed expectations:** a paused link shows what is known of it, no longer “판매 중단” as the result of a check (LINK-U-01, LINKS-02).
- **First whole run, on `893f16d`:** two failures. LINKS-02 in Chromium was a fault of the site that is older than this work: a list told the router its filters 300 ms after a change, and a form sent in between lost its answer. Mended in `b601842`; the first try told the router at every click and WebKit stopped at its limit of address changes, so it is told only when a form is sent. T01 in WebKit ran over its 30 seconds while six suites ran at once; of thirteen repeats one reported the known departure error described below, twelve passed. Load is the likely cause, not a proven one. No limit was raised.
- **Whole suite on `b601842` (Node 26):** unit 710 of 710; Chromium 222 and WebKit 222 passed, 2 skipped each; nineteen runs against real PostgreSQL, two browsers and both hosts, none failed.
- **Purchase links:** for 91 products (the diaries as synthetic entries) the offers, sets and states in three languages, open, stopped and with one language off, are byte for byte those of the code before.
- **Not checked:** a hosted Preview of this code, the present storage of the hosted test project, a real phone and Safari on a Mac.
## 2027-01-02 · One commit for the Preview (release branch `271fa18`)

- **What was pushed:** one clean commit on `release/storefront-2027-01` after `22ea881`, its files equal to the local commit `27a289c`. 208 files, no migration, no binary file. `main` is unchanged.
- **Before the push:** the goods in the telephone lookup tests got other invented names; what the tests check is the same, and in `lib/mcp/query.ts` only a comment changed. Unit 704 of 704; the four lookup tests pass in Chromium and in WebKit. The whole regression ran on the code before this change of names.
- **The Preview:** the host reports success for that commit. Six addresses without a sign-in lead to the host's sign-in page, with `noindex`.
- **Registration of many folders at once (isolated, nothing saved):** every value, page, note and search text as in the files, with and without an existing series; no request to another computer; at most about 1,050 MB in the browser.
- **Not checked:** the pages behind the sign-in, the sign that says which environment it is, a real phone, Safari on a Mac, the build time and its cost.
## 2027-01-02 · Log, security and the Japanese disclosure, and the whole regression on that code (local, DEC-193, DEC-194)

- **Unit AUDIT-01 to 06, JAPAN-01 to 04, INFO-05:** every kind in one group; results, before and after only where kept; masking; targets; runs; rows lacking, empty, typed by hand or different; one volume with its own introduction.
- **Real PostgreSQL STUDIO-08 and STUDIO-12:** the disclosure from an empty telephone number to a second version with a differing address, its comparison and preview; the log with each filter, the way to a related screen and back, a search that finds nothing, no address or number shown; the state of the sign-in; removing unsaved texts.
- **Changed test:** STUDIO-UI chose the kind by the label “종류”, which is now “세부 작업”. What it checks is the same.
- **Whole suite on `ec23158` (Node 26):** unit 704 of 704; eighteen runs against real PostgreSQL, two browsers and both hosts, none failed. In the browsers that one test failed in both engines because of the label. After the change of the label in the test, both browser suites ran again in full: Chromium 221 and WebKit 221 passed, 2 skipped each. The code of the site did not change in between.
- **Memory of the registration screen:** ten books again and again in one window: it grew for three rounds and then stayed level for five. No leak was found and nothing was changed.
- **Not checked:** a real phone and Safari on a Mac, a hosted Preview of this code, settings of the production sign-in server, and whether the Japanese law applies.
## 2027-01-02 · Books that fill their own draft, and the whole regression on that code (local, DEC-192)

- **Seen first, on the code before:** a real book given alone had its file name for a title, Korean for a language that was not, and a workshop address; the first pages were taken as the inside; a page that only mentions answers was called answers; a book without any picture was “ready”.
- **Unit BOOK-01 to 06, FILL-01 to 08, INFO-01 to 04:** languages, addresses, headings in three languages, answers and mentions, covers, order of trust, conflicts, fields of `product.json`, and the tool (sources untouched, same result twice, edited files kept).
- **Real PostgreSQL BOOK-S-01 to 06 (`tests/stack/studio-books.stack.mjs`):** a PDF alone, no picture at all, one picture missing, an upload that fails, another file in its place, a folder of four, a broken `product.json`, a price and a publication in a file, the same folder again, a revision, leaving and coming back, a book of pictures, a torn PDF, and the layout on a desk and a phone. Every book is invented. Nothing became public.
- **Changed tests:** REG-S-03 and REG-S-05 choose the language first, because an unknown one is no longer taken for Korean. REG-S-03 also checks that saving without it is refused.
- **Real books:** read only, in a browser whose requests outside were watched: none. None was stored.
- **Whole suite on `3c376b6` (Node 26, display on), in one go:** unit 693 of 693; Chromium 221 and WebKit 221 passed; eighteen runs against real PostgreSQL, two browsers and both hosts, none failed. The run before it, on `185f285`, had one failure: in WebKit a long product name ran 6 px out of the product chooser on a phone. Mended, then everything was run again.
- **The two WebKit stops of the entry below:** STUDIO-REVIEW and nine other places pressed on before signing in had finished, and some tests left windows open. Signing in is now waited for by its address and windows are closed; no limit was raised and nothing is repeated. EXT-WEB-09 stopped only in long runs while the display was off. With the display on it passes in the whole run. That the display is the cause is not proven; no fault of the site was found.
- **Not checked:** a real phone and Safari on a Mac, a hosted Preview of this code, text inside pictures.
## 2027-01-02 · Free and paid under the sale switches, both stops, failed readings, 판매 준비 (local, DEC-191)

- **Seen first:** CONTROL-08 failed on the code before: a free product registered in Studio followed the paid switches.
- **Unit CONTROL-08 to 13:** all 64 combinations of the six switches in three languages for a free and a paid product, compared with the free products of the records and with the assistant's answers; editions of both kinds in one product; a word and a price that disagree; ended, paused and not ready under every setting; the stops; every kind of reading on and off the real site.
- **Unit OPEN-01 to 05:** the Japanese and English sites in every state of 언어 관리, unread and malformed lists included; stops, work to do, things that do not apply and unknown ones; no number for anything unread.
- **Real PostgreSQL STOP-01 to 06 (`tests/stack/sale-stop.stack.mjs`, stored pages on; Chromium, WebKit, and as the real site on both hosts):** lists, pages, structured data, sets, diary colours and the three languages after each stop; one saved row; a sale that ended meanwhile stays ended; the later of two tabs is refused; a save that fails; with everything stopped, five failures of the reading on kept and per-request pages; 판매 준비 on and off.
- **How soon:** the next request after saving had no button (13 to 29 ms on this computer; stored pages are made anew at that visit). An open tab changes when the visitor returns to it (EXT-WEB-FRESH). A hosted site was not measured.
- **Changed tests:** the readiness unit test names two languages instead of one yes or no; nothing it checks is weaker. The test gateway can answer in place of PostgREST.
- **Whole suite on this code:** unit and database 674 of 674; Chromium complete; every stack suite, sale-stop also as the real site on both hosts. **WebKit is not clean in one go:** in the long runs EXT-WEB-09 stopped five times out of five at its first navigation, and STUDIO-REVIEW three out of three, at two different lines. For EXT-WEB-09 the trace has not one request, so the server was never asked. The build before this change stops at EXT-WEB-09 too. Alone, and EXT-WEB-09 with its whole file, both pass. The same runs passed these two at 00:25 the same night. Cause not found; keeping the computer awake did not help. No test was changed for it; the whole run is due again before the joint release.
- **Not checked:** the real site's settings and database, Gumroad's own pages, a real phone.

## 2027-01-02 · Policies: how far a translation was compared, states of the twelve, leftovers of a test (local, DEC-190)

- **Unit POLICY-DESK-01 to 06:** the states of a comparison, also for a version brought back and a Korean draft saved later; no new draft against a mistake; phrases of a test found and ordinary sentences with the same words left alone; the twelve built-in texts give neither problem nor warning; the host and the assistant in the privacy text; which two versions are shown; no migration carries a policy into another database.
- **POLICY-DB-09:** of several versions with one day the last applies, a later day waits, and nothing goes before a day already announced.
- **Real PostgreSQL (STUDIO-07):** a comparison with a Korean draft is marked, lost when that draft is saved again, asked for again, and kept through the release and the way back; the reason in three languages is in all twelve histories; choosing another version keeps the clause being read within 3 px.
- **POLICY-08, 09 (Chromium, WebKit):** five widths without overflow, lines level within 1 px, text at least 12 px, controls at least 44 px on a phone.
- **Changed tests:** STUDIO-07 now fills in three reasons instead of one. APP-S04 reads “초안 12개” where it read “12개(초안)”; the rule it checks is the same.
- **Found on the way:** the new check took the inserts of an app's documents (`{{app.version}}`) for unfilled places and stopped their publication. APP-S04 caught it; the editor now passes the inserts of its kind, and POLICY-DESK-03 reads all nine app texts.
- **Seen once:** T01 in WebKit reported a page error without a text on `/books/spring` (a 404 page) during the full run. Six repeats and the whole file again pass. **Cause, reproduced 2027-01-02:** the page is left while its style sheets are still loading; WebKit cancels them, the loader's promise is rejected with the `error` event of the `<link>`, and that is reported as a page error. With files held back up to 300 ms: 12 reports in 147 departures, none in 53 visits that stayed, none in Chromium. No fault for a visitor was seen. The test is unchanged, so it may come again under load.
- **Before the joint release:** the whole suite again on the final code, both engines and the real PostgreSQL suites, with the app documents among them; after the last fix here only the suites it touches and all unit tests were run again.
- **Not checked:** whether any wording is enough in law; native readers; a real phone.

## 2027-01-01 · The telephone assistant's lookups: kind, switches, privacy, products of Studio (local, DEC-189)

- **MCP-KIND-01, 02:** all eleven store pages in three languages say what they sell; a conjugation table is not handwriting; a subject that is not sold is not found rather than replaced.
- **MCP-FLAGS-01:** all 32 settings of the five switches, 14 questions, three sale states (1,344 answers): nothing that belongs to a switch that is off is in any answer, a policy text included.
- **MCP-PRIVATE-01:** hidden and unpublished products are neither named nor counted, and the reason is not told.
- **MCP-NEW-01 to 03, MCP-NEW-DB-01 (real SQL):** ten volumes, editions per language, a free product, a diary, a set; paused, sold again, hidden, one edition hidden, price and address changed; a draft and a planned product are unknown.
- **MCP-WEB-04 (Chromium, WebKit):** the same in a running site, and the figures of the screen.
- The 71 earlier tests stay. One expectation changed: a product whose link is not checked now says `not_ready` instead of the internal `link_not_checked`.
- **Not tested:** a real call, the telephone service, the real store. Only invented products and keys were used.

## 2027-01-01 · The seller's details: one list, and what does not fit is said (local, DEC-188)

- **Unit SELLER-NOTE-01 to 05:** nothing saved about the report is 미확인; a finished report without its number or authority is told; 판매 준비 and 판매자·고객지원 give one verdict for every required field; made values are recognised; whose words each language prints is what the pages choose; the assistant, the hosting company and an older identity against the policies in force.
- **SELLER-WEB-03, 04 (Chromium, WebKit):** the filing form asks for a choice; the whole footer in three languages with the main number, the assistant, mail, hours, days off and the official check; 320 to 1440 px without overflow; a hidden number is in no page.
- **Real PostgreSQL (STUDIO-08):** the state starts as unknown, is saved, and stays with the operator.
- **Only invented details were used.** No call, mail or outside request was made.

## 2027-01-01 · A device taken out by hand, and no test reaches outside (local, DEC-187)

- **VISITS-08:** taken out and put back at `/visit-settings` without a sign-in, kept, told with its reason; a browser that stores nothing; no customer page links there.
- **VISITS-09:** a browser of the tests asks for two addresses that exist nowhere: both meet the barrier. **VISITS-10, 11 (unit):** what holds for a browser; every launch in the suites has the barrier, and no suite names a collector outside this computer.
- **Found on the way:** VISITS-05 now and then lost the click on the free PDF in WebKit. The cause was the test: a Playwright route held the report while the next page opened. The suite now only listens, and the proxy refuses. Ten runs in a row pass. The stand-in collector keeps a preflight answer for a day, as Umami's public source does.
- **Found on the way:** two app-document tests set a time one hour ahead and failed after 23:00 in Seoul; the time now stays within the day. The rule of the product is unchanged.
- **Not checked:** whether an assistant working in a person's own browser marks it as automated; Safari's own clearing.

## 2027-01-01 · Search: one picture address, every candidate page checked (local, DEC-186)

- **Unit 641:** IMAGE-01 to 03 (own paths, own public storage folders; foreign, signed, private, joined and script addresses give nothing), CHECK-01 (each fault is found), REASON-01.
- **SEARCH-6 (Chromium, WebKit):** every page of the sitemaps, as sent and after the scripts ran: one canonical, languages that answer each other, x-default, title, description, sharing, structured data, no inner address; every picture answers as a picture; colours that stand aside name a page that is listed; lost pages are 404. Studio's own check agrees.
- **SEARCH-7:** an ownership code is in the head as sent, once, with scripts off and for a crawler's name; search stays shut; taken out again.
- **GOODS-G (real PostgreSQL):** the pictures of a product made in Studio, in structured data, Open Graph and X, are single addresses of this site that open.
- **Whole run with the video and the visits (DEC-184, 185):** 214 browser tests in each engine, 2 left out as before; six stacks with a real database.
- **Found on the way:** the button for a file was 30 pixels high on a phone (REG-S-09), now 44. In WebKit the goods stack now and then opened an address while the screen of the step before was still moving on; the desk now lets it arrive first.
- **Storage header:** one picture of the test project answered `X-Robots-Tag: none`.
- **Not checked:** how real search engines read the pages; Bing's own page about its crawlers could not be read on this day.

## 2027-01-01 · Visits: every product, and nobody of our own (local, DEC-185)

- **VISITS-01, 02 (unit):** the register of 36 workbooks and 55 diaries against the addresses that count, in three languages; private, wrong and unconfirmed addresses; eight kinds of deployment that must not collect.
- **VISITS-03 to 07 (real tracker, collector on this computer, Chromium and WebKit):** 282 pages say their own address once; languages, reload, the way back, moves inside, a lost page; the free workbooks; a browser taken out before and during a visit; a collector that is refused, fails or never answers.
- **VIS-08 (real PostgreSQL, stored pages):** a product made in Studio counts once public, a hidden one never, the operator only by choice.
- **Found:** English and Japanese `/free-workbook` had no mark. With a script on this computer and no `UMAMI_HOST_URL`, the tracker reported to Umami's own server: a few test records (made-up site id, a local address) left this computer and were answered with 404. Such a setting now counts as off, and the tests stop and report every request to the outside.
- **Not checked:** the real Umami service; a real iPhone; the way back to a page the browser kept whole (no test browser keeps one).

## 2027-01-01 · One optional video on a product page (local, DEC-184)

- **VIS-07 (real PostgreSQL, Chromium and WebKit):** one video chosen in the registration screen, the product editor and the texts of a diary; a draft opens nothing; on five pages in three languages nothing is asked for before it is played; the first two bytes as Safari asks for them; it goes with the last product that shows it, also when only a product row is taken back; putting away stays barred.
- **MEDIA-04 (both engines):** a built-in workbook in three languages, cover then chosen picture, 320 to 1280 wide, no movement when it begins, and the same page as before once it is taken out.
- **Found:** the secret key may not read product rows, so the check asks what a visitor may read. A sending slower than twenty seconds was broken off; it ends whole now (a reader that waits 23 seconds).
- **Not checked:** a real iPhone. A file is not looked into for its encoding.

## 2027-01-01 · Media: state, room, same files, videos (local, DEC-183)

- **Cause:** `studio_media` calls a file public when the current published version names it, also when its product is hidden. `content_public`, `media_public` and the address of a file leave it out: nothing was open to visitors. VIS-05 hides a product alone and with its edition: the pictures read “비공개”, their addresses, every size tried, the public copies and the private bucket stay shut, and putting away stays barred.
- **Versions:** a version that names a file put away cannot be brought back until the file is; Studio says which one (VIS-06). Putting away and taking back change the list only.
- **Room:** read from lists, no file opened (VIS-06, MEDIA-U-03). Without an answer it stays unknown (MEDIA-03). The stand-in of the tests answers as the client library describes the lists; the hosted storage was not asked.
- **Same file, videos, amounts, filters, widths 320 to 1920:** MEDIA-01 to 03 in Chromium and WebKit, MEDIA-U-01 to 05. Nothing times anything is 0B.
- **Tests:** unit and database 634 of 634; the browser suite 206 passed in each engine, 2 skipped; stack: studio-register 19 and studio-visible 6 in both engines, creative-studio 12, goods 10, studio-safety 7. Afterwards one caption of the room was mended; studio-visible and MEDIA-01 to 03 ran again.
- **Not checked:** the Preview, a real iPhone and Safari, the hosted storage's lists.
- **Way back:** revert the commit. No migration; no stored file is touched.

## 2027-01-01 · Sales links: every product as it is really sold (local, DEC-182)

- **Customer pages unchanged:** 232 pages of 91 products in the languages they are sold in, built before and after: the same addresses, versions and prices, byte for byte. All 64 versions of the five store pages are among them.
- **Studio against the pages:** LINKS-01 opens all 91 lines and finds the address of each link on sale on the customer page. 91 products, 146 product × edition, 5 store pages, 64 versions.
- **States:** link of its own, stopped, failing page, not checked, another price, no such version, selling paused (LINKS-02, LINK-U-01 to 05). Filters, the open line and the place come back (LINKS-03); widths 320 to 1920 (LINKS-04); a product registered in Studio (REG-S-19).
- **Tests:** unit and database 629 of 629; the browser suite in Chromium and WebKit with one failure, EXT-WEB-09, in both (the links for all colours were folded away); mended, and that file passed in both with the two beside it. AUTH-01/T18 passed this time. Stack: studio-register 19 in both engines, creative-studio 12, goods 10, studio-safety 7, studio-visible 4.
- **Not checked:** the Preview, the store itself (no test asks it), a real iPhone and Safari. The day of the built-in records is 2026-12-28.
- **Way back:** revert the commit. No migration, nothing new is stored.

## 2027-01-01 · What is public and what is seen (local, after the Preview of 22ea881)

- **Checked:** a product taken back while its edition stays public. The database already leaves that edition out of every public answer; HTML, the data of a navigation, the public function, search, the sitemap, the pictures' addresses and their public copies carry nothing of it (VIS-03). Product information published without an edition is no empty product (VIS-01).
- **Changed in Studio only:** taking a product back asks about its public editions and can take both back; the words beside the state follow the state; the sale and the address to buy at are told apart; a publication counts products and editions apart and names what stays out of sight.
- **Tests:** VIS-01 to 04 in Chromium and WebKit, with a click on the button of a product on sale (the store answered by the test). Unit and database 624 of 624; stack suites all passed; the browser suite passed but for AUTH-01/T18 once in Chromium under full load, which then passed three times of three alone.
- **Not checked:** the Preview, a real purchase, a real iPhone and Safari.

## 2027-01-01 · Back to the list of all products (local, after the Preview of 22ea881)

- **Found** by the owner on the Preview: search, filters and cards were gone after the back button. The list changed the address without telling the router, which then drew the page it knew and wrote the empty address over it. Closing the window of an earlier product led to another list.
- **Tests:** REG-S-16 to 18, in Chromium and WebKit, fail on the code before: a workbook of the code, a product of the earlier kind at line 85 of 120, a product registered in Studio; back button, forward and back, the buttons of Studio, after a save, reload, the menu, the search of Studio.
- **Everything:** unit and database 621 of 621; Chromium and WebKit 199 passed and 2 skipped each; stack suites as below, studio-register 18 in each engine.
- **Not checked:** the Preview itself, a real iPhone and Safari.

## 2027-01-01 · The new Studio, first part (DEC-179 to DEC-181, local)

- **New tests:** REG-01 to 17 (rules) and REG-S-01 to 15 with real Auth, PostgREST and PostgreSQL 17, in Chromium and WebKit: one book of five pages with pages 2 and 3, saved, left and taken up again; several books; a folder; publication beside five other drafts, which stay drafts; hidden and shown again; a lost answer, a cut line, two windows, the same file twice, a broken file.
- **Nothing of the operator's records is public:** REG-S-02 and 15 read the pages as HTML and as navigation data, the sitemap and every kind of `content_public` without a login: no BOOTH address or price, day of check, file name, fingerprint or note. The three yes-or-no checks (`original_ok`, `licence_ok`, `sale_ok`) are still in the public answer, always true there, since migration 37 asks for them in that part; taking them out needs a migration.
- **Two editors:** REG-S-14: the earlier editor and the new screen keep each other's fields, also when an earlier version is taken back.
- **Customer in Japanese:** REG-S-15: a new book on the Japanese pages alone, with price and sales address; drafts stay 404 and no PDF is sent.
- **Alignment:** nine addresses and the four ways of editing at 1600, 1280, 820 and 390 px: fields of a row within 1 px, no sideways scrolling, no text under 12 px, controls of the registration at least 44 px high on a phone.
- **Found by these tests and mended:** a PDF that could not be read was stored as a draft; the product search failed on the server; words typed before the page listened were shown but not taken, while it said that all was saved.
- **Everything:** unit and database 621 of 621; Chromium and WebKit 199 passed and 2 skipped each; stack suites goods 10, studio-safety 7, originals 1, creative-studio 12, payments-policies 12, app-documents 5, account-closure 18, studio-register 15 in each engine.
- **Way back:** revert the code commits of DEC-179 to 181. Nothing in a database changes. Products registered meanwhile stay; if the earlier editor then saves one of them, its BOOTH fields and day of check are dropped.
- **Not checked:** real Safari and a real iPhone, a composition in Safari on a Mac, hundreds of files at once, the stores themselves.

## 2027-01-01 · Language links on Vercel (DEC-178, local)

- **Found** by the owner on the Preview: the Korean home page linked to `/en/site-cache/ko`. Reproduced here with the server part of Next.js alone: on 51 of 51 stored pages the three language links were wrong, 153 links, and the menu did not mark the page one is on. JavaScript did not mend the address; pointer, focus or a click did. Without JavaScript the link led to a 404.
- **Not touched by it:** canonical, hreflang, `og:`, X card, JSON-LD, sitemap and robots were the same as elsewhere. The site on Netlify sent the right links (home and books looked at).
- **After:** both ways of making a page send the same links, marks and head on 57 addresses, with the test database, read only. HTML and text of a plain server are as before.
- **Tests:** CACHE-PATH, INNER-01 (39 addresses in three languages) and INNER-02 (no JavaScript; scripts held back) are new; the INNER tests fail on the code before.
- **Everything:** unit and database 604 of 604; Chromium and WebKit 198 passed and 2 skipped each; stack suites goods 10 and creative-studio 12.
- **Other inner addresses:** none. Every link of 392 addresses was followed on such a host with the test database (12,003 links, 71 files of this site), then menus, neighbours, colours, languages and the way back from a 404 in both engines, moved pages, and the 41 addresses of an opened sitemap. INNER-03 keeps a smaller walk of this kind in the browser tests. The scripts in a page still name the inner folder, as they name other parts of the code; nobody is led there and it answers 404.
- **On the Preview** (70ea97c, looked at in a signed-in Chrome for the owner): home and books in three languages, 18 of 18 language links right, no inner address in a rendered link, the menu marks Books & Diaries on `/en/books`. Build 28 s.
- **Not checked:** the first HTML as Vercel sends it, Safari on a real iPhone, a composition in Safari on a Mac.

## 2027-01-01 · One repeat for a picture that failed (EXT-WEB-22, local)

- **Cause:** Safari's engine starts a picture anew at each change of its `<picture>`, which made two requests of the one repeat; a file shown in two places was repeated for each. The repeat is now one request for a file, and every place takes its result.
- **Also found and mended:** with the storage taken to be down, a repeat that had just come was replaced by the original.
- **Tests:** EXT-WEB-22 also counts repeats now (exactly one), its old limits stay. EXT-WEB-26 is new and lets the storage itself fail, with the browser's cache on; it fails on the code before. EXT-WEB-22 15 of 15 in WebKit, 5 of 5 in Chromium.
- **Everything:** unit and database 603 of 603; Chromium and WebKit 196 passed and 2 skipped each; stack suite goods 10 of 10.
- **Migration 39 on the test database:** 72 tables, 440 rights and RLS entries, files, accounts and products unchanged; 33 pages of two codes the same; the owner looked at the Preview.

## 2027-01-01 · Typing during a save of the notices (NOTICE-01, local)

- **Cause:** React empties a form with an `action` when the answer comes; Safari's engine then drops the selection, so text typed next was added to the old text. The form now calls the action itself (`components/keep-typing.ts`). A new draft keeps its fields when it is saved, and a lost answer is said instead of losing the page.
- **Tests:** NOTICE-03 is new: late, refused and lost answers, three scripts, paste, replacing everything, retries; an open composition in Chromium only. It fails on the code before. NOTICE-01 is unchanged; with NOTICE-03 20 of 20 in WebKit.
- **Everything:** unit and database 603 of 603; stack suites payments-policies, creative-studio and goods passed; Chromium 195 passed; WebKit 194 passed, 1 failed: EXT-WEB-22 (one request too many in an outage, as often on the code before).
- **EXT-WEB-22** was mended in the next commit, see above.
- **Not checked:** a composition in Safari itself, a real phone.

## 2027-01-01 · Product pictures apart from the build (F-1, DEC-174, local)

- **Unit and database** 585 of 585. **Browser, whole suite:** Chromium 193 passed, 2 skipped; WebKit 192 passed, 2 skipped, 1 failed: NOTICE-01 (Studio purchase notices, untouched by this change), then 5 of 5 when repeated alone. **Stack:** goods 10, creative-studio 12, payments-policies 12, app-documents 5, account-closure 18, originals 1; goods again as Vercel production, Vercel preview and Netlify, 10 each.
- **Builds** from the files Git would have, ports 80 and 443 shut: Vercel and Netlify, each first, repeated and without a cache. All six passed with 0 requests; 12.0 to 12.6 s, repeated 2.7 to 2.9 s. Before: 130 s here, 119 s of it for 4,337 downloads. Not measured on Vercel yet.
- **Outage** (EXT-WEB-22 to 25, both engines): refused, missing, slow, broken; nothing moves, the buy button stays, at most two requests for each picture and its thumbnail. Found and fixed: Safari gave a lost picture another height.
- **Looks:** 36 pages and widths against the last pushed version: 18 the same to the pixel, home page in three languages among them. The other 18 are shop pages; on the one measured in detail (a diary), pictures of inside pages are about 0.3 px taller.
- **Phone speed** (Lighthouse, this computer): the same but for one page, measured nine times more each way: LCP 3,605 ms before, 3,604 ms after; CLS 0.
- **Not checked:** a real phone, the real storage from a new build.
## 2026-12-31 · Migrations 36 to 38 in production (P4.13)

Run by the owner with a one-project token; 18:38 KST. Before: nothing differed from backup `20261231-165324`, no temporary login. Applied in one transaction, exit 0. After, over a new connection: 64 tables and 401 rights and RLS entries unchanged; 8 of 8 state checks true (search shut, no new product, empty picture store, RLS on). Temporary login removed, token refused afterwards. The live product page checked answered 200. The tool's rehearsal: 31 of 31.

## 2026-12-31 · Migrations 36 to 38 on a restored copy of production (P4.13)
Network shut off; counts and yes/no only were kept.
| Check | Result |
|---|---|
| Restore of the backup made after the move | 20/20; 64 tables, 830 rows, 290 files identical; 22 policies word for word |
| 36, 37, 38 one by one under the live code, 33 pages | same status and text after each |
| Every table that existed | same content after the three; after taking them back only 3 audit rows were added |
| Back (38, 37, 36) and forward again | live pages, new pages and policies the same as before |
| New code as Vercel and as Netlify production | 33 pages the same but for the host's name; search shut |
| Four deployments that are not the real site | 0 requests to the database |
| Studio on that copy: series, 10-volume imports, sets, a Japanese diary PDF, take back, earlier version, pictures and their failure (GOODS-A to J) | 10/10 |
| Ten forms of a price saved and read again (4.80, 10.00, 100 …) | all kept |
| Operator sign-in with a new authenticator, 12 Studio pages; visitor access to tables and functions | passed; nothing open beyond published products, languages, categories and consent texts |
| Rollback with new products inside | 63 texts, 67 versions, 121 pictures kept, hidden |

Not covered: the real Vercel deployment, real phones, the owner's own authenticator (never in a backup).

## 2026-12-31 · P4.13 two hosts (local)
- **Unit and database** 583/583. **Whole browser run on the final build:** Chromium 191 passed, 2 skipped; WebKit 191 passed, 2 skipped, no failure (EXT-WEB-22 included). The two skipped need the owner's review files of the Korean free workbook.
- **Real Auth, PostgREST and PostgreSQL, as on each host:** products, creative Studio and app documents pass as on a computer, on Vercel and on Netlify production; products and creative Studio on a Vercel preview with its own database. Account closure 18/18 and payments 12/12 on a computer.
- **Found and fixed:** a price that ends in a zero after the point (4.80, 10.00) was saved as empty in the Studio editor of products and sets. Not in the live version, which has no such field. The products suite now types and pastes one. After the fix: unit, the products suite on a computer and as on Vercel, creative Studio, app documents and the owner's real PDFs (3/3); the whole browser run was before it, and only `components/studio-content-editor.tsx` differs.
- **`vercel build` (CLI 69.11.1, Node 26.15) in a fresh clone:** done, 4,337 pictures fetched from a stand-in bucket. That build beside the owner's: 474 addresses, 37 differ, all of them by the pages that wait for the owner.
- **Live code on migrations 36 to 38, made-up data:** 33 addresses, same status and words after each and after taking all back; rows equal, three audit lines more.
- **Deployments that are not the real site:** four kinds, no request to the database, writes 403.
- **Unchanged pages** 84/84 pixel-identical. **Crawl** 291 routes, 330 diary combinations, 270 widths, 0 problems. **Korean workbook page, mobile, nine runs:** median 2.41 s, one 4.38. **Diary colours:** new 196 and 163 ms, back 29 and 28 ms.
- **Not run:** a real deployment on Vercel, a copy of the production database, real phones, native readers.
## 2026-12-31 · P4.12 closing (local)
- **Unit and database** 581/581, with migrations 36 to 38 taken back in reverse and applied again. **Real Auth, PostgREST and PostgreSQL** 57/57, and the owner's real PDFs 3/3.
- **Whole browser run:** Chromium 190 passed, 2 skipped. WebKit 190 passed, 2 skipped, 1 failed: EXT-WEB-22, a real defect. Safari answered an address that had failed from memory, so a picture could stay away after the line was back (4 of 5 runs). Asked for under a new address: 8 of 8. After that change only `components/picture-guard.tsx` differs; `external` and `scroll` were run whole again: 45/45 in each engine. The other specs were not repeated.
- **Unchanged pages:** 84/84 pixel-identical, 27 of them the home page.
- **Diary colours,** 10 Mbps and 60 ms, median of five: new 196 ms (phone) and 163 ms (desktop); back to the one just left 22 and 25 ms, no request.
- **Largest picture of the Korean workbook page:** Lighthouse mobile, nine runs, median 2.42 s; seven of nine 2.41 to 2.44, two 4.37. Its calculation counts the fonts when the picture is drawn a moment after the text; the build before the redesign splits in the same way. On a line that is really slowed (1.6 Mbps, 150 ms), five runs: 5.82 s before the redesign, 5.02 s now.
- **Not run:** real phones, native readers, Netlify, the real storage, a copy of the production database.
## 2026-12-31 · P4.12 product pages and Studio registration (local)
- **Unit and database:** 574/574. **Chromium:** 185 of 188, 2 skipped by design; CLOSE-WEB-02 timed out while six suites ran together and passed 5/5 alone. **WebKit:** 185 of 188, 2 skipped; STUDIO-UI timed out likewise and passed 3/3 alone.
- **Real Auth, PostgREST and PostgreSQL:** account closure 18/18, app documents 5/5, policies and payments 12/12, creative studio 12/12, goods 8/8 (synthetic), originals 3/3 (the owner's real PDFs; nothing but pictures left the browser). STUDIO-12 needed a fix in the test: macOS queues 128 connections, the test opened 150.
- **Local crawl:** 291 routes, 330 diary combinations (55 × 2 PDF languages × 3 site languages), 270 width checks in two browsers. **Unchanged pages:** 84 of 84 pixel-identical, 27 of them the home page.
- **Gumroad, public pages read once:** 70 of 70 names and prices equal.
- **Lighthouse, same conditions before and after, median of three:** all at least 95; LCP of the Korean workbook page 2.8 s. The 87 of P4.11 was measured with the real catalogue and was not reproduced.
- **Not run:** real phones, screen readers used by a person, native readers, Netlify, a purchase.

## Actual checks
- 22 nonempty Markdown files.
- Relative Markdown links resolved against complete package: PASS, no missing target.
- FR-01 through FR-12 present in acceptance matrix: PASS.
- Proposed architecture/login/design not represented as owner-approved.
- No production credentials, customer records, bank numbers or paid PDFs included.
Remote path inventory and key-file readback checked after sequential writes.
## Not verified
Application build/tests/browser layout/transaction races/provider delivery/real analytics/production deployment: NOT RUN / NOT IMPLEMENTED.
Local clone synchronization: blocked by session filesystem write permissions.
Legal compliance not certified; final terms/current requirements to be verified at launch.

## 2026-12-28 Japanese pages and Gumroad product pages (DEC-121 to DEC-124)
Local runs: Node 26.15, PostgreSQL 17, Playwright's Chromium and WebKit, synthetic data. “Real host” is the private Netlify test deploy with the Supabase test project; production was not touched.
- Typecheck and build pass. Unit and database tests 418/418. PostgreSQL with simultaneous requests 48/48. Real GoTrue and PostgREST 35/35. Every Chromium and WebKit test passes, 2 skipped in each (they need the owner's files). One WebKit timing test (NAV-01) failed once while five parts ran at the same time and passed alone and in the last full run.
- **Gumroad:** each of the 64 versions and the 6 pages without versions was opened once in a real browser, about nine seconds apart, without ordering: the page chose the named version and showed the price of this site, 70 of 70. Gumroad shows visitors in Korea an amount in won.
- **Real host:** 290 addresses in three languages. All links on 91 product pages in each language, and the 12 Japanese-only ones, lead to a verified version. Closing Japanese in Studio closed its pages in 1.5 s, opening took 1.5 s; a changed price was on the site after 1.0 s. A Japanese text was published in Japanese only and put back. Studio's own check of a product page got an answer from Gumroad.
- **Found on the real host, fixed:** the page of the free Japanese-explained workbook was not stored and took 2.1 s; CACHE-JA now guards that every such page has its stored twin.
- **Design:** 78 captures in Korean and English before and after at 390, 768 and 1440. 18 are identical to the pixel; the others differ in the count of the footer, sale states and the approved additions. No page is wider than the screen at thirteen widths.
- **Size:** Korean and English home pages within 3 KB of before. Diary and free-workbook pages on a computer grew by 30 to 60 KB, letter shapes for new words and pictures. Japanese pages weigh 1.3 to 1.7 MB because of their typeface.
- A second reader went through all Japanese texts (about 1140) and the corrections are in. Not a native speaker's review.
- Not checked: a physical iPhone, a real purchase, a native reader, Japanese law.

## 2026-12-28 Stored pages and managed content (DEC-117 to DEC-120)
At `45a20e3`. Local runs: Node 26.15, PostgreSQL 17.12, Playwright's Chromium and WebKit, synthetic data. “Real host” is the private Netlify test deploy with the Supabase test project; production was not touched.
- Typecheck and build pass. Unit and database tests 406/406. PostgreSQL with simultaneous requests 48/48. Real GoTrue and PostgREST 35/35. Chromium 153 passed and WebKit 153 passed, 2 skipped in each (they need the owner’s files), none failed.
- **Speed on the real host**, from Korea, medians, seven new browsers per page and device: page stored at the near server 87 ms (n = 76), stored centrally 360 ms (n = 198), made anew about 0.9 s (n = 6), before this work 916 ms (n = 140), Vercel production 202 ms. The aim of 300 ms is met only by the first kind. Largest picture 0.6 to 1.2 s, layout shift at most 0.001. First visits after a deploy took up to 7.8 s. Studio is never stored and opens in 1.7 to 2.2 s. Speeds were measured at `46fea24`; later changes are one style rule, a test and docs.
- With pages kept for 1 to 10 minutes, a first visit after that time took 2 to 4 s. Kept for a day, ten pages answered in 0.09 to 0.53 s fourteen minutes later. A full day was not watched.
- Database questions per visit, counted in front of the test database: 5 to 6 before, 0 for a stored page, at most 11 when one is made.
- **Content on the real host:** drafts, preview, publish, restore, projects, product texts, offers, pictures, a 12 MB video, policies and a failed refresh. A change was visible after 2.6 to 4.7 s, a stopped sale about 1 s after saving, a hidden picture after 3.1 s. A planned publication appeared by itself on an open page 3.0 to 6.2 s after its time.
- **Sign-in on the real host:** the owner signed in; a wrong code was refused (422). The session renewed itself after an hour at the same level. After signing out, Studio refused the old cookies too. Sign-up is refused.
- **Design:** 26 full-page pictures against the version before. Home is pixel for pixel the same; 22 differ by at most 0.004%. The four workbook lists are 2 to 4 px longer at 1× density (0.5 px per cover) and 0 to 1 px at 2× and 3×: covers had followed the rounding of whichever file was loaded, and now have one shape.
- No sideways scroll at 13 widths from 320 to 1920 px on 12 public and 9 Studio pages.
- **Not verified:** a physical iPhone; real monthly usage; production.

## 2026-12-27 Account closure, refund deadlines, seller profile, retention (DEC-101 to DEC-104)
At `e67a849`; local, synthetic data only. Node 26.15, PostgreSQL 17, Playwright's Chromium and WebKit. Nothing ran against production.
- Typecheck and build pass. Unit and database tests 325/325. PostgreSQL 41/41: closure against orders, deposit notices, payment confirmation, downloads and refunds (P1–P4), no deadlock.
- Migrations 16 (after 17), 18–21 on PostgreSQL 17: existing orders, refunds and audit rows unchanged; a failed apply leaves nothing; a second run is refused; rollback gives the identical schema dump; applied again.
- Chromium, full suite: 128 passed, 2 skipped (they need the owner's files), 1 failed. DIARY-06 failed under load (the test's own route handler) and then passed three of three alone.
- WebKit, full suite: 116 passed, 2 skipped, 13 failed. STUDIO-LIST-01 and ANALYTICS-01 failed under load and pass alone. The other 11:
  - Tab does not reach links and buttons in WebKit's default setting (T01, UI-05, LOGIN-01, DIARY-04, DIARY-07); a clicked link takes no focus (UI-02; opened by keyboard, focus returns); clipboard reading is refused (CHECKOUT-01).
  - Prefetches cancelled by a navigation are reported as errors (DIARY-06, STUDIO-DL-01; the latter also fails now and then on `main`).
  - PRODUCT-07 counts one state read fewer; the registered result is right. Probably WebKit repeats the dropped upload itself.
  - PRODUCT-03 is a **real, small fault, not fixed**: opening a product's drawer moves the list behind it.
- Fixed real Safari faults that `main` still has: the shelf cover on the homepage was stretched; the custom date form in Studio lay under the sidebar and could not be used.
- New pages have no sideways scroll at 1440, 1024, 768, 390 and 320 px.
- **Not verified:** a real Supabase Auth soft delete (the mock and the provider's documentation only), physical phones, the Preview pages (sign-in protected), any production data.

## 2026-12-27 Refund management on the current storefront (DEC-099)
Local, synthetic data only; nothing ran against production. Node 24.24 (the project asks for 26), pnpm 11.25, Playwright 1.60. There is no lint script in this project.
- Typecheck and build pass. Unit and database tests 304/304, with REFUND-09 (migration 16 after 17) and REFUND-10 (invisible characters).
- PostgreSQL 17.12, 25 connections: 32/32, refunds M1–M10 and language publication N.
- Migration 16 rehearsed on PostgreSQL 17: apply, compare orders, roll back, apply again; a failed apply leaves nothing; the rollback refuses once a new refund record exists.
- Chromium, full suite: 107 passed, 2 skipped (they need the owner's files), 1 failed. DIARY-03 fails on `main` too when the computer's language is Korean (sort order); it passes with `LC_ALL=en_US.UTF-8`.
- WebKit, full suite: 93 passed, 2 skipped, 15 failed. REFUND-02 was a real fault (a long option widened the English form at 320 px); fixed, and the refund, language and scroll tests pass again. NOTICE-01 failed once, then passed three of three. The other 13 fail on `main` in WebKit as well: the suite was written for Chromium.
- After that fix (CSS only) the full suites were not repeated.

## 2026-12-27 The 20-second film (DEC-096)
- Typecheck, build, unit 286/286. Portfolio spec in Chromium, Google Chrome and WebKit; images, structured data, SEO and scroll specs. PF-03 in Google Chrome failed under load, then 4 of 4 alone.
- Plates checked in frames across every masked range; 600 frames, no sound track, no location or device data. Production results are in the release report.

## 2026-12-27 Scroll position, About photographs (DEC-095)
Local production build; the Preview pages themselves are sign-in protected.
- **Typecheck, build, unit:** pass, 286/286.
- **Scroll:** 18 combinations (Chromium and WebKit; 1440, 390, 320 px; Korean, English, Japanese) plus #target, skip link, FAQ, tabs, preview viewer and diary colour. Home to the free workbook at 1440 px: 2477 to 2477 in production, 2477 to 0 here, back to 2477. The first frames after the change are at 0 too.
  - While nine suites ran together, Chromium twice came to rest 11 and 54 px away after going back; 8 of 8 passed alone. The test accepts 60 px.
- **Layout:** every element of 12 affected pages at 320, 390, 1024 and 1440 px is in the same place with and without the wrapper's box.
- **Browser tests:** Chromium, every spec file (before the last CSS line; afterwards the portfolio, scroll and member/order tests again). WebKit: portfolio, images and scroll. PF-03 in Google Chrome failed once under load, then 4 of 4 alone.
- **Files:** the two removed photographs answer 404; the remaining ones load.
- **Not verified:** physical phones, a signed-in library in production.

## 2026-12-27 Preview corrections, four projects, About (session 64, DEC-091)
Local production build before the commit; Preview results are in the release report.
- **`git diff --check`, typecheck, production build:** pass. The repository has no lint script.
- **Unit:** 286/286 (new PORT-07 film rules, PORT-08 Preview notice).
- **Browser tests:** Chromium, every spec file; I15 and I17 skipped by design. Google Chrome: portfolio spec with real playback. WebKit: portfolio, images, i18n and SEO specs. New PF-08 (four projects by mouse and keyboard, reduced motion, centred card at four widths) and PF-09 (About, film section absent).
  - Failed first, then passed: T01 (its expected shelf text changed on purpose); DIARY-04, an existing bug where a card already under the mouse never previews, fixed with the same lines as `feature/english-workbook-commerce`; PF-04 in Google Chrome once while four suites ran together, then 3 of 3 alone.
  - After the last one-line layout fix only the portfolio spec was run again (Chromium and WebKit).
- **Film player, by script with the owner's local derivatives, Google Chrome and WebKit:** no request before play, 540p chosen, frames decoded, pause holds, resume, seek, natural end, replay, pause off screen, silent.
- **First load, local lab (Google Chrome, not real users):** homepage 736 KB at 1440 px (about 1,253 KB in session 62), 798 KB at 390 px; Mellow 853 and 738 KB; About 715 and 751 KB; English homepage 554 and 617 KB. Fonts on the Korean homepage 337 KB instead of about 811 KB; the stylesheet grew from 67 to 82 KB. LCP 224–460 ms, CLS 0.
- **Not verified:** the Preview pages themselves (sign-in protected), the Vercel project's variables, physical phones, native-speaker review.

## 2026-12-26 Creator portfolio and Mellow page (session 62, DEC-090)
Local production build before the commit; Preview results are in the release report.
- **`git diff --check`, typecheck, production build:** pass. The repository has no lint script.
- **Unit:** 284/284, including `tests/portfolio.test.ts` (PORT-01…06: asset manifest, silent and metadata-free media, copy in every language, menu and Journal rules).
- **Browser tests:** Chromium, every spec file passes; I15 and I17 skipped by design (they need the owner's local files). Google Chrome (H.264): `tests/portfolio.spec.ts` passes with real playback. WebKit: portfolio, images and i18n specs pass. Tests of the removed homepage were rewritten for the new one; the catalog hover preview is now checked on `/diaries`.
- **`tests/portfolio.spec.ts`:** four pages in three languages at nine widths without sideways scrolling, every picture decoded, one badge, no Journal trace, noindex; playback, pause and natural end; the demonstration with record, order, trim, caption, undo and reset; no camera request and nothing sent; phones; no scripts; reduced motion; partial video requests (206).
- **Found and fixed:** the Japanese header was wider than 320–375 px screens; the library link appeared twice in the footer; with Korean only, two shelf cards sat side by side on phones and squeezed the covers; the older letter never loaded until the slider moved.
- **Environment note:** DIARY-03 expects an English system locale (colour names are sorted with the server's default locale). With `LANG=ko_KR.UTF-8` the order differs, also before this change.
- **Not verified:** physical phones; native-speaker review; production.

## 2026-12-16 SEO Phase 3 refinement (session 60, DEC-088)
Local only on `feature/structured-data-aeo`; not committed or deployed. Indexing off throughout.
- **`git diff --check`, typecheck, production build:** pass.
- **Unit:** 278/278. New: KOWRAP-08 (a dash into another year is a break point; same-year ranges stay glued; every run ≤ 9.3 em). The jsonld tests now check the owner-approved usage policy verbatim and that `timeRequired` is absent.
- **Chromium full suite:** 74 passed, 2 skipped by design (I15, I17 need the owner's local files). New `tests/images.spec.ts`:
  - IMG-01: `/en` has no src-less `<img>`; every rendered image loads; each “View cover” dialog shows its own month with the cover's aspect ratio.
  - IMG-02: all 12 English monthly covers load on `/en/books`, each card linking to its month.
  - IMG-03: Korean and English diary cards fit at 320/360/375/390 px with no text past the card.
  - SD-4 now compares answer paragraphs.
- **WebKit** (images, structured data, SEO, i18n): 33 passed, 2 skipped by design.
- **I15 and I17 with the owner's local v1.1 PDF and rendered pages** (read-only source; Storage upload to the mock only): 2 passed. These cover the English 83-page viewer, the original PDF without sign-in, and byte-for-byte Storage delivery with the expected SHA-256. The Korean download and viewer are covered by CAT-01, UI-02 and T01 in the full suite.
- **`/diaries` overflow, before → after** (content width of the 2-year card's summary vs card width; page overflow):

  | Width | Before (both engines) | After WebKit | After Chromium |
  |---|---|---|---|
  | 320 | 158 in 133; overflow 6 px | 133 in 133; 0 | 133 in 133; 0 |
  | 360 | 158 in 153; 0 (spill into the gap) | 153 in 153; 0 | 153 in 153; 0 |
  | 375–1440 | fits; 0 | fits; 0 | fits; 0 |

  English diary pages: 0 overflow before and after.
- **Sale-data read** (counting proxy in front of the mock; 12 pages; `d21a008` vs Phase 3): Supabase requests per page identical (2–4; `catalog_sale` 0 or 1 in both); median of 15 responses within 1 ms per page.
- **Structured data:** no `timeRequired` anywhere. The English free workbook id is `https://coconenne.net/en/free-workbook/korean-handwriting#workbook` on both its English and Korean-storefront pages. Indexing stays off (`noindex, nofollow` on every page).
- **Not verified:** real phones; native-speaker review; production.

## 2026-12-16 SEO Phase 3: structured data and free workbook pages (session 59, DEC-088)
Local only on `feature/structured-data-aeo` (from `d21a008`); not committed or deployed. Indexing off throughout.
- **Typecheck and production build:** pass.
- **Unit (`pnpm test`):** 277/277, including `tests/jsonld.test.ts` (16): stable ids; Organization without contact data; free workbooks with `isAccessibleForFree` and no Offer; Offer only with a positive whole-won KRW price; product SKU and colour; FUMIUNE status; ItemList positions; empty values dropped; `serializeJsonLd` escaping (`</script>`, `&`, U+2028/2029) round-trips; the approved titles and descriptions verbatim; eight questions per page; the English sharing answer matches the PDF licence.
- **Chromium, full suite:** 71 passed, 2 skipped by design (local review copy only). New `tests/structured-data.spec.ts`:
  - SD-1: Korean pages: one parseable graph, one Organization (legalName from the synthetic seller details, never representative, number, address, e-mail or phone), unique absolute ids, the page node at its canonical URL, WebSite only on the home page, `noindex, nofollow` kept.
  - SD-2: Offer on an orderable diary (12,000 KRW, visible on the page); none on the monthly issue not on sale, the free workbook or FUMIUNE; an unpublished product is 404 with no structured data and absent from the catalog list.
  - SD-3: a product title containing `</script><script>…` stays inside the JSON (no `<` or `>` in the script; the injected script never runs).
  - SD-4: Korean free workbook: approved title; the FAQ markup equals the visible questions and answers; questions open and close with Enter; the download precedes the guide.
  - SD-5: English published: WebSite in ko + en; the English free workbook described (ko taught, PDF ko + en, Beginner, public Storage PDF); a different id from the Korean free workbook; the English diary page has no Offer; `/en/books` no longer says “coming soon”. English unpublished again: 404 and nothing described; `/ja` nothing.
  - SD-6: none on sign-in, library, Studio, checkout and 404.
  - SEO-B3 updated for the new Korean free workbook title.
- **WebKit:** `seo`, `structured-data` and `i18n` specs: 30 passed, 2 skipped by design.
- **Width sweep** (320, 360, 375, 390, 430, 768, 1024, 1440; Chromium and WebKit; 13 pages; 208 checks against 3311, with the visible text compared with `d21a008` on 3312):
  - The free pages: eight questions; no overflow with a question open; download before the guide.
  - The only visible text change outside the free pages: `/en/books` (the intended fix).
  - Existing on `d21a008` too, unchanged: `/diaries` 6 px overflow at 320 px in WebKit; four `src`-less cover images on `/en`.
- **Content check:** Korean guide and FAQ against `Bimoji_Vol01_83p_Free_Optimized.pdf` (page 2 plan and contents; no stroke-order diagrams; romaji and Korean meanings on sampled pages; no licence printed). English against `COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf` (page 2 plan, contents, English explanations, licence line). Read-only; no PDF changed.
- **Not verified:** Google's Rich Results Test or Schema Markup Validator (not used: no third-party submission of unreleased pages); production; real phones; native-speaker review.

## 2026-12-11 application update
Application checks for the Supabase/Google foundation are recorded in [HANDOFF](HANDOFF.md). Live Supabase, Google OAuth, Vercel deployment, provider delivery and real analytics remain NOT RUN. The 2026-12-06 "local clone synchronization blocked" note is historical; later sessions had local write access.

## 2026-12-12 operator Telegram notifications (session 29)
Mocked Telegram only: unit tests with a fake `fetch` (NOTIFY-UNIT-01…05), PGlite SQL (NOTIFY-01, migration 8 state check, STUDIO-06 privileges, `verify.sql`), and browser tests against a loopback Telegram stand-in (NOTIFY-01 on 3277 with synthetic settings, NOTIFY-02 on 3278 without settings). Results in HANDOFF session 29. `tests/postgres/studio-throttle.mjs` gained section H (25 simultaneous notices → 1 outbox row; 25 claims → 1; 25 outcomes → 1; 25 operator retries → 1 requeue; 25 claims → attempt 2; plus 0 claims during an active lease or after a failure, repeat notices after the claim → still 1 row, stale outcome refused); **passed 2026-12-12** on PostgreSQL 17.12, socket only (HANDOFF session 29). No real Telegram message, live SQL or deployment.

## Studio throttle on real PostgreSQL (opt-in, session 15)
`pnpm test:postgres` runs `tests/postgres/studio-throttle.mjs`. PGlite has a single connection, so this script is the check that simultaneous MFA attempts from separate connections can't get past the 5-per-15-minutes limit. It also checks that the API roles can't record or reset attempts.
- **Disposable cluster only.** Connection settings come from the standard libpq variables. `PGHOST` must be a Unix-socket directory or a loopback address. The script refuses any cluster that already has `anon`, `authenticated` or `service_role`, and it never connects to Supabase. It creates its own database and roles, and drops both at the end.
- **Example with a local PostgreSQL 17 install** (paths are yours):
  ```sh
  initdb -D <scratch>/data -U postgres -A trust
  mkdir -m 700 <scratch>/sock
  pg_ctl -D <scratch>/data -l <scratch>/server.log -w -o "-c listen_addresses='' -k <scratch>/sock" start
  PGHOST=<scratch>/sock PGUSER=postgres pnpm test:postgres
  pg_ctl -D <scratch>/data -m fast -w stop
  ```
- **Result on 2026-12-11** (PostgreSQL 17.12, read committed, 25 connections), with the secret-key-only attempt function:
  - 10 rounds with no throttle row yet, and 10 from an expired window. Every round allowed exactly 5 attempts (numbers 1–5) and counted all 25.
  - A second attempt waited on the first attempt's row lock, then counted as attempt 2.
  - A committed attempt survived a later failed registration.
  - An attempt inside a transaction its caller rolls back isn't kept (the documented boundary).
  - The run was repeated to confirm cleanup. The script refused a non-local host and a cluster that already had an `anon` role.

## Telegram setup helper (mocked, session 29)
`python3 -I tests/python/telegram_setup_test.py` (Python 3.9+, stdlib only, the HTTP opener is replaced; no network): `--test-send` sends exactly one plain-text message only after `SEND`; cancels on anything else; timeout, dropped connection, 5xx, unreadable answer and Ctrl-C during the send are reported as uncertain with no retry; 400/403/429, `ok: false` and DNS failure as not sent; bad token/chat inputs and failed getMe/getChat make no send; no token, secret part, full chat ID, API URL, API description or raw response in the output; redirects refused; the default mode still never sends. Result 2026-12-12: 12/12.

## Seller and support settings (session 30, DEC-059)
- Unit `tests/seller.test.ts` SELLER-UNIT-01…05: canonical formatting (business number, phone groupings), validation identical to SQL (lengths in characters, Korean formats, email, control/invisible characters), form parsing (unset stays unset), public filter (known valid fields only), mailto/tel builders refuse injection, settings path and safe return.
- Database (PGlite) SELLER-01: empty public row; table unreachable for every API role; anon/customer/aal1-operator refused; save → display fields public, audit field names only; identical save no-op; stale refused; optional set/clear; 26 invalid values and 7 wrong shapes refused with nothing saved; table checks hold for direct writes; Korean formats accepted; products, notices, consent records, orders, payment snapshots, accounts and the outbox byte-for-byte unchanged. State checks before/after migration 9; `verify.sql` 59 values; STUDIO-06 privileges.
- Browser SELLER-01 on the 3277 mock (synthetic values only); real PostgreSQL section I (25 simultaneous saves → 1). Results 2026-12-12: unit/database 96/96, browser 26/26, `test:postgres` A–I pass.

## Notices (session 31, DEC-060)
- Unit `tests/notices.test.ts` NOTICE-UNIT-01…05: cleaning (CRLF, trailing spaces, collapsed title), validation parity with SQL (ids, lengths, control/invisible characters, approval note), list parsing, agreement lines and settings path, and that both review drafts in PURCHASE_NOTICE_DRAFT paste unchanged as valid drafts without review markers, article numbers or contact details.
- Database (PGlite): migration 10 state check before/after (`0, false, false, false, false` → `4, true, false, false, false`; notice/consent counts and every existing version byte-identical across the migration); NOTICE-01 (operator-only; drafts invisible and unacceptable; create never overwrites; replace needs the loaded hash; kind fixed; 14 invalid inputs refused; activation refused without note, with a stale hash or a wrong seen-active version; activation retires the previous version; old order keeps its document id and hash; new orders record the new version; draft delete hash-guarded; audit without text); NOTICE-02 (both drafts pass `private.consent_text_valid`); `verify.sql` 64 values.
- Browser NOTICE-01 on the 3277 mock (TEST ONLY text): signed-out 307 with `next`; preview renders markup-like text as text with the agreement line; invalid id caught before any call and cleared once fixed; saved draft not public; unsaved edits block activation; checkbox and note required before any call; server failure says nothing changed; activation retires `mock-purchase-v1`, public product page shows the new version, products/accounts/orders unchanged; the earlier order still shows its version and can re-read its accepted text; retired version read-only, copied to a new draft; stale replace refused; draft deleted; 360 px without overflow; read failure; revoked grant 403. SELLER-01 extended: preview heading per state, stored `updated_at` shown once in Asia/Seoul (independent `Intl` check, also after reload), no “KST KST”.
- Real PostgreSQL section J: 25 simultaneous activations of different drafts → 1 active, 24 `CN_CONSENT_STALE` (still drafts), the seen active version retired, 1 audit row; 25 simultaneous replacements of one draft → 1 applied.
- Results 2026-12-12: unit/database 104/104, browser 27/27, `test:postgres` A–J pass (fresh socket-only PostgreSQL 17.12, stopped afterwards), typecheck and build clean. Screenshots reviewed: NOTICE-01 `studio-notices-draft-1440`, `studio-notices-360`; demo `/demo/studio/populated|empty/settings/notices` at 1440 and 360 (scrollWidth equal to the viewport); SELLER-01 set.

## Payment deadline (session 32, DEC-061)
- Unit `tests/deadline.test.ts` DEADLINE-UNIT-01…03: phase 1 ms before / exactly at / after the stored deadline, held notices, no phase for other states or a missing column; KST formatting independent of the server zone (suite also run with `TZ=America/Los_Angeles`); time left; wording promises no confirmation time.
- Database (PGlite): EXPIRY-01 (deadline = created_at + 24 h; nobody but the owner can move it or run the job; not cancelled 5 s and 1 ms before; cancelled exactly at the deadline in the same instant; repeated runs → 0, one audit row; paid orders untouched); EXPIRY-02 (notice 50 ms before holds the order past the deadline; notice exactly at it → null, cancelled, nothing queued; operator-only no-deposit cancel, idempotent, evidence required); EXPIRY-03 (confirmation before → confirmed, after → `'expired'` with no confirmation or download; held order confirmed after the deadline; a new order replaces an expired one; customer cancel after the deadline records the expiry); LATE-01 (reopen only at the exact amount, for non-payment cancellations, without another open order; refund due → refunded, idempotent, immutable ledger; customers and anon cannot read or write it); REFUND-01; migration 11 checks before/after with synthetic existing orders (statuses unchanged, unpaid gets 24 h from the migration, cancelled marked `customer`; scheduler check without pg_cron); `verify.sql` 71 values; STUDIO-08 fixture now records a cancel reason for its synthetic cancelled rows.
- Browser EXPIRY-01 on the 3277 mock (synthetic): rule at checkout; deadline in KST (independent `Intl` check) on the order, instructions and library; 360 px without overflow; held order survives a scheduler run and is cancelled by the operator as no-deposit; deposit after it recorded as owed, listed, then refunded; a notice pressed at the deadline is refused and the order cancelled; expired-but-unswept order hides instructions and a confirmation records the expiry; the scheduler alone cancels an untouched order (audit without actor); reopening opens downloads with change-of-mind still available. Full suite 28/28 (CHECKOUT-01 first caught the scheduler warning using `role="alert"`; it is now a plain note).
- Real PostgreSQL section K (17.12, socket only, 25 connections): K1 25 simultaneous runs over 25 overdue orders → each cancelled once; K2/K3 10 rounds of confirmations, notices and scheduler runs with the deadline inside the race window → only allowed outcomes (paid before the deadline, held with a notice before it, or cancelled once at/after it), never mixed; K4 10 × 12 simultaneous refund/completion pairs → exactly one side wins each time; K5 late-deposit reopening vs the customer ordering again → one open order, at most one confirmation, both outcomes observed.
- Results 2026-12-12: unit/database 113/113 (also with `TZ=America/Los_Angeles`), browser 28/28, typecheck and build clean, `test:postgres` A–K: one run of the first session-32 batch exited 1 with its output discarded; see “Payment deadline review (session 33)” for what the surviving server log shows. Screenshots reviewed: EXPIRY-01 `order-deadline-360`, `studio-late-deposit-1440`.

## Payment deadline review (session 33, 2026-12-12)
- **Unexplained failure of session 32, re-examined from surviving evidence.** The script's stdout/stderr were not kept. The PostgreSQL server log of that cluster survives (scratchpad `pgk.hBrY5o/log`, session 15:14:04–15:14:11 KST, two script runs; the script's database is dropped at the end of each run, which logs a checkpoint). The first run ended normally after about 5 s; the second ended after 1.3 s, a full run takes about 5 s. In its window the server logged only expected business refusals: the I and J refusals (24 `CN_SELLER_STALE`, 33 `CN_CONSENT_STALE`, 15 `CN_CONSENT_NOT_DRAFT`) and 10 `CN_NOT_AWAITING_PAYMENT` from `report_transfer`/`confirm_payment` (section K2/K3; a complete K2/K3 logs about 46), and none from K4 (`CN_CHANGE_OF_MIND_RESTRICTED`) or K5 (`CN_OPEN_ORDER_EXISTS`); no server error, crash, deadlock, lock timeout or connection termination. **So the run stopped inside K2/K3, in its first rounds, on a check in the script rather than a database error. Which check failed and why could not be established.** One candidate defect was found and fixed: K2/K3 compared `paid_at`/`transfer_reported_at` with `payment_due_at` in JavaScript, where node-pg turns `timestamptz` into a millisecond `Date`; an event less than a millisecond before the deadline compares as equal, so a correct outcome could fail the check. That is a plausible cause, not a proven one. Passing runs since then do not establish the cause.
- **Runner diagnostics fixed.** `pnpm test:postgres` now runs `tests/postgres/run-logged.mjs`, which keeps every run in `test-results/postgres/<time>-pid<pid>/` (git-ignored; moved to `test-logs/postgres/` in session 46 because Playwright clears `test-results/`): `stdout.log`, `stderr.log`, `status.json` (exit code, signal, last scenario, failure line, Node version) and exits with the script's status. The script prints `START <scenario>` and each `PASS` as it happens, catches every failure as `FAIL during <scenario>` with the message, assertion actual/expected and stack, reports connection-level errors with the scenario, reports cleanup errors separately without hiding the original failure, and ends with `EXIT <code> after <scenario>`; K2/K3 compares instants in SQL (microseconds) and prints the offending row. Probe: a run against a missing socket exited 1 with the stack in `stderr.log` and `status.json`.
- **Concurrency checks with retained logs:** fresh PostgreSQL 17.12 cluster (scratchpad `pgv.HpEJYv`), Unix socket only (`listen_addresses=''`; the server log shows only the socket listener), 25 connections; 10 consecutive `test:postgres` runs: 10/10 exit 0, `last_scenario done`, 16 PASS lines each (A–K, incl. K1 scheduler, K2/K3 deadline races, K4 refund vs verified completion, K5 late deposit); stderr only the known `pg` deprecation warning. Cluster stopped afterwards (fast shutdown of the server I started).
- **pg_cron SQL reviewed, not executed.** `supabase/schedule/order_expiry_cron.sql` now: refuses to run if migration 11 is missing; enables pg_cron with the Supabase-documented statements (`create extension if not exists pg_cron with schema pg_catalog`, `grant usage on schema cron to postgres`, `grant all privileges on all tables in schema cron to postgres`; Install page read 2026-12-12); unschedules any other job whose command runs `expire_unpaid_orders`; schedules by fixed name (pg_cron replaces a job of the same name, per the Supabase docs), so re-running leaves exactly one job. Permissions: the job runs as the scheduling role (`postgres` in the SQL Editor), which owns or may execute `private.expire_unpaid_orders()`; no API role can execute it (`verify.sql`). `order_expiry_scheduler.sql` now also reports `job_role_can_run`. **Not tested:** pg_cron itself (no pg_cron in the local build), cron firing, `cron.job_run_details`, Supabase Dashboard behaviour. The job body was run directly as pg_cron calls it (PGlite and K1).
- **Migration checks:** the migration-11 database test now starts from synthetic orders in every existing state (unpaid, unpaid with a notice, paid, refund requested, two cancelled), checks that no order's status changes, and checks the backfill (unpaid ones, with or without a notice, get 24 h from the migration; others exactly `created_at + 24 h`; cancelled ones `customer`; the first scheduler run cancels none). New read-only production check `supabase/checks/order_expiry_backfill.sql` (expected `0, 0, 0, 0, 0, 0` after the migration, before scheduling); it is run in the same test. SUPABASE_SETUP §1.9 requires the migration before the application deployment.
- **Customer wording:** the deadline rule now says a report is impossible after the deadline; the held-order text says the report is not a payment confirmation and downloads open only after the operator confirms; the order page says a report before the deadline pauses automatic cancellation; purchase-notice draft updated. DEADLINE-UNIT-03 and browser EXPIRY-01 check the new sentences.
- **Results:** unit/database 113/113, typecheck and build clean, browser 28/28 (run after the wording change), `test:postgres` 10/10 with logs.

## Production rollout of migrations 10 and 11 (owner-reported, 2026-12-12)
- Owner-reported, not queried by the agent: migrations 10 and 11 applied in production and their verification checks passed (values not relayed individually). Scheduler check `order_expiry_scheduler.sql`: `true, 1, true, true, 0, 0` (pg_cron installed, one expiry job, active, job role can run it, last run 0 minutes ago, no overdue unreported orders) — matches the expected values in SUPABASE_SETUP §1.9. This is the first evidence of pg_cron actually running the job; it was untested locally.

## Ready-made notices (session 34, DEC-062, 2026-12-12)
- Unit `tests/notice-templates.test.ts` TEMPLATE-01…05: both templates valid and already clean (saved exactly as loaded), four sections each, concise; required policy statements present and forbidden content absent (technical terms, prices, bank/contact details, promised times, unlimited access, automatic restoration, legal-review claims; only time limits 24시간/3개월/30일); suggested ids dated in Seoul, unique across 25 suggestions and existing ids; layout keeps every non-marker character, HTML stays text; templates imported only by `components/studio-notices.tsx`. `tests/notices.test.ts` NOTICE-UNIT-05: the review document holds no second copy. Database NOTICE-02: templates pass `private.consent_text_valid`, ids match the SQL rule, nothing inserted.
- Browser NOTICE-02 (3277 mock, synthetic): empty sections offer 기본 안내문 불러오기 / 직접 작성; loading fills id `purchase-<Seoul date>`, title and body with no save or activation call; edited text is not replaced without confirmation (cancel keeps it, confirm replaces it, existing id kept); saving creates a draft only, not shown to customers; next template id `…-2`; no start button while a draft editor is open; 직접 작성 → load with confirmation fills `download-<date>`; activation remains separate; the customer checkout notice markup equals the Studio preview markup; consent checkbox required; the order records the template version and its order page shows the same layout; 360 px without overflow. NOTICE-01 and the other suites unchanged.
- Results: unit/database 118/118, typecheck clean, build OK, browser 29/29. Screenshots reviewed: `notices-empty-1440`, `notices-template-1440`, `notices-download-template-1440`, `checkout-notice-360` (form), `checkout-notice-1440`, `notices-template-360` (a first full-page 360 capture repeated the page header, a capture artifact; replaced by an element screenshot; the first 1440 capture showed a too-narrow preview, fixed with equal columns).
- Production (owner-confirmed, 2026-12-12): ab33515 deployed; signed-in screenshots show Studio's automatic-cancellation panel and the notice editor loading. Saves, activation and the panel's operator actions were not exercised in production.

## [History — deferred experiment, removed in session 38; not production] Order-level PDF identification (session 35, DEC-063, 2026-12-12)
- **Unit** `tests/pdf-identify.test.ts` PDFID-01…05 (synthetic PDFs from `tests/support/pdf-fixtures.ts`: classic table, xref stream with Up predictor and objects in an object stream, incrementally updated, two pages with a URI link, an internal link, an outline and a note): the source is an exact byte prefix of the output; same source + code → identical bytes; all Info entries kept and the code readable back; refusals with explicit codes for unreadable, encrypted, signed (`/ByteRange`, `/Sig`, `/DocMDP`, `/UR3`), C2PA Content Credentials (unless the owner option `acceptCredentials` is passed; production never passes it), already identified, >100 MB; code format; trailer keys inherited across sections; a complete table for mixed table→stream chains.
- **Database (PGlite)** PDFID-DB-01…05 and the check-file test: only the paid order's owner with a live session and the active download notice can prepare; one artifact per order and version under repeated calls; service-only job/ready/failed (API roles refused, no table privilege); ready is recorded once, mismatching values refused, ready never reverts, no delete; `issue_download` refuses `CN_DELIVERY_PREPARING` before any consent record or attempt, and the attempt carries the copy's length and hash; `begin_download` returns the copy's path; cancelled, expired and refund-requested orders cannot prepare or generate (`CN_NOT_PAID`) and refund rights are unchanged by failures; product blocker `file_not_identifiable`; lookup is operator-only, normalizes input, rejects malformed codes and audits without the code; `pdf_identification_state.sql` before/after values and `pdf_identification_rows.sql` unchanged on a database with existing orders; `verify.sql` 78 values.
- **Real PostgreSQL 17.12** (fresh temporary cluster in the scratchpad, Unix socket only, `listen_addresses=''`, 25 connections, stopped afterwards; logs kept under the run directory): all 19 checks A–L passed in one run. New L1: 25 simultaneous `prepare_delivery` → 1 artifact, 1 audit row, same id to all. L2: 25 simultaneous identical `delivery_artifact_ready` → 1 recorded, 24 no-ops; 25 conflicting → mismatches refused, stored values unchanged; 25 simultaneous downloads → 1 attempt carrying the copy's values. L3: 10 rounds × 12 simultaneous prepare/change-of-mind refund pairs → every refund accepted (prepared first 67, then generation refused `CN_NOT_PAID`; refund first 53, no artifact); no download after; 188 artifacts with 188 distinct codes.
- **Browser (mock, synthetic 6 MiB PDF)** DL-01: the call sequence prepare → job → ready → issue → begin → finish; receipt verified against the copy; the saved file's SHA-256 equals the copy's and differs from the source; the tail carries the code and no name, e-mail, order number or order id; a re-download uploads nothing and returns the same bytes. DL-02: an upload failure shows that nothing started, no attempt, refund still possible; the retry succeeds; a lost stored copy is regenerated byte for byte. PDFID-UI-01: lookup at 1440 and 360 px (screenshots `pdf-lookup-1440.png`, `pdf-lookup-360.png` reviewed: one column at 360, no overflow), malformed input error, audit without the code.
- **Real files (read-only; outputs only in the scratchpad, sources re-hashed unchanged; not committed):** the owner's 12 monthly PDFs and `Bimoji_Vol01`, plus two synthetic hyperlinked diaries (no authorized coconenne diary PDF exists locally). For every file: source an exact prefix, output deterministic, code read back; page count, page text, annotations (diaries: URI link, internal link, note), outlines and per-page rendering at 72 dpi compared with PDFKit/CoreGraphics — identical. Added bytes: 263–585 (classic), 5,414–6,404 (4–6월, mixed). Identification 0–73 ms. CoreGraphics now also lists 5월's and 11월's existing Info entries, which it could not read in the originals (no loss). No source is encrypted or signed; the monthly files have no links or outlines (the diary fixtures cover those).
- **Finding — Content Credentials:** 1, 2, 3, 5, 6, 7, 8, 9, 11 and 12월 embed a C2PA manifest whose hard binding covers the file's bytes; appending anything makes that credential fail validation (per the C2PA specification; not tested with a C2PA validator, none installed). These are refused by default (`CN_PDF_CREDENTIALS`). 4월, 10월 and Vol01 have none.
- **Not verified:** GoodNotes, iPad/Android viewers and other PDF apps opening a delivered copy (only Apple PDFKit/CoreGraphics was used); a real Supabase Storage upload/duplicate response and timing on Vercel (mocked); whether the uploaded production objects are byte-identical to the local files analysed; C2PA validator behaviour.
- **Results:** unit/database 129/129, typecheck clean, build OK, browser 31/31 (the first full run failed PRODUCT-01 and PRODUCT-02: their upload fixtures were fake “%PDF” bytes, which the new verification correctly refuses; replaced with valid synthetic PDFs, then 31/31), PostgreSQL 19/19 (A–L).

## [History — deferred experiment, removed in session 38; not production] Distribution copies, copy retention and refund ordering (session 36, DEC-064, 2026-12-12)
- **Content Credentials, inspected read-only (standard library only):** each of 1–3, 5–9, 11, 12월 has one C2PA manifest store (JUMBF, spec 2.2.0) as an embedded file `/Subtype /application#2Fc2pa` with a filespec `/AFRelationship /C2PA_Manifest`, linked from the catalog `/AF` and the `EmbeddedFiles` name tree; most set `/PageMode /UseAttachments`. Its hard binding is `c2pa.hash.data` (a data hash with an exclusion for the manifest itself), so appended bytes break it. In 2, 3, 6, 7, 8, 12월 the readable assertions name ChatGPT / `gpt-6-2-thinking`, action `c2pa.created`, digital source type `trainedAlgorithmicMedia`, signed with an SSL.com C2PA certificate for OpenAI; the other four were not decoded by the simple parser. None has an ordinary PDF signature (`/ByteRange`, `/Sig`, `/DocMDP`, `/UR3`) or encryption. Source SHA-256 prefixes: 1월 2f2f5bc22e4f, 2월 6e5af4f3b926, 3월 4e44d0288d9d, 4월 d93d7a04dddc, 5월 96e9c4251317, 6월 4dccafe74d07, 7월 7ce012a988cd, 8월 f49252605014, 9월 0b407b419ab5, 10월 a1842f629fa6, 11월 3aa129c9b88b, 12월 0054f370e91a.
- **Distribution copies: not made (blocker).** No C2PA validator (c2patool / c2pa-python) and no full PDF rewriter (qpdf / pikepdf) is installed; installing them into an isolated scratchpad environment was refused by the session's permission policy. A hand-written removal was not attempted: without a validator its result could not be checked, and an incremental update would leave the manifest bytes in the file. No sample, no comparison, no output hashes.
- **Database (PGlite):** PDFID-DB-06 retention (absent before generation; not claimable when recently used, at 6 days, or with an issued or transferring attempt; claimed once at 8 days; while deleting the job and recording refuse `CN_DELIVERY_BUSY` and issue refuses `CN_DELIVERY_PREPARING` with no attempt; wrong/stale tokens no-op, the right one once; identity, verified receipt, consent and code kept; delete and generator change refused `CN_IMMUTABLE`; regeneration with different length or hash refused and nothing changes, identical one restores once; unconfirmed claims re-claimed after 15 minutes with a new token; cleanup functions refused to customers and operators; audit rows name the artifact only). PDFID-DB-07 refund ordering (see below). Unit/database 131/131.
- **Refund ordering (PDFID-DB-07 deterministic; PostgreSQL K4, L3 concurrent):** (1) refund committed after `prepare_delivery` but before the copy is generated or a download authorised: accepted; then generation `CN_NOT_PAID`, issue `CN_NOT_PAID`, no attempt. Concurrent L3: 120 prepare/refund pairs, every refund accepted. (2) refund committed during a transfer (attempt transferring, signed URL already issued) before receipt is verified: accepted; the later receipt report with the exact length and hash returns not verified (attempt `ambiguous`, no first receipt); no new attempt; an issued-but-unstarted attempt cannot start (`CN_ATTEMPT_UNUSABLE`). Bytes already streaming from a signed URL issued before the hold cannot be recalled (the URL lives 60 s); they simply do not count. Concurrent K4: 120 refund/finish pairs, refund first 61 (attempt unverified), receipt first 59. (3) verified receipt committed first: change of mind refused `CN_CHANGE_OF_MIND_RESTRICTED`; a remedy request is accepted. “Refund always wins” in the session 35 note meant case 1 only.
- **Real PostgreSQL 17.12** (new temporary cluster in the scratchpad, Unix socket only, no TCP listener in the server log, 25 connections, stopped afterwards; logs kept per run under the cluster directory): 22/22 checks A–M in one run (a first attempt stopped at a syntax error, duplicate variable name, before connecting; log kept). New M1: 25 simultaneous claim runs over 30 unused copies → each claimed once, 30 confirmations, 30 audit rows. M2: 10 rounds × 12 unused copies, 12 new downloads racing 12 claim runs → issued first 48 (copy kept, not claimed), claimed first 72 (download refused before any attempt); never both. M3: 12 copies with issued attempts aged 8 days, transfer starts racing 13 claim runs → all 12 transfers started, none of those copies claimed.
- **Browser (mock):** DL-01, DL-02, PDFID-UI-01 pass after a fresh build. DL-02 now also: the cleanup route refuses without or with a wrong secret (401); with it, nothing recent is removed, an aged copy is removed once, a repeat run removes nothing; the artifact stays ready with its code and hash; the next download regenerates the same bytes (same SHA-256) and stores it again.
- **Runtime, measured locally without network (read-only, one process per file):** read + source SHA-256 + identifiability check + append + copy SHA-256: 7월 4.4 MB 8 ms / 112 MB peak RSS; 10월 12.6 MB 26 ms / 163 MB; 3월 21.3 MB 31 ms / 214 MB; Vol01 54.4 MB 111 ms / 388 MB; output deterministic for all 14 files. Not measured: Storage download/upload time and memory inside a Vercel function.
- **Vercel limits (official docs read 2026-12-12; plan of the deployed project not visible here):** Hobby functions 300 s maximum, 2 GB / 1 vCPU, 4.5 MB request and response bodies; Hobby cron once per day, invoked anywhere within the hour, not retried, production deployments only, `Authorization: Bearer <CRON_SECRET>`; Cron Jobs are marked legacy (to be migrated to “Schedules”).
- **Not verified:** real Supabase Storage upload/duplicate/remove responses and byte-identical regeneration there (no credentials or authenticated CLI locally; nothing was sent to the live project); Vercel runtime and cron invocation; C2PA removal (blocked above); GoodNotes and other viewers.
- **Results:** unit/database 131/131, typecheck clean, build OK (route `/api/cron/delivery-cleanup`), browser DL-01/DL-02/PDFID-UI-01 3/3 and full suite 31/31, PostgreSQL 22/22.

## [History — deferred experiment, removed in session 38; not production] Content Credentials: supported update path and current validity (session 37, DEC-065, 2026-12-12)
- **Spec reading (official C2PA 2.2 HTML, read via fetch; versions 2.3–2.5 not compared):** PDF manifests are embedded files (`application/c2pa`, `AFRelationship /C2PA_Manifest`, catalog `/AF`) and, because of incremental updates, a PDF may carry several manifest stores: the base one is the initial manifest, the one in the newest update the active manifest (§A.4.2.1). A data hash is computed over all asset bytes except its exclusions, and a mismatch rejects the manifest with `assertion.dataHash.mismatch` (§15.12.1.1); the only PDF-specific extra exclusion is a PDF signature's `/Contents` (§A.4.2.2). Update manifests (`c2um`) may not contain a hard binding and are for unchanged content; for data-hash assets the store must stay at the same offset (§11.2.3); the “append an update box” allowance is BMFF-only (§A.5.3). c2pa-rs lists PDF as a supported format behind its `pdf` feature (write support not stated explicitly); c2patool PDF support not verified.
- **Recomputation (read-only, standard library; data-hash binding only — no signature, certificate or timestamp validation; script kept in the session scratchpad, not the repo):** CBOR of `c2pa.hash.data` decoded and SHA-256 recomputed over the file minus the exclusion. Positive controls: 11월 matches; 5월 cut after the update that holds its manifest matches. Results on the unmodified originals: **11월 matches; 1, 2, 3, 5, 6, 7, 8, 9, 12월 do not.** In 1–3, 6–9, 12월 the manifest store is now Flate-compressed and elsewhere, the exclusion range points into unrelated compressed data, and the 24,300-byte signed store is not present verbatim (restructured after signing). 5월: a 4,013,709-byte incremental update after the signed update (page 4 redefined with a cover image) breaks it. Every file, including 11월, fails with 1 or 21 appended bytes.
- **Conclusion:** no available supported mechanism keeps a credential valid while adding the code; nine sources already carry failing credentials. Not verified with an official validator (installing one was refused in session 36 and not retried).

## Final scope (session 38, DEC-066, 2026-12-12)
- **Code scan:** no runtime reference remains to `delivery_artifact*`, `prepare_delivery`, `delivery_cleanup*`, `personalized/`, `CRON_SECRET`, `pdf_check`, `studio_pdf_code_lookup`, `CNID`/`CoconenneID`, `lib/pdf`, `file_not_identifiable`, `CN_PDF_*` or the cron route (the only match is the notice test asserting the text never mentions them). `vercel.json` removed.
- **Unit/database (PGlite):** 119/119. Includes the restored download tests (attempts carry the registered asset version's size and SHA-256; only an exact receipt verifies; size-based lease), deadline/expiry tests, NOTICE-01/02 and TEMPLATE-01…05 (templates contain no identification, copy or extra-time wording), and new REFUND-ORDER-01: refund before authorisation → nothing issued; refund during an unverified transfer → exact receipt not verified, no new or unstarted transfer; verified receipt first → change of mind refused, remedy accepted; the signed object is the registered file.
- **Typecheck:** clean. **Build:** OK (no cron route). **Browser (mock):** 29/29 (the session 34 baseline set; DL-01 downloads the registered 6 MiB synthetic file byte for byte via a signed URL and verifies it; NOTICE-01/02 incl. 360 px; PRODUCT-01/02 with plain synthetic files, no PDF gate).
- **PostgreSQL concurrency:** **not run in session 38.** The script and migrations 1–11 are byte-identical to `ab33515` and this release changes no SQL, but the final tree has no real-PostgreSQL run of its own. The session 35–36 results (19/19, 22/22) ran on the experimental tree including the now-removed sections and are not evidence for this release.
- **Not verified:** production behaviour (nothing deployed), GoodNotes and other devices.

## Diary PDFs (session 38, read-only, owner context)
- **Folder:** `~/Documents/다이어리` with subfolders 6개월, 1년, 2년, 3년, 4년, 5년 (plus `.DS_Store` files only). 55 PDFs, 55 distinct SHA-256; nothing modified, copied into the repo, uploaded or registered.
- **Editions (from file names, confirmed by each cover's first-page text):** 6개월 undated ×5; 1년 dated 2027 ×5 and undated ×5; 2년 dated 2027–2028 ×5 and undated ×5; 3년 dated 2027–2029 ×5 and undated ×5; 4년 dated 2027–2030 ×5 and undated ×5; 5년 dated 2027–2031 ×5 and undated ×5. Colours in every edition: sage, oatmeal, dusty_blue, rose_beige, aqua_2027. No dated 6-month edition exists in the folder. Whether every file is a final sales edition is not established.
- **Structure (Apple PDFKit + raw scan):** all open; none encrypted or locked; PDF 1.7, one revision; no signatures, Content Credentials, JavaScript or embedded files; no Producer/Creator metadata; every page 600×800 pt (not A4). Pages: 6개월 197; dated 1–5년 382–383; undated 1–5년 389 (the same count for every duration). Links: 2,129 (6개월), 6,426–6,545 (others), all internal, every target resolves; no web links; bookmarks 11 (6개월) / 17.
- **Sizes vs limits:** 483,782–1,448,815 bytes. The `paid-workbooks` bucket has no limit of its own (the plan's global limit applies, 50 MB on Free) and the app sets no lower PDF limit; all fit. Download lease for the largest is 132 s; original-file delivery and receipt hashing do not depend on content.
- **Issues found:** (1) the undated aqua editions say “2027 AQUA EDITION / UNDATED” on page 1 (resolved in session 41: a colour-edition label, not a year); (2) Studio's file-name suggestion recognises none of these names (no category word such as “diary”/“다이어리”; it shows 확인 필요 and fills nothing), so category, duration, dated/undated and colour must be entered by hand; (3) “A4 PDF” wording exists only on the workbook pages (monthly issues, free workbook, workbook preview note); when diaries are listed, their format text must not reuse it — the files are 600×800 pt (3:4).
- **Not tested:** GoodNotes, iPad/Android viewers and other apps (link behaviour, page rendering), downloads of these real files through the mock or production.

## Diary catalog (session 39, DEC-067, 2026-12-12)
- **Real names (read-only):** all 55 PDFs in `~/Documents/다이어리` run through `parseFilename` with the standard categories: 55 complete suggestions, 0 warnings; the 11 aqua files never get a year from the colour.
- **Unit/database (PGlite):** 126/126. New `tests/diary.test.ts` (7 tests): the 55 names, `aqua_2027` (series and general rules, combined with another colour word), ambiguous series names (no/several/archived diary category, duration-year conflict, unknown colour, partial shape), operator edits, the verified-edition match (5 verified, 8 not; removed in session 40), card summaries, lineup, duration filter. `tests/filename.test.ts` updated for the duration filter; `tests/catalog.test.ts` allows exactly the five diary covers (JPEG, no PDF in public).
- **Typecheck and build:** clean.
- **Browser (mock):** 30/30 (full suite; the first full run failed only T01 on the A4-only cover check, fixed below). New DIARY-03: homepage with no published diary (preparation note, five covers loaded, duration links, colour names, no price or product link, workbook entry points kept) and with three synthetic published diaries (verified edition on sale, verified without price, unverified other file); `/diaries` duration filter and colour names; product pages with and without the 600×800pt wording (that per-product wording was removed in session 40); workbook pages keep “A4 PDF”; no app/device names; 1440 and 360 px without horizontal overflow. T01's cover check now compares each cover with its own natural ratio (workbooks A4, diaries 3:4).
- **Screenshots reviewed:** `/private/tmp/claude-501/s/886299283476/scratchpad/diary-shots/` (home empty/published 1440 and 360, `/diaries` empty 360 and published 1440/360, verified product page 1440/360). Fixed after review: the card button wrapped at 360 px; lazy covers are now scrolled into view before capture; the page-size sentence claimed a design purpose.
- **PostgreSQL concurrency:** not run (no SQL changed).
- **Cover source mapping** (page 1 rendered with Apple PDFKit at 900×1200, JPEG quality 0.82; source files unchanged):

  | Site file | Source PDF (in `~/Documents/다이어리`) | Source SHA-256 |
  |---|---|---|
  | `diary-6month-undated-oatmeal.jpg` | `6개월/coconenne_6month_undated_photo_oatmeal.pdf` | `fc76cbf922ade295222974710783c6f701b85ba8093ffaf346dfb4dee89e01ed` |
  | `diary-1year-dated-2027-sage.jpg` | `1년/coconenne_1year_2027_dated_5colors/coconenne_1year_dated_2027_photo_sage.pdf` | `c33c004005c368b254f1ab6ba99b75d3070c86a9415d2052dbd4b6e8191939f7` |
  | `diary-2year-undated-dusty-blue.jpg` | `2년/coconenne_2year_undated_5colors/coconenne_2year_undated_photo_dusty_blue.pdf` | `781a030bd4f62907bd4c7993aa0a55220773d7348bc46c759e0a103624e0d64b` |
  | `diary-3year-dated-2027-2029-rose-beige.jpg` | `3년/coconenne_3year_2027_2029_dated_5colors/coconenne_3year_dated_2027_2029_photo_rose_beige.pdf` | `e07e82c73f4384209b8fa1d7224e78b456638708efcdfadd3fe1b08bcf5c536d` |
  | `diary-5year-dated-2027-2031-aqua-2027.jpg` | `5년/coconenne_5year_2027_2031_dated_5colors/coconenne_5year_dated_2027_2031_photo_aqua_2027.pdf` | `811b3e7f1810a54a129811f582f0a6cf1e4dbe18e6fe702a9a673d47ae76dbf6` |
- **Not verified:** GoodNotes and other apps and devices; real registration of the files in Studio or production; whether the owner wants the five chosen editions as the representative covers.

## Product covers and wording correction (session 40, DEC-067, 2026-12-12)
- **Covers:** 55 of 55 rendered from page 1 (Apple PDFKit, mediaBox, 900×1200, JPEG 0.82) into `~/Documents/다이어리/상품표지`; 58,973–73,881 bytes; manifest `manifest.csv` with 55 rows. No exceptions.
- **Mapping checks:** every JPEG decodes at 900×1200; page-1 text of each source agrees with its name (duration label or headline, “UNDATED” or the dated year range; the aqua covers state the duration in the headline and “2027 AQUA EDITION / DATED|UNDATED”); the sampled background of each cover is nearest the colour in its name (55/55); the contact sheet of all 55 was reviewed. Five source hashes recorded earlier match; the folder contains only the 55 JPEGs and the manifest; nothing under it is in Git.
- **Undated aqua editions:** the six covers show “2027 AQUA EDITION / UNDATED”. Session 40 marked them as awaiting a wording decision; the owner clarified in session 41 that this is a colour-edition label, so the manifest notes were cleared (images unchanged).
- **Wording:** product pages and cards state no dimensions; the series note appears only in the static introductions. Unit 126/126 (DIARY-02 now asserts the generic format line and the scoped note); typecheck and build clean; browser 30/30 (full suite) (DIARY-03 asserts no 600×800 on product cards or pages, including a product whose details match the series).


## CSV import (session 42, DEC-068, 2026-12-12)
- **Unit:** 132/132 (`pnpm test`), including new `tests/csv-import.test.ts` (6): RFC 4180 parsing (BOM, quotes, `""`, commas, multiline, CRLF/LF, unclosed and stray quotes); manifest columns, blank price unset, months only from the CSV, `aqua_2027` only a colour; malformed/invalid rows with line numbers (paths, URLs, wrong extensions, unknown and archived categories, bad `dated`, undated with a year, month/duration conflict, empty title, control characters, column count), formula-like text kept verbatim with a warning, row and size limits; duplicate PDF/cover names reject every row involved, duplicate titles warn; re-import and order independence, edits reported as conflicts, saved rows untouched, ambiguous matches skipped; exact file-name matching (case, extension, same-name files).
- **Browser (mock):** 31/31 full suite, including new PRODUCT-04 (CSV first, then files; bad row reported with its line; plain-text description; exact-name links unconfirmed; extra file reported; operator edit survives a changed re-import with the difference offered; identical re-import changes nothing; one-step exact-link confirmation; no number reserved and no product before saving; lost response then retry creates no duplicate; saved values incl. months 1–12, null price, undated `aqua_2027` with no year; 360 px with no horizontal overflow).
- **Fixed during the run:** at 360 px the real-length file names widened the page to 423 px (suggestion panels did not wrap); long names now wrap.
- **Typecheck and build:** clean.
- **Real manifest (read-only, through `readManifest`):** `~/Documents/다이어리/상품표지/상품등록_manifest.csv` → 55 rows, 0 errors, 0 warnings, no unknown columns; 55/55 PDF names and 55/55 cover names found exactly among the local files; 55 blank prices; 55 multiline descriptions; 25 dated rows with months 1–12; no undated `aqua_2027` row with a year or month. Before filling months, each dated row's cover record period was checked to be exactly `<year_from>.01.01 - <year_to>.12.31` (25/25).
- **Screenshots reviewed:** `/private/tmp/claude-501/s/886299283476/scratchpad/csv-shots/` (bulk page with CSV at 1440, summary and row at 360).
- **Not verified:** import in production Studio with the real files (owner, signed in); upload of the real PDFs and covers; PostgreSQL concurrency (not run: no SQL changed).

## File selection across folders (session 43, DEC-068, 2026-12-12)
- **Unit:** 134/134, including SELECT-01 (multi-folder accumulation, repeated pick skipped, same name with different contents or modification time kept and flagged, undecidable comparison never merged, duplicates inside one pick, empty pick) and SELECT-02 (rows a removal would unlink; duplicate names).
- **Browser (mock):** 32/32 full suite, including new PRODUCT-05: 55 synthetic PDFs in 11 folders named like the real ones, CSV after the first folder, one row edited and confirmed, the other ten folders picked one by one (55 rows, edit and confirmation kept), same folder again (0 added, 5 repeats), cancelled picker (no change), a same-name different file (flagged, row confirmation reset, review blocks), removal of the extra file, removal of a linked file (rows named; cancel keeps, confirm unlinks; edit kept), re-pick restores only the missing file, covers picked/cleared (rows named)/picked, exact links confirmed, review 55/55 ready, nothing reserved; 360 px without overflow. After a later CSS-only fix (file names wrapping in the list at 360 px) PRODUCT-01–05 and DIARY-03 were rerun: 6/6.
- **Typecheck and build:** clean.
- **Real files (read-only, local mock app, not saved):** `상품등록_manifest.csv` plus the 55 real PDFs picked from their 11 folders one at a time and the 55 real covers in one pick → summary “PDF: CSV 55개 중 55개를 고름 · 표지: CSV 55개 중 55개를 고름”, no errors, review 55/55 “저장 가능”, category numbers unchanged, no product created. The temporary test used for this was removed. Source PDFs: SHA-256 of all 55 still equals `manifest.csv`.
- **Screenshots reviewed:** `/private/tmp/claude-501/s/886299283476/scratchpad/csv-shots/` (`studio-bulk-55-ready-1440.png`, `studio-selected-files-360.png`, `real-manifest-ready.png`).
- **Not verified:** the flow in production Studio with real uploads (owner, signed in); behaviour of other browsers' file pickers (tests use Chrome).

## Diary series (session 45, DEC-069, 2026-12-12)
Local only; migration 12 not applied anywhere; nothing committed, pushed or deployed; no production SQL, uploads, price changes, publication or notice activation. Synthetic data only.
- **Owner-reported production state (recorded, not independently checked):** 55 diary editions registered as drafts with PDFs and covers; one product's file verification shown in screenshots; `purchase-2026-12-12` and `download-2026-12-12` activated; `diary-000001` (1년 · 날짜 있음 2027 · 아쿠아 2027) published at 10,000원.
- **Unit and database:** `pnpm test` 144/144. New: `tests/diary-series.test.ts` (6: explicit grouping and unrelated diaries, unknown series, duplicate choices; options keep the other two choices, 6개월 undated only, `aqua_2027` sets no year; partial publication with only diary-000001 public, no links to unpublished editions; no substitution, two dated ranges; price ranges from orderable products only; Studio review blocking and price preview/table parsing). Database (PGlite, all migrations): SERIES-01 (membership: 55 assigned, retry changes nothing, one audit; duplicate choice, missing details, workbook, unknown slug, invalid code, another series all refused; members' details cannot be emptied; customer `CN_ADMIN_REQUIRED`, anon no privilege; status and prices unchanged), SERIES-02 (prices: invalid and missing-duration tables refused; stale previews — a price changed elsewhere, a member missing from or added to the preview — change nothing; 54 applied exactly; retry changes 0; audits 54 + 1; all stay draft), SERIES-03 (`catalog_sale` returns `series` only for the published member; an existing order keeps 10,000 after a series price change), the migration 12 check test (state file before `false, 0, false, false, false, true, 0`, after `true, 2, true, true, false, true, 0`; row counts identical; `verify.sql` fails before migration 12), and `verify.sql` with the 5 new values. CHECKOUT-02's expected `catalog_sale` row gained `series: null`.
- **Typecheck and build:** clean.
- **Browser:** full suite 34/34 (after all changes). New DIARY-04 (only diary-000001 public: one card at 10,000 “(주문할 수 있는 판)”, no draft slug/title in the HTML, unpublished SKU 404, options show 준비 중 / 날짜 없는 판만 있음 without links; all 55 public: one card “₩5,000–₩30,000 (주문할 수 있는 판 기준)”, filters choose the representative; an SKU URL selects that exact edition; changing colour updates URL, title, price and resets the agreement; a held slower navigation cannot replace a newer choice; the form is disabled while loading; keyboard Enter on an option; the order records the chosen SKU and 15,000; no overflow at 1440/360) and SERIES-STUDIO-01 (signed-out 307 to login; candidates 54, blocked 3 with reasons; membership needs selection + confirmation and never prices; preview 54 targets / 53 changes / 1 unchanged; a blank duration blocks applying; a lost response then retry changes nothing more; non-members untouched; nothing published; a stale preview is refused with nothing changed; no overflow at 360).
- **Screenshots reviewed:** product page with options at 1440 and 360, loading state, `/diaries` series card, Studio series page at 1440 and 360 (`/private/tmp/claude-501/s/886299283476/scratchpad/series-shots/`).
- **Not run:** real-PostgreSQL concurrency script (the new functions lock members by id inside one statement; concurrency is covered only by the PGlite stale-preview tests), the signed-in production Studio page, real devices/apps.

## Bulk registration batches (session 46, DEC-070, 2026-12-12)
Local only; migrations 12 and 13 not applied anywhere; nothing committed, pushed or deployed; no production SQL, uploads, product creation, price changes, publication or notice activation. Synthetic data only.
- **Unit and database:** `pnpm test` 155/155. New `tests/batch.test.ts` (8: remaining steps from server state only, a registered matching file is verified and never uploaded again; counts add up and the percentage counts completed products; failure kinds; reselected-file identity by name, size and SHA-256; blank price never blocks a draft and filters show exactly their rows; approved duration prices with confirmation before replacing typed prices; full date ranges and `aqua_2027` never a year; CSV report quoting, BOM and formula neutralisation). Database BATCH-01 (open/lease/busy/changed/conflict/invalid, state read from products/covers/files/verifications, created items keep their record, close and expired lease, no status or price change) and BATCH-02 (selective publication: published/already/blocked with the same codes as `set_product_status`/not found, operators only, duplicates refused, retry safe, one audit per change); migration 13 check test (before `false, 0, false, false, 0`, after `true, 5, true, false, 0`, row counts unchanged); `verify.sql` 81 values.
- **Typecheck and build:** clean.
- **Browser (local mock):** full suite 36/36 after all changes. Updated PRODUCT-01/02/04/05 for the three stages. PRODUCT-01: a storage-refused cover upload fails that product at 표지 올리기 while the other completes; a lost create answer is resolved from the server within the run; retry finishes without a second product. PRODUCT-05: 55 synthetic files picked from 11 folders; all 55 “초안 저장 가능” with 가격 없음 55 and 저장 불가 0; uploads slowed to observe progress (current product and step, counts adding to 55, “완료된 상품 기준 N%”); 55 drafts registered with no price, all verified, batch finished. New PRODUCT-06: lost answers at cover and PDF registration resolved, then a failed verification write reported at 서버 검증; “현재 상품 처리 후 중단” finishes product 2 and starts nothing else (1 완료 · 1 실패 · 2 대기), batch released; CSV error report; reload → batch page; a same-name different file refused; expired session pauses with a re-login message and creates nothing; re-login in a new window, files reselected, resumed; a second tab gets the busy message; all 4 done, 4 request ids, product 1's PDF not uploaded twice; publication preview (2 targets, 1 excluded for 가격 없음), a price removed between preview and confirmation is refused by the server and reported, the other published. New SERIES-00: migration 12 applied with no members — diary-000001 is a standalone published card and orderable at 10,000, no series card, drafts 404 and absent from the HTML; after members join, one series card with diary-000001 still orderable and drafts still hidden.
- **Fixes found by these tests:** two consecutive lost answers for one product were reported as a failure without re-reading the server (now up to three server-resolved passes); a paused run refreshed the batch page and an expired session was sent to the login page, losing the explanation (refresh now only after finished/stopped runs); the reopened-page notice appeared during an active run; doubled numbering in the per-product result list; the missing-files count label (“CSV 파일이 빠진 행”, counts rows).
- **Real PostgreSQL 17.12** (fresh scratchpad cluster, Unix socket only, `listen_addresses=''`, 25 connections; stopped afterwards with a fast shutdown of the server I started): 6 runs. Run 1 did not start (a duplicate variable name in the new section; nothing reached the database). Runs 2–6 exit 0 with 20 PASS lines each (A–K plus L1–L4). L1: 25 identical applies of one preview → one changes 12 members, 24 change nothing; two tables racing → one wins whole, the other's calls refused as stale (121 in run 2), never mixed. L2: 13 joins racing 12 applies of an older preview → joined once, the new member never priced, applies after the join refused as stale (16–23 per run). L3: 25 simultaneous opens of a new batch → one holder, the rest `CN_BATCH_BUSY`, items once, one audit. L4: 25 simultaneous publications of 3 products → each published and audited once, 24 'already'. stderr only the known `pg` deprecation warning. **Logs:** the runner wrote them to `test-results/postgres/`, which the later full browser suite cleared (Playwright empties `test-results/` when it starts). The complete stdout/stderr of all six runs survives in `/private/tmp/claude-501/s/886299283476/scratchpad/pg46.Fx5poy/run1.out`–`run6.out` with the server log `server.log`. Fix: `tests/postgres/run-logged.mjs` now writes to `test-logs/postgres/` (git-ignored, not touched by Playwright); a probe run against a missing socket exited 1 and left `status.json` there (probe directory removed afterwards).
- **Screenshots reviewed** (`/private/tmp/claude-501/s/886299283476/scratchpad/batch-shots/`): stage A at 360; stage B at 1440 and 360 (55 rows); progress at 1440 and 360; finished 55; stopped at 1440 and 360; batch recovery 1440; batch management at 1440 and 360. Full-page 360 captures of long pages repeat the sticky header (a capture artefact seen before), so the management page at 360 is a viewport capture.
- **Not tested:** the signed-in production Studio; real Supabase Storage uploads and verification (mocked); real XHR byte progress on large files (synthetic files are tiny, so byte progress jumps to 100%); browsers other than Chromium; pg_cron (unchanged here).

## Studio registration UI (session 47, DEC-071 and DEC-072, 2026-12-12)
Local only. Migrations 12, 13 (extended in place) and 14 (new) are not applied anywhere. Nothing was committed, pushed or deployed. No production SQL, uploads, product creation, price or status changes, publication or notice activation. All data is synthetic and labelled TEST ONLY. Logs are kept in `test-logs/session47/`, `test-logs/perf/` and `test-logs/postgres/`, and screenshots in `review-shots/`. All four are git-ignored and outside `test-results/`, which Playwright clears.

**Automated checks**
- **Unit and database:** `pnpm test` 166/166 (`unit-5.log`). New tests:
  - `tests/batch.test.ts` S47-01–03.
  - `tests/product-filters.test.ts` FILTER-01–03: parsing, canonical order and encoding, omitted defaults, the kind-specific keys a category drops, 미설정, selection scope, reserved edit slugs.
  - `tests/checkout.test.ts`: Studio return paths. Only `/studio/products/<slug>` deep links are accepted; every other path falls back to `/studio`.
  - Database STATUS-01: anon, customer, aal1 operator and unregistered aal2 callers are refused, and nothing changes. `publish_blocker` cannot be called from the API.
  - Database STATUS-02: malformed lists, readiness changing after the preview, mixed lists, retries, one audit row per change, the `studio_publish_products` wrapper.
  - Database STATUS-03: 준비 중 and 보관 keep the paid order's snapshot and downloads, and an awaiting order can still be confirmed.
  - Database LANG-01: vocabulary, workbook-only guard, outcomes, authorization, audit.
  - The migration 14 read-only check, and `verify.sql` (88 values).
- **Typecheck and build:** clean (`typecheck-3.log`, `build-10.log`).
- **Browser (Chrome via Playwright, local mock):** full suite 37/37 (`browser-full-3.log`), then 38/38 after the final review findings (`browser-full-4.log`). A race found in an earlier full run is fixed: a click could land before the tab's stored selection was restored after hydration, and the selection controls now stay disabled until it is. STUDIO-LIST-01 and PRODUCT-03 then passed 3/3 consecutive runs (`browser-14-*.log`).
  - **STUDIO-LIST-01 authorization:**
    - Signed out → login. Customer → 403 with no product or batch detail. aal1 operator → second-factor page.
    - Ten server actions called directly as a customer with tampered and mixed lists: `setProductsStatus`, `setProductsLanguage`, `publishSelected`, `openBatch`, `batchState`, `setSeriesMembers`, `applySeriesPrices`, `updateProduct`, `setProductStatus`, `setProductPrice`. All were refused, no write RPC reached the mock, and state was unchanged.
    - A server action sent with a forged `Origin` → "Invalid Server Actions request".
  - **STUDIO-LIST-01 URLs:** canonical redirects (including `?edit=`), an unknown slug, contextual filters and chips, back/forward.
  - **STUDIO-LIST-01 selection and changes:**
    - Language preview and apply.
    - Selection across pages, reload and a filter change.
    - Publish with readiness changed after the preview in both directions: one product lost its price → blocked; one gained a price → published.
    - Archive with a lost answer → "결과 확인 필요", then a safe resend → "이미 그 상태".
  - **STUDIO-LIST-01 drawer and layout:** the drawer route with reload, back/forward and close; 360 px filters; audit order.
- **Real PostgreSQL 17.12:**
  - Setup: a fresh cluster from the `@embedded-postgres/darwin-arm64` 17.12 binaries in the scratchpad, Unix socket only (the server log shows only the socket listener), 25 connections, all 14 migrations. Stopped afterwards.
  - Result: 3 consecutive runs, each exit 0 with `ALL PASSED (21 checks)` (`postgres-run1..3.log`). An earlier start was refused because `PGHOST` was unset (`postgres-1.log`), and one did not start because of a duplicate variable name; neither reached a database.
  - New L5, run on every pass: 25 simultaneous `studio_set_products_status` calls naming the same products in opposite orders, half archiving and half setting drafts. No deadlock; every real change was audited once; every product ended in one of the two states.
  - L5 also commits a price removal while a publish waits on the row lock: that product → `blocked`, the others published.

**Performance (UI separated from network)**
- **Method:** `tests/review/perf.review.ts` (TEST ONLY).
  - Browser: Chrome 158.0.8127.108 through Playwright. Machine: Apple M5, 32 GB. Server: `pnpm start` with the local mock.
  - Fixtures: 55 and 300 synthetic diaries, 256 KB synthetic PDFs and real diary cover JPEGs. Mock storage PUTs are delayed by 150 ms.
  - Measurements: wall time from the action to its visible result (`requestAnimationFrame` polling), long tasks, Event Timing, `performance.memory`, frame gaps and request classification.
  - Before/after JSON: `test-logs/perf/{before,after}-perf-{55,300}.json`. **Tiny mock files say nothing about real PDF upload times.** The mock completion time is the network-shaped part and is kept separate.
- **Changes from these measurements:**
  - Review rows are memoised behind a value comparator with stable callbacks.
  - Key→file maps and an index map replace linear scans.
  - One validation pass per render.
  - Duplicate detection and preparation share the same SHA-256 cache, so each file is hashed once.
- **300 items, before → after:**
  - Preparation of 600 files (75 MB): 808 → 359 ms.
  - Worst typing response: 72 → 32 ms.
  - Expanding a row: 63 → 40 ms, and its 57 ms long task is gone. Collapsing: 33 → 7 ms.
  - Heap after the run: 78 → 51 MB.
  - Unchanged: opening the review screen 88 ms (one ~76 ms long task) and showing all rows again 80 ms.
  - Requests per product are the same before and after: 6.0 server actions, 2 storage PUTs, 0 extra page or RSC loads. Frames during the run: max gap 34 ms, none over 50 ms.
- **55 items:** every measured interaction is ≤ 27 ms, with no long task. Preparation of 110 files takes 93 ms.
- **Product list (new):**
  - Server render: 371 ms (55 products) and 375 ms (300).
  - "조건에 맞는 전체 N개 선택": 5–7 ms. A preview of all 300: 10 ms. The next page: 33 ms. The page has 784 DOM nodes at 25 rows per page.
  - Hashing a 22.3 MB file in this browser: 8–9 ms.
- **Not added:** virtualization or a new dependency. The remaining 300-item costs are single tasks under 100 ms.

**Screenshots** (viewport images, plus full-page ones where useful)
- `review-shots/session-47/` (76 images and NOTES):
  - Fixture A: file preparation at 1440 and 360; the collapsed 55-row review; one expanded row; the selection scope; an active run; full success; the batch tabs.
  - Fixture B: a partial import with a conflict; the conflict file filter; blocked rows; an expanded conflict; an explained removal; stop requested and stopped; recovery; partial failure with an unresolved product; diagnostics; reconciliation; success after retry; blocked series candidates; series-wide prices.
  - Drawer: long title, validation summary, readiness, unsaved-change guard.
  - Single product: complete and partial.
  - Sidebar: top, middle and bottom, plus the full-page artefact.
  - `/diaries` filters: 360 px closed, open, an unavailable selection; desktop.
- `review-shots/list/` (15 images): the default list; diary filters with chips; selection across pages; publish preview and a partly blocked result; archive preview, "결과 확인 필요" and the reconciled resend; language preview; the workbook 미설정 filter; the edit-route drawer; 360 px list, filter panel and archive preview.
- `review-shots/perf/`: perf JSON.
- **Fixed after review:**
  - The list count line inherited the phone `/diaries` badge style and was unreadable; it now has its own class.
  - The preview button counted only expected changes while every selected product was sent. It now names exactly what is sent; see “Final UI review findings” below.
  - The publish blocker text said "교재" for every product; it now says "상품".

**Not tested:** the signed-in production Studio; real Supabase Storage and verification (mocked); real large-file byte progress; browsers other than Chrome; real phones (360 px is an emulated viewport); multi-tenant isolation (single store; not claimed); migrations 12–14 on the live database.

### Final UI review findings (session 47, 2026-12-12)
- **Bulk-status preview: what is sent.**
  - The handler (`components/studio-product-bulk.tsx` `apply`) sends **every selected product** in one `setProductsStatus` call. The database (`studio_set_products_status`) locks them, re-checks each one and answers changed / already / blocked / not found.
  - The wording now says so:
    - Preview line: "선택 4개를 모두 보냅니다 — 바뀔 예정 1개 · 이미 그 상태 1개 · 공개 불가 예상 2개. 서버가 상품마다 지금 상태를 다시 확인해 적용합니다."
    - Button: "선택한 4개 검사·공개", "선택한 N개 준비 중(으)로 적용", "선택한 N개 보관(으)로 적용", or "선택한 N개 학습/설명 언어 적용".
    - Result: "‘공개’ 적용 결과 — 보낸 4개: 바뀜 · 이미 그 상태 · 공개 불가 · 찾을 수 없음". A lost answer stays "결과 확인 필요" with a safe resend.
  - The button is disabled only when every selected product is already in the target state.
  - No transactional, authorization or retry behaviour changed.
  - STUDIO-LIST-01 now asserts that one call carried exactly the four selected slugs. Readiness changed after the preview in both directions (one product lost its price → blocked, one gained a price → published), giving "보낸 4개: 바뀜 2 · 이미 그 상태 1 · 공개 불가 1".
- **Upload progress: bytes sent vs storage acknowledgment.**
  - When `xhr.upload.onload` fires (every byte sent) but storage has not answered, the current step stays "PDF 올리기 · 전송 완료 · 서버 응답 대기". The transfer bar reads "전송 완료 · 서버 응답 대기 (… 보냄 · 저장소가 받았다고 답하기 전에는 완료가 아닙니다)".
  - "서버 검증" begins only after storage's 2xx answer, when registration and verification are called. A product is complete only after the server's verification. No timer or simulated progress was added.
  - New browser test PRODUCT-07 (storage answers after 4 s): while waiting, PDF 올리기 is the current step, 서버 검증 is waiting, nothing is registered and 완료 0.
  - In the same test, the next upload's answer is cut off after storage kept the object (mock `losePut`, a started-then-cut answer, which the browser cannot resend on its own). The run re-read the server state, uploaded again, registered once and verified. The result: 2/2 complete, no duplicate product, two registered versions, the orphaned first copy left in storage.
- **Checks:**
  - Typecheck clean (`typecheck-5.log`); build (`build-11.log`).
  - `pnpm test` 166/166 (`unit-6.log`).
  - PRODUCT-07 and STUDIO-LIST-01 passed 3/3 consecutive runs (`browser-19-*.log`).
  - Full browser suite 38/38 (`browser-full-4.log`).
  - Real PostgreSQL was not rerun: no SQL behaviour changed (only a comment in migration 14).
- **Screenshots replaced:** `review-shots/session-47/07-A-run-active.png` (and `-360`), `review-shots/list/04-publish-preview.png`, `05-publish-result-partly-blocked.png` and `07`/`08`. Copies are in `review-shots/owner-review/2-registration-in-progress.png` and `4-product-list-filters-bulk-actions.png`.
- **Free workbook languages:** the free Japanese workbook is a fixed page (`lib/catalog.ts` `freeWorkbook`, `/free-workbook`), not a `products` row. It is outside the product-language editor, and SUPABASE_SETUP §1.12 no longer mentions it; no product is to be created for it. The owner's language step covers the 12 monthly workbooks only.

## Diary editions (session 49, DEC-073, 2026-12-12)
Local only; uncommitted. No migration, production SQL or data change. Owner-reported (not queried): all 55 production diary SKUs in the series, priced and published (bulk publish: 54 changed, 1 already).

- **Unit and database:** `pnpm test` 167/167 (`test-logs/session49/unit-1.log`).
  - `tests/diary-series.test.ts` SERIES-UNIT-01–04 rewritten: 55 published SKUs → 11 editions with exact names; 6개월 undated only; no “날짜 있음/없음” wording; duplicate claims stay separate; filters (duration=12 → 2 cards, duration=6 → 1, undated 6, dated 5, year 2029 → 3); colour=sage → 11 cards each linking to a sage SKU; colours only within an edition, 10 related editions with names, slugs and prices; `aqua_2027` sets no year; partial publication shows only published colours; 2028 and 2027.03–2028.02 periods stay separate editions.
  - `tests/product-filters.test.ts` FILTER-04: the 로/으로 particle.
  - `tests/diary.test.ts`, `tests/checkout.test.ts`: card summary and product facts use 날짜형/만년형.
- **Typecheck and build:** clean (`typecheck-1.log`, `build-2.log`).
- **Browser (Chrome via Playwright, local mock):** full suite 38/38 (`browser-full-2.log`). DIARY-04 rewritten: one published SKU → one card (no draft leak, no related list); all 55 → 11 cards with prices ₩5,000–₩30,000 by duration; 1년 → 2 cards and the phone filter bar says 결과 2개; colour filter links; an exact SKU URL selects its edition and colour; colour links stay in the edition; a colour switch updates title, price and form, resets the agreement, disables the form while loading and the newer choice wins; keyboard Enter; another duration opens from the related list in the same colour; the order binds that SKU and price. SERIES-00 (transition), the homepage guide and Studio label assertions updated; SERIES-STUDIO-01 (membership, duration prices across 55) and STUDIO-LIST-01 (bulk status, authorization) pass unchanged in substance.
- **Real PostgreSQL:** not rerun; no SQL or transactional behaviour changed.
- **Screenshots** (`review-shots/diary-editions/`, git-ignored; realistic synthetic titles, approved prices, diary cover previews only; `tests/review/diary.review.ts`, `REVIEW_SET=diary-editions`): 01 `/diaries` 11 products, 02 1년, 03 colour filter, 04 1년 2027 날짜형 product, 05 6개월 만년형 product, 06 homepage — each at 1440 and 360 px (viewport and full page); 07 Studio bulk buttons (1440 and 360), 08 준비 중 preview. 360 px: no horizontal overflow.
- **Not tested:** production (not deployed), browsers other than Chrome, real phones.
- **Heading change (owner decision, rerun after it):** `pnpm test` 167/167 (`unit-2.log`; SERIES-UNIT-03 checks the selected colour label), typecheck and build clean (`typecheck-2.log`, `build-3.log`), full browser suite 38/38 (`browser-full-3.log`): grouped diaries show the shared name as H1 and browser title with “선택한 색상 …” updating on colour switches, keyboard selection and related navigation while the order form keeps the exact SKU and price; a standalone diary keeps its own H1. Screenshots re-captured (`review-shots/diary-editions/04`, `05`).

## Diary card covers (session 50, DEC-074, 2026-12-13)
Local only; uncommitted. No migration, production SQL or data change.

- **Unit and database:** `pnpm test` 168/168 (`test-logs/session49/unit-3.log`). New `tests/diary-series.test.ts` SERIES-UNIT-07:
  - 11 cards with all four everyday colours, no two neighbours alike, and never aqua by default.
  - The fixed rule per edition. The same default and preview under reversed order, a duration filter and a format filter.
  - Every preview is the aqua SKU of the card's own edition, with the link unchanged. No previews when previews are off. A colour filter gives exactly that colour.
  - Partial publication: a missing preferred colour falls back to the next in turn; no aqua means no preview; only aqua means aqua with no preview; an unorderable preferred colour is skipped.
  - A later record period shifts the colour. The related link falls back to the edition default.
- **Typecheck and build:** clean (`typecheck-3.log`, `build-4.log`).
- **Browser (Chrome via Playwright, local mock):** full suite 38/38 (`browser-full-4.log`). DIARY-04 now also checks:
  - Defaults are varied and stable on reload. The accessible name is “…: 색상 5가지 중 고르기”. Only one image loads before hover.
  - Hover adds the aqua image (`data-preview=on`, 0.24 s transition) with the href and card size unchanged; leaving turns it off.
  - Keyboard Tab focus previews, and Enter opens the default SKU (선택한 색상 세이지, ₩5,000). A hovered card's click opens its default SKU.
  - `?colour=rose_beige` gives “…: 로즈 베이지 보기”, an exact rose_beige link and image, and no preview on hover.
  - Reduced motion gives a 0 s transition.
  - A 360 px touch context (hasTouch, isMobile): no overflow, the first tap navigates, and no preview image is ever requested.
  - The homepage card has the same default and the hover preview.
- **Fixture note (superseded):** the first captures used the five site cover previews (one per colour, from different durations). They have been replaced by exact covers; see below.
- **Exact covers for review (2026-12-13):**
  - `tests/review/diary.review.ts` reads the owner's cover folder read-only (`~/Documents/다이어리/상품표지`, or `DIARY_COVER_DIR`). It matches each of the 55 SKUs by `상품등록_manifest.csv` metadata (duration, date format, record period 2027.01–YYYY.12 or undated, colour), requires the file name to equal the SKU's own and its SHA-256 to equal `manifest.csv`, then uploads it to the local mock's public cover bucket only.
  - Nothing is copied into the repository, and `public/covers` is untouched. A missing or mismatched cover fails the run; nothing is substituted.
  - Result: 55/55 matched, with no missing file and no mismatch (`test-logs/session49/cover-match.log`).
  - On all 11 cards, the default image is the linked SKU's own cover, and the aqua preview is the same duration, date format and record period (`…_photo_<colour>` vs `…_photo_aqua_2027`).
- **Bug found and fixed in these captures:** on the homepage, the cover wrapper added for the preview defeated the `.productArt img { height: 100% }` sizing, so covers rendered at natural size over the card text. `app/concept-f.module.css` now sizes the wrapper (`.productArt > span { height: 100%; max-width: 100% }`), and DIARY-04 asserts that the homepage cover stays within its frame. After the fix: fresh build (`build-5.log`), typecheck clean (`typecheck-4.log`), full browser suite 38/38 (`browser-full-5.log`). Unit/database 168/168 was run before the fix (`unit-3.log`); the fix is CSS-only. Not verified on real devices or browsers other than Chrome.
- **Screenshots** (`review-shots/diary-editions/`, `tests/review/diary.review.ts`, `REVIEW_SET=diary-editions`):
  - 09: default
  - 10: hover on 1년 · 2027 날짜형
  - 11: after leaving
  - 12: colour filter, hovered, no preview
  - 13: homepage hover
  - 14: 360 px
- **Not tested:** real touch devices (emulated), other browsers, production (not deployed).


## Diary interior previews and checkout (session 51, DEC-075, 2026-12-13)
Local only; uncommitted. No migration, environment variable, production SQL, upload, order, notice or notification.

**Source inspection (read-only, owner-authorized).** `~/Documents/다이어리`: 55 PDFs, SHA-256 of each equal to `상품표지/manifest.csv` (55/55, re-hashed by the render script before and after rendering). Page counts: 6개월 197; 1년 날짜형 382; every other dated edition 383; every undated 1–5년 389. Outlines and text layers (Apple PDFKit) show one structure: cover, 사용 안내, 목차, per month an index page and the daily pages, a closing reflection page (“…를 지나온 나에게”) and a licence page (이용 안내). Daily pages: 6개월 186 (6 × 31, numbered, undated); 1년 날짜형 365 (2027-01-01…12-31, date and weekday printed); undated 1–5년 372 (12 × 31); dated 2–5년 366 (one page per calendar date with one slot per year 2027…yearTo; 29 February has a slot only for 2028 and the note “YYYY년에는 2월 29일이 없어요.” for the other years). Slot parts: 1–3년 photo + 기록 + “이날을 기억할 한마디”; 4년 photo + 기록 + “사진 한마디”; 5년 small photo + 기록. Every page header names its edition (e.g. “SIX MONTHS / UNDATED”, “2027-2029 / THREE YEARS”), so no page is shared between editions. Text of pages 2…end is identical across the five colours of an edition (one text hash per edition, 11/11); the covers differ (“2027 AQUA EDITION”); rendered pages differ in tint and accent colour (checked visually on the 3년 날짜형 daily page in all five colours, and in the committed per-colour daily pages).

**Selected pages** (`lib/diary-previews.ts`; p5 = first daily page, rendered from every colour's own file; the rest from the sample colour = the edition's default card colour):

| Edition | Sample colour | Pages (of total) |
|---|---|---|
| 6개월 · 만년형 | sage | 2 사용 안내, 3 여섯 달의 기록, 4 첫 번째 달 목차, 5 오늘의 기록, 196 여섯 달을 지나온 나에게 (197) |
| 1년 · 2027 날짜형 | oatmeal | 2, 3 2027년의 기록, 4 1월 날짜 목차, 5 2027년 1월 1일 금요일, 381 일 년을 지나온 나에게 (382) |
| 1년 · 만년형 | dusty_blue | 2, 3 열두 달의 기록, 4, 5, 388 (389) |
| 2년 · 2027–2028 날짜형 | rose_beige | 2, 3, 4, 5 1월 1일 (2027·2028), 65 2월 29일, 382 두 해를 지나온 나에게 (383) |
| 2년 · 만년형 | sage | 2, 3, 4, 5 같은 날 두 번의 이야기, 388 (389) |
| 3년 · 2027–2029 날짜형 | oatmeal | 2, 3, 4, 5, 65, 382 (383) |
| 3년 · 만년형 | dusty_blue | 2, 3, 4, 5, 388 (389) |
| 4년 · 2027–2030 날짜형 | rose_beige | 2, 3, 4, 5, 65, 382 (383) |
| 4년 · 만년형 | sage | 2, 3, 4, 5, 388 (389) |
| 5년 · 2027–2031 날짜형 | oatmeal | 2, 3, 4, 5, 65, 382 (383) |
| 5년 · 만년형 | dusty_blue | 2, 3, 4, 5, 388 (389) |

Not exposed: covers (already public), licence pages, and all other daily pages. Output: 103 JPEG files (48 sample-colour pages + 55 daily pages), 1200×1600, 94–162 KB each, 12.9 MB in total; per-file source, page and SHA-256 in `test-logs/session51/diary-previews-render.log`. Every selected page's expected text (e.g. “총 365장”, “2027-2029 / 29 DATES”, “2027년에는 2월 29일이 없어요”) was found in its text layer before rendering.

**Checks (macOS arm64, Node 26.5.0, Chrome via Playwright, local mock; logs `test-logs/session51/`):**
- Unit `pnpm test` 174/174 (`unit-2.log`). New `tests/diary-previews.test.ts` DPREV-01…06: each of the 11 editions maps to exactly its own group; a 2028 period, missing or non-January–December months, a wrong end year, 30 months, an unknown format and a dated 6-month edition get no previews. 4–6 pages, never cover or licence page; a leap-day page only for dated 2–5년; daily-page counts in the contents match the structure. Undated text names no year, and dated text names only its own years. The sample colour equals the default card colour; per selected colour exactly one exact-colour page, the rest labelled “<sample> 색상 견본”, and an unknown colour claims none. All 103 files exist once as 1200×1600 JPEG, under 250 KB, with no PDF bytes. 55 source hashes recorded. `auth-policy`: `/checkout/<slug>` is a login return target. `catalog`: workbook preview list unaffected by the diary folder.
- `pnpm typecheck` clean (`typecheck-1.log`); `pnpm build` clean (`build-3.log`, route `/checkout/[slug]`).
- Browser full suite 39/39 (`browser-full-1.log`), then DIARY-06, UI-02 and CHECKOUT-01 again after renaming the new test, 3/3 (`browser-diary06.log`). Updated to the new flow: SERIES-00, DIARY-03, DIARY-04 (구매하기 href follows colour; disabled while another colour loads; the order is placed from the SKU's checkout page), CATALOG-03 (diary errors return to `/checkout/<slug>`). CHECKOUT-01 (workbook inline order, tampering, duplicates, account edits, confirmation, verified download) unchanged and passing.
- New DIARY-06 checks:
  - All 55 SKU pages (signed out): preview links exactly as planned in the test (written independently of the manifest); `href="/checkout/<own slug>"`; no depositor or agreement field.
  - All 103 preview files are served as `image/jpeg`.
  - Signed-out `/checkout/<slug>` gives 307 to `/login?next=%2Fcheckout%2F<slug>`; `/checkout/diary-999999` gives 404; `/checkout/bimoji-monthly-01` gives 307 to its workbook page.
  - 5년 rose_beige: 6 figures, page labels “383쪽 중 N쪽”, one “고른 색상 · 로즈 베이지” and five “오트밀 색상 견본”, and the explanatory sentence. The viewer indicator includes the colour note; arrow keys stop at both ends; the whole 3:4 page fits. The default oatmeal SKU is all exact. 2년 만년형 aqua shows no year (apart from the colour name).
  - 구매하기 signed out → Google (mock) → back on the same checkout. It shows the name, colour, SKU title, 5년, “날짜형 · 2027년 1월 – 2031년 12월”, ₩30,000, cover, the manual-transfer note, 상품으로 돌아가기, 2 banks, no account number and no address field. No order on load or on 구매하기, including the direct URL of another SKU (₩10,000).
  - The agreement is not carried to another SKU.
  - A notice activated mid-checkout gives CN_CONSENT_INVALID, then the new version with its own outline, unchecked; the full text expands.
  - A price change gives CN_PRICE_CHANGED and then the new price; no order.
  - Lost answer (request reached the server, connection reset): 1 order. Resubmitting with another bank and name, double-clicked, opens the same order with the original snapshot; the order page shows the account number, holder, depositor and deadline.
  - Unpriced SKU: 판매 준비 중 on the product and checkout pages, no 구매하기 and no form; unpublished gives 404.
  - 360 px touch: no overflow, thumbnails tap to the selected page, the page fits. No page errors outside the deliberately aborted request.
- Review captures with each SKU's real cover (matched by manifest and SHA-256, uploaded only to the mock): `REVIEW_SET=diary-previews-checkout pnpm exec playwright test -c playwright.review.config.ts diary` → 1 passed (`review-1.log`). Screenshots `review-shots/diary-previews-checkout/`: 01–11 default SKU of every edition (desktop, full page), 20 5년 rose_beige 1440/360, 21–22 viewer (daily page in rose beige, leap day) 1440/360, 23 6개월 aqua 360, 30 checkout 1440/360 for two SKUs; no order created. Reviewed by the agent at reduced scale: covers match the edition, labels are visible, no overflow.
- **Not run:** real PostgreSQL (`pnpm test:postgres`; no SQL changed), real phones or browsers other than Chrome, production. The visual review was done by the agent, not the owner.

**Release refinement checks (new runs, same session):** checkout form starts with bank and depositor; one product summary; the 24-hour rule once (DIARY-06 assertions). Full-length TEST ONLY purchase notice (the Studio purchase template text under version `test-only-purchase-full-v1`) supplied as the mock's active notice — no runtime fallback: outline lists its five headings, every stored line present, collapsed region scrolls, expanded region shows all text, no overflow, at 1440 and 360 px (`review-3.log`; captures 31–33 in `review-shots/diary-previews-checkout/`; the 360 px full-page capture of the expanded state shows a blank band that is a capture artefact — the viewport captures 33-*-part1…4 show the text). `pnpm test` 174/174 (`unit-3.log`), typecheck (`typecheck-2.log`), build (`build-5.log`), browser full suite 39/39 (`browser-full-2.log`). Re-render into a scratch folder: 103/103 byte-identical to the committed images, sources re-hashed (`diary-previews-verify.log`). `pnpm test:postgres` refused to start without a disposable local cluster (`postgres-1.log`); not run. No SQL changed.

## Diary hero layout (session 51 follow-up, DEC-076, 2026-12-13)
Owner-approved for release. No migration, environment variable, production SQL or data change.
- `pnpm test` 174/174 (`test-logs/session51/unit-4.log`); typecheck clean (`typecheck-3.log`); build clean (`build-7.log`).
- Browser full suite 40/40 (`browser-full-3.log`; Chrome via Playwright, local mock). SERIES-00 and DIARY-04 updated: heading “색상”, selected swatch text “<name> (선택됨)”, the four draft colours of a partly published edition are not offered (previously disabled options), no colour-navigation explanation. Loading protection (disabled 구매하기, status line, newer choice wins), exact checkout href after a colour change, keyboard Enter, related editions and ordering through checkout still pass. DIARY-06 (previews, checkout, notice/price changes, duplicates) and CHECKOUT-01/UI-02 (workbooks) unchanged and passing.
- New DIARY-07 (1440 px and a 360 px touch context):
  - Column widths: the hero's computed columns equal 0.4/0.6 of (width − gap) with the `.split` gap (64 px at 1440).
  - Rows: intro top = cover top; 색상 and 구매 cells share top and height; the intro cell ends exactly one row gap above row 2; colour sits under the cover and purchase under the intro; no cell clipped; cover 3:4. Checked with a long TEST ONLY introduction (taller than the cover), a short one (card fills the row), an unpriced SKU (판매 준비 중, no 구매하기) and the aqua 2027 SKU (longest name).
  - Swatches: 5 for a fully published edition, 4 when one colour is a draft; selected has ring + check + name; every link ≥ 44 px; hrefs are exactly the edition's other SKUs; Tab focus shows a solid outline; Enter opens the SKU and the colour name, “선택한 색상”, 구매하기 href and preview labels (“고른 색상 · 세이지” once, “오트밀 색상 견본” × 5) follow.
  - Purchase: exact price, 구매하기 → `/checkout/<slug>`, short signed-out line. No `[data-seller-card]` and no “판매자 정보 · 문의” on the page; the footer shows the synthetic seller name and business number.
  - 360 px: order cover → 색상 → 소개 → 구매, content cells at natural height, no horizontal overflow (also for aqua 2027); tapping a swatch opens that SKU with matching name and checkout href. No page errors.
- Review captures with each SKU's real cover (`REVIEW_SET=diary-layout`, `review-layout-2.log`): `review-shots/diary-layout/`; the owner set from this step was replaced by the DEC-077 set (below). Reviewed by the agent.
- **Not run:** real PostgreSQL (no SQL changed), real phones, browsers other than Chrome, production.

## Editorial diary introductions (session 51 follow-up, DEC-077, 2026-12-13)
Owner-approved for release. No migration, environment variable, production SQL or data change.
- **Claim evidence:** every structural statement in the copy and feature blocks was checked against the inspected manifest (`lib/diary-previews.ts`: page text found in each PDF's text layer before rendering, session 51). Examples: 1년 날짜형 “1월 1일 금요일”, “365” (page 5 “2027년 1월 1일 금요일”, page 2 “총 365장”); 6개월 “31장씩 186장” (page 2 “총 186장”); undated 2–5년 “1년 차…N년 차, 연도를 직접” (page 5 “N년 차”, caption “칸마다 연도를 적어”); 1–3년 “이날을 기억할 한마디”, 4년 “사진 한마디”, 5년 “작은 사진 한 장 칸과 ‘오늘의 기록’” with no 한마디 (page 5 expect text per duration); “2월 29일” only for dated 2–5년 (page 65, “2028년 2월 29일 화요일”, “2027년에는 2월 29일이 없어요”); closing pages “…를 지나온 나에게”. No app names, physical sizes or guarantees.
- `pnpm test` 179/179 (`unit-6.log`). New INTRO-01…05: copy for exactly the 11 group keys, distinct headlines, compact lengths, ≤ 3 features, the owner-approved 5-year text verbatim; undated copy names no year, dated copy only its own years; single-year and 6-month copy never says 같은 날짜/N 해/년 차/나란히; 29 February only with the inspected leap page; 한마디 claims only where printed (none for 5-year); every number before 장/일 appears in the manifest evidence; banned urgency/testimonial/guarantee/guilt/app/dimension words; an unknown key gets no copy; `docs/DIARY_INTROS.md` contains every line.
- Typecheck clean (`typecheck-4.log`); build clean (`build-10.log`).
- Browser full suite 40/40 (`browser-full-4.log`), run before the same-year summary wording change (“2027년 1월–12월”); after it DIARY-07 again 1/1 (`browser-diary07-3.log`) and unit 179/179. DIARY-07 now also checks: the 5-year dated editorial headline, closing, 3 features and summary; the database description is not shown for matched editions; body text ≥ 15 px; the introduction is unchanged after a colour change; at 1000 px the intro is taller than the cover with rows aligned and nothing clipped; a fallback SKU (5년 2028–2032, no inspected edition) shows its long database description, no previews, rows aligned; 6개월 and 1년 날짜형 have their own copy without “같은 날짜”; 360 px shows the intro in order with no overflow.
- Review captures with each SKU's real cover (`REVIEW_SET=diary-layout`, `review-intro-2.log`), reviewed by the agent: `review-shots/diary-layout/` and the owner set `review-shots/diary-layout-owner-review/` — `01-desktop-hero-5year-dated.png`, `02-desktop-hero-6month-undated.png`, `03-desktop-hero-1year-dated.png`, `04-desktop-hero-5year-undated.png` (1440 px hero close-ups), `05-mobile-hero-5year-dated.png`, `06-mobile-hero-6month-undated.png`, `07-mobile-hero-1year-dated.png` (360 px hero), `08-desktop-hero-color-selected-rose-beige.png`, `09-desktop-viewport-5year-dated.png`.
- **Not run:** real PostgreSQL (no SQL changed), real phones, browsers other than Chrome, production. Copy not reviewed by a native editor other than the owner's direction.

## Korean wrapping on diary pages and headless test browsers (session 51 follow-up, DEC-078, 2026-12-13)
Released as `d95e062`, corrected by a follow-up commit (below). No migration, environment variable, production SQL or data change.
- **Wrapping audit** (`tests/review/diary.review.ts` ‘diary wrapping audit and captures’, `REVIEW_SET=diary-wrapping`): every text node in the diary hero, sections and preview lede measured per character at 360, 390, 768, 1000 and 1440 px for one SKU of each of the 11 editions (55 page loads). Before (released code, rebuilt from a temporary stash of the change; `wrap-before-2.log`): inside-word breaks 0, colour-name breaks 0, **breaks inside kept units 120** (e.g. 수⏎있습니다 54, 이어⏎써요 8, 2월⏎29일이 3, 써⏎내려가면 2), page overflow 0. After (`wrap-after-3.log`): **0 / 0 / 0**, no page overflow, no element wider than the viewport. Chrome only.
- `pnpm test` 182/182 (`unit-8.log`); new KOWRAP-01…03 (`tests/korean-wrap.test.ts`): every diary text round-trips unchanged with glued runs ≤ 3 words; the owner's examples and dates/page labels/counters stay together; no false glue (“페이지에서 두”, “적으며 써”).
- Typecheck clean (`typecheck-5.log`); build clean (`build-21.log`).
- Browser full suite **40/40 on the Playwright headless shell** (`browser-full-7.log`). On the first headless run PRODUCT-03 failed reproducibly (scroll position 607 → 521 when opening the drawer): with the headless shell's font metrics the 관리 link at the very bottom of the page sat under the sticky header, so Playwright scrolled before clicking. The test now centres that link before measuring; the drawer code is unchanged. PRODUCT-03 passed 2/2 repeats (`browser-product03-5.log`).
- **Browser processes:** during the full run at most one headless-shell browser process existed and none afterwards; no extra Google Chrome app instance was started (the one running belongs to the owner and was not touched). After an interrupted run (SIGINT mid-test) no browser, Next server or mock process remained (`browser-interrupt.log`).
- Owner review screenshots (before/after, real covers): `review-shots/diary-wrapping-owner-review/` 01–10; all captures in `review-shots/diary-wrapping/`.
- **Not run:** WebKit/Safari and real phones (WebKit is not installed; the syllable-level breaks Safari can make under `word-break: normal` were not measured), real PostgreSQL (no SQL changed), production.
- **Regression found in production after `d95e062`, fixed in the follow-up commit:** existing descendant rules `.introHeadline span { display: block }` and `.introFeatures span { … }` also matched the new kept-phrase spans. As a result, a kept phrase in a headline line became its own block (the 6-month headline showed an extra break: “여섯 달만 / 곁에 두어도 괜찮아요.”), and kept phrases in feature titles lost the bold weight (“하루 **한 장**”). Text and wrapping measurements were unaffected, so the audit had not caught it. The fix scopes both rules to direct children (`.introHeadline > span`, `.introFeatures li > span`). The audit now also requires every kept span to be inline with the same size, weight, colour and line height as its parent: 315 restyled spans on the released CSS (`wrap-released.log`), 0 after the fix (`wrap-after-4.log`, also 0 breaks / overflow at all five widths). Build clean (`build-23.log`); browser full suite 40/40 headless (`browser-full-8.log`). The owner AFTER screenshots (02, 04, 06, 08, 10) were refreshed from the corrected run.

## Diary lower sections: action sentence, composition and audit correction (session 51 follow-up, DEC-079, 2026-12-13)
Local only; not committed or deployed. No migration, environment variable, production SQL or data change.
- **Correction to the DEC-078 results above:** that audit measured breaks only within one text node, so breaks just before a kept-phrase span were not counted; its “0 breaks” did not cover them. The audit now reads each block across its text nodes.
- **Reproduction (production, read-only, headless Chromium):** diary-000007 preview introduction, `word-break: keep-all`, `overflow-wrap: break-word`, 16 px Pretendard, max-width 736 px; ends “…크게 볼 / 수 있습니다.” at every viewport width from 745 to 2000 px (step 5) and at 400–475 px. Capture: `review-shots/diary-section-wrapping-owner-review/01-…BEFORE-live.png` (1440 px, deviceScaleFactor 2).
- **Audit, 11 editions × 360, 390, 430, 768, 1000, 1440 px** (hero, all lower sections, preview captions). Released code rebuilt from a temporary stash (`wrap-released-5.log`): 93 lines starting with a dependent noun (볼⏎수 32, 인쇄할⏎수 22, 오갈⏎수 11, 다를⏎수 11, 재판매·재배포할⏎수 11), 120 split short quoted names, 55 breaks after “·” inside a short word. After (`wrap-after-14.log`): all 0; also 0 breaks inside words, colour names or kept units, 0 restyled kept spans, no overflow, action sentence on one line wherever it fits.
- **Scan of the reported page, 320–1920 px every 10 px** (‘diary preview action sentence scan’): the action sentence is one line at every width; the facts line is 2 lines below 590 px and 1 line from 590 px; no line starts with a dependent noun; no content wider than the viewport. At 320 px the site header's menu button overflows by 2 px on every page, including workbooks (pre-existing, outside this change).
- `pnpm test` 185/185 (`unit-17.log`): KOWRAP-04 (the full reported sentence and the -ㄹ 수 있다 construction), KOWRAP-05 (quoted names), KOWRAP-06 (dot-joined words and the 430 px date caption). Typecheck clean (`typecheck-8.log`); build clean (`build-37.log`); browser full suite 40/40 headless (`browser-full-9.log`).
- Screenshots reviewed by the agent at 360, 390, 430, 760, 1000, 1280, 1440 px; owner set `review-shots/diary-section-wrapping-owner-review/` 01–10 (live before, local after).
- **Not run:** Safari/WebKit, real phones, production after the change.

## “안에 담긴 구성” two-column grid (session 51 follow-up, DEC-080, 2026-12-13)
Local only; not committed or deployed. No migration, environment variable, production SQL or data change. Final, owner-approved arrangement (no full-width items; 페이지 이동 | 2월 29일 on the last row).
- **Review test ‘diary contents grid’** (`REVIEW_SET=diary-contents-grid`, `contents-grid-3.log`), all 11 editions at 360, 768, 1000, 1280 and 1440 px: ids in the order pages, daily, start, end, navigation (+ leap for dated 2–5-year); every item exactly one column wide (none spans); one column at 360 and 768 px (list 322 / 730 px) running top to bottom in that order, two columns at 1000 px and above (list 936 / 1184 px); in two columns 페이지 이동 is in the left cell of the last row with 2월 29일 beside it where present; visual order equals DOM order; no item or page overflow; bullets off with `role=list`; description text 16 px.
- **Height (section, heading included), 1440 px:** 1년 만년형 435 px vs 479 px live; 5년 날짜형 459 px vs 590 px live. Same list forced to one column: 353 vs 522 px and 378 vs 607 px.
- Wrapping audit re-run (`wrap-after-16.log`): 11 editions × 6 widths all 0; 320–1920 px action-sentence scan clean.
- `pnpm test` 186/186 (`unit-19.log`; DPREV-CONTENTS checks ids, order and that no item is full-width); typecheck clean (`typecheck-9.log`); build clean (`build-39.log`); browser full suite 40/40 headless (`browser-full-11.log`).
- Screenshots reviewed by the agent; owner set `review-shots/diary-contents-grid-owner-review/` 01–08 (refreshed).
- **Not run:** Safari/WebKit, real phones, production.

## Diary catalog sidebar and storefront wrapping (session 51 follow-up, DEC-081, 2026-12-13)
Local only; not committed or deployed. No migration, environment variable, SQL or production data change. Headless Chromium only; no Safari/WebKit or real phones.
- **Catalog review test** (`REVIEW_SET=diary-catalog`, `catalog-6.log`), 55 SKUs / 11 products with real covers: 360×780, 390×844 and 768×1024 → filter panel, no sidebar (2, 2, 3 columns); 1000×800 → sidebar, 2 columns of 328 px; 1280×800, 1440×900 → sidebar, 3 columns of ~292 px; titles ≤ 2 lines on desktop, 18.72 px unchanged; no overflow at any width. Short window 1280×600: sidebar sticks at 16 px, scrolls on its own, last filter visible when focused. Combined filters (3년 + 날짜형 + 로즈 베이지 → exact rose-beige SKU), reload restore, back/back/forward/forward, removing one chip, 모두 지우기, empty result (“다이어리 0종”). Phone panel: Enter opens, stays open while choosing, Escape closes with focus on “필터”, “결과 1개 보기” closes and focuses the results, 모두 지우기; hidden copies have no focusable links (phone sidebar, desktop panel); resizing 390 → 1280 → 768 switches layouts. Hover preview unchanged.
- **Storefront wrapping audit** (`REVIEW_SET=storefront-wrap`): /, /diaries, /books, /books/bimoji-monthly-01, /free-workbook, /fonts/fumiune. Before (released code, 6 widths 360–1440): 19 breaks inside a word (e.g. “판⏎이 있습니다”, “판매 준⏎비 중”, “시⏎간.”), 6 lines starting with “·”, 2 dangling “수”, 1 one-word last line. After (7 widths, 430 added): all 0, no overflow (`storefront-wrap-after-6.log`; the test now fails on any non-zero count). Adding 430 px found three more “할/받을 ⏎ 수 있습니다” breaks and a “워크북 ⏎ ·” break, all fixed.
- Diary pages unchanged: diary wrapping audit 11 editions × 6 widths all 0 plus the 320–1920 px action scan (`wrap-after-19.log`); composition grid test passed (`contents-grid-6.log`).
- `pnpm test` 187/187 (`unit-22.log`; KOWRAP-07 adds the separator and counter rules); typecheck clean (`typecheck-10.log`); build clean (`build-46.log`); browser full suite 40/40 headless (`browser-full-12.log`); no test browser left running.
- Screenshots reviewed by the agent; owner set `review-shots/catalog-filters-owner-review/` (01–08 catalog, `wrap-*-BEFORE-live` read from coconenne.net by GET only, `wrap-*-AFTER` local).
- **필터 초기화 follow-up:** renamed from “모두 지우기”; quiet text link with inline-SVG icon (no icon library exists), shown from one active filter. Catalog test (`catalog-9.log`): transparent background, no border, 44 px tall, 22 px apart from the chips on desktop, focus ring when reached by Tab, Enter and click both return to `/diaries` with 11 products and the button gone; a four-filter empty result cleared by click; phone panel reset 44 px, full results, panel stays open. Unit 187/187, typecheck clean, build clean, browser 40/40 (`browser-full-13.log`), composition grid and storefront wrapping audit (all 0) re-run.

## Studio → 다운로드: who downloaded, how often, and the activity timeline (session 51 follow-up, DEC-082, 2026-12-13)
Local only: nothing committed or deployed. Migration 15 is prepared but not applied anywhere, and no production SQL or data was touched.
- **Unit + database (PGlite, all 15 migrations):** 195/195 (`test-logs/session51/unit-27.log`).
  - **DL-CUSTOMERS-01:**
    - Access: signed-out, customer and aal1 callers are refused, and the private helper is not callable.
    - The owner's case: one order received twice shows 1 order, 2 attempts, 2 receipts.
    - Search by order number, email and name; `%` and `_` match literally; search combines with result and a one-day range.
    - Product filter; 36 attempts paged 25 + 11 without overlap; customer drill-down and customer paging.
    - Missing name or email stays null; invalid input is refused; nothing is written.
  - **DL-ACTIVITY-01:**
    - Save reports:
      - A save is refused for a pending attempt, for signed-out callers, for another customer (CN_ATTEMPT_NOT_FOUND) and for the same customer in another session (CN_ATTEMPT_OTHER_SESSION).
      - Unknown attempts, a missing event id and direct table insert or select are refused.
      - A retry with the same event id makes one row; separate clicks make separate rows.
      - Rows hold only ids and the time, and are append-only; the cap is 50, after which it returns false.
      - The order, its attempts and refund fields are unchanged, and no attempt is created.
    - Timeline:
      - Signed-out, customer and aal1 callers are refused.
      - 1 order, 2 verified attempts and 1 click show customer totals of 2 attempts and 2 receipts (verified filter), and timeline counts of 5 events = 2 requests + 2 receipts + 1 save, in chronological order.
      - Paging over 30 events gives 25 + 5; newest-first is the exact reverse; customer and search filters apply.
  - **Migration 15 state check:** `false, false, false, false, false, false, 0` before, `true, true, true, false, false, false, 0` after; orders and attempts are unchanged.
  - **`tests/studio-downloads.test.ts` DLC-01–05:**
    - URL parsing: view and order values fall back safely.
    - Missing-identity text, the scope line, and demo totals matching the lists.
    - KST seconds, including the 2027-01-01 rollover.
    - Event labels: a save click is never described as stored.
- **Typecheck and build:** clean (`typecheck-15.log`, `build-53.log`).
- **Browser suite:** 41/41 headless (`browser-full-16.log`); no test browser, mock or server left running.
  - **STUDIO-DL-01 (extended, TEST ONLY identities):** everything from before, plus:
    - The timeline opens from the selected customer, keeping range, search and customer: 5 events (2 + 2 + 1).
    - Rows are chronological with `YYYY-MM-DD HH:MM:SS KST` stamps.
    - Labels show their source: 서버 기록, 서버 검증, 브라우저 보고 · 저장 여부 모름.
    - The no-history note is shown; newest-first works.
    - 30 events page 25 + 5 with the view kept; switching back to 시도 목록 keeps the filters.
    - At 360 px there is no overflow; without the migration, the timeline shows a note.
  - **DL-01 (extended):**
    - Each PDF 저장 click sends one `record_download_save` with only the attempt and event ids; two clicks give two different ids.
    - No new attempt (issue/begin/finish unchanged).
    - With the report failing (HTTP 500), the PDF still saves, the same id is retried once, and there are no page errors.
- **Screenshots** (synthetic identities, inspected): `review-shots/studio-downloads-owner-review/`
  - 01–06: totals, search, detail
  - 07–08: desktop timeline, chronological and newest first
  - 09: mobile timeline
- **Not run:** `pnpm test:postgres` (no PostgreSQL here; it covers only the Studio throttle); Safari and real phones; production (pending the owner's migration).
- **Production (2026-12-13):**
  - Commit `88bdaf5`; Vercel deployment successful.
  - Migration 15 applied by the owner. After-check: `true, true, true, false, false, false, 0`.
  - Agent, signed out, read-only: 15/15 passed (`test-logs/session51/prod-downloads-1.log`).
  - Owner, signed in, test order CN-261213-2F06ACE7:
    - name and email display correctly;
    - 1 order, 2 attempts, 2 verified receipts;
    - timeline of 2 requests + 2 receipts = 4 activities, with 0 historical save clicks;
    - the downloaded PDF opens and matches the selected diary.
  - That order is an owner test with no actual bank transfer; its records stay as they are.
  - **Still to verify:** post-release save-click tracking, Safari and real phones.

## i18n Phase 1: locale routing, Option B language links, fonts, localized homepage (session 53, DEC-083, 2026-12-16)
Local only, on the `feature/i18n-foundation` worktree from `origin/main` `0daee0f`. No migration, no production or Supabase operation. All servers below ran against the repository's Supabase mock.
- **Unit (`tests/i18n.test.ts`, 16 tests):**
  - enabled locales (previews refused when `VERCEL_ENV=production`);
  - path helpers and switch targets (query, fragment);
  - every proxy decision: `/ko` 308, the double-slash case, route handlers untouched, Korean-only sections, Studio and demo unavailable, disabled locales and unknown sections (static `unavailable` segment), the saved-choice redirect only on `/`;
  - `koreanSections` equals the directories of `app/[locale]`; every rewrite target is an internal page-tree path;
  - `safeNextPath` with locale prefixes; analytics paths;
  - dictionaries: same keys, no empty strings, matching `{placeholders}`, no Hangul in English or Japanese interface text;
  - edition fields, `canSell`, the 英語解説版の見本 label rule, no price or download words for unavailable editions, Seoul-time month order;
  - Pretendard URLs in `app/fonts.css` equal `lib/i18n/fonts.ts`; the Klee stylesheet is requested only where needed.
- **Browser (`tests/i18n.spec.ts`, I01–I08):** passed in **Chromium 8/8 and WebKit 8/8**. It uses a new Playwright server on 3279 with `COCONENNE_PREVIEW_LOCALES=en,ja`, plus the existing 3277.
  - Routing: html `lang`; 404s, including `/admin` and `/en/zzz` whose 404 pages never contain “studio”.
  - Korean-only notice instead of checkout.
  - Switching keeps `?duration=12&format=dated#list`; cookie persistence; explicit URL wins; no Accept-Language redirect.
  - Header: placement, semantics, typefaces, keyboard focus. At 430, 390, 375 and 320 px: no overlap, clipping or sideways scroll, 44 px targets.
  - One Google session across ko/en/ja, with sign-out back to `/ja`.
  - Unavailable editions: no links, prices or downloads; labelled samples.
  - Fonts: production Korean makes requests only to `cdn.jsdelivr.net`. With CDN and Google blocked, every page renders on the fallback stack with no overflow.
  - Korean without previews: header 75 px, nav, h1 and links unchanged.
- **Korean regression (HTML parity):** `main` and the branch were built side by side: baseline on 3301, previews off on 3302, previews on on 3303.
  - Pages compared: home, books, an issue, diaries (filtered), free workbook, FUMIUNE, login.
  - Previews off: header, main, footer and title are identical. The one exception is the login server-action id, which changes with every build.
  - Previews on: only the header differs (the language links).
- **Screenshots** (`scripts`: scratch `shots.mjs`; not committed):
  - Coverage: Chromium and WebKit at 1440, 1280, 1024, 768, 430, 390, 375 and 320 px. Three locales, plus `main` Korean.
  - Header crops and full pages; maximum horizontal overflow 0.
  - Smallest gap between the wordmark and the header controls: 9 px (`main` Korean at 320 px, unchanged); branch locales ≥ 12 px. Sign-in and menu buttons on one line at every width (control row ≤ 44 px).
  - A first pass found the Japanese menu label wrapping to two lines at 390 px (メ / ニュー). Fixed: no wrapping, and an icon-only Japanese menu button at 420 px and below. I04 now asserts single-line controls.
- **Fonts:**
  - Pretendard v1.3.9 woff2-subset on jsDelivr, SHA-256:
    - Regular `01dd73155fdfab7ce9b25224523e85a96927e21aef97f21957d41f1bfa7e3878`
    - Medium `6f4e897a59138903ae64e814df059790cf0e0ff73b8595810145aee23204469f`
    - SemiBold `4247dc5e260b92640c2cbd0e75091154647b71e1d5884116655e2903468c54cc`
    - All three byte-identical to `assets/fonts/pretendard/`. Bold (700) is new and is not used by current Korean text.
  - jsDelivr serves `Access-Control-Allow-Origin: *` with immutable one-year caching.
  - Klee One (Google Fonts, weights 400 and 600, 124 weight-400 unicode-range faces): every kana, kanji and full-width character in `/ja`, `/ja/login`, `/ja/fonts/fumiune` and `/ja/books` lies inside the declared ranges, so no glyph falls back. The `text=日本語` subset is 1,624 bytes.
  - Loaded faces: Pretendard 400/500/600 on every locale; Klee One on `/ja`; the Klee subset on ko/en only while the language links show.
  - No CSP header exists in the repository or Vercel configuration, so nothing blocks the two hosts. If a CSP is added later it must allow `font-src cdn.jsdelivr.net fonts.gstatic.com` and `style-src fonts.googleapis.com`.
- **Existing suites:**
  - `pnpm typecheck` and `pnpm build` pass; `pnpm test` 211/211 (195 existing + 16 new).
  - Full `pnpm test:browser` (Chromium): 49/49 (41 existing + 8 new).
  - The first full run failed 6 existing tests; each was a real effect of the move, fixed in code or test:
    - AUTH-01: the catch-all 404 printed sibling section names, including “studio”. Fixed with the static `unavailable` segment.
    - DIARY-03 and STUDIO-REVIEW: filter links kept the previous results. Cause: the config rewrites' empty rendered query. Fixed with the proxy rewrite.
    - PRODUCT-03: passed after the routing fix; it was not changed.
    - STUDIO-UI and STUDIO-LIST-01: action files moved to `app/[locale]/studio/…`. Direct calls are now posted to the action's own page and assert the action ran, so the `< 500` checks cannot pass without it.
  - The same failing tests passed on `main` `0daee0f` (baseline worktree) on the same date, so the failures were not date-related.
- **Not verified:**
  - a real device or real Google sign-in;
  - Vercel preview behaviour of the proxy rewrite with `skipProxyUrlNormalize` (local `next start` only);
  - the owner's own visual review.

## i18n Phase 2: catalog localization and locale availability (session 54, DEC-084, 2026-12-16)
Local only, worktree `/Volumes/Data/dev/coconenne-i18n` (`feature/i18n-foundation`). Not committed or deployed. No production or Supabase operation.

**Automated results (final build):**
- `pnpm typecheck`: clean. `pnpm build`: success.
- `pnpm test`: 224/224. New: `tests/i18n-catalog.test.ts`, covering:
  - the four publication configurations (Korean only, +English, +Japanese, all), with the header hidden when Korean is alone;
  - Korean never disabled; load failure → Korean only; previews never on Vercel production and never from a URL;
  - nested routes of an unpublished locale → Korean 404; preview responses `private, no-store`;
  - edition serving per configuration; language facts; Korean Handwriting facts and assets;
  - Korean diary wording unchanged, English/Japanese diary wording; same cards and links per language; `priceIn`;
  - catalog copy complete for every issue, the free workbook and every diary preview group.
- Updated `tests/i18n.test.ts`: availability API, `translatedRoutes`/`isTranslatedPath`, and catalog dictionaries in the completeness/placeholder/no-Hangul check.
- `pnpm exec playwright test`: 55/55 (Chromium); `tests/i18n.spec.ts` 14/14 also in WebKit. New:
  - I09: every catalog route in English and Japanese: `lang`, no form/checkout/download (the one allowed file link is the already public Korean-explained free workbook), no unmarked Hangul, language facts, preview status, verified page count, ordering only on the Korean page, 準備中 for the Japanese edition.
  - I10: switching keeps filters, fragment, product order and the exact SKU; never a sibling edition.
  - I11: gallery opens from the keyboard, labels in the page language, Escape closes, focus returns.
  - I12: Japanese hero lines at 430/390/375/320 are exactly 一文字ずつ、/ 韓国語をもっと身近に。, no overflow.
  - I13: `private` cache headers on a preview deployment; every preview page 404 on a Korean-only deployment.
  - I14: no sideways scrolling at 320 px on any English/Japanese catalog page.
  - I02 and I06 updated for translated catalog pages.

**Korean parity with `main`** (3301 vs this branch with previews off, 3302; 1280 px, Chromium): identical visible text, title, element structure (tags, labels, links, alt) and page height on `/`, `/books`, `/books/bimoji-monthly-03`, `/free-workbook`, `/diaries`, `/diaries?duration=24&format=dated&colour=sage`, `/products/diary-000003`, `/products/diary-000037`, `/fonts/fumiune`, `/login`. Only difference: an unknown address shows the site-styled 404 (Phase 1) instead of Next's default.

**Layout sweep:** Chromium and WebKit; 1440, 1280, 1024, 768, 430, 390, 375 and 320 px; Korean, English and Japanese; 9 catalog pages each (400 page loads).
- No horizontal overflow, no missing image, no failed status.
- Korean and English headings in Pretendard; Japanese in Klee One.
- Fixed during the sweep:
  - English/Japanese title links were wrapped in `nowrap` (overflow up to 128 px at 320);
  - the Japanese download button label was too long at 375 and 320 px;
  - English/Japanese language notes had no gap below them.
- Screenshots: `/private/tmp/claude-501/s/748145829405/scratchpad/shots-phase2/` (Chromium full pages and WebKit viewports at 1440 and 390, plus 320 px for home, diary and preview pages).

**Untranslated text check:** on 26 English/Japanese pages, Hangul appears only inside elements marked `lang="ko"` (quoted diary labels, the seller footer, the 한국어 link).

**Dictionary coverage:**

| Dictionary | Korean | English | Japanese | Hangul in English/Japanese |
|---|---|---|---|---|
| Shell | 100 | 99 | 100 | 0 |
| Catalog | 150 | 150 | 150 | 0 |

Every key is present in all three languages. English has 99 shell strings because its hero lead is written as one line where Korean uses two.

Product copy:
- workbook copy (`bimoji-copy`): 548 strings;
- diary copy (`diary-copy`): 1,041 strings;
- Korean Handwriting entries from the owner catalog (English), with templated Japanese descriptions.

**English-edition source files** (read-only): `~/Documents/손글씨/한국어/Base Lang = ENG/`. All 13 PDFs match `product_catalog.json` in byte size and SHA-256.
- Free workbook: 83 pages, 11,386,888 bytes, `2d38c1a940fd6225eb6239d9a087f6f1dd8afdf3b5d4f64310f6b8498e45d011`.
- `Base Lang = JPN` is empty.
- Nothing was copied into the repository; only resized covers and one resized interior page per workbook (`public/previews/korean-handwriting/`, 900×1273 JPEG) from the asset pack.

**Diary PDF language audit** (read-only, Apple PDFKit text layer plus rendered pages; no PDF changed). Full report: `/private/tmp/claude-501/s/748145829405/scratchpad/diary-audit/REPORT.md`.

| Edition | Pages | Hangul per file | Classification |
|---|---|---|---|
| 6 months undated | 197 | 8,978 | Separate localized edition required |
| 1 year dated 2027 | 382 | 17,118 | Separate localized edition required |
| 1 year undated | 389 | 17,116 | Separate localized edition required |
| 2 years dated 2027–2028 | 383 | 31,056 | Separate localized edition required |
| 2 years undated | 389 | 28,657 | Separate localized edition required |
| 3 years dated 2027–2029 | 383 | 42,398 | Separate localized edition required |
| 3 years undated | 389 | 38,330 | Separate localized edition required |
| 4 years dated 2027–2030 | 383 | 47,900 | Separate localized edition required |
| 4 years undated | 389 | 42,049 | Separate localized edition required |
| 5 years dated 2027–2031 | 383 | 39,893 | Separate localized edition required |
| 5 years undated | 389 | 32,009 | Separate localized edition required |

- Korean appears on every page of all 55 PDFs:
  - cover labels;
  - usage guide;
  - month indexes;
  - daily labels 오늘의 기록 / 오늘의 한 장 / 이날을 기억할 한마디;
  - dated headers such as `2027년 1월 1일 금요일`;
  - navigation 목차 / 이달 / 이전 / 다음;
  - closing page;
  - licence notice;
  - bookmarks and metadata.
- No Korean holidays.
- Colours share their text; aqua_2027 differs only in decorative English lines.
- The PDFs use NanumGothic, which has no Japanese glyphs.
- Each edition has 62–74 distinct Korean line templates, about 40 of them shared by all editions.
- Site diary covers and previews also contain Korean.
- Unable to verify: whether a generator for these PDFs exists.

**Not verified:**
- Vercel preview deployment;
- real phones;
- real Google sign-in on `/en` or `/ja`;
- native-speaker review of the English and Japanese copy.

## English free workbook: local review delivery (session 55, DEC-085, 2026-12-16)
Local only. Nothing committed or deployed; no Supabase or production change.

**Source PDF (read-only):** `~/Documents/손글씨/한국어/Base Lang = ENG/COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf`.
- Size and hash: 11,386,888 bytes; SHA-256 `2d38c1a940fd6225eb6239d9a087f6f1dd8afdf3b5d4f64310f6b8498e45d011`, matching the owner catalog.
- Structure: 83 pages, all A4 (595×842 pt), not encrypted. Metadata title “COCONENNE · Korean Handwriting · Free”.
- Navigation: 20 bookmarks (How to use this workbook p2 … Progress p81), no link annotations, no text layer (text is drawn as artwork).
- The hash and modification date are unchanged after rendering and testing.

**Rendering:**
- All 83 pages were rendered with Apple PDFKit (scratch `render.swift`) at 1241×1755 JPEG, plus 240 px thumbnails, into the git-ignored `.coconenne/review/korean-handwriting-free/pages/`.
- Every page was reviewed in a contact sheet and in the viewer; all render completely.

**Web delivery suitability:** 11.4 MB. Fine through the local route. Production needs Storage, as with the Korean free workbook (DEC-037).

**Download:** anonymous `curl` and a Playwright download without cookies.
- `200 application/pdf`, `Content-Disposition: attachment; filename="COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf"`, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`.
- 11,386,888 bytes and the same SHA-256; `cmp` shows it byte-identical to the original. It opens in PDFKit with 83 pages and 20 bookmarks.
- No Supabase session cookie is set.

**Access off:** the Korean-only server (3302) and an English/Japanese preview server without review paths (3306).
- `/api/free-workbook/korean-handwriting`, its HEAD, `pages/p01.jpg` and `t83.jpg`, the file name at the site root and the `.coconenne` path all answer 404.
- The image optimizer answers 400.
- The English page shows “Free download coming soon” and no file link.
- Malformed page names (`p00`, `p84`, `..%2Fp01.jpg`, `x.pdf`) answer 404 even with access on.

**Tests:**
- `pnpm typecheck` clean; `pnpm build` passes.
- `pnpm test` 229/229; new: `tests/korean-free-workbook.test.ts`.
- `tests/i18n.spec.ts` with review on: 15 passed (I15 runs in full; part of I16 is skipped by design) in both Chromium and WebKit. With review off: I15 skipped, I16 passed.
  - I15: homepage → page → 5 inline pages → viewer with 83 thumbnails, arrows and thumbnail jump → every page image a JPEG → download SHA-256 → Japanese still 準備中 → Korean free page intact.
- Full `pnpm exec playwright test` (Chromium): 55 passed, 1 skipped (I15, no review variables), 1 failed: DIARY-04.
  - DIARY-04 fails intermittently on its reduced-motion hover check (1 of 4 runs here). It fails the same way on the `main` baseline `0daee0f` (1 of 6 runs): the test hovers before the card has hydrated. Not changed by this work.
- Korean parity with `main`: identical on the same 10 routes as session 54.

**Layout:** English homepage and free page, review on and off, plus the open viewer. Chromium and WebKit; 1440, 1280, 1024, 768, 430, 390, 375 and 320 px.
- No horizontal overflow and no broken image; Pretendard headings.
- Screenshots: `/private/tmp/claude-501/s/748145829405/scratchpad/shots-enfree/`.

## Language management in Studio and English release preparation (session 56, DEC-086, 2026-12-16)
Worktree `feature/i18n-foundation` (upstream `origin/feature/i18n-foundation` at `687905c`). Nothing committed, pushed, deployed, applied or uploaded.

**Automated:**
- `pnpm typecheck` and `pnpm build`: pass.
- `pnpm test`: 246/246.
  - New: `tests/i18n-publication.test.ts` covers parsing, configurations A–D, configuration B on production, the operator selector rule, the proxy → render handoff with forged values, cache and tag wiring, and the 언어 관리 rows, request and errors.
  - `tests/korean-free-workbook.test.ts` covers v1.1 facts, no v1.0 delivery references, the public Storage state, version refusal and the manifest match.
  - `tests/i18n-catalog.test.ts` covers the diary fixture covers.
  - `tests/database.test.ts` covers LOCALES-01..03 in PGlite and the page-image bucket draft.
- `tests/postgres/studio-throttle.mjs` on a disposable PostgreSQL 17.12: ALL PASSED (22 checks). Step M: 25 simultaneous toggles give 1 applied, 22 stale and 2 unchanged, with 1 audit row; the public read never waits for the lock.
- Migration ordering on the same cluster: 15→16→17, 15→17→16 and 15→17 all apply. The 17 state is `t,3,t,f,t,f,f,t` in each order, and the 16 state is identical with or without 17.
- `pnpm exec playwright test` (Chromium, with the review variables set): 59 passed, 1 skipped (by design, the part of I16 that needs review access off).
  - New: I17 (Storage upload, verify, direct links, byte-for-byte download, removal, all through `scripts/korean-free-upload.mjs` against the mock); I18 (Studio 언어 관리 with MFA, confirm and cancel, configurations A→B→D→C→A with nested 404s, operator preview `private, no-store`, audit, stale revision); I19 (read failure, missing function and malformed answer mean Korean only; forged internal header ignored; catalog unchanged).
  - The first full run failed 7 tests:
    - 5 were Studio settings pages at 360 px, overflowing 17 px from the sixth tab. Fixed: `.settingsTabs ul` wraps.
    - DIARY-07: the TEST ONLY diary covers had the A4 ratio. Fixed: 3:4, like the real covers.
    - DIARY-04: the operator's Korean pages showed the language selector for operator-only previews. Fixed: the selector lists public languages, local-review previews and the current page's language only.
  - The re-run was green, and DIARY-04 now waits for `data-preview-ready` instead of guessing a delay.
- WebKit, `tests/i18n.spec.ts`: 18 passed, 1 skipped (same by-design skip). DIARY-04 cannot run in WebKit: its existing operator helper grants a Chromium-only clipboard permission (`clipboard-write`), which is unrelated to this change.

**English free workbook v1.1** (`~/Documents/손글씨/한국어/Base Lang = ENG/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf`, read only):
- **File:** 11,388,887 bytes, SHA-256 `76e6b37e29d3a8b3da543faf5d89385f7270dd8992e9ad53aed3903dc70d859f`. 83 A4 pages, not encrypted.
- **Bookmarks:** the same 20 as v1.0. New in v1.1: 19 internal links on page 2, to pages 3, 5, 7, 14, 19, 22, 28, 34, 40, 44, 48, 54, 60, 64, 68, 72, 75, 78 and 81.
- **Changes from v1.0** (900 px page comparison): pages 6 (“Common block shapes”), 49, 50, 54, 55, 60, 64, 65, 68 and 69.
- **Regenerated assets:** `node scripts/korean-handwriting.mjs catalog` changed only the free entry: file, version 1.1, bytes and SHA-256, plus the catalog's “and diary writing” topic wording. `… free` rendered 166 images (19.3 MB) and `manifest.json`, the cover (page 1) and the sample (page 5).
- **Download checks:** the review download from 3303 and the I15 and I17 downloads are byte-identical to the source. All 83 pages show in the viewer (1241 px).
- **Source:** the owner's PDF is unchanged (SHA-256 checked before and after rendering).

**English monthly workbooks (v1.0):**
- All 12 files match the catalog in SHA-256, bytes, pages (95, 86, 95, 92, 95, 92, 95, 95, 92, 95, 92, 95) and month.
- Image matching: every cover is page 1 (distance about 1.4–2.0, next best at least 44), and every interior sample is page 3 (about 1.4, against at least 2.9). The free sample is page 5.
- They remain preview-only, with no price, purchase or download.

**Diary cover review finding:** the earlier fixtures gave each colour one real cover, so a 1-year dated diary showed the 6-month undated oatmeal cover. That was a fixture-only fault: in production, each product renders its own `cover_path`, and an edition card uses a member of that same edition. Fixtures now use the exact real cover or a TEST ONLY cover of their own (unit test).

**Layout sweep** (`/private/tmp/claude-501/s/748145829405/scratchpad/s56-sweep.mjs`, 272 page loads):
- **Scope:**
  - configurations A–D, set through Studio on the production-like server 3302: the Korean home, `/en` and `/ja` (open or 404 as configured), and 언어 관리 itself;
  - the English free workbook v1.1 and its viewer on 3303.
- **Browsers and widths:** Chromium and WebKit; 1440, 1280, 1024, 768, 430, 390, 375 and 320 px.
- **Result:**
  - no horizontal overflow;
  - every selector matches the configuration (none for A);
  - Pretendard for Korean and English, Klee One for Japanese.
- **False positive:** the only flagged items are the closed cover-zoom dialogs on the English and Japanese homes, whose images get a `src` only when opened (Phase 1 design).
- **Screenshots:** `/private/tmp/claude-501/s/748145829405/scratchpad/shots-s56/` (76 files).

**Owner acceptance (manual, 2026-12-16):** the owner tested Studio → 설정 → 언어 관리 hands-on on the local production-like server.
- **Setup:** port 3302, mock Supabase, the synthetic operator signed in with Google and a disposable TEST ONLY authenticator (normal MFA prompt).
- **Starting point:** Korean ON, English OFF, Japanese OFF.
- **What was tested:** switching English and Japanese on and off independently, with the confirmation step, against the storefront.
- **Result:** accepted.

**Not verified:** a real Supabase project, real Storage buckets, a Vercel deployment (cross-instance data cache invalidation by `updateTag`), real phones.

**Production migration 17 (owner-run, 2026-12-16):**
- `supabase/checks/storefront_locales_state.sql`: 8/8 pass.
- `storefront_locales_rows.sql`: ko `published=true`, en and ja `published=false`, all at revision 0, every `updated_by` null, 0 language audit events.
- The agent ran no production SQL, and migration 16 is not applied.


## 2026-12-16 SEO Phase 2: technical SEO foundation and the “c.” icon (session 58, DEC-087)
Local checks, on `feature/seo-foundation`.
- **Owner visual approval:** Design A, the dark-theme favicon and all 37 social cards.
- **Release preflight, rerun just before the commit:**
  - `git diff --check` clean; typecheck and production build pass.
  - Unit 261/261.
  - Chromium full suite 65 passed, 2 skipped by design (owner-PDF tests I15, I17).
  - WebKit SEO and i18n specs 24 passed, 2 skipped by design.
- **What the commit contains:** no PDF, `.env`, credential, MFA secret, screenshot or test report. The social cards use only covers already public in `public/covers`.
- **Typecheck and production build:** pass.
- **Unit tests:** 261/261, including SEO-01…15:
  - fail-closed indexing switch;
  - five publication configurations: ko, ko+en, ko+ja, all three, settings unreadable;
  - no hreflang across learning products; reciprocal hreflang;
  - robots.txt and crawler registry;
  - sitemap XML;
  - icon geometry, colours, transparency, 16 px period visible, ICO contents, hashes;
  - social cards: size and no prices or private data.
  - Changed: CATALOG test (allowed public files) and the proxy matcher test, which now checks that look-alike paths still go through the proxy.
- **Browser, Chromium, full suite:** 64 passed, 2 skipped by design (I15 and I17 need the owner's PDF).
  - New `tests/seo.spec.ts` SEO-B1…B6: icon MIME types and caching; noindex everywhere while off; canonical, Open Graph and X metadata in raw HTML; 404s and protected routes; the same content without JavaScript.
  - SEO-B6 is a Studio-driven run through configurations A→B→D→C→A on the simulation server (3281): hreflang and sitemaps follow at once, operator previews are `private, no-store` with `noindex, nofollow`, and a settings read failure means Korean only.
- **WebKit (SEO and i18n specs):** 23 passed, 2 skipped by design.
- **Raw HTTP checks, local:**
  - Icons answer 200 with `image/x-icon`, `image/svg+xml` and `image/png`, and `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`.
  - `/icon-x` and `/og/none.jpg` answer 404.
  - robots.txt answers 200.
  - Sitemaps answer 404 while off. In simulation they are well-formed (xmllint) and list only primary pages with hreflang alternates.
- **Layout and regression sweep:** this branch (3307) against `main` (3302) on the same mock.
  - Coverage: 11 pages (ko and en) × 8 widths (320, 360, 375, 390, 430, 768, 1024, 1440) × Chromium and WebKit, which is 352 loads.
  - Same status and identical visible text everywhere. No broken images.
  - The first screen is pixel-identical except 3 WebKit `/en/diaries` frames (under 0.5% of pixels); a direct recheck found 0 differing pixels.
  - `/diaries` at 320 px overflows by 6 px on `main` too; this is pre-existing and not changed here.
- **Performance, local lab:**
  - Server time: medians of 15 requests are within ±1 ms of `main` on 8 pages.
  - HTML is about 4–5 KB larger uncompressed (the metadata).
  - Publication reads per request are unchanged (0 on Korean pages, 1 on English pages, as on `main`).
  - LCP is 184–224 ms against 200–220 ms on `main`; CLS is unchanged (0–0.002).
  - These are lab figures, not field data.
- **Production, read-only (2026-12-16):**
  - `www` answers 307 to the apex, keeping path and query.
  - `http://www` takes 2 hops (308, then 307).
  - `coconenne.vercel.app` answers 200, a duplicate host.
  - `/robots.txt` and `/sitemap.xml` answer 404.
  - `/favicon.ico` answers 200 `text/html`; this branch fixes it.
- **Dark-theme icon (owner-approved, same day):**
  - `node scripts/brand-assets.mjs icons` changed only `public/icon.svg` and added two dark reference files. Every PNG, the ICO and the masters kept their SHA-256.
  - Unit SEO-13: the served SVG is Design A plus exactly one dark-scheme rule, with the same geometry; ivory icons cannot adapt.
  - Browser SEO-B7, Chromium and WebKit, 7/7 each. It draws the icon as a favicon is drawn, at 16 and 32 px, on light `#ffffff` and dark `#35363a` tabs.
    - Chromium: Design A in light mode; in dark mode a light letter with contrast above 7:1 and a visible period.
    - WebKit: Design A in both modes, because it does not pass the colour scheme into SVG images; asserted.
    - The ICO and PNG fallbacks show Design A in dark mode; the Apple icon keeps its ivory square; the home page's computed colours are the same in both schemes.
  - Typecheck, build and unit tests 261/261 rerun after the change.
- **Not verified:**
  - The dark icon in real browsers' tab bars (not capturable by automation), including Safari.
  - A Vercel deployment of this branch, and whether every server instance sees an `updateTag` at once.
  - Real search-engine and social-network fetches.
  - Real devices.
  - The 404 raw HTML is still Next.js's error shell without `lang` (pre-existing; status 404 with `noindex`).

## Refund management and manual settlement (session 53, DEC-097, 2026-12-14)
Local only; synthetic data; nothing ran against production. Node 26.15.0, pnpm 11.25.0, headless Chromium (Playwright's bundled browser, no personal profile).
- `pnpm typecheck`: pass. `pnpm build`: pass.
- `pnpm test`: 207/207 pass, including PGlite REFUND-02…07 and the migration-16 state test (`tests/database.test.ts` alone: 69/69) and unit REFUND-UI-01…05 (`tests/refunds.test.ts`).
- `pnpm test:browser`: 42/42 pass on the final run, including REFUND-01 (customer request with confirmation, change of mind before and after a verified receipt, review, approval, wrong-amount refusal, settlement, rejection with restored downloads, audit labels, 320/360/375/390/430/768/1024/1440 px customer and 320–1024 px Studio without horizontal overflow, 16 px fields, multiword colour on one line) and the demo review copy of 환불 in all three scenarios. Earlier runs on the same day: one run failed EXPIRY-01 (a real regression: refund saved-message keys clashed with the late-deposit key `refund_due`; fixed by the `paid_refund_` prefix), and one run failed STUDIO-DL-01 once on a null bounding box right after a visibility check (timing; code untouched by this change). STUDIO-DL-01, EXPIRY-01 and REFUND-01 then passed 9/9 with `--repeat-each=3`.
- **PGlite is not PostgreSQL concurrency.** Section M of `tests/postgres/studio-throttle.mjs` (25 simultaneous requests → one row; approve vs reject races; 25 simultaneous settlements → one settlement; settlement vs transfer finish) is written and syntax-checked but **NOT RUN**: no PostgreSQL server is installed on this machine. (Run in session 54 — see below.)

## Refund review follow-ups (session 54, DEC-098, 2026-12-14)
Local only; synthetic data; nothing ran against production. Node 26.15.0, pnpm 11.25.0; Playwright 1.60.0 bundled headless Chromium and WebKit 26.4 (no personal browser profile).
- `pnpm typecheck`: pass. Clean `pnpm build` (`.next` removed first): pass.
- `pnpm test`: 210/210 pass (`tests/database.test.ts` alone: 70/70, new PGlite REFUND-08 reconciliation; new unit REFUND-UI-06 units, STAT-FIT-01, rewritten REFUND-UI-05 demo reconciliation).
- `pnpm test:browser` (Chromium): 43/43 pass, including new STAT-LAYOUT-01 (payment, refund, download and visitor groups with ₩123,456,789 / ₩12,480,000 / 1,248건 / 100% at 320, 360, 375, 390, 400, 430, 480, 481, 600, 768, 820, 900, 960, 1024, 1100, 1200, 1280, 1440 px: expected 1/2/4 columns, every figure on one line, no clipping, no page overflow) and REFUND-01 (no “건회”, “N회 · 시도 N회”, 내 서재 rows with KST kept with the time at 320/390/1024 px).
- WebKit: `PW_BROWSER=webkit pnpm exec playwright test -g "STAT-LAYOUT-01|REFUND-01"`: 2/2 pass. The full suite was not run in WebKit.
- Layout measurements (scratch script, both engines, ₩374,700 and the large set): before — ₩374,700 on two lines at 901, 960 and 1024 px; ₩123,456,789 on two lines from 481 px and at 901–1440 px (three in WebKit at 901). After — 0 problems per engine in 95 page/width checks with the large set (dashboard, downloads, refunds, visitors) and 19 with ₩374,700 (dashboard); columns 1 (≤480 px), 2 (481–820 and 901–1024 px), 4 (900 and ≥1100 px).
- **Real PostgreSQL:** 17.12 (Homebrew `postgresql@17`, keg-only, no service), disposable cluster in the session scratchpad (`initdb -A trust`, socket only, `listen_addresses=''`), command `PGHOST=<scratch>/sock PGUSER=postgres pnpm test:postgres`. 31 checks pass (sections A–L unchanged plus M1–M10), 25 separate connections, read committed; 7 consecutive full runs all passed. Section M: M1 25 simultaneous requests; M2 approve vs reject 10×24; M3 25 simultaneous settlements; M4 settlement vs transfer finish 10×12; M5 duplicate begin-review/approve 10×(25+25); M6 ambiguous settlement 10× answer-lost-after-commit + 10× connection-killed-before-commit (`pg_terminate_backend`) with retries; M7 remedy after two rejections 10× (history and evidence unchanged); M8 32 operator calls as customer / aal1 / unregistered aal2 session / unknown session all refused, RLS hides settlements and notes, anon denied; M9 10×25 simultaneous requests; M10 request vs verified receipt 10×12. After each race: one active request per order, status matches, one settlement per refund at the exact amount, terminal fields consistent, no download reopened under an active or completed refund; receipts, consents and confirmations unchanged (M7). Cluster stopped and deleted afterwards.
- **Owner manual review (2026-12-14, local preview, synthetic TEST ONLY data):** dashboard, refund list and 내 서재 layouts approved. TESTR001: customer change-of-mind request submitted → Studio showed the customer explanation → review started → approved; both screens showed 환불 승인 · 송금 대기; the internal approval note was not visible to the customer. **Not yet owner-verified:** manual settlement completion; post-receipt remedy request and rejection with restored downloads (both covered by automated REFUND-01 and PostgreSQL M-section tests).

## Policy pages (DEC-100, 2026-12-27)
Local only; synthetic data; nothing ran against production. Node 24.24.0 (the repository asks for 26), Playwright 1.60.0, headless.
- `pnpm typecheck`, `pnpm build`: pass. `pnpm test`: 309/309, including `tests/policies.test.ts` (same clauses and blocks in both languages, links and clause addresses, drafts closed on production, wording that must hold).
- Real PostgreSQL 17, disposable cluster: `pnpm test:postgres` exit 0.
- Browser suites ran as two halves per engine (`--fully-parallel --shard`), each on its own copy and ports. After those runs a few sentences changed; the policy tests and, for the order page, the order, refund and download tests were repeated in Chromium.
  - Chromium: 118 pass, 2 skipped (I15, I17: they need local files), 0 fail.
  - WebKit: 107 pass, 2 skipped, 11 fail: T01, STUDIO-UI, UI-02, UI-05, LOGIN-01, CHECKOUT-01, DIARY-04, DIARY-06, DIARY-07, PRODUCT-03, PRODUCT-07. The same 11 fail on `main` `ef1bf29` on the same machine. All policy and scroll tests pass. POLICY-07 (links and notice on the diary page, its order form and the order page) was added afterwards; the policy file passes 11/11 in both engines. A first run of one half was discarded because its mock server had stopped; it was repeated in full.
- With `VERCEL_ENV=production` the eight addresses answer 404 and the footer says 준비 중.
- `tests/portfolio.spec.ts` expected the footer to name three policies as not ready; it now expects four links where drafts are shown.
- **Not verified:** physical devices, a printer, a screen reader, Safari itself, the seller block with the real saved details.

## Card payments, policy CMS and browser defects (DEC-105 to DEC-108, 2026-12-27)
Local only; synthetic data. Nothing ran against production, a hosted Supabase project or Paddle. Node 26.15.1, pnpm 11.25, headless Playwright browsers.
- Typecheck and production build: pass. Unit and PGlite: 359/359.
- PostgreSQL 17.12, disposable clusters: the existing suite 41/41; `tests/postgres/payments-policies.mjs` 7/7 (messages, cancels, refunds, saves and publications at the same time; one delivery, one refund, versions without gaps).
- Migrations 16 and 18–23 in both allowed orders end in the same schema. A failed apply leaves nothing and a second apply is refused.
- Real Auth server, PostgREST and PostgreSQL 17, with a stand-in payment provider and stand-in storage (`tests/stack`): payments and policies 12/12, account closure 18/18.
  - PAY-02 failed 4 times under load before its last change. The test changed the hidden price before React took over the page, React restored it, and the order was correctly made at the real price. It now changes and sends in one step: 9/9 under the same load, refused every time.
- Chromium full suite: 129 passed, 2 skipped by design, 0 failed.
- WebKit full suite: 128 passed, 2 skipped by design, 1 failed. NAV-01 expects no progress bar on a fast navigation; with the machine fully loaded the navigation was not fast. With less load it passed 4/4.
- The WebKit failures listed under DEC-100 above are resolved. Product defects, both engines unless noted: the product list lost its position and focus when the edit drawer closed; WebKit moved the list when the drawer opened; later closings added history entries. The rest were test assumptions (Safari's Tab order, clipboard reading, cancelled prefetches reported as errors, a cut-off answer that WebKit accepts as complete).
- Trade-off: Studio → 상품 no longer shows a skeleton while its data loads; the progress bar shows instead.
- Preview write block, on the real build with `VERCEL_ENV=preview`: pages 200; six kinds of POST 403.
- **Not verified:** the official Paddle sandbox and its real checkout window; KakaoPay, Naver Pay and Korean cards; hosted Supabase settings; Google sign-in with a real account; physical devices and Safari itself.

## Outside sales and the Netlify test (DEC-109, DEC-110, 2026-12-27)
Synthetic data only; nothing ran against production. Application code `3662e6d`; the stack test setting is in `55e35a5`.
- Unit and PGlite: 380/380. PostgreSQL 17 concurrency: 7/7 and 41/41. Real Auth server, PostgREST and PostgreSQL: 30/30.
- Full browser suite in both sale modes: Chromium 142 passed, 2 skipped by design; WebKit 142 passed, 2 skipped by design.
- Public Netlify address (`8ad1908`): `tests/portfolio.spec.ts` 18/20 in two engines. The two failures are PF-07, which expects four policy links; the test deploy hides unpublished policies.
- Finished film on Netlify (WebKit, desktop and phone size, three places): play, pause, end, play again, status 206, nothing fetched before the first press.
- Not checked: Safari itself, a physical iPhone, sign-in and Studio on Netlify, the same commit on Vercel (its Preview needs a sign-in).

## Creative studio, ready for a Netlify move (DEC-111 to DEC-113, 2026-12-27)
Synthetic data only; nothing ran against production except reading public pages and the public free workbook.
- Unit and PGlite: 383/383. PostgreSQL 17 concurrency: 7/7 and 41/41. Real Auth server, PostgREST and PostgreSQL: 35/35, five of them new (`creative-studio.stack.mjs`). PAY-03 timed out once under heavy load and passed in the next full run.
- Full browser suite, both sale modes: Chromium 144 passed, 2 skipped by design; WebKit 143 passed, 2 skipped, 1 timeout under load (STUDIO-UI), which then passed 2/2. After the last change (the diary line on the homepage) `external.spec.ts` was repeated: 15/15 in each engine.
- 14 pages at 13 widths from 320 to 1920 px: no sideways overflow, no member link.
- Migrations: on a database like production (1–15 and 17) and on a new one, in the planned order; the existing order kept every value. 24 without 20, 21 and 23 applies, but then 23 fails.
- Free workbook in production: anonymous download, resumed in the middle, SHA-256 equal to the distribution copy.
- Netlify: private draft deploy built and ready; every address answers 401 without the team login.
- **Not checked:** Google's real sign-in, hosted Supabase, Studio and speed of this step on Netlify, a physical iPhone, colour options of the diaries on Gumroad.

## Real test environment (DEC-114 to DEC-116, 2026-12-28)
Three kinds of check, kept apart. Only the separate test project was written to.
- **Real services** (private Netlify deploy + hosted Supabase test project): all 24 migrations on a new database; access without sign-in 24/24 as expected; Google sign-in, second factor and sign-out by the owner; sign-up by e-mail, one-time link and anonymously refused; ending the session on the server closes Studio; every Studio menu; sale link, price, sale state, cover, seller phone, language and policies shown to visitors without a deploy; a policy published by itself at its time, a schedule cancelled, an earlier policy brought back; a save cut off by the network is not reported as saved; 24 workbook links and prices; 55 diaries “판매 준비 중”; both free workbooks downloaded without signing in (Bimoji 20.1 MB, Korean Handwriting 11.4 MB from its English page; its Korean page says “준비 중”, as in production); no secret in 23 script files; 2,227 function log lines without a warning or error; 11 pages at 390 px without sideways overflow.
- **Database out of reach** (separate private deploy with a wrong address): public pages answer 200, no purchase button, Studio asks for sign-in. A diary page answers 404 in that state.
- **Local, synthetic:** unit and PGlite 385/385; PostgreSQL 17 7/7 and 41/41; stack 35/35; Chromium 144 passed, 2 skipped; WebKit 144 passed (at `7d2d97f`). After the last change (a note in the product form) the Studio, product and outside-sales tests again: 47/47 in each engine.
- **PAY-03 explained:** the provider is asked at most every ten seconds per order, so a correct answer can take about 12.5 s; the test waited 8 s. The test now waits 15 s. It was never load.
- **Speed from Korea,** median of 5, five pages, PC and phone size: first answer Vercel 0.21–0.35 s, Netlify 0.85–1.18 s; largest picture or text 0.36–0.59 s against 1.02–1.50 s. The Netlify deploy is behind its team login, so the conditions are not exactly equal.
- **Not checked:** a wrong 6-digit code and refusal of another Google account as seen by the server (the owner saw the refusal), recovery of a lost authenticator, automatic renewal after one hour, a physical iPhone, credits and speed of a public deploy with a database.

## 2026-12-28 Ready to rehearse the move (DEC-125 to DEC-127)
Same machines and synthetic data as before; production was only opened as a visitor.
- Typecheck and build pass. Unit and database tests 422/422. Simultaneous requests 48/48. Real GoTrue and PostgREST 35/35. Chromium 162 and WebKit 162 passed, 2 skipped in each (they need the owner's files). A build without the English pictures: 23 passed, the edition test skipped.
- **Real host:** 55 diary pages in three languages, 110 links, 22 options, both samples. Store pages: 64 of 64 option names and prices equal to this repository.
- **Move of the database:** rehearsed on PostgreSQL 17 at production's stage with synthetic rows: 11 migrations in 0.3 s, accounts, orders, products and operators unchanged, same schema as a new database (1,130 items), all 57 calls of today's production code still answered.
- **First visit after a deploy:** 6.0 s for the very first page, median 0.6 s for the next 29, 0.1 s from the second visit. `scripts/warm.mjs` opens them beforehand.
- **Not checked:** a physical iPhone, a native reader, a real purchase, a restore into a new hosted project, a real domain change.

## 2026-12-28 Final preparation for the move (DEC-128 to DEC-131)
Synthetic data on one computer unless stated otherwise; production was only opened as a visitor.
- Typecheck and build pass. Unit and database tests 434/434. Real GoTrue and PostgREST 37/37, with a spare authenticator added by a virtual operator and the twelve policies approved, refused after a change, published and brought back.
- **Simultaneous requests** (`tests/postgres/release-spare.mjs`): 8 rounds of 8 publications and 4 approvals at once, more than 2,000 readings meanwhile: never texts of two sets, no deadlock. 24 requests for a spare window: one window.
- Chromium 162 and WebKit 162 passed, 2 skipped in each (they need the owner's files). One Chromium test failed first: an error sentence had been made vaguer; the sentence was restored and the test passed.
- **Move of the database:** 13 migrations, 21/21 checks, among them a file that fails half way, continuing after it, an account that appears during the move, and putting back one lost row without touching what was made after the move.
- **Addresses:** 152 compared with the live site. All 102 that open today still open; `/login` and `/library` close on purpose.
- **Private test deploy** (real host and hosted test project, invented business details): the twelve policies approved, refused as a whole after one of them changed, published together (saved in 3.5 s, seen by a visitor in all twelve places after 9.0 s), a second set (5.3 s) and back to the first texts as new versions (6.3 s). 240 pages in three languages: all open, 201 product pages with the refund note and its link, 438 buy buttons all to the official shop, the official address in every footer, no other e-mail address, not indexed.
- **Screens before and after:** 351 full pages (13 widths, three languages, nine pages) equal pixel for pixel once the new refund note is hidden. 19 differed at first because pictures were still loading; taken again in a new window they were equal.
- **Restore, then the whole move, then back** on a synthetic backup at production's stage: 23/23, with sign-in of the restored operator, a new authenticator, the policies and today's production build on the changed database. It found that accounts put back with SQL cannot sign in while Auth's token columns are NULL; they have to be ''.
- **Pages opened beforehand:** `scripts/warm.mjs` found no list while indexing is off; it now follows links (315 pages locally). On the test deploy: median 572 ms for the first visit, 95 ms afterwards, 7.5 s for the very first request.
- **Not checked:** the backup of production and its restore, a physical iPhone, a native reader, a real domain change, legal sufficiency.

## 2026-12-28 Mail-order number notice and missing phone (DEC-132, DEC-133)
- Unit and database tests 434/434; Chromium 163 and WebKit 163 pass, 2 skipped in each. SELLER-WEB-02 is new: notice in Studio, the number and the commission's link in three languages, “(준비중)” for a missing phone.
- Not deployed to the test host yet: a deploy would end the running 24-hour observation of stored pages. The GoTrue/PostgREST stack tests were not repeated; only a Studio notice and tests changed.
- Not checked: the commission's result page, which asks for a human check.

## 2026-12-28 Restore of the real production backup
- The owner made the read-only backup: 28 tables, 633 rows, 290 files (264.9 MB), 229 s, production unchanged before and after. The token was revoked and refused, and no temporary login is left. Both key copies open every file.
- Restored on this computer only, in an encrypted disk with outside network blocked: 23/23. Row counts, content, all 290 file checksums, rules, functions and triggers agree; one account and one order, the test order unchanged from start to end. Today's code and the new code both open; 13 migrations apply; the way back works.
- Sign-in was checked against a local authentication server with a stand-in for Google. Authenticator secrets are not in a backup, so the operator enrols again after a full rebuild.
- The disk was closed and removed. The owner confirms that the public mailbox sends and receives.
- Still open: production accepts new accounts until the day of the move.

## 2026-12-28 Roles, typefaces and the Japanese disclosure (DEC-134 to DEC-137)

- **Unit and database:** 439 of 439. Type check clean. `tests/legal-db.test.ts` covers migration 30.
- **Browser, Chromium:** 165 tests in five parts: 162 passed, 2 skipped (they need the owner's PDF), 1 failed. SELLER-01 counted 17 fields and there are now 20; corrected and passed.
- **Browser, WebKit:** 162 passed, 2 skipped, 1 failed. CHECKOUT-01 (the preserved shop) went to a page while another navigation was still running; three separate repeats passed. The cause is not proven. WebKit on a Mac is not an iPhone.
- **Real Auth, PostgREST and PostgreSQL on this computer:** account closure 18, payments and policies 12, creative studio 8 (STUDIO-08 is new: write, show, link, hide, restore). Concurrency: 53 checks in three files.
- **Pictures before and after, pixel by pixel:** home at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px and eight other pages at 390 and 1440 px, in three languages. Identical everywhere except the two product pages, which grew by the new text (54 to 156 px). One difference on Mellow (English, 1440 px) was a moment of the film and did not come back in three repeats. No sideways scrolling.
- **Connections:** 59 screens in three languages, no request to another company's server, one cookie (`cn_locale`, only after choosing a language), nothing in browser storage.
- **Move rehearsal with 14 database files:** 21 of 21; the result equals a new database in 1,207 comparisons.
- **Private deploy on Netlify (commit a4c246f, own alias, test database with migration 30):** no other company's server on seven visits; first visit 1.24 MB and 65 requests on the home page; stored pages answer in 0.09 s (median of 15); largest paint 0.7 to 1.8 s on a first visit, 0.2 s on a return; layout shift at most 0.023. `/ja/legal` is a 404 while hidden. Data in the test database is the same before and after migration 30.
- **Buy buttons:** 237 product pages in three languages, 876 links, all to the recorded store pages, new tab, no opener, no referrer.
- **Not checked:** 24 hours of storage (running), an iPhone, Studio on the new alias with a real Google account, migration 30 on a copy of the real production backup.
- **After the owner set the Gumroad refund policies (2026-12-28, read as a visitor):** all 11 public product pages show "No refunds allowed" with fine print. 64 options match in name and price. The refund policy text was changed to say what the label means and how an amount paid for a free product is treated (DEC-138): unit tests 439 of 439, 876 buy links correct, the refund page at 320, 390 and 1280 px in three languages without overflow, the home page unchanged.

## 2026-12-28 · Sale controls and the full opening (DEC-139 to DEC-141)
- **Unit and database:** 451 tests in 50 files, all passed (POLICY-DB-08 first counted 30 migrations; there are 31). Type check and build clean.
- **Browser, Chromium:** 165 passed, 2 skipped (they need the owner's PDF). **WebKit:** 165 passed, 2 skipped. One part of the WebKit run first failed because its test server sat on port 6679, which browsers block; the whole part passed on another port. WebKit on a Mac is not an iPhone.
- **CHECKOUT-01 in WebKit, cause found:** leaving a page while its `router.refresh()` is under way takes the visitor back. Reproduced on purpose 8 of 8 times (Chromium 0 of 8). The new check of a page left open does not have it: 0 of 8.
- **Real Auth, PostgREST and PostgreSQL on this computer:** 18 + 12 + 10. STUDIO-09 pauses one language and all and puts a setting back. STUDIO-10 opens the twelve policies, the Japanese disclosure and the buy buttons in three languages together, with members and orders shut.
- **Concurrency on PostgreSQL 17:** 53 checks.
- **Move rehearsal with 15 database files:** 21 of 21; the result equals a new database in 1,222 comparisons.
- **Pictures against the build before (a4c246f):** 81 screens. 75 identical, among them the home page at nine widths in three languages. The six others are the refund policy, whose text was changed on purpose.
- **Buy buttons:** 237 product pages, 876 links, no error.
- **Gumroad, read as a visitor:** 11 products public. Names, prices and versions unchanged. The fine print of the paid Bimoji workbook now names faulty files and statutory rights.
- **Not checked:** 24 hours of storage (running), migration 31 on the test database, Studio's new controls with a real Google account, an iPhone.

## 2026-12-30 Main number and telephone assistant (DEC-142)
Local runs with synthetic numbers; “real host” is the private Netlify test deploy with the Supabase test project. Production was not touched.
- Typecheck and build pass. Unit and database 459/459. PostgreSQL files 53 checks. Real GoTrue and PostgREST: 18 + 11 + 12, all passed. Chromium and WebKit: every test passes, 2 skipped in each (they need the owner's files).
- Three tests were corrected, the site was not: JA-WEB-04 changed the mock database without going through Studio, so a stored page stayed; AI-WEB-01 typed before the form was ready in WebKit under load; STUDIO-11 looked for the assistant where no seller details existed yet.
- **Real host:** main number on six pages 4.6 s after saving, assistant 1.2 s after switching on, gone when off. 240 addresses, every buy button leads to the store. Twelve policies and the Japanese disclosure published together.
- **24-hour cache watch: not complete.** The observer ended after the 6-hour look (all stored). The 12 and 24 hour looks were not made. One later look after 42 hours, on pages nobody had opened: 12 of 12 answered from the store in about 0.4 s and were renewed behind the visit.
- **Not verified:** dialling on a telephone, calls from abroad.

## 2026-12-30 Lookups for the telephone assistant (DEC-143, DEC-144)
Synthetic data locally; “test site” is the private Netlify deploy with the Supabase test project. Production and the telephone service were not touched. **No real call used the lookups.**
- Typecheck and build pass. Unit and database tests pass, with 70 new ones (fifty of them are the caller questions of `tests/support/mcp-scenarios.ts`: lookup answers, not speech). PostgreSQL with simultaneous requests 7 + 5 + 41, real GoTrue and PostgREST 12 + 12 (150 requests at once: at most 120 accepted, every accepted one counted). Every Chromium and WebKit test passes.
- **Clients:** the official SDK client and MCP Inspector 2.21 connect, list and call.
- **Design:** 99 screens (11 pages, 3 languages, 3 widths) compared with the version before the contact work, with a mock database. 96 identical; the other three were a turning loading ring and a shadow that differed only in that run (six repeats of the page: identical).
- **Test site:** 64 versions and 6 free files answered with the price the site and the store show, 70 of 70. Median 580 ms, 95 % within 668 ms, slowest 1255 ms, seen from Korea including the site's sign-in step. **The 500 ms aim was missed**: the functions run in the US, the database in Seoul.
- **Changes in Studio:** price, pause of one language and of all, resume: the answer had changed by the time Studio said it was saved (3.8 to 5.3 s after the press, including the look at the store page). Values were put back.
- **Policies:** the twelve in force and the Japanese disclosure with version and date. Drafts did not appear.
- **Keys:** a second key worked beside the first; the revoked one was refused at the next request.

## 2026-12-30 Lookup-only test host and keys with a last day (DEC-145)
Invented phone numbers and a throwaway key only. Production and the telephone service were not touched. **No real call, and the assistant is not connected.**
- Typecheck and build pass. Unit and database 534/534. PostgreSQL files 7 + 5 + 41. Real GoTrue and PostgREST: STUDIO-12 first failed because its key form had no period chosen; corrected, 12/12. Chromium: every test passes, 2 skipped; the last part was stopped when its WebKit scroll tests hung, and all of its remaining tests passed when run apart. WebKit: the lookup and outside-sales files.
- **Host, same file as draft and as published:** no key, wrong, revoked and expired key 401 with the same answer; 25 other addresses closed; six other methods 405; browser request 403; too large 413. SDK client and Inspector 2.21.0 connect.
- **Prices:** 64 versions and 6 free files in three languages, 210 answers, equal to the store's public pages. On the published address: median 261 ms, 95 % within 467 ms, slowest 1566 ms, seen from Korea (580 ms before).
- **Studio:** price, pause of one language, whole switch and price switch, each followed by the next answer (2.3 to 6.9 s after the press). Values were put back. Twelve policies and the Japanese disclosure in force; the three drafts stayed out.
- **Limit:** 280 requests in 2 s: 75 answered with 401, then 403 from the host itself, then no connection from this network to any test address of the project from about 16:32 to 16:42. The configured 429 was therefore not seen.
- **Caller's number:** not in answers, response headers or the logs the plan shows. The host's own access logs cannot be seen, so this is not proof that it is not kept.
- **Design and speed:** 99 screens, 96 identical; the other three are the turning ring and shadow known from before. Five pages, seven visits each: same bytes, load time within 3 ms.
- **Move rehearsal:** 25 of 25 with migrations 33 and 34 as the optional pair.

## 2026-12-30 Support, privacy and terms pages of apps (DEC-146 to DEC-148)
Local runs: Node 26.15, PostgreSQL 17, Playwright's Chromium and WebKit, synthetic data. “Real host” is the private Netlify draft with the Supabase test project; production was not touched.
- Typecheck and build pass. Unit and database tests 550/550. PostgreSQL with simultaneous requests 53/53. Real GoTrue and PostgREST: 47/47 in four files, 5 of them new. Every Chromium test passes, 2 skipped (they need the owner's files). WebKit: the new pages, portfolio, search data, policies and Japanese.
- **Same words:** the support page and version 1 of the privacy policy have the text of the published GitHub Pages in all three languages (APP-01 compares digests). The new privacy version differs in the clauses `sent` and `website` only.
- **Nine widths, light and dark, both engines:** nothing wider than the screen or cut off; text contrast at least 4.5, large text 3.
- **Real host:** twelve pages, twelve policies, no sign-in or library link at three widths in three languages, nothing loaded from another site. A changed version number was on the pages 7 to 12 s after saving and was put back. Unpublished texts are a 404 and in no page source.
- **Found on the test site, fixed:** its terms and refund policy were an earlier text since the restore exercise of 2026-12-28; voluntary payments for free products were missing. The newest texts are published there again, and all twelve now equal `lib/policies` word for word. Production has none of them yet.
- **Design:** 99 captures against the build before: 81 identical to the pixel. The other 18 are the product page (three link names; one capture also differs along the edge of a picture) and the free-workbook page (the sentence with 40 pages).
- **Move:** the updated order of 17 plus 2 optional files was rehearsed on a throwaway database, 25/25.
- Not checked: a physical iPhone, a native reader, a lawyer, the licence setting in App Store Connect.

## 2026-12-31 Before the move to production (P4.12-FINAL, DEC-161 to DEC-165)
Everything on this Mac with synthetic sales data; networks are simulated. Production was not changed.
- Typecheck and build pass. Unit and database 580/580. Real GoTrue and PostgREST 57/57 in five files; The owner's real PDFs in three series with three sets each.
- Chromium 189 pass, 2 skipped; WebKit 189 pass, 2 skipped, three parts at a time, no time-out. In Chromium's first run EXT-WEB-EDITIONS failed: it read the folder from the picture's address. It now looks the content name up; its whole part (71 tests) was run again, the other two were not.
- **CLOSE-WEB-02** was a real defect: CLOSE-WEB-06 fails on the build before the fix in both engines and passes after it. **STUDIO-UI** is long: limit 90 s, no defect found.
- 84 pages that must not change are identical to the pixel (home: 3 languages, 9 widths). 291 addresses, 330 diary combinations, 270 width checks: 0 problems.
- **Speed**, 10 Mbps and 60 ms, before (P4.11) and now: slowest change +36 ms. Lighthouse mobile 97 to 100, LCP at most 2.49 s, CLS 0. Workbook list 1.21 to 1.82 s because its largest element is now a cover.
- **Upload tool** against an invented storage: stopped at 300 files, went on, read 4,076 back, noticed a changed file, sent nothing that waits for the owner.
- **Free sample candidates:** 70 of 70 pages drawn identically to the originals; no link to a missing page.
- Not checked: Netlify and Supabase themselves, caches at their edges, Japan and the United States, real phones, native readers, a real Japanese diary.
