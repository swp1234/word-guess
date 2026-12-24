// Guess the English word in six tries. The clue and the word collection show meanings in the visitor's language.
// Words and guesses stay in this browser: they are not in the address, the shared text or any event.
(() => {
  "use strict";
  const STORAGE_KEY = "word_guess_v2";
  const TRIES = 6;
  const $ = id => document.getElementById(id);
  const t = key => i18n.t(key);
  const root = document.documentElement;

  const wordGuessStages = new Set();
  function trackWordGuessStage(name) {
    if (wordGuessStages.has(name) || typeof gtag !== "function") return;
    wordGuessStages.add(name);
    gtag("event", name, { event_category: "word_guess" });
  }

  const load = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch (_) { return {}; } };
  const saved = { mode: "daily", games: {}, book: [], streak: { day: 0, count: 0 }, ...load() };
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (_) { /* storage is off */ } };

  // A new daily word at local midnight; 41 steps through the list visits every word before one repeats.
  const today = () => { const now = new Date(); return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 0, 1)) / 86400000); };
  const listOf = length => WORDS.filter(word => word.length === length);
  // Words spelled the same in the visitor's language would give the daily word away with the clue.
  const SAME = ["pizza", "panda", "robot", "hotel", "piano"];
  const SAME_IN = { pt: ["zebra"], id: ["lemon", "salad", "zebra"], tr: ["zebra"], de: ["tiger", "zebra", "party"], fr: ["table", "ocean", "photo", "train"] };
  function dailyWord() {
    const skip = [...SAME, ...(SAME_IN[i18n.currentLang] || [])], list = listOf(5).filter(word => !skip.includes(word));
    return list[today() * 41 % list.length];
  }
  function practiceWord(length, last) {
    const list = listOf(length).filter(word => word !== last), left = list.filter(word => !saved.book.includes(word));
    const pool = left.length ? left : list;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function newGame(mode, last) {
    return { word: mode === "daily" ? dailyWord() : practiceWord(Number(mode), last), day: today(), guesses: [], clue: false, letters: [], over: false };
  }
  let game, typed = "";
  const asked = new URLSearchParams(location.search).get("mode");
  if (asked === "daily" || asked === "practice") saved.mode = asked === "daily" ? "daily" : "5";
  if (!["daily", "4", "5", "6"].includes(saved.mode)) saved.mode = "daily";
  function open(mode) {
    saved.mode = mode;
    const kept = saved.games[mode], fits = kept && WORDS.includes(kept.word) && (mode === "daily" ? kept.day === today() : !kept.over);
    game = saved.games[mode] = fits ? kept : newGame(mode, kept?.word);
    typed = "";
    save();
    loadDictionary(game.word.length);
    render();
    say(game.over ? "" : t("say.colors"));
  }

  // Every guess has to be a real word. If the list cannot be loaded, any word is accepted.
  const dictionaries = {};
  function loadDictionary(length) {
    dictionaries[length] = dictionaries[length] || fetch(`js/words/${length}.txt?v=20261225`).then(response => {
      if (!response.ok) throw new Error(`words ${length}`);
      return response.text();
    }).then(text => new Set(text.split("\n"))).catch(() => { delete dictionaries[length]; return null; });
    return dictionaries[length];
  }
  const meanings = {};
  async function loadMeanings() {
    const lang = i18n.currentLang;
    if (!meanings[lang]) meanings[lang] = await fetch(`js/words/${lang}.json?v=20261225`).then(response => response.json()).catch(() => ({}));
  }
  const meaning = word => meanings[i18n.currentLang]?.[word] || "";

  // Greens first, then yellows as long as that letter is still left in the word.
  function judge(guess, word) {
    const marks = Array(word.length).fill("none"), left = [...word];
    [...guess].forEach((letter, i) => { if (letter === word[i]) { marks[i] = "right"; left[i] = ""; } });
    [...guess].forEach((letter, i) => { const at = left.indexOf(letter); if (marks[i] === "none" && at >= 0) { marks[i] = "other"; left[at] = ""; } });
    return marks;
  }

  const say = text => { $("say").textContent = text; };
  let busy = false;
  async function submit() {
    if (busy || game.over) return;
    const { word } = game, guess = typed, current = game;
    if (guess.length < word.length) { say(t("say.short").replace("{n}", word.length)); shake(); return; }
    busy = true;
    const known = await loadDictionary(word.length);
    busy = false;
    if (current !== game || guess !== typed) return;
    if (known && !known.has(guess)) { say(t("say.unknown")); shake(); return; }
    game.guesses.push(guess);
    typed = "";
    if (game.guesses.length === 1) trackWordGuessStage("word_guess_start");
    if (game.guesses.length === 2) trackWordGuessStage("word_guess_progress");
    const won = guess === word;
    game.over = won || game.guesses.length === TRIES;
    if (game.over) trackWordGuessStage("word_guess_complete");
    if (won) {
      saved.book = [word, ...saved.book.filter(other => other !== word)];
      if (saved.mode === "daily") saved.streak = { day: game.day, count: saved.streak.day === game.day - 1 ? saved.streak.count + 1 : 1 };
    }
    save();
    render(true);
    const marks = judge(guess, word);
    say(game.over ? "" : [...guess].map((letter, i) => `${letter.toUpperCase()} ${t(`mark.${marks[i]}`)}`).join(", "));
    $("say").classList.toggle("wg-hidden", !game.over);
    if (game.over) $("result").scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function shake() {
    $("say").classList.remove("wg-hidden");
    const row = $("board").children[game.guesses.length];
    if (!calm) row.animate([0, -7, 7, -4, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), 260);
  }
  function press(key) {
    if (game.over) return;
    if (key === "enter") { submit(); return; }
    typed = key === "back" ? typed.slice(0, -1) : (typed + key).slice(0, game.word.length);
    renderBoard();
  }

  function hint() {
    if (!game.clue) game.clue = true;
    else {
      const found = i => game.letters.includes(i) || game.guesses.some(guess => guess[i] === game.word[i]);
      const next = [...game.word].findIndex((_, i) => !found(i));
      if (next < 0) return;
      game.letters.push(next);
    }
    save();
    render();
  }

  function renderBoard(fresh) {
    const { word, guesses } = game;
    $("board").style.setProperty("--n", word.length);
    $("board").replaceChildren(...Array.from({ length: TRIES }, (_, r) => {
      const row = document.createElement("div"), guess = guesses[r], marks = guess && judge(guess, word), active = r === guesses.length && !game.over;
      row.className = `wg-row${fresh && r === guesses.length - 1 ? " fresh" : ""}`;
      row.setAttribute("role", "img");
      row.setAttribute("aria-label", guess ? [...guess].map((letter, i) => `${letter.toUpperCase()} ${t(`mark.${marks[i]}`)}`).join(", ") : active ? typed.toUpperCase() || "–" : "–");
      row.append(...Array.from({ length: word.length }, (_, i) => {
        const cell = document.createElement("span"), ghost = active && !typed[i] && game.letters.includes(i);
        cell.className = guess ? marks[i] : active && typed[i] ? "typed" : ghost ? "ghost" : "";
        cell.style.setProperty("--i", i);
        cell.textContent = (guess ? guess[i] : active ? typed[i] || (ghost ? word[i] : "") : "").toUpperCase();
        return cell;
      }));
      return row;
    }));
  }
  function renderKeys() {
    const best = {}, rank = { none: 0, other: 1, right: 2 };
    game.guesses.forEach(guess => judge(guess, game.word).forEach((mark, i) => { if (!(rank[best[guess[i]]] >= rank[mark])) best[guess[i]] = mark; }));
    $("virtual-keyboard").replaceChildren(...["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((letters, r) => {
      const row = document.createElement("div");
      const key = (name, label, className) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.key = name;
        button.textContent = label;
        button.className = className || "";
        return button;
      };
      row.append(...[...letters].map(letter => {
        const button = key(letter, letter.toUpperCase(), best[letter]);
        if (best[letter]) button.setAttribute("aria-label", `${letter.toUpperCase()} ${t(`mark.${best[letter]}`)}`);
        return button;
      }));
      if (r === 2) {
        const enter = key("enter", t("key.enter"), "wide main"), back = key("back", "⌫", "wide");
        enter.id = "enter-btn";
        back.setAttribute("aria-label", t("key.back"));
        row.prepend(back);
        row.append(enter);
      }
      return row;
    }));
  }
  function render(fresh) {
    const { word, over } = game, won = over && game.guesses.at(-1) === word;
    document.querySelectorAll("#modes button").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === saved.mode));
      if (button.dataset.mode !== "daily") button.textContent = t("app.letters").replace("{n}", button.dataset.mode);
    });
    renderBoard(fresh);
    renderKeys();
    const last = game.letters.at(-1), more = game.letters.length < 2;
    $("hint-btn").textContent = t(game.clue ? "say.letter" : "say.clue");
    $("hint-btn").disabled = game.clue && !more;
    $("clue").hidden = !game.clue || over;
    $("clue").textContent = t("say.clueIs").replace("{m}", meaning(word)) + (last === undefined ? "" : ` · ${t("say.letterIs").replace("{n}", last + 1).replace("{l}", word[last].toUpperCase())}`);
    $("play").hidden = over;
    $("result").hidden = !over;
    if (over) {
      $("resultTitle").textContent = won ? t("end.won").replace("{n}", game.guesses.length) : t("end.lost");
      $("answer").textContent = word;
      $("meaning").textContent = meaning(word);
      const daily = saved.mode === "daily";
      $("resultNote").hidden = !daily;
      $("resultNote").textContent = (won && saved.streak.count > 1 ? `${t("end.streak").replace("{n}", saved.streak.count)} · ` : "") + t("end.tomorrow");
      $("listenBtn").hidden = !("speechSynthesis" in window);
    }
    $("after").hidden = !over && !saved.book.length;
    $("book").hidden = !saved.book.length;
    $("book-title").textContent = t("book.title").replace("{n}", saved.book.length);
    $("bookList").replaceChildren(...saved.book.map(item => {
      const line = document.createElement("li"), name = document.createElement("strong"), text = document.createElement("span");
      name.lang = "en";
      name.textContent = item;
      text.textContent = meaning(item);
      line.append(name, text);
      return line;
    }));
  }

  async function shareResult() {
    const squares = { right: "🟩", other: "🟡", none: "⬜" };
    const url = `https://dopabrain.com/word-guess/?lang=${i18n.currentLang}`;
    const text = `${t("app.title")}\n${game.guesses.map(guess => judge(guess, game.word).map(mark => squares[mark]).join("")).join("\n")}`;
    const native = async () => { if (!navigator.share) return false; await navigator.share({ title: t("app.title"), text, url }); return true; };
    const copy = async () => { try { await navigator.clipboard.writeText(`${text}\n${url}`); $("share-status").textContent = t("share.copied"); return true; } catch (_) { return false; } };
    try {
      const done = matchMedia("(pointer: coarse)").matches ? await native() || await copy() : await copy() || await native();
      if (done) trackWordGuessStage("word_guess_share"); else $("share-status").textContent = t("share.error");
    } catch (error) {
      if (error.name !== "AbortError") $("share-status").textContent = t("share.error");
    }
  }

  const themeIcon = () => { $("themeToggle").textContent = root.dataset.theme === "light" ? "🌙" : "☀️"; };
  try { root.dataset.theme = localStorage.getItem("theme") || root.dataset.theme; } catch (_) { /* storage is off */ }
  themeIcon();
  $("themeToggle").addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (_) { /* storage is off */ }
    themeIcon();
  });
  const menu = $("langMenu");
  const openMenu = show => { menu.hidden = !show; $("langBtn").setAttribute("aria-expanded", String(show)); };
  $("langBtn").addEventListener("click", () => openMenu(menu.hidden));
  document.addEventListener("click", event => { if (!event.target.closest(".wg-lang")) openMenu(false); });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !menu.hidden) { openMenu(false); $("langBtn").focus(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const letter = /^Key([A-Z])$/.exec(event.code)?.[1] || (/^[a-z]$/i.test(event.key) ? event.key : "");
    if (letter) press(letter.toLowerCase());
    else if (event.key === "Backspace") press("back");
    else if (event.key === "Enter" && (typed || !event.target.closest("a, button:not([data-key])"))) { event.preventDefault(); press("enter"); }
  });
  async function syncLanguage() {
    document.querySelectorAll(".related-card").forEach(link => { link.href = `${link.pathname}?lang=${i18n.currentLang}`; });
    await loadMeanings();
    render();
    if (!game.over) say(t("say.colors"));
  }
  menu.querySelectorAll("button").forEach(button => button.addEventListener("click", async () => {
    await i18n.setLanguage(button.dataset.lang);
    openMenu(false);
    $("langBtn").focus();
    syncLanguage();
  }));
  $("modes").addEventListener("click", event => { const button = event.target.closest("button"); if (button) open(button.dataset.mode); });
  $("virtual-keyboard").addEventListener("click", event => { const button = event.target.closest("button"); if (button) press(button.dataset.key); });
  $("hint-btn").addEventListener("click", hint);
  $("nextBtn").addEventListener("click", () => { open(saved.mode === "daily" ? "5" : saved.mode); $("modes").scrollIntoView({ block: "nearest" }); });
  $("shareBtn").addEventListener("click", shareResult);
  $("listenBtn").addEventListener("click", () => {
    const voice = new SpeechSynthesisUtterance(game.word);
    voice.lang = "en-US";
    voice.rate = 0.85;
    speechSynthesis.cancel();
    speechSynthesis.speak(voice);
  });
  document.addEventListener("click", event => { if (event.target.closest(".related-card")) trackWordGuessStage("word_guess_related_click"); });
  window.gameState = { get currentWord() { return game.word; }, get guesses() { return game.guesses; }, get gameOver() { return game.over; }, get mode() { return saved.mode; } };

  i18n.init().then(async () => {
    await loadMeanings();
    open(saved.mode);
    syncLanguage();
    trackWordGuessStage("word_guess_view");
  }).finally(() => $("app-loader").remove());
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
