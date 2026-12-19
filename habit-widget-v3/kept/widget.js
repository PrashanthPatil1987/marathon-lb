const M = Modifier, P = ColorProvider;
const K = { ground: P("#A5DDFE", "#012A3E"), ink: P("#012333", "#E5F4FE"), soft: P("#204E66", "#A5C0CF"), muted: P("#24536C", "#8EADBD"), box: P("#7DCFFE", "#003A54"), line: P("#5E8DA7", "#587787"), accent: P("#024E6E", "#85D2FE"), onAccent: P("#FFFFFF", "#012A3E"), track: P("#83B6D3", "#3A5D6E"), mate: P("#FFFFFF", "#F3D350"), mate2: P("#DFBB03", "#FFBFDC"), onMate: P("#012333", "#012A3E") };
const DEFAULTS = [{ id: 0, name: "Exercise 30 min" }, { id: 1, name: "Go to office" }, { id: 2, name: "Clean home" }];
const SHORT = { 0: "Exercise", 1: "Office", 2: "Cleaning" };   // the first 3 tasks in a narrow place
const widest = text => Math.max(...text.split(" ").map(w => need(w, 13)));
const MOST = 12;   // tasks at most
const PERIODS = [{ name: "Week", short: "Week", n: 7 }, { name: "Month", short: "Month", n: 30 }, { name: "3 months", short: "3 mo", n: 90 }];
const FILLS = [K.accent, K.mate, K.mate2], INKS = [K.onAccent, K.onMate, K.onMate];
const fillOf = t => FILLS[t.id % 3], inkOf = t => INKS[t.id % 3];
const need = (text, size) => text.length * (0.55 * size + 0.5) + 4;   // width of 1 line, with room to spare
const { Normal, SemiBold, Bold } = FontWeight;

// SYSTEM
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '\u2E7F' ? 1 : 0.6), 0) * s <= room * 0.92) ?? 20;
const hero = (K, value, room, m = M, most = 34) => say(value, heroSize("12 tasks", room, most), Bold, K.ink, m, { maxLines: 2 });   // 1 size for each state: nothing moves
const tick = (done, ring, fill, mark, says) => Box((done ? M.size(22).background(fill, CircleShape) : M.size(22).border(2, ring, CircleShape)).semantics({ contentDescription: says }), { contentAlignment: Alignment.Center }, done ? Icon("check", M.size(14), { tint: mark, bold: true }) : null);
const quiet = (K, text, onClick, size = 15, m = M, high = 32) => OutlinedButton(m.height(high), { onClick, shape: CircleShape, border: BorderStroke(1, K.line), colors: ButtonDefaults.outlinedButtonColors({ contentColor: K.ink }), contentPadding: PaddingValues({ horizontal: 12 }) }, say(text, size, FontWeight.Medium));
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));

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

// STATE. The log starts on the first day of use. `days` holds the ticks of the 3 first tasks by place, from before tasks could change.
const todayOf = ctx => dayOf(ctx.now, ctx.timeZone);
const begin = ctx => { if (ctx.state.since == null) ctx.state.since = todayOf(ctx); };
const tasksOf = s => s.tasks ?? DEFAULTS;
const doneOf = (s, day) => s.done?.[day] ?? (s.days?.[day] ?? []).flatMap((v, i) => (v ? [i] : []));   // ids done that day
const allDone = (s, day) => { const ids = doneOf(s, day), ts = tasksOf(s); return ts.length > 0 && ts.every(t => ids.includes(t.id)); };
const keep = (ctx, today) => { const s = ctx.state, done = {}; for (let d = today - 99; d <= today; d++) { const ids = doneOf(s, d); if (ids.length) done[d] = ids; } s.done = done; s.days = {}; };
const sized = (ctx, key, value) => { ctx.state[key] = { ...ctx.state[key], [ctx.size]: value }; };

