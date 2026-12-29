import { motion, useReducedMotion } from "motion/react";
import { CalendarRange, CheckCircle2, CircleDot, Clock3, Flag, ListChecks, type LucideIcon } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type GanttStatus = "done" | "in-progress" | "planned" | "at-risk";

export interface GanttTask {
  id: string;
  name: string;
  group: string;
  /** ISO date, e.g. "2026-01-12". */
  start: string;
  end: string;
  status: GanttStatus;
  owner: { name: string; avatar: string };
  /** 0 to 100 */
  progress: number;
}

export interface GanttStat {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
}

export interface RoadmapGanttTimelineProps {
  title?: string;
  subtitle?: string;
  /** First and last day shown, ISO dates. */
  rangeStart?: string;
  rangeEnd?: string;
  /** Date the "today" marker sits on. Pass it in so server and client render the same. */
  today?: string;
  tasks?: GanttTask[];
  stats?: GanttStat[];
  defaultZoom?: "weeks" | "months";
  className?: string;
}

const DAY = 86_400_000;
const toDay = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (iso: string) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;

const STATUS: Record<GanttStatus, { label: string; bar: string; fill: string; dot: string }> = {
  done: { label: "Done", bar: "bg-blue-100 border-blue-300", fill: "bg-blue-600", dot: "bg-blue-600" },
  "in-progress": { label: "In progress", bar: "bg-sky-100 border-sky-300", fill: "bg-sky-500", dot: "bg-sky-500" },
  planned: { label: "Planned", bar: "bg-slate-100 border-slate-300", fill: "bg-slate-400", dot: "bg-slate-400" },
  "at-risk": { label: "At risk", bar: "bg-amber-100 border-amber-300", fill: "bg-amber-500", dot: "bg-amber-500" },
};

const av = (n: number) => `https://i.pravatar.cc/64?img=${n}`;

const DEFAULT_TASKS: GanttTask[] = [
  { id: "t1", group: "Operations", name: "Moderation queue workflow", start: "2026-10-01", end: "2026-10-18", status: "done", progress: 100, owner: { name: "Ops Lead", avatar: av(47) } },
  { id: "t2", group: "Operations", name: "Category & policy review", start: "2026-10-10", end: "2026-11-05", status: "done", progress: 100, owner: { name: "City Admin", avatar: av(12) } },
  { id: "t3", group: "Platform", name: "Report status notifications", start: "2026-10-20", end: "2026-11-20", status: "done", progress: 100, owner: { name: "Platform Team", avatar: av(32) } },
  { id: "t4", group: "Platform", name: "Map & geo filtering", start: "2026-11-01", end: "2026-12-10", status: "in-progress", progress: 72, owner: { name: "Platform Team", avatar: av(32) } },
  { id: "t5", group: "Intelligence", name: "Duplicate/related detection tuning", start: "2026-11-10", end: "2026-12-20", status: "in-progress", progress: 55, owner: { name: "Data Ops", avatar: av(13) } },
  { id: "t6", group: "Intelligence", name: "Hotspot analytics dashboard", start: "2026-12-01", end: "2027-01-10", status: "at-risk", progress: 30, owner: { name: "Data Ops", avatar: av(45) } },
  { id: "t7", group: "Community", name: "Public transparency report", start: "2026-12-15", end: "2027-01-20", status: "planned", progress: 0, owner: { name: "Comms", avatar: av(13) } },
  { id: "t8", group: "Community", name: "Citizen follow-up loop", start: "2027-01-05", end: "2027-02-05", status: "planned", progress: 0, owner: { name: "Ops Lead", avatar: av(47) } },
  { id: "t9", group: "Launch", name: "City rollout", start: "2027-02-01", end: "2027-02-15", status: "planned", progress: 0, owner: { name: "City Admin", avatar: av(12) } },
];

const DEFAULT_STATS: GanttStat[] = [
  { label: "Workstreams", value: "4", hint: "operations to launch", icon: ListChecks },
  { label: "Completed", value: "3", hint: "foundation ready", icon: CheckCircle2 },
  { label: "In flight", value: "2", hint: "1 needs attention", icon: CircleDot },
  { label: "Rollout", value: "Feb 1", hint: "planned city rollout", icon: Flag },
];

