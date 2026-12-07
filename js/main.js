(function () {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function onReady(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  function loadJson(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) {
        throw new Error("load");
      }
      return res.json();
    });
  }

  function initReveal() {
    const nodes = document.querySelectorAll(".nbk-reveal, .nbk-timeline");
    if (!nodes.length) {
      return;
    }
    if (reduceMotion || !("IntersectionObserver" in window)) {
      nodes.forEach(function (el) {
        el.classList.add("is-in");
      });
      return;
    }
    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) {
            return;
          }
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    );
    nodes.forEach(function (el) {
      el.addEventListener("focusin", function () {
        el.classList.add("is-in");
      });
      observer.observe(el);
    });
  }

  function initCounts() {
    const nums = document.querySelectorAll("[data-count]");
    if (!nums.length || reduceMotion || !("IntersectionObserver" in window)) {
      return;
    }
    function run(el) {
      const target = parseInt(el.getAttribute("data-count"), 10);
      if (!(target >= 0)) {
        return;
      }
      const start = performance.now();
      function tick(now) {
        const progress = Math.min(1, (now - start) / 700);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = String(Math.round(target * eased));
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          el.textContent = String(target);
        }
      }
      el.textContent = "0";
      requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) {
            return;
          }
          run(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.6 }
    );
    nums.forEach(function (el) {
      observer.observe(el);
    });
  }

  function selectedValue(question) {
    const pressed = question.querySelector('[aria-pressed="true"]');
    return pressed ? pressed.getAttribute("data-value") : "";
  }

  function ruleMatches(when, answers) {
    return Object.keys(when).every(function (key) {
      const expected = when[key];
      const value = answers[key];
      if (Array.isArray(expected)) {
        return expected.indexOf(value) !== -1;
      }
      return expected === value;
    });
  }

  function initQuiz() {
    const root = document.querySelector("[data-quiz]");
    if (!root) {
      return;
    }
    loadJson("/data/quiz.json")
      .then(function (data) {
        const questions = Array.prototype.slice.call(root.querySelectorAll(".nbk-quiz__q"));
        const resultBox = root.querySelector("[data-quiz-result]");
        const progress = root.querySelector("[data-quiz-progress]");
        const prev = root.querySelector("[data-quiz-prev]");
        const next = root.querySelector("[data-quiz-next]");
        let step = 0;

        questions.forEach(function (question) {
          question.querySelectorAll("[data-value]").forEach(function (button) {
            button.addEventListener("click", function () {
              question.querySelectorAll("[data-value]").forEach(function (item) {
                item.setAttribute("aria-pressed", "false");
              });
              button.setAttribute("aria-pressed", "true");
            });
          });
        });

        function paint() {
          questions.forEach(function (question, index) {
            question.classList.toggle("is-on", index === step);
          });
          progress.textContent = "Вопрос " + (step + 1) + " из " + questions.length;
          prev.disabled = step === 0;
          next.textContent = step === questions.length - 1 ? "Показать подсказку" : "Дальше";
        }

        function showResult() {
          const answers = {};
          questions.forEach(function (question) {
            answers[question.getAttribute("data-key")] = selectedValue(question);
          });
          let found = null;
          data.rules.some(function (rule) {
            if (ruleMatches(rule.when, answers)) {
              found = data.results[rule.result];
              return true;
            }
            return false;
          });
          resultBox.replaceChildren();
          if (!found) {
            const miss = document.createElement("p");
            miss.textContent = "Не удалось собрать подсказку. Откройте список вариантов ниже.";
            resultBox.appendChild(miss);
            return;
          }
          const title = document.createElement("p");
          title.className = "nbk-result__title";
          title.textContent = found.title;
          const text = document.createElement("p");
          text.textContent = found.text;
          const label = document.createElement("p");
          label.className = "nbk-result__label";
          label.textContent = "На что смотреть";
          const list = document.createElement("ul");
          const lines = found.watch.slice();
          const extra = data.formatWatch && data.formatWatch[answers.place];
          if (extra) {
            lines.push(extra);
          }
          lines.forEach(function (line) {
            const item = document.createElement("li");
            item.textContent = line;
            list.appendChild(item);
          });
          const note = document.createElement("p");
          note.className = "nbk-note";
          note.textContent = data.note;
          resultBox.append(title, text, label, list, note);
          if (!reduceMotion && resultBox.scrollIntoView) {
            resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        }

        prev.addEventListener("click", function () {
          if (step > 0) {
            step -= 1;
            paint();
          }
        });

        next.addEventListener("click", function () {
          if (!selectedValue(questions[step])) {
            progress.textContent = "Сначала выберите ответ. Вопрос " + (step + 1) + " из " + questions.length;
            return;
          }
          if (step < questions.length - 1) {
            step += 1;
            paint();
            return;
          }
          showResult();
        });

        root.classList.add("is-ready");
        paint();
      })
      .catch(function () {
        root.classList.remove("is-ready");
      });
  }

  function initCheck() {
    const root = document.querySelector("[data-check]");
    if (!root) {
      return;
    }
    loadJson("/data/checklist.json")
      .then(function (data) {
        const items = root.querySelectorAll(".nbk-check__list > li");
        const output = root.querySelector("[data-check-result]");

        function bandFor(score) {
          let label = data.bands[0].text;
          data.bands.forEach(function (band) {
            if (score >= band.min && score <= band.max) {
              label = band.text;
            }
          });
          return label;
        }

        function score() {
          let yes = 0;
          let answered = 0;
          items.forEach(function (item) {
            const pressed = item.querySelector('[aria-pressed="true"]');
            if (!pressed) {
              return;
            }
            answered += 1;
            if (pressed.getAttribute("data-answer") === "yes") {
              yes += 1;
            }
          });
          if (answered < items.length) {
            output.textContent = "Отмечено ответов: " + answered + " из " + items.length + ".";
            return;
          }
          output.textContent =
            "Ответов «Да»: " +
            yes +
            " из " +
            items.length +
            ". " +
            bandFor(yes) +
            ". " +
            data.note;
        }

        root.querySelectorAll("[data-answer]").forEach(function (button) {
          button.addEventListener("click", function () {
            const item = button.closest("li");
            item.querySelectorAll("[data-answer]").forEach(function (other) {
              other.setAttribute("aria-pressed", "false");
            });
            button.setAttribute("aria-pressed", "true");
            score();
          });
        });
      })
      .catch(function () {});
  }

  function parseIsoDate(value) {
    const parts = value.split("-");
    if (parts.length !== 3) {
      return null;
    }
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (!year || !month || !day) {
      return null;
    }
    return new Date(year, month - 1, day);
  }

  function addDays(date, days) {
    const next = new Date(date.getTime());
    next.setDate(next.getDate() + days);
    return next;
  }

  function formatRu(date) {
    return new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(date);
  }

  function initPlan() {
    const root = document.querySelector("[data-plan]");
    if (!root) {
      return;
    }
    const startInput = root.querySelector("#plan-start");
    const endInput = root.querySelector("#plan-end");
    const button = root.querySelector("[data-plan-build]");
    const output = root.querySelector("[data-plan-out]");
    const rows = root.querySelectorAll("[data-share]");

    function build() {
      output.replaceChildren();
      const start = parseIsoDate(startInput.value);
      const end = parseIsoDate(endInput.value);
      const message = document.createElement("p");
      if (!start || !end) {
        message.textContent = "Укажите дату начала и дату защиты.";
        output.appendChild(message);
        return;
      }
      const total = Math.round((end.getTime() - start.getTime()) / 86400000);
      if (total <= 0) {
        message.textContent = "Дата защиты должна быть позже даты начала.";
        output.appendChild(message);
        return;
      }
      const list = document.createElement("ol");
      list.className = "nbk-dates";
      let cursor = 0;
      let previous = 0;
      rows.forEach(function (row, index) {
        const share = Number(row.getAttribute("data-share"));
        cursor += share;
        const endOffset = index === rows.length - 1 ? total : Math.max(previous, Math.round(total * cursor));
        const from = addDays(start, previous);
        const to = addDays(start, endOffset);
        previous = endOffset;
        const item = document.createElement("li");
        const name = row.querySelector("td").textContent;
        const sameDay = from.getTime() === to.getTime();
        item.textContent = sameDay
          ? name + ": " + formatRu(from) + "."
          : name + ": с " + formatRu(from) + " по " + formatRu(to) + ".";
        list.appendChild(item);
      });
      output.appendChild(list);
    }

    button.addEventListener("click", build);
  }

  onReady(function () {
    try {
      initReveal();
      initCounts();
      initQuiz();
      initCheck();
      initPlan();
    } catch (err) {
      document.documentElement.classList.remove("js");
    }
  });
})();