widget = {
  initialState: { days: {}, since: null, view: {}, period: {}, tasks: null, done: null, next: 3 },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  load(ctx) { begin(ctx); },
  leftOut: { wide: ["period"], large: ["period"] },   // these show all 3 periods side by side
  actions: {
    toggle(ctx, a) {
      begin(ctx);
      const today = todayOf(ctx); keep(ctx, today);
      const ids = doneOf(ctx.state, today).filter(id => id !== a.id), on = a.value ?? !doneOf(ctx.state, today).includes(a.id);
      ctx.state.done[today] = on ? [...ids, a.id] : ids;
    },
    add(ctx, a) {
      begin(ctx);
      const ts = tasksOf(ctx.state), name = a.text.trim();
      if (!name) throw new Error("Type a task");
      if (ts.length >= MOST) throw new Error("Full: " + MOST + " tasks at most");
      ctx.state.tasks = [...ts, { id: ctx.state.next ?? 3, name }];
      ctx.state.next = (ctx.state.next ?? 3) + 1;
    },
    remove(ctx, a) { begin(ctx); keep(ctx, todayOf(ctx)); ctx.state.tasks = tasksOf(ctx.state).filter(t => t.id !== a.id); },
    edit(ctx) { sized(ctx, "view", ctx.state.view[ctx.size] === "edit" ? "today" : "edit"); },
    view(ctx) { begin(ctx); sized(ctx, "view", ctx.state.view[ctx.size] === "sum" ? "today" : "sum"); },
    period(ctx) { sized(ctx, "period", ((ctx.state.period[ctx.size] ?? 0) + 1) % 3); },
  },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, f = ctx.size, E = edge(ctx), today = todayOf(ctx), tasks = tasksOf(s), ids = doneOf(s, today);
    const since = Math.min(s.since ?? today, today), inner = W - 2 * E, flat = f === "wide" && H < 160, wideHead = f === "wide";
    const view = tasks.length ? s.view[f] ?? "today" : "edit", full = tasks.length >= MOST;
    const center = { verticalAlignment: Alignment.CenterVertically };
    const page = M.fillMaxSize().padding(E);
    const root = body => Surface({ color: K.ground, contentColor: K.ink }, body);
    const btn = (icon, says, act, on = true) => IconButton(M.size(20).requiredSize(32).then(on ? M : M.alpha(0)), { onClick: on ? act : null, enabled: on }, Icon(icon, M.size(20), { tint: K.ink, contentDescription: says }));
    const headW = (inner - 16) * 0.36;
    // The top row: a label, then 2 buttons that keep their places in each view.
    const buttons = view === "sum" ? [btn("edit", "", null, false), btn("x", "Back to today", action("view"))]
      : view === "edit" ? [btn("check", "Done editing", action("edit"), tasks.length > 0), btn("add", full ? "Full" : "Add a task", full ? null : action("add"), true)]
        : [btn("edit", "Edit tasks", action("edit")), btn("chart", "Summary", action("view"))];
    const labelText = view === "sum" ? "Summary" : view === "edit" ? "Edit" : "Habits";
    const top = (w, text = labelText) => Row(M.fillMaxWidth(), { ...center, horizontalArrangement: Arrangement.spacedBy(12) },
      need(text, 15) <= w - 64 ? say(text, 15, Normal, K.soft, M.weight(1)) : Spacer(M.weight(1)), buttons);
    const list = (m, k, row, keyOf = t => "t" + t.id, rows = tasks) => LazyColumn(m, items(rows, { key: keyOf }, t => Box(M.fillMaxWidth().fillParentMaxHeight(1 / k).padding({ bottom: 6 }), row(t))));

    // SUMMARY: days done in the last week, month and 3 months, counted from the first day of use.
    if (view === "sum") {
      const tracked = n => Math.max(1, Math.min(n, today - since + 1));
      const countOf = (t, n) => daysFrom(today - tracked(n) + 1, tracked(n)).filter(d => (t.all ? allDone(s, d) : doneOf(s, d).includes(t.id))).length;
      const value = (t, n) => countOf(t, n) + "/" + tracked(n);
      const rows = [...tasks, { id: "all", all: true, name: "All done" }];
      const dot = t => Box(M.size(10).background(t.all ? K.ink : fillOf(t), CircleShape));
      const p = s.period[f] ?? 0, per = PERIODS[p];
      const sinceText = "Since " + sayDay(since, ctx.locale, { month: "short", day: "numeric" });
      const num = (text, size, color = K.ink, m = M) => say(text, size, SemiBold, color, m, { textAlign: TextAlign.End, fontFeatureSettings: "tnum" });
      const keyOf = t => "s" + t.id;
      const nameFor = (t, room, size) => (need(t.name, size) <= room || SHORT[t.id] == null ? t.name : SHORT[t.id]);   // typed names may end in dots
      if (inner >= 300 && !flat) {   // a table of all 3 periods
        const colW = Math.max(need("90/90", 15), need("3 months", 13)) + 4, k = fits(H - 2 * E - 20 - 8 - 16 - 4, 40, ctx);
        const row = t => Row(M.fillMaxSize(), { ...center, horizontalArrangement: Arrangement.spacedBy(8) }, dot(t),
          say(nameFor(t, inner - 3 * colW - 50, 15), 15, t.all ? Bold : SemiBold, K.ink, M.weight(1)), PERIODS.map(q => num(value(t, q.n), 15, K.ink, M.width(colW))));
        return root(Column(page, top(inner, "Summary · " + sinceText), Spacer(M.height(8)),
          Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(8) }, Spacer(M.weight(1)), PERIODS.map(q => num(q.name, 13, K.soft, M.width(colW)))), Spacer(M.height(4)),
          list(M.weight(1), k, row, keyOf, rows)));
      }
      const bar = (t, m) => Box(m.fillMaxWidth().height(6).clip(CircleShape).background(K.track), { contentAlignment: Alignment.CenterStart }, Box(M.fillMaxHeight().fillMaxWidth(countOf(t, per.n) / tracked(per.n)).background(t.all ? K.ink : fillOf(t))));
      // A name on its own line, under it the bar and the count.
      const stat = w => t => Column(M.fillMaxSize(), { verticalArrangement: Arrangement.spacedBy(4, Alignment.CenterVertically) },
        say(nameFor(t, w, 15), 15, t.all ? Bold : SemiBold, K.ink),
        Row(M.fillMaxWidth(), { ...center, horizontalArrangement: Arrangement.spacedBy(8) }, bar(t, M.weight(1)), num(value(t, per.n), 15)));
      const most = key => Math.max(...PERIODS.map(q => need(q[key], 15))) + 24, long = most("name") <= (flat ? headW : inner);
      const sw = quiet(K, long ? per.name : per.short, action("period"), 15, M.width(most(long ? "name" : "short")));
      if (flat) return root(Row(page, { horizontalArrangement: Arrangement.spacedBy(12) }, Column(M.width(headW).fillMaxHeight(), { verticalArrangement: Arrangement.SpaceBetween }, top(headW, ""), sw),
        list(M.weight(1), fits(H - 2 * E, 48, ctx), stat(inner - headW - 12), keyOf, rows)));
      const k = fits(H - 2 * E - 20 - 8 - 32 - 8, 52, ctx);
      return root(Column(page, top(inner, need(sinceText, 15) <= inner - 64 ? sinceText : "Summary"), Spacer(M.height(8)), sw, Spacer(M.height(8)), list(M.weight(1), k, stat(inner), keyOf, rows)));
    }

    // TODAY and EDIT
    const left = tasks.filter(t => !ids.includes(t.id)).length;
    const heroText = view === "edit" ? (tasks.length === 1 ? "1 task" : tasks.length ? tasks.length + " tasks" : "No tasks") : left ? left + " to go" : "All done";
    const run = streak(d => (allDone(s, d) ? true : undefined), today);
    const runText = (run || 1) + "-day streak", runLine = (w, size = need(runText, 15) <= w ? 15 : 13) => say(runText, size, Normal, K.soft, run && view === "today" ? M : M.alpha(0), need(runText, size) <= w ? {} : { maxLines: 2, minLines: 2 });
    const roomOf = w => w - 24 - (view === "edit" ? 32 : 22) - 8;
    const stacked = (t, w) => roomOf(w) < 70 || (SHORT[t.id] != null && widest(t.name) + 8 > roomOf(w));   // a narrow place: the mark over the name
    // A task as a box: in its own color once done, an empty ring while open. In edit: a plain box with a delete button.
    // Its name beside the mark where each word fits, else the mark over the name.
    const tile = (w, rowH) => t => {
      const n = tasks.indexOf(t) + 1, edit = view === "edit", on = ids.includes(t.id), ink = edit ? K.ink : on ? inkOf(t) : K.ink;
      const says = edit ? "Delete task " + n + ", " + t.name : "Task " + n + ", " + t.name + (on ? ", done" : ", not done");
      const mark = edit ? IconButton(M.size(32), { onClick: action("remove", { id: t.id }) }, Icon("trash", M.size(20), { tint: K.ink, contentDescription: says })) : tick(on, ink, ink, on ? fillOf(t) : K.track, null);
      const plate = m => (edit ? m.clip(RoundedCornerShape(12)).background(K.box) : m.clip(RoundedCornerShape(12)).background(on ? fillOf(t) : K.track).toggleable(on, action("toggle", { id: t.id }), { role: Role.Checkbox }).semantics({ contentDescription: says }));
      const room = roomOf(w), fitsRow = widest(t.name) + 8 <= room, size = fitsRow && Math.max(...t.name.split(" ").map(x => need(x, 15))) + 8 <= room ? 15 : 13;
      if (!stacked(t, w)) return Row(plate(M.fillMaxSize()).padding({ start: 12, end: edit ? 4 : 12 }), { ...center, horizontalArrangement: Arrangement.spacedBy(8) },
        say(rowH < 44 && need(t.name, size) > room && SHORT[t.id] ? SHORT[t.id] : t.name, size, SemiBold, ink, M.weight(1), { maxLines: rowH >= 44 ? 2 : 1 }), mark);   // a long typed text ends in dots
      const words = SHORT[t.id] ?? t.name, lines = Math.max(1, Math.min(3, Math.floor((rowH - 14 - (edit ? 32 : 22)) / 17)));
      return Column(plate(M.fillMaxSize()).padding({ horizontal: 10, vertical: 6 }), { verticalArrangement: Arrangement.SpaceBetween },
        Row(M.fillMaxWidth(), center, Spacer(M.weight(1)), mark), say(words, 13, SemiBold, ink, M, { maxLines: lines }));
    };
    const empty = m => Column(m.fillMaxWidth().background(K.box, RoundedCornerShape(16)).padding(12), { verticalArrangement: Arrangement.Center, horizontalAlignment: Alignment.CenterHorizontally },
      say("Add a task", 15, Normal, K.soft, M, { maxLines: 2, textAlign: TextAlign.Center }));
    const body = (m, room, w) => { if (!tasks.length) return empty(m); const k = fits(room, tasks.some(t => stacked(t, w)) ? (view === "edit" ? 86 : 76) : 44, ctx), rowH = room / k - 6; return list(m, k, tile(w, rowH)); };

    if (flat) return root(Row(page, { horizontalArrangement: Arrangement.spacedBy(12) },
      Column(M.width(headW).fillMaxHeight(), top(headW, ""), Spacer(M.weight(1)), hero(K, heroText, headW, M, 20)), body(M.weight(1).fillMaxHeight(), H - 2 * E, inner - headW - 12)));

    if (wideHead) return root(Column(page, top(inner), Spacer(M.height(8)),
      Row(M.fillMaxWidth().weight(1), { horizontalArrangement: Arrangement.spacedBy(16) },
        Column(M.width(headW).fillMaxHeight(), hero(K, heroText, headW), Spacer(M.weight(1)), runLine(headW)), body(M.weight(1).fillMaxHeight(), H - 2 * E - 28, inner - headW - 16))));

    const week = H - 2 * E >= 360 && (f === "large" || f === "tall") && view === "today";
    const showRun = f !== "small" && !(f === "tall" && inner < 130), heroH = heroSize("12 tasks", inner) * 1.2;
    const room = H - 2 * E - 20 - 4 - heroH - (showRun ? 22 : 0) - (f === "small" ? 8 : 12) - (week ? 104 : 0);
    // The last 7 days: a bar for each day, as high as the share of tasks done; a day with none is a dot.
    const history = Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, say("Last 7 days", 13, Normal, K.soft),
      Row(M.fillMaxWidth().height(40).semantics({ contentDescription: "Tasks done on the last 7 days" }), { verticalAlignment: Alignment.Bottom }, daysFrom(today - 6, 7).map(d => {
        const share = tasks.length ? tasks.filter(t => doneOf(s, d).includes(t.id)).length / tasks.length : 0;
        return Box(M.weight(1), { contentAlignment: Alignment.BottomCenter }, d < since ? null : Box(M.size(12, Math.max(12, share * 40)).background(share > 0 || d === today ? K.accent : K.track, CircleShape)));
      })),
      Row(M.fillMaxWidth(), daysFrom(today - 6, 7).map(d => Box(M.weight(1), { contentAlignment: Alignment.Center }, say(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, d === today ? Bold : Normal, d === today ? K.ink : K.muted)))));
    return root(Column(page, top(inner), Spacer(M.height(4)), hero(K, heroText, inner), showRun ? runLine(inner) : null, Spacer(M.height(f === "small" ? 8 : 12)),
      body(M.weight(1), room, inner), week ? Spacer(M.height(16)) : null, week ? history : null));
  },
};