/** A roadmap dashboard: summary cards above a zoomable Gantt chart with status bars, progress, a today line and a detail panel. */
export default function RoadmapGanttTimeline({
  title = "CivicPulse Admin Roadmap",
  subtitle = "Operations and platform rollout · admin view",
  rangeStart = "2026-10-01",
  rangeEnd = "2027-02-28",
  today = "2026-12-29",
  tasks = DEFAULT_TASKS,
  stats = DEFAULT_STATS,
  defaultZoom = "months",
  className,
}: RoadmapGanttTimelineProps) {
  const [zoom, setZoom] = useState<"weeks" | "months">(defaultZoom);
  const [selected, setSelected] = useState<string>(tasks.find((t) => t.status === "in-progress")?.id ?? tasks[0]?.id ?? "");
  const reduce = useReducedMotion();
  const base = useId();
  const barRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const start = toDay(rangeStart);
  const totalDays = toDay(rangeEnd) - start + 1;
  const pxPerDay = zoom === "weeks" ? 14 : 5.5;
  const width = Math.round(totalDays * pxPerDay);
  const todayX = (toDay(today) - start) * pxPerDay;

  const months = useMemo(() => {
    const out: { label: string; x: number; w: number }[] = [];
    let y = +rangeStart.slice(0, 4);
    let m = +rangeStart.slice(5, 7) - 1;
    const endDay = toDay(rangeEnd);
    for (;;) {
      const s = Math.max(Math.floor(Date.UTC(y, m, 1) / DAY), start);
      if (s > endDay) break;
      const e = Math.min(Math.floor(Date.UTC(y, m + 1, 1) / DAY) - 1, endDay);
      out.push({ label: `${MONTHS[m]} ${y}`, x: (s - start) * pxPerDay, w: (e - s + 1) * pxPerDay });
      m++;
      if (m > 11) {
        m = 0;
        y++;
      }
    }
    return out;
  }, [rangeStart, rangeEnd, start, pxPerDay]);

  const weeks = useMemo(() => {
    if (zoom !== "weeks") return [];
    const out: number[] = [];
    for (let d = start; d < start + totalDays; d++) if (((d % 7) + 7) % 7 === 4) out.push((d - start) * pxPerDay);
    return out;
  }, [zoom, start, totalDays, pxPerDay]);

  const groups = useMemo(() => {
    const map = new Map<string, GanttTask[]>();
    for (const t of tasks) map.set(t.group, [...(map.get(t.group) ?? []), t]);
    return [...map.entries()];
  }, [tasks]);

  const order = groups.flatMap(([, list]) => list.map((t) => t.id));
  const current = tasks.find((t) => t.id === selected);

  const onBarKey = (e: React.KeyboardEvent, id: string) => {
    const i = order.indexOf(id);
    let next: string | undefined;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = order[Math.min(order.length - 1, i + 1)];
    if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = order[Math.max(0, i - 1)];
    if (e.key === "Home") next = order[0];
    if (e.key === "End") next = order[order.length - 1];
    if (next) {
      e.preventDefault();
      setSelected(next);
      barRefs.current[next]?.focus();
      barRefs.current[next]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
    }
  };

  const ROW = 52;

  return (
    <div className={cn("w-full text-ink-950", className)}>
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-sm text-ink-500">
              <CalendarRange className="size-4" aria-hidden /> Roadmap
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl text-ink-950">{title}</h1>
            <p className="mt-1 text-sm text-ink-600">{subtitle}</p>
          </div>
          <div role="radiogroup" aria-label="Timeline zoom" className="inline-flex self-start rounded-xl border border-ink-200 bg-[#f4f8fb] p-1 sm:self-auto">
            {(["weeks", "months"] as const).map((z) => (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={zoom === z}
                onClick={() => setZoom(z)}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-sm font-medium capitalize outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-500",
                  zoom === z ? "bg-white text-ink-950 shadow-sm" : "text-ink-500 hover:text-ink-900",
                )}
              >
                {z}
              </button>
            ))}
          </div>
        </header>

        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <li key={s.label} className="rounded-2xl border border-ink-200/70 bg-[#f7fbff] p-4 text-ink-950 shadow-soft">
                <div className="flex items-center justify-between text-sm text-ink-500">
                  {s.label}
                  <Icon className="size-4" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{s.value}</p>
                <p className="mt-0.5 text-xs text-ink-500">{s.hint}</p>
              </li>
            );
          })}
        </ul>

        <section aria-label="Gantt chart" className="overflow-hidden rounded-2xl border border-ink-200/70 bg-[#f7fbff] text-ink-950 shadow-soft">
          <div className="flex">
            <div className="w-40 shrink-0 border-r border-ink-200/70 sm:w-60">
              <div className="flex h-12 items-center border-b border-ink-200/70 px-4 text-xs font-medium tracking-wide text-ink-500 uppercase">Task</div>
              {groups.map(([group, list]) => (
                <div key={group}>
                  <div className="flex h-8 items-center bg-ink-50/70 px-4 text-xs font-semibold text-ink-500">{group}</div>
                  {list.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      tabIndex={-1}
                      onClick={() => setSelected(t.id)}
                      style={{ height: ROW }}
                      className={cn(
                        "flex w-full items-center gap-2.5 border-b border-ink-100 px-4 text-left text-sm transition-colors",
                        selected === t.id ? "bg-brand-50 text-ink-950" : "hover:bg-ink-50/60",
                      )}
                    >
                      <img src={t.owner.avatar} alt="" width={24} height={24} className="size-6 shrink-0 rounded-full" />
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>

            <div className="min-w-0 flex-1 overflow-x-auto">
              <div className="relative" style={{ width }}>
                <div className="relative h-12 border-b border-ink-200/70">
                  {months.map((m) => (
                    <div key={m.label} className="absolute top-0 flex h-full items-center border-l border-ink-200/70 px-2 text-xs font-medium text-ink-500" style={{ left: m.x, width: m.w }}>
                      <span className="truncate">{m.label}</span>
                    </div>
                  ))}
                </div>

                <div className="pointer-events-none absolute inset-x-0 top-12 bottom-0" aria-hidden>
                  {months.map((m) => (
                    <span key={m.label} className="absolute inset-y-0 border-l border-ink-200/60" style={{ left: m.x }} />
                  ))}
                  {weeks.map((x) => (
                    <span key={x} className="absolute inset-y-0 border-l border-dashed border-ink-200/40" style={{ left: x }} />
                  ))}
                  {todayX >= 0 && todayX <= width && (
                    <span className="absolute inset-y-0 z-10 w-px bg-brand-800" style={{ left: todayX }}>
                      <span className="absolute -top-1 -translate-x-1/2 rounded-full bg-brand-800 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white">
                        Today
                      </span>
                    </span>
                  )}
                </div>

                <div role="listbox" aria-label="Roadmap tasks">
                  {groups.map(([group, list]) => (
                    <div key={group}>
                      <div className="h-8 bg-ink-50/50" />
                      {list.map((t, i) => {
                        const x = (toDay(t.start) - start) * pxPerDay;
                        const w = Math.max(18, (toDay(t.end) - toDay(t.start) + 1) * pxPerDay);
                        const st = STATUS[t.status];
                        const isSel = selected === t.id;
                        return (
                          <div key={t.id} className="relative border-b border-ink-100" style={{ height: ROW }}>
                            <motion.button
                              ref={(el) => { barRefs.current[t.id] = el; }}
                              id={`${base}-${t.id}`}
                              type="button"
                              role="option"
                              aria-selected={isSel}
                              tabIndex={isSel ? 0 : -1}
                              aria-label={`${t.name}, ${st.label}, ${fmt(t.start)} to ${fmt(t.end)}, ${t.progress}% complete`}
                              onClick={() => setSelected(t.id)}
                              onKeyDown={(e) => onBarKey(e, t.id)}
                              initial={reduce ? false : { opacity: 0, scaleX: 0.6 }}
                              animate={{ opacity: 1, scaleX: 1, left: x, width: w }}
                              transition={reduce ? { duration: 0 } : { duration: 0.45, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                              style={{ originX: 0 }}
                              className={cn(
                                "absolute top-1/2 h-8 -translate-y-1/2 overflow-hidden rounded-lg border text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1",
                                st.bar,
                                isSel && "ring-2 ring-ink-900/60",
                              )}
                            >
                              <span className={cn("absolute inset-y-0 left-0 opacity-80", st.fill)} style={{ width: `${t.progress}%` }} aria-hidden />
                              <span className="relative flex h-full items-center gap-1.5 px-2 text-xs font-medium whitespace-nowrap">
                                <span className="truncate">{t.name}</span>
                              </span>
                            </motion.button>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink-200/70 px-4 py-3 text-xs text-ink-500">
            {(Object.keys(STATUS) as GanttStatus[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn("size-2.5 rounded-full", STATUS[k].dot)} aria-hidden />
                {STATUS[k].label}
              </span>
            ))}
            <span className="ml-auto hidden sm:inline">Use the arrow keys to move between tasks</span>
          </div>
        </section>

        {current && (
          <section aria-live="polite" className="flex flex-col gap-4 rounded-2xl border border-ink-200/70 bg-[#f7fbff] p-5 text-ink-950 shadow-soft sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <img src={current.owner.avatar} alt={current.owner.name} width={44} height={44} className="size-11 rounded-full" />
              <div>
                <p className="font-semibold">{current.name}</p>
                <p className="text-sm text-ink-500">{current.group} · {current.owner.name}</p>
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-6 text-sm">
              <div>
                <dt className="text-ink-500">Dates</dt>
                <dd className="mt-0.5 flex items-center gap-1 font-medium whitespace-nowrap"><Clock3 className="size-3.5" aria-hidden /> {fmt(current.start)} – {fmt(current.end)}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Status</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium"><span className={cn("size-2 rounded-full", STATUS[current.status].dot)} aria-hidden />{STATUS[current.status].label}</dd>
              </div>
              <div className="min-w-24">
                <dt className="text-ink-500">Progress</dt>
                <dd className="mt-1.5 flex items-center gap-2 font-medium tabular-nums">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                    <span className={cn("block h-full rounded-full", STATUS[current.status].fill)} style={{ width: `${current.progress}%` }} />
                  </span>
                  {current.progress}%
                </dd>
              </div>
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}
