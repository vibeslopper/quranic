(function () {
  "use strict";

  var modes = [
    { id: "arabic-transliteration", label: "Arabic → transliteration", prompt: "arabic", answer: "transliteration", instruction: "Choose the transliteration for this Arabic name." },
    { id: "transliteration-arabic", label: "Transliteration → Arabic", prompt: "transliteration", answer: "arabic", instruction: "Choose the Arabic name for this transliteration." },
    { id: "transliteration-meaning", label: "Transliteration → meaning", prompt: "transliteration", answer: "meaning", instruction: "Choose the English meaning for this transliteration." },
    { id: "meaning-transliteration", label: "Meaning → transliteration", prompt: "meaning", answer: "transliteration", instruction: "Choose the transliteration for this meaning." },
    { id: "arabic-meaning", label: "Arabic → meaning", prompt: "arabic", answer: "meaning", instruction: "Choose the English meaning for this Arabic name." },
    { id: "meaning-arabic", label: "Meaning → Arabic", prompt: "meaning", answer: "arabic", instruction: "Choose the Arabic name for this meaning." }
  ];

  // These source meanings overlap closely; exclude each group from meaning-prompt modes and distractors.
  // shortcut: groups are curated for this approved list, so revisit them if its meanings change.
  var meaningGroups = [
    { label: "mercy/forgiveness", positions: [1, 2, 14, 34, 47, 82, 83] },
    { label: "protection", positions: [6, 7, 38] },
    { label: "strength", positions: [8, 53, 54, 69, 70] },
    { label: "compulsion", positions: [9, 15] },
    { label: "grandeur", positions: [10, 33, 36, 37, 41, 48, 65, 78] },
    { label: "creation", positions: [11, 12, 13, 58] },
    { label: "giving", positions: [16, 42] },
    { label: "sovereignty", positions: [3, 77, 84] },
    { label: "provision", positions: [17, 39] },
    { label: "knowledge", positions: [19, 31] },
    { label: "abasement", positions: [22, 25] },
    { label: "witnessing", positions: [43, 50] },
    { label: "justice", positions: [29, 86] },
    { label: "forbearance", positions: [32, 99] },
    { label: "reckoning", positions: [40, 57] },
    { label: "oneness", positions: [66, 67] },
    { label: "permanence", positions: [68, 96] },
    { label: "self-sufficiency", positions: [63, 88] },
    { label: "guidance", positions: [94, 98] }
  ];

  var modeSelect = document.getElementById("mode-select");
  var rangeSelect = document.getElementById("range-select");
  var modeDescription = document.getElementById("mode-description");
  var roundSize = document.getElementById("round-size");
  var startButton = document.getElementById("start-button");
  var studyButton = document.getElementById("study-button");
  var setupScreen = document.getElementById("setup-screen");
  var studyScreen = document.getElementById("study-screen");
  var quizScreen = document.getElementById("quiz-screen");
  var studyList = document.getElementById("study-list");
  var progressSummary = document.getElementById("progress-summary");
  var resetProgressButton = document.getElementById("reset-progress-button");
  var resetConfirmation = document.getElementById("reset-confirmation");
  var confirmResetButton = document.getElementById("confirm-reset-button");
  var roundResult = document.getElementById("round-result");
  var activeMode = document.getElementById("active-mode");
  var questionCounter = document.getElementById("question-counter");
  var questionHeading = document.getElementById("question-heading");
  var promptText = document.getElementById("prompt-text");
  var promptArabic = document.getElementById("prompt-arabic");
  var choicesFieldset = document.getElementById("choices-fieldset");
  var choiceList = document.getElementById("choice-list");
  var answerForm = document.getElementById("answer-form");
  var submitAnswerButton = document.getElementById("submit-answer-button");
  var exitQuizButton = document.getElementById("exit-quiz-button");
  var answerFeedback = document.getElementById("answer-feedback");
  var nextQuestionButton = document.getElementById("next-question-button");
  var setupStorageStatus = document.getElementById("setup-storage-status");
  var quizStorageStatus = document.getElementById("storage-status");

  var currentMode = modes[0].id;
  var currentRange = { first: 1, last: 99 };
  var questionQueue = [];
  var questionIndex = 0;
  var currentOptions = [];
  var selectedChoice = -1;
  var answerLocked = false;
  var currentProgress = null;
  var correctThisRound = 0;
  var answeredThisRound = 0;

  function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isValidNameData() {
    if (typeof NAMES === "undefined" || !Array.isArray(NAMES) || NAMES.length !== 99) {
      return false;
    }
    var arabicNames = {};
    var transliterations = {};
    for (var i = 0; i < NAMES.length; i += 1) {
      var name = NAMES[i];
      if (!name || name.position !== i + 1 ||
        typeof name.arabic !== "string" || !name.arabic ||
        typeof name.transliteration !== "string" || !name.transliteration ||
        typeof name.meaning !== "string" || !name.meaning ||
        (name.meaningSource !== "alislam" && name.meaningSource !== "user")) {
        return false;
      }
      if (hasOwn(arabicNames, name.arabic) || hasOwn(transliterations, name.transliteration)) {
        return false;
      }
      if ((name.position === 66 || name.position === 67) !== (name.meaningSource === "user")) {
        return false;
      }
      arabicNames[name.arabic] = true;
      transliterations[name.transliteration] = true;
    }
    return true;
  }

  function getMode(modeId) {
    for (var i = 0; i < modes.length; i += 1) {
      if (modes[i].id === modeId) {
        return modes[i];
      }
    }
    return modes[0];
  }

  function rangeFromSelect() {
    if (rangeSelect.value === "all") {
      return { first: 1, last: 99 };
    }
    var parts = rangeSelect.value.split("-");
    return { first: Number(parts[0]), last: Number(parts[1]) };
  }

  function meaningGroupFor(position) {
    for (var i = 0; i < meaningGroups.length; i += 1) {
      if (meaningGroups[i].positions.indexOf(position) !== -1) {
        return meaningGroups[i];
      }
    }
    return null;
  }

  function sharesMeaningGroup(first, second) {
    var group = meaningGroupFor(first.position);
    return Boolean(group && group.positions.indexOf(second.position) !== -1);
  }

  function hasAmbiguousMeaning(name) {
    return meaningGroupFor(name.position) !== null;
  }

  function namesInRange(range, mode) {
    var result = [];
    for (var i = 0; i < NAMES.length; i += 1) {
      var name = NAMES[i];
      if (name.position < range.first || name.position > range.last) {
        continue;
      }
      if (mode.prompt === "meaning" && hasAmbiguousMeaning(name)) {
        continue;
      }
      result.push(name);
    }
    return result;
  }

  function shuffle(items) {
    var result = items.slice();
    for (var i = result.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var temporary = result[i];
      result[i] = result[j];
      result[j] = temporary;
    }
    return result;
  }

  function editDistance(first, second) {
    var previous = [];
    for (var i = 0; i <= second.length; i += 1) {
      previous[i] = i;
    }
    for (var row = 1; row <= first.length; row += 1) {
      var current = [row];
      for (var column = 1; column <= second.length; column += 1) {
        var substitution = previous[column - 1] + (first.charAt(row - 1) === second.charAt(column - 1) ? 0 : 1);
        current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, substitution);
      }
      previous = current;
    }
    return previous[second.length];
  }

  function transliterationKey(value) {
    var key = value.toLowerCase();
    if (typeof key.normalize === "function") {
      key = key.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    return key
      .replace(/[‘’'`ʿʾʼʻ]/g, "")
      .replace(/^(al|ar|as|an|at|ad|az|ash|adh)-/, "")
      .replace(/[^a-z]/g, "");
  }

  function transliterationsAreNear(first, second) {
    var firstKey = transliterationKey(first.transliteration);
    var secondKey = transliterationKey(second.transliteration);
    if (!firstKey || !secondKey) {
      return true;
    }
    var shorter = firstKey.length < secondKey.length ? firstKey : secondKey;
    return shorter.length >= 4 && editDistance(firstKey, secondKey) <= 1;
  }

  function normalizedMeaning(value) {
    return value.toLowerCase()
      .replace(/^the\s+/, "")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function meaningsAreNear(first, second) {
    var firstMeaning = normalizedMeaning(first);
    var secondMeaning = normalizedMeaning(second);
    if (!firstMeaning || !secondMeaning) {
      return true;
    }
    if (firstMeaning === secondMeaning) {
      return true;
    }
    var firstWords = firstMeaning.split(" ");
    var secondWords = secondMeaning.split(" ");
    if (firstWords.length !== secondWords.length) {
      return false;
    }
    if (firstWords.length === 1) {
      return Math.min(firstWords[0].length, secondWords[0].length) >= 5 &&
        editDistance(firstWords[0], secondWords[0]) <= 1;
    }
    var differences = 0;
    for (var i = 0; i < firstWords.length; i += 1) {
      if (firstWords[i] !== secondWords[i]) {
        differences += 1;
      }
    }
    return differences <= 1;
  }

  function answerLabelsAreNear(first, second, field) {
    if (field === "meaning") {
      return meaningsAreNear(first.meaning, second.meaning);
    }
    if (field === "transliteration") {
      return transliterationsAreNear(first, second);
    }
    // Use the supplied transliteration to screen for close names even when Arabic is shown as the answer.
    return transliterationsAreNear(first, second);
  }

  function isSafeDistractor(candidate, correct, field, selected) {
    if (candidate.position === correct.position ||
      sharesMeaningGroup(candidate, correct) ||
      meaningsAreNear(candidate.meaning, correct.meaning) ||
      answerLabelsAreNear(candidate, correct, field)) {
      return false;
    }
    for (var i = 0; i < selected.length; i += 1) {
      var previous = selected[i].name;
      if (sharesMeaningGroup(candidate, previous) ||
        meaningsAreNear(candidate.meaning, previous.meaning) ||
        answerLabelsAreNear(candidate, previous, field)) {
        return false;
      }
    }
    return true;
  }

  function makeChoices(correct, field) {
    var distractors = [];
    var candidates = shuffle(NAMES);
    for (var i = 0; i < candidates.length && distractors.length < 3; i += 1) {
      var candidate = candidates[i];
      if (isSafeDistractor(candidate, correct, field, distractors)) {
        distractors.push({ name: candidate, correct: false });
      }
    }
    if (distractors.length < 3) {
      return [];
    }
    var choices = distractors;
    choices.push({ name: correct, correct: true });
    return shuffle(choices);
  }

  function canStartRound(targets, mode) {
    if (!targets.length) {
      return false;
    }
    for (var i = 0; i < targets.length; i += 1) {
      if (makeChoices(targets[i], mode.answer).length !== 4) {
        return false;
      }
    }
    return true;
  }

  function emptyProgress() {
    return { version: 1, names: {} };
  }

  function validProgress(progress) {
    if (!isObject(progress) || progress.version !== 1 || !isObject(progress.names)) {
      return false;
    }
    for (var key in progress.names) {
      if (!hasOwn(progress.names, key)) {
        continue;
      }
      var position = Number(key);
      var record = progress.names[key];
      if (!Number.isInteger(position) || position < 1 || position > 99 || String(position) !== key || !isObject(record) ||
        !Number.isInteger(record.attempts) || record.attempts < 0 || record.attempts > 1000000000 ||
        !Number.isInteger(record.correct) || record.correct < 0 || record.correct > record.attempts) {
        return false;
      }
    }
    return true;
  }

  function progressKey(modeId) {
    return "quranic.names.v1." + modeId;
  }

  function setStorageMessage(message) {
    setupStorageStatus.textContent = message;
    quizStorageStatus.textContent = message;
  }

  function loadProgress(modeId) {
    var raw;
    try {
      raw = localStorage.getItem(progressKey(modeId));
    } catch (error) {
      setStorageMessage("Browser storage is unavailable; progress will not be saved between visits.");
      return emptyProgress();
    }
    if (raw === null) {
      setStorageMessage("");
      return emptyProgress();
    }
    var saved;
    try {
      saved = JSON.parse(raw);
    } catch (error) {
      setStorageMessage("Saved progress was invalid and has been ignored.");
      return emptyProgress();
    }
    if (!validProgress(saved)) {
      setStorageMessage("Saved progress was invalid and has been ignored.");
      return emptyProgress();
    }
    setStorageMessage("");
    return saved;
  }

  function saveProgress(modeId, progress) {
    try {
      localStorage.setItem(progressKey(modeId), JSON.stringify(progress));
      setStorageMessage("");
      return true;
    } catch (error) {
      setStorageMessage("Progress could not be saved in this browser.");
      return false;
    }
  }

  function showProgressSummary(modeId) {
    var progress = loadProgress(modeId);
    var attempts = 0;
    var correct = 0;
    var namesPractised = 0;
    for (var key in progress.names) {
      if (!hasOwn(progress.names, key)) {
        continue;
      }
      attempts += progress.names[key].attempts;
      correct += progress.names[key].correct;
      namesPractised += 1;
    }
    progressSummary.textContent = attempts ? correct + " correct out of " + attempts + " answers across " + namesPractised + " names." : "No saved answers for this mode yet.";
  }

  function updateSettings() {
    if (!isValidNameData()) {
      startButton.disabled = true;
      studyButton.disabled = true;
      roundSize.textContent = "Names data is incomplete or invalid.";
      return;
    }
    currentMode = modeSelect.value;
    currentRange = rangeFromSelect();
    var mode = getMode(currentMode);
    var targets = namesInRange(currentRange, mode);
    modeDescription.textContent = mode.instruction + (mode.prompt === "meaning" ? " Names with duplicate or closely related meanings are skipped." : "");
    showProgressSummary(currentMode);
    resetConfirmation.hidden = true;
    roundSize.textContent = targets.length ? targets.length + " question" + (targets.length === 1 ? "" : "s") + " in this round." : "No unambiguous meanings in this practice range for this mode.";
    if (targets.length && !canStartRound(targets, mode)) {
      roundSize.textContent = "There are not enough distinct answers in this practice range.";
      startButton.disabled = true;
    } else {
      startButton.disabled = !targets.length;
    }
  }

  function buildStudyTable() {
    while (studyList.firstChild) {
      studyList.removeChild(studyList.firstChild);
    }
    for (var i = 0; i < NAMES.length; i += 1) {
      var name = NAMES[i];
      var row = document.createElement("tr");
      row.className = "border-b border-slate-200 dark:border-slate-700";

      var positionCell = document.createElement("td");
      positionCell.className = "px-3 py-3 align-top";
      positionCell.textContent = String(name.position);
      row.appendChild(positionCell);

      var arabicCell = document.createElement("td");
      arabicCell.className = "px-3 py-3 align-top text-right font-serif text-3xl leading-loose";
      arabicCell.setAttribute("lang", "ar");
      arabicCell.setAttribute("dir", "rtl");
      arabicCell.textContent = name.arabic;
      row.appendChild(arabicCell);

      var transliterationCell = document.createElement("td");
      transliterationCell.className = "px-3 py-3 align-top font-medium";
      transliterationCell.textContent = name.transliteration;
      row.appendChild(transliterationCell);

      var meaningCell = document.createElement("td");
      meaningCell.className = "px-3 py-3 align-top";
      meaningCell.textContent = name.meaning;
      row.appendChild(meaningCell);
      studyList.appendChild(row);
    }
  }

  function showScreen(screen) {
    setupScreen.hidden = screen !== "setup";
    studyScreen.hidden = screen !== "study";
    quizScreen.hidden = screen !== "quiz";
  }

  function renderChoices(correct, field) {
    while (choiceList.firstChild) {
      choiceList.removeChild(choiceList.firstChild);
    }
    currentOptions = makeChoices(correct, field);
    selectedChoice = -1;
    for (var i = 0; i < currentOptions.length; i += 1) {
      (function (optionIndex) {
        var choice = currentOptions[optionIndex];
        var button = document.createElement("button");
        button.type = "button";
        button.className = "choice-option flex w-full items-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-left hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-700 aria-pressed:bg-blue-100 aria-pressed:ring-2 aria-pressed:ring-blue-700 dark:border-slate-600 dark:bg-slate-950 dark:hover:bg-slate-800 dark:focus-visible:ring-blue-400 dark:aria-pressed:bg-slate-800 dark:aria-pressed:ring-blue-400";
        button.setAttribute("aria-pressed", "false");

        var numberLabel = document.createElement("span");
        numberLabel.className = "shrink-0 text-sm font-medium text-slate-500 dark:text-slate-400";
        numberLabel.textContent = (optionIndex + 1) + ".";
        button.appendChild(numberLabel);

        var answerLabel = document.createElement("span");
        answerLabel.textContent = choice.name[field];
        if (field === "arabic") {
          answerLabel.className = "font-serif text-3xl leading-loose";
          answerLabel.setAttribute("lang", "ar");
          answerLabel.setAttribute("dir", "rtl");
        }
        button.appendChild(answerLabel);
        button.addEventListener("click", function () {
          selectChoice(optionIndex);
        });
        choiceList.appendChild(button);
      }(i));
    }
  }

  function selectChoice(index) {
    if (answerLocked || index < 0 || index >= currentOptions.length) {
      return;
    }
    selectedChoice = index;
    var buttons = choiceList.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].setAttribute("aria-pressed", i === index ? "true" : "false");
    }
    buttons[index].focus();
  }

  function renderQuestion() {
    var question = questionQueue[questionIndex];
    var name = NAMES[question.position - 1];
    var mode = getMode(currentMode);
    activeMode.textContent = mode.label;
    questionCounter.textContent = "Question " + (questionIndex + 1) + " of " + questionQueue.length;
    questionHeading.textContent = mode.instruction;
    promptArabic.hidden = mode.prompt !== "arabic";
    promptText.hidden = mode.prompt === "arabic";
    if (mode.prompt === "arabic") {
      promptArabic.textContent = name.arabic;
      promptArabic.setAttribute("lang", "ar");
      promptArabic.setAttribute("dir", "rtl");
      promptText.textContent = "";
    } else {
      promptText.textContent = name[mode.prompt];
    }
    choicesFieldset.disabled = false;
    submitAnswerButton.disabled = false;
    answerLocked = false;
    answerFeedback.textContent = "";
    answerFeedback.classList.remove("text-emerald-700", "dark:text-emerald-300", "text-rose-700", "dark:text-rose-300");
    nextQuestionButton.hidden = true;
    renderChoices(name, mode.answer);
    var firstChoice = choiceList.querySelectorAll("button")[0];
    if (firstChoice) {
      firstChoice.focus();
    }
  }

  function recordAnswer(position, isCorrect) {
    var key = String(position);
    if (!hasOwn(currentProgress.names, key)) {
      currentProgress.names[key] = { attempts: 0, correct: 0 };
    }
    currentProgress.names[key].attempts += 1;
    if (isCorrect) {
      currentProgress.names[key].correct += 1;
    }
    saveProgress(currentMode, currentProgress);
  }

  function showCorrectAnswer(isCorrect, name) {
    answerFeedback.textContent = "";
    answerFeedback.appendChild(document.createTextNode(isCorrect ? "Correct — " : "Incorrect. The correct answer is "));
    answerFeedback.appendChild(document.createTextNode(name.transliteration + " — "));
    var arabicAnswer = document.createElement("span");
    arabicAnswer.setAttribute("lang", "ar");
    arabicAnswer.setAttribute("dir", "rtl");
    arabicAnswer.className = "font-serif text-xl";
    arabicAnswer.textContent = name.arabic;
    answerFeedback.appendChild(arabicAnswer);
    answerFeedback.appendChild(document.createTextNode(" — " + name.meaning + "."));
    answerFeedback.classList.remove("text-emerald-700", "dark:text-emerald-300", "text-rose-700", "dark:text-rose-300");
    if (isCorrect) {
      answerFeedback.classList.add("text-emerald-700", "dark:text-emerald-300");
    } else {
      answerFeedback.classList.add("text-rose-700", "dark:text-rose-300");
    }
  }

  function submitAnswer() {
    if (answerLocked) {
      return;
    }
    if (selectedChoice < 0 || !currentOptions[selectedChoice]) {
      answerFeedback.textContent = "Choose an answer first.";
      answerFeedback.classList.remove("text-emerald-700", "dark:text-emerald-300");
      answerFeedback.classList.add("text-rose-700", "dark:text-rose-300");
      return;
    }
    answerLocked = true;
    var question = questionQueue[questionIndex];
    var correctName = NAMES[question.position - 1];
    var isCorrect = currentOptions[selectedChoice].correct;
    if (isCorrect) {
      correctThisRound += 1;
    }
    answeredThisRound += 1;
    recordAnswer(question.position, isCorrect);
    showCorrectAnswer(isCorrect, correctName);
    choicesFieldset.disabled = true;
    submitAnswerButton.disabled = true;
    nextQuestionButton.hidden = false;
    nextQuestionButton.textContent = questionIndex === questionQueue.length - 1 ? "Finish practice" : "Next question";
    nextQuestionButton.focus();
  }

  function finishPractice(completed) {
    showScreen("setup");
    roundResult.textContent = completed
      ? "Practice complete: " + correctThisRound + " of " + questionQueue.length + " correct."
      : "Practice ended. " + correctThisRound + " correct from " + answeredThisRound + " answered questions.";
    updateSettings();
    startButton.focus();
  }

  function startPractice() {
    if (!isValidNameData()) {
      roundSize.textContent = "Names data is incomplete or invalid.";
      return;
    }
    currentMode = modeSelect.value;
    currentRange = rangeFromSelect();
    var mode = getMode(currentMode);
    var targets = namesInRange(currentRange, mode);
    if (!canStartRound(targets, mode)) {
      roundSize.textContent = "This practice set does not have enough valid data and distinct answers.";
      return;
    }
    questionQueue = shuffle(targets.map(function (name) {
      return { position: name.position };
    }));
    questionIndex = 0;
    correctThisRound = 0;
    answeredThisRound = 0;
    currentProgress = loadProgress(currentMode);
    roundResult.textContent = "";
    showScreen("quiz");
    renderQuestion();
  }

  function nextQuestion() {
    if (questionIndex + 1 < questionQueue.length) {
      questionIndex += 1;
      renderQuestion();
    } else {
      finishPractice(true);
    }
  }

  function resetCurrentModeProgress() {
    try {
      localStorage.removeItem(progressKey(modeSelect.value));
    } catch (error) {
      setStorageMessage("Progress could not be reset because browser storage is unavailable.");
      resetConfirmation.hidden = true;
      return;
    }
    setStorageMessage("");
    resetConfirmation.hidden = true;
    roundResult.textContent = "Progress for this mode has been reset.";
    updateSettings();
    resetProgressButton.focus();
  }

  function openStudyView() {
    showScreen("study");
    document.getElementById("study-heading").focus();
  }

  function returnToSetup() {
    showScreen("setup");
    updateSettings();
    startButton.focus();
  }

  if (!isValidNameData()) {
    startButton.disabled = true;
    studyButton.disabled = true;
    roundSize.textContent = "Names data is incomplete or invalid.";
  } else {
    buildStudyTable();
    updateSettings();
  }

  modeSelect.addEventListener("change", function () {
    roundResult.textContent = "";
    updateSettings();
  });
  rangeSelect.addEventListener("change", updateSettings);
  startButton.addEventListener("click", startPractice);
  studyButton.addEventListener("click", openStudyView);
  document.getElementById("study-back-button").addEventListener("click", returnToSetup);
  confirmResetButton.addEventListener("click", resetCurrentModeProgress);
  document.getElementById("cancel-reset-button").addEventListener("click", function () {
    resetConfirmation.hidden = true;
    resetProgressButton.focus();
  });
  resetProgressButton.addEventListener("click", function () {
    resetConfirmation.hidden = false;
    confirmResetButton.focus();
  });
  answerForm.addEventListener("submit", function (event) {
    event.preventDefault();
    submitAnswer();
  });
  nextQuestionButton.addEventListener("click", nextQuestion);
  exitQuizButton.addEventListener("click", function () {
    finishPractice(false);
  });
  document.addEventListener("keydown", function (event) {
    if (quizScreen.hidden || answerLocked) {
      return;
    }
    if (/^[1-4]$/.test(event.key)) {
      event.preventDefault();
      selectChoice(Number(event.key) - 1);
    } else if (event.key === "Enter" && selectedChoice >= 0 &&
      event.target && event.target.classList && event.target.classList.contains("choice-option")) {
      event.preventDefault();
      submitAnswer();
    }
  });
}());
