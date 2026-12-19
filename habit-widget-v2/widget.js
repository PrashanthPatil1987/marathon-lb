const M = Modifier, P = ColorProvider;
const K = { ground: P("#A5DDFE", "#012A3E"), ink: P("#012333", "#E5F4FE"), soft: P("#204E66", "#A5C0CF"), muted: P("#24536C", "#8EADBD"), box: P("#7DCFFE", "#003A54"), line: P("#5E8DA7", "#587787"), accent: P("#024E6E", "#85D2FE"), onAccent: P("#FFFFFF", "#012A3E"), track: P("#83B6D3", "#3A5D6E"), mate: P("#FFFFFF", "#F3D350"), mate2: P("#DFBB03", "#FFBFDC"), onMate: P("#012333", "#012A3E") };
const HABITS = [{ name: "Exercise 30 min", short: "Exercise", icon: "weight" }, { name: "Go to office", short: "Office", icon: "organization" }, { name: "Clean home", short: "Cleaning", icon: "broom" }];
const ALL = { name: "All 3 done", short: "All 3" };
const PERIODS = [{ name: "Week", short: "Week", n: 7 }, { name: "Month", short: "Month", n: 30 }, { name: "3 months", short: "3 mo", n: 90 }];
const FILLS = [K.accent, K.mate, K.mate2], INKS = [K.onAccent, K.onMate, K.onMate];
const need = (text, size) => text.length * (0.55 * size + 0.5) + 4;   // width of 1 line, with room to spare
const { Normal, SemiBold, Bold } = FontWeight;

// SYSTEM
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '\u2E7F' ? 1 : 0.6), 0) * s <= room * 0.92) ?? 20;
const hero = (K, value, room, m = M, most = 34) => say(value, heroSize("All done", room, most), Bold, K.ink, m, { maxLines: 2 });   // 1 size for each state: nothing moves
const label = (K, text, icon, m = M) => Row(m, { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(6) }, icon ? Icon(icon, M.size(20), { tint: K.ink }) : null, say(text, 15, Normal, K.soft));
const tick = (done, ring, fill, mark, says) => Box((done ? M.size(22).background(fill, CircleShape) : M.size(22).border(2, ring, CircleShape)).semantics({ contentDescription: says }), { contentAlignment: Alignment.Center }, done ? Icon("check", M.size(14), { tint: mark, bold: true }) : null);
const quiet = (K, text, onClick, size = 15, m = M, high = 32) => OutlinedButton(m.height(high), { onClick, shape: CircleShape, border: BorderStroke(1, K.line), colors: ButtonDefaults.outlinedButtonColors({ contentColor: K.ink }), contentPadding: PaddingValues({ horizontal: 12 }) }, say(text, size, FontWeight.Medium));
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
const line = (width = 2, dash, cap = StrokeCap.Round) => ({ style: Stroke({ width, cap, ...(dash ? { pathEffect: PathEffect.dashPathEffect(dash) } : {}) }) });
const GLYPHS = { weight: "M4.6 5.6L7 5.6L7 14.4L4.6 14.4ZM13 5.6L15.4 5.6L15.4 14.4L13 14.4ZM7 10L13 10M2.4 8L2.4 12M17.6 8L17.6 12" };
const glyph = (name, s, color, filled = false, modifier = M) => Canvas(modifier.size(s), { viewport: [20, 20] }, d => { const path = Path(GLYPHS[name]); if (filled) d.drawPath({ path, color }); d.drawPath({ path, color, ...line(s / 13) }); });

// DATES
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const streak = (markOf, today) => { if (markOf(today) === false) return 0; let n = 0; for (let day = markOf(today) ? today : today - 1; markOf(day) && n < 3660; day--) n++; return n; };

// The log starts on the first day of this version: older days do not count.
const todayOf = ctx => dayOf(ctx.now, ctx.timeZone);
const begin = ctx => { if (ctx.state.since == null) ctx.state.since = todayOf(ctx); };
const marksOf = (ctx, day) => ctx.state.days[day] ?? [0, 0, 0];
const doneOn = (m, i) => (i === 3 ? m.every(Boolean) : !!m[i]);

