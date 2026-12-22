// The quiz of the DS version: its rules, its team-mates and the way from one level to the next.
// The rules were read from the DS program; notes/game_rules.md has them in words.

const SECOND = 60; // frames
const MOST_TIME = 5999 * SECOND;
const MISTAKE = 30; // a member's score loses this and up to 69 more
const CHOICES = 4;
const ORDERS = 24; // ways to order four things
const YOU = 'player';

/** The groups of a member's lines, and how the little figure stands meanwhile. */
const LINES = { think: 1, right: 2, wrong: 3, pass: 4, praise: 5, tease: 6 };
const POSE = { think: 0, right: 1, wrong: 2, pass: 3, praise: 1, tease: 3 };
const EFFECT = { join: 'se2', turn: 'se3', decided: 'se93' };
const TUNE = { title: 'ds_quiz_bgm_title', select: 'ds_quiz_bgm_select', play: 'ds_quiz_bgm_squventure', clear: 'ds_quiz_bgm_squventure2', time_up: 'ds_quiz_bgm_result' };

const nobody = () => ({ played: 0, passed: 0, right: 0, wrong: 0 });
export const newRecord = () => ({ level: 0, cleared: 0, failed: 0, left: 0, people: {} });

/** What the time left is worth: ten yen for each second that has begun. */
export const prizeOf = (left, { yen_per_second }) => Math.ceil(left / SECOND) * yen_per_second;

/** What a member is up to at an hour: a number for `quiz:doing.N` and how awake that leaves them, in percent. */
export function doing(quiz, who, hour) {
  const n = quiz.members[who].hours[hour];
  return { n, awake: quiz.doing[n] };
}

/** A team-mate in one level. `random()` gives 0 to 1. */
export class Member {
  constructor(quiz, who, { genre, order, hour, random }) {
    Object.assign(this, quiz.members[who], { who, order, random });
    this.awake = doing(quiz, who, hour).awake;
    this.tried = Array.from({ length: 10 }, () => new Set()); // the wrong answers they know of, for each question
    this.knows = quiz.question_scale.map((scale) => {
      let score = Math.floor((scale * this.awake * this.skill[genre]) / 10000);
      if (score < 100) score -= MISTAKE + this.#below(70);
      return score >= 0 ? 'all' : score > -20 ? 'half' : null;
    });
  }

  #below(n) { return Math.floor(this.random() * n); }

