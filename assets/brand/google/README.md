# Google “G” for the Sign in with Google button

`g-logo.svg` is the standard multicolor G from Google's official
`signin-assets.zip` (https://developers.google.com/static/identity/images/signin-assets.zip,
bundle dated 2026-04-15, SHA-256 `ba884069e12093b06bcfd776915081254a7c95094b80d50be2c5dc6bac1c1da1`),
file `Android + Web/SVG/Light/Theme=Light, Show text=No, Shape=Square, Platform=Android+Web.svg`.

Only the root `width`/`height`/`viewBox` were changed (40×40 `0 0 40 40` → 20×20 `10 10 20 20`) so the
file shows the 20 px G without the 40 px button outline. The G's shapes, colors and proportions are unchanged,
and it renders identically to Google's `g-logo.png`. Use it only inside a Sign in with Google button that
follows https://developers.google.com/identity/branding-guidelines (white fill, 1 px #747775 stroke,
#1F1F1F Google Sans Medium 14/20, 12 px before the G, 10 px after it, 12 px after the text).
Google trademarks; not covered by this repository's license.