widget = {
  initialState: { days: {}, since: null, view: {}, period: {} },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  load(ctx) { begin(ctx); },
  leftOut: { wide: ["period"], large: ["period"] },   // these show all 3 periods side by side
  actions: {
    toggle(ctx, a) {
      begin(ctx);
      const today = todayOf(ctx), m = [...marksOf(ctx, today)];
      m[a.i] = (a.value ?? !m[a.i]) ? 1 : 0;
      const days = {};
      for (const [k, v] of Object.entries(ctx.state.days)) if (+k > today - 100) days[k] = v;
      days[today] = m;
      ctx.state.days = days;
    },
    view(ctx) { begin(ctx); ctx.state.view = { ...ctx.state.view, [ctx.size]: ctx.state.view[ctx.size] === "sum" ? "today" : "sum" }; },
    period(ctx) { ctx.state.period = { ...ctx.state.period, [ctx.size]: ((ctx.state.period[ctx.size] ?? 0) + 1) % 3 }; },
  },
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.size, E = edge(ctx), today = todayOf(ctx), marks = marksOf(ctx, today);
    const since = Math.min(ctx.state.since ?? today, today), inner = W - 2 * E, flat = f === "wide" && H < 160;
    const center = { verticalAlignment: Alignment.CenterVertically };
    const page = M.fillMaxSize().padding(E);
    const root = body => Surface({ color: K.ground, contentColor: K.ink }, body);
    const iconBtn = (icon, says, act) => IconButton(M.size(20).requiredSize(32), { onClick: action(act) }, Icon(icon, M.size(20), { tint: K.ink, contentDescription: says }));

    // SUMMARY: days done in the last week, month and 3 months, counted from the first day of use.
    if (ctx.state.view[f] === "sum") {
      const tracked = n => Math.max(1, Math.min(n, today - since + 1));
      const countOf = (i, n) => daysFrom(today - tracked(n) + 1, tracked(n)).filter(d => doneOn(marksOf(ctx, d), i)).length;
      const value = (i, n) => countOf(i, n) + "/" + tracked(n);
      const nameOf = (i, room, size) => { const h = i === 3 ? ALL : HABITS[i]; return need(h.name, size) <= room ? h.name : h.short; };
      const dot = i => Box(M.size(10).background(i === 3 ? K.ink : FILLS[i], CircleShape));
      const back = iconBtn("x", "Back to today", "view");
      const p = ctx.state.period[f] ?? 0, per = PERIODS[p];
      const sinceText = "Since " + sayDay(since, ctx.locale, { month: "short", day: "numeric" });
      const num = (text, size, color = K.ink, m = M) => say(text, size, SemiBold, color, m, { textAlign: TextAlign.End, fontFeatureSettings: "tnum" });
      if (inner >= 300 && !flat) {   // a table of all 3 periods
        const colW = Math.max(need("90/90", 15), need("3 months", 13)) + 4, nameW = inner - 3 * colW - 18;
        const row = i => Row(M.fillMaxWidth().weight(1), { ...center, horizontalArrangement: Arrangement.spacedBy(8) }, dot(i),
          say(nameOf(i, nameW, 15), 15, i === 3 ? Bold : SemiBold, K.ink, M.weight(1)), PERIODS.map(q => num(value(i, q.n), 15, K.ink, M.width(colW))));
        const headW = (inner - 16) * 0.36, head = f === "wide"
          ? Row(M.fillMaxWidth(), center, Row(M.width(headW), center, label(K, "Summary", null, M.weight(1)), back), Spacer(M.width(16)), label(K, sinceText, null, M.weight(1)))
          : Row(M.fillMaxWidth(), center, label(K, "Summary · " + sinceText, null, M.weight(1)), back);   // the back button where Summary stood
        return root(Column(page, head, Spacer(M.height(8)),
          Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(8) }, Spacer(M.weight(1)), PERIODS.map(q => num(q.name, 13, K.soft, M.width(colW)))), Spacer(M.height(4)),
          [0, 1, 2, 3].flatMap(i => [i ? HorizontalDivider({ thickness: 1, color: K.track }) : null, row(i)])));
      }
      if (f === "wide") {   // narrow or flat wide: the switch at the start, the values beside it
        const leftW = (inner - 16) * 0.36, rows = flat ? [0, 1, 2] : [0, 1, 2, 3], room = inner - leftW - 12 - need("90/90", 13) - 8;
        return root(Row(page, { horizontalArrangement: Arrangement.spacedBy(12) },
          Column(M.width(leftW).fillMaxHeight(), { verticalArrangement: Arrangement.SpaceBetween }, flat ? back : Row(M.fillMaxWidth(), center, Spacer(M.weight(1)), back), quiet(K, per.short, action("period"), 13, M.width(Math.min(leftW, need(PERIODS[2].short, 13) + 28)))),
          Column(M.weight(1).fillMaxHeight(), { verticalArrangement: Arrangement.SpaceEvenly },
            rows.map(i => Row(M.fillMaxWidth(), { ...center, horizontalArrangement: Arrangement.spacedBy(8) }, say(nameOf(i, room, 13), 13, i === 3 ? Bold : SemiBold, K.ink, M.weight(1)), num(value(i, per.n), 13))))));
      }
      // small and tall: 1 period at a time, a bar for each
      const room = inner - need("90/90", 15) - 8;
      const bar = (i, m) => Box(m.fillMaxWidth().height(6).clip(CircleShape).background(K.track), { contentAlignment: Alignment.CenterStart }, Box(M.fillMaxHeight().fillMaxWidth(countOf(i, per.n) / tracked(per.n)).background(i === 3 ? K.ink : FILLS[i])));
      const stat = (i, m) => Column(m, { verticalArrangement: Arrangement.spacedBy(4, Alignment.CenterVertically) },
        Row(M.fillMaxWidth(), center, say(nameOf(i, room - 8, 15), 15, i === 3 ? Bold : SemiBold, K.ink, M.weight(1)), num(value(i, per.n), 15)), bar(i, M));
      const top = Row(M.fillMaxWidth(), center, label(K, need(sinceText, 15) <= inner - 32 ? sinceText : "Summary", null, M.weight(1)), back);
      const long = need(PERIODS[2].name, 15) + 24 <= inner, sw = quiet(K, long ? per.name : per.short, action("period"), 15, M.width(need(long ? PERIODS[2].name : PERIODS[2].short, 15) + 24));
      if (f === "small") {
        const k = fits(H - 2 * E - 32 - 6 - 32 - 8, 44, ctx);
        return root(Column(page, top, Spacer(M.height(6)), sw, Spacer(M.height(8)),
          LazyColumn(M.weight(1), items([0, 1, 2, 3], { key: i => "s" + i }, i => stat(i, M.fillMaxWidth().fillParentMaxHeight(1 / k))))));
      }
      return root(Column(page, top, Spacer(M.height(8)), sw, Spacer(M.height(12)), Column(M.fillMaxWidth().weight(1), [0, 1, 2, 3].map(i => stat(i, M.fillMaxWidth().weight(1))))));
    }

    // TODAY
    const done = marks.filter(Boolean).length, left = 3 - done, heroText = left ? left + " to go" : "All done";
    const run = streak(d => { const m = ctx.state.days[d]; return m && m.every(Boolean) ? true : undefined; }, today);
    const mark = (i, ink) => i === 0 ? glyph("weight", 20, ink) : Icon(HABITS[i].icon, M.size(20), { tint: ink });
    const tap = (i, m) => m.clip(RoundedCornerShape(12)).background(marks[i] ? FILLS[i] : K.track).toggleable(!!marks[i], action("toggle", { i }), { role: Role.Checkbox });
    // A habit as a box: in its own color once done, an empty ring while open.
    const tile = (i, m, w, h) => {
      const on = !!marks[i], ink = on ? INKS[i] : K.ink, t = tick(on, ink, ink, on ? FILLS[i] : K.track, on ? "Done" : "Not done");
      const room = w - 20 - 22 - 8, words = ["name", "short"].flatMap(k => [15, 13].map(s => [HABITS[i][k], s])).find(([x, s]) => need(x, s) <= room);
      const two = h >= 56 && Math.max(...HABITS[i].name.split(" ").map(x => need(x, 15))) + 12 <= room;   // the full name on 2 lines
      if (two && need(HABITS[i].name, 13) > room) return Row(tap(i, m).padding({ horizontal: 10 }), { ...center, horizontalArrangement: Arrangement.spacedBy(8) },
        say(HABITS[i].name, 15, SemiBold, ink, M.weight(1), { maxLines: 2 }), t);
      if (words) { const icon = need(words[0], words[1]) + 28 <= room;
        return Row(tap(i, m).padding({ horizontal: 10 }), { ...center, horizontalArrangement: Arrangement.spacedBy(8) },
          icon ? mark(i, ink) : null, say(words[0], words[1], SemiBold, ink, M.weight(1)), t); }
      return Column(tap(i, m).padding({ horizontal: 10, vertical: 6 }), Row(M.fillMaxWidth(), center, mark(i, ink), Spacer(M.weight(1)), t), Spacer(M.weight(1)),
        say(HABITS[i].short, need(HABITS[i].short, 15) <= w - 20 ? 15 : 13, SemiBold, ink));
    };
    const key = i => Box(tap(i, M.size(44)).semantics({ contentDescription: HABITS[i].name + (marks[i] ? ", done" : ", not done") }), { contentAlignment: Alignment.Center },
      marks[i] ? Icon("check", M.size(20), { tint: INKS[i], bold: true }) : mark(i, K.ink));
    const runText = (run || 1) + "-day streak", runLine = (w, size = need(runText, 15) <= w ? 15 : 13) => say(runText, size, Normal, K.soft, run ? M : M.alpha(0), need(runText, size) <= w ? {} : { maxLines: 2, minLines: 2 });
    const top = Row(M.fillMaxWidth(), center, label(K, "Habits", null, M.weight(1)), iconBtn("chart", "Summary", "view"));

    if (flat) return root(Row(page, { ...center, horizontalArrangement: Arrangement.spacedBy(8) },
      Column(M.weight(1).clickable(action("view")).semantics({ contentDescription: "Summary" }), Row(center, label(K, "Habits"), Spacer(M.width(4)), Icon("chart", M.size(20), { tint: K.ink })), hero(K, heroText, inner - 156, M, 28)), [0, 1, 2].map(key)));

    if (f === "wide") {
      const headW = (inner - 16) * 0.36, tilesW = inner - 16 - headW, th = (H - 2 * E - 12) / 3;
      return root(Row(page, { horizontalArrangement: Arrangement.spacedBy(16) },
        Column(M.width(headW).fillMaxHeight(), top, Spacer(M.height(4)), hero(K, heroText, headW), Spacer(M.weight(1)), runLine(headW)),
        Column(M.weight(1).fillMaxHeight(), { verticalArrangement: Arrangement.spacedBy(6) }, [0, 1, 2].map(i => tile(i, M.fillMaxWidth().weight(1), tilesW, th)))));
    }

    const head = Column(M.fillMaxWidth(), top, Spacer(M.height(4)), hero(K, heroText, inner));

    if (f === "small") {
      const room = H - 2 * E - 60 - 8, rowW = inner - 24 - 22 - 8 >= 61, k = fits(room, rowW ? 44 : 64, ctx);
      return root(Column(page, head, Spacer(M.height(8)),
        LazyColumn(M.weight(1), items([0, 1, 2], { key: i => "h" + i }, i => Box(M.fillMaxWidth().fillParentMaxHeight(1 / k).padding({ bottom: 6 }), tile(i, M.fillMaxSize(), inner, 40))))));
    }

    const week = H - 2 * E >= 360 && f === "large";
    const tilesH = H - 2 * E - 74 - 12 - (week ? 108 : 0) - (f === "tall" && inner < 130 ? 0 : 22), th = (tilesH - 12) / 3;
    const history = Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, say("Last 7 days", 13, Normal, K.soft),
      Row(M.fillMaxWidth().semantics({ contentDescription: "Last 7 days" }), daysFrom(today - 6, 7).map(d => {
        const m = marksOf(ctx, d), before = d < since;
        return Column(M.weight(1), { horizontalAlignment: Alignment.CenterHorizontally, verticalArrangement: Arrangement.spacedBy(4) },
          [0, 1, 2].map(i => Box(M.size(12).then(before ? M.alpha(0) : m[i] ? M.background(FILLS[i], CircleShape) : M.border(2, K.track, CircleShape)))),
          say(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, d === today ? Bold : Normal, d === today ? K.ink : K.muted));
      })));
    return root(Column(page, head, f === "tall" && inner < 130 ? null : runLine(inner), Spacer(M.height(12)),
      Column(M.fillMaxWidth().weight(1), { verticalArrangement: Arrangement.spacedBy(6) }, [0, 1, 2].map(i => tile(i, M.fillMaxWidth().weight(1), inner, th))),
      week ? Spacer(M.height(16)) : null, week ? history : null));
  },
};