  /** Which of the open questions they take. */
  pick(open) {
    const known = [open.filter((q) => this.knows[q] === 'all'), open.filter((q) => this.knows[q] === 'half'), open].find((list) => list.length);
    const some = [known.slice(0, Math.ceil(known.length / 2)), known.slice(0, 2), known.slice(-2), known][this.picks];
    return some[this.#below(some.length)];
  }

  /** How long they think, in frames. */
  time(q) {
    const [fast, slow] = this.seconds;
    const middle = (fast + slow) / 2;
    const [low, high] = [[fast, slow], [fast, middle], [middle, slow]][this.pace];
    const part = this.knows[q] === 'all' ? 0 : this.knows[q] === 'half' ? 0.75 : 1;
    return Math.round((low + this.random() * (high - low) * part) * SECOND);
  }

  #gets(q) {
    const wrong = this.tried[q].size;
    if (this.knows[q] === 'all' || wrong >= (this.order ? ORDERS : CHOICES) - 1) return true;
    const half = this.knows[q] === 'half';
    if (this.order) {
      if (this.pace === 1 && this.#below(4) === 0) return false;
      const left = (ORDERS - wrong) / (half ? 2 : 1) / (this.pace === 2 ? 2 : 1);
      return left <= 1 || this.#below(Math.floor(left)) === 0;
    }
    const left = CHOICES - wrong - (half ? 1 : 0) + [0, 1, -1][this.pace];
    if (left <= 0) return true;
    return this.#below(100) < (left === 1 ? 75 : 100 / left);
  }

  /** Their answer: a choice, or for an order question the four choices in a row. 0 and 0123 are right. */
  answer(q) {
    if (this.#gets(q)) return this.order ? '0123' : '0';
    const all = this.order ? orders() : ['1', '2', '3'];
    const left = all.filter((answer) => !this.tried[q].has(answer) && answer !== '0123');
    return left[this.#below(left.length)];
  }

  /** Someone else, or they themselves, gave a wrong answer. */
  hear(q, answer, own) {
    if (own || this.#below(100) < this.awake) this.tried[q].add(answer);
  }
}

const orders = () => [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((b) => [0, 1, 2, 3].flatMap((c) => {
  const row = [a, b, c, 6 - a - b - c];
  return new Set(row).size === CHOICES && row[3] >= 0 && row[3] < CHOICES ? [row.join('')] : [];
})));

/** One of a level's subjects, and one of its rounds. */
export function draw(quiz, level, below) {
  const genre = level.genres[below(level.genres.length)];
  const { rounds: [first, count], order: [ordered, more] } = quiz.genres[genre];
  const n = below(count + (level.order ? more : 0));
  return { genre, round: n < count ? first + n : ordered + n - count, order: n >= count };
}

function shuffled(list, below) {
  const left = [...list];
  return list.map(() => left.splice(below(left.length), 1)[0]);
}

/** The whole quiz, from its title to leaving it. `store` keeps the record. */
export function* quiz(engine, store) {
  const { data: { quiz: rules }, sound, texts } = engine;
  const host = (what) => { if (engine.assets.get(rules.host[what])) sound.play('voice', rules.host[what]); };
  const below = (n) => engine.below(n);

  const tune = (name) => engine.tune(TUNE[name]);
  /** A question or a message over a menu; true for yes. */
  function* ask(screen, id, values, { only = false } = {}) {
    const answer = (value) => () => engine.answer({ value });
    screen.dialog = {
      text: texts.text(id, values),
      answers: only ? [{ label: 'ui:button.ok', cancel: true, start: true, act: answer(true) }]
        : [{ label: 'ui:button.yes', start: true, act: answer(true) }, { label: 'ui:button.no', cancel: true, act: answer(false) }],
    };
    return (yield* engine.ask(screen)).value;
  }
  function* wait(frames, stop = () => false) {
    engine.take();
    for (let i = 0; i < frames && !stop() && !engine.take(); i++) yield;
  }

  yield* engine.need(...Object.values(rules.host), ...Object.values(EFFECT));
  const title = yield* engine.open('quiztitle');
  let record = store.quiz ?? newRecord();
  let team = [];
  const keep = () => store.saveQuiz(record);

  /** Choose the team: the one from before, if it still fits, or a new one. */
  function* members(level) {
    const allowed = Object.keys(rules.members).filter((_, i) => level.members.includes(i));
    const wanted = level.players - 1;
    const same = team.length === wanted && team.every((who) => allowed.includes(who));
    const screen = yield* engine.open('quizmembers', { allowed, wanted, team: same ? [...team] : [], record, hour: new Date().getHours() });
    host('members');
    if (!same || !(yield* ask(screen, 'ui:quiz.members.same'))) {
      screen.team = [];
      while (true) {
        const answer = yield* engine.ask(screen);
        if (answer === 'back') {
          engine.shut(screen);
          return false;
        }
        sound.play('se', EFFECT.join);
        if (screen.team.length === wanted) {
          if (yield* ask(screen, 'ui:quiz.members.ok')) break;
          screen.team.pop();
        }
      }
    }
    team = screen.team;
    engine.shut(screen);
    return true;
  }

  /** One level. True when it was cleared, false when time ran out, null when the player left. */
  function* play(level, drawn, screen) {
    const { round, order } = drawn;
    const people = [YOU, ...team];
    const minds = Object.fromEntries(team.map((who) => [who, new Member(rules, who, { ...drawn, hour: new Date().getHours(), random: engine.random })]));
    const said = {};

    /** A line of a member, with their face and voice, until it is over or the player presses. */
    function* speak(who, what, n) {
      const [voice, face] = rules.lines[n];
      yield* engine.need(voice, face);
      screen.pose[who] = POSE[what];
      screen.speech = { who, face, line: n };
      engine.onLine(texts.text(`quiz:line.${n}`), texts.languageOf(`quiz:line.${n}`), `quiz:line.${n}`);
      engine.take();
      sound.play('voice', voice);
      for (let i = 0; i < 3 * SECOND || sound.playing('voice') === voice; i++) {
        if (engine.take()) break;
        yield;
      }
      screen.speech = null;
    }
    const lineOf = (who, what) => {
      const [first, count] = rules.members[who].lines[LINES[what]] ?? [0, 0];
      return count ? first + below(count) : null;
    };
    /** Another member says something about how it went. Some lines are only for one person. */
    const comment = (about, what) => {
      const lines = team.filter((who) => who !== about).flatMap((who) => {
        const [first, count] = rules.members[who].lines[LINES[what]] ?? [0, 0];
        return Array.from({ length: count }, (_, i) => [who, first + i]);
      }).filter(([, n]) => [undefined, about].includes(rules.lines[n][2]));
      return lines.length ? lines[below(lines.length)] : null;
    };
    /** Let the clock run until there is an answer or it is empty. */
    function* against(ready) {
      Object.assign(screen, { answer: undefined, active: ready === undefined });
      for (let i = 0; screen.left > 0; i++) {
        if (ready === undefined ? screen.answer !== undefined : i >= ready) break;
        screen.left--;
        yield;
      }
      screen.active = false;
      if (screen.left <= 0) screen.dialog = null;
      engine.take();
      return screen.answer;
    }

    for (let turn = 0; ; turn = (turn + 1) % people.length) {
      const who = people[turn];
      Object.assign(screen, { turn, part: 'list', question: null, chosen: null, row: [], banner: null, pose: {} });
      sound.play('se', EFFECT.turn);
      const open = screen.solved.flatMap((by, q) => (by === null ? [q] : []));
      let q;
      let answer;
      if (who === YOU) {
        host('pick');
        q = yield* against();
        if (q === 'quit') return null;
        if (q === undefined) return false;
      } else {
        q = minds[who].pick(open);
        yield* against(SECOND);
        if (screen.left <= 0) return false;
      }
      Object.assign(screen, { part: 'question', question: q, shuffle: shuffled([0, 1, 2, 3], below) });
      engine.onLine(texts.text(`quiz:${round}.${q}.q`), texts.languageOf(`quiz:${round}.${q}.q`), `quiz:${round}.${q}.q`);
      if (who === YOU) {
        host('question');
        answer = yield* against();
        if (answer === 'quit') return null;
      } else {
        const line = said[who] ? null : lineOf(who, 'think'); // once in a level
        if (line !== null) {
          said[who] = true;
          yield* speak(who, 'think', line);
        }
        yield* against(minds[who].time(q));
        answer = minds[who].answer(q);
      }
      if (screen.left <= 0) return false;
      const result = answer === 'pass' ? 'pass' : answer === (order ? '0123' : '0') ? 'right' : 'wrong';
      const score = screen.score[who];
      if (result !== 'pass') screen.chosen = answer;
      if (result === 'right') {
        screen.solved[q] = who;
        score.right++;
      } else {
        score[result === 'pass' ? 'passed' : 'wrong']++;
        screen.left = Math.max(0, screen.left - level.pass * SECOND);
        if (result === 'wrong') for (const mind of Object.values(minds)) mind.hear(q, answer, mind.who === who);
      }
      if (who !== YOU) sound.play('se', EFFECT.decided);
      yield* wait(who === YOU ? 20 : SECOND);
      screen.banner = result;
      host(result);
      yield* wait(1.5 * SECOND);
      const own = who === YOU ? null : lineOf(who, result);
      if (own !== null) yield* speak(who, result, own);
      const other = result === 'pass' ? null : comment(who, result === 'right' ? 'praise' : 'tease');
      if (other) yield* speak(other[0], result === 'right' ? 'praise' : 'tease', other[1]);
      if (screen.solved.filter(Boolean).length >= level.right) return true;
      if (screen.left <= 0) return false;
    }
  }

  /** A level from its subject to its result. False goes back to the title. */
  function* round() {
    const number = Math.min(record.level, rules.levels.length - 1);
    const level = rules.levels[number];
    const drawn = draw(rules, level, below);
    tune('select');
    const genre = yield* engine.open('quizgenre', { number, level, drawn });
    host('round');
    const go = yield* engine.ask(genre);
    if (!go || !(yield* members(level))) {
      engine.shut(genre);
      return false;
    }
    const screen = yield* engine.open('quizplay', {
      number, level, drawn, team, left: Math.min(MOST_TIME, level.seconds * SECOND + record.left), solved: new Array(10).fill(null),
      score: Object.fromEntries([YOU, ...team].map((who) => [who, nobody()])), turn: 0, part: 'list', question: null, row: [], pose: {}, banner: null, speech: null, gate: engine.frame,
    });
    engine.shut(genre);
    record.left = 0; // it is all on the clock now
    host('go');
    tune('play');
    yield* wait(1.5 * SECOND);
    const won = yield* play(level, drawn, screen);
    Object.assign(screen, { active: false, dialog: null });
    if (won !== null) {
      screen.banner = won ? 'clear' : 'time_up';
      host(screen.banner);
      tune(screen.banner);
      yield* wait(3 * SECOND);
    }
    const before = structuredClone(record.people);
    for (const [who, score] of Object.entries(screen.score)) {
      const person = (record.people[who] ??= nobody());
      person.played++;
      for (const key of ['passed', 'right', 'wrong']) person[key] += score[key];
    }
    if (won) {
      record.cleared++;
      record.left = screen.left;
      record.level = Math.min(rules.levels.length, number + 1);
    } else record.failed++;
    keep();
    const result = yield* engine.open('quizresult', { won, left: screen.left, score: screen.score, before, team });
    engine.shut(screen);
    host(won ? 'won' : 'lost');
    yield* engine.ask(result);
    if (won && store.saves().some(Boolean)) yield* prize(result);
    if (!won) host('again');
    const more = yield* ask(result, won ? 'ui:quiz.next' : 'ui:quiz.again');
    if (!more) host('quit');
    engine.shut(result);
    return more;
  }

  /** Turn the time left into money for a saved game, or keep it for the next level. */
  function* prize(result) {
    const worth = prizeOf(record.left, rules);
    if (worth === 0) return;
    host('prize');
    if (!(yield* ask(result, 'ui:quiz.prize', { prize: worth.toLocaleString('en') }))) return;
    yield* engine.menu('prize', { prize: worth });
    record.left = 0;
    keep();
  }

  function* help() {
    for (const page of ['play', 'pick', 'turns', 'pass', 'clear']) yield* ask(title, `ui:quiz.help.${page}`, {}, { only: true });
  }

  tune('title');
  host('title');
  while (true) {
    const answer = yield* engine.ask(title);
    if (answer === 'back') break;
    if (answer === 'help') yield* help();
    if (answer === 'reset') {
      record = newRecord();
      team = [];
      store.saveQuiz(null);
    }
    if (answer !== 'start') continue;
    host('start');
    if (!store.saves().some(Boolean) && !(yield* ask(title, 'ui:quiz.no_save'))) continue;
    if (!store.quiz) yield* help();
    while (yield* round());
    tune('title');
  }
  host('bye');
  engine.shut(title);
}
