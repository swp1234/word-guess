# Word Guess

Guess an English word of 4, 5 or 6 letters in six tries. https://dopabrain.com/word-guess/

- `js/words.js`: the 161 words to guess. `js/words/<lang>.json`: their meanings, shown as the clue and in the word collection. English has a short clue instead.
- `js/words/<length>.txt`: every accepted guess, from the public-domain ENABLE word list. No outside dictionary is called.
- The daily word is the same for everyone and changes at local midnight.
- Games, found words and the streak stay in `localStorage` (`word_guess_v2`).

## Measurement

`word_guess_view` → `word_guess_start` → `word_guess_progress` → `word_guess_complete`, then `word_guess_share` and `word_guess_related_click`, each once per load.

- Page load, typing, invalid words, clues and mode changes are not a game start.
- Start is the first accepted guess, progress the second, complete a win or the last guess.
- No event carries the word, guesses, result, language or URL.

## Advertising

Ad serving is suspended for the invalid-traffic restriction that began on 2026-09-03. The page has no ad code.

Check: `npm run verify:word-guess-suspension` from the portfolio root.
