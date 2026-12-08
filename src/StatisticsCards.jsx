import React, { useMemo } from 'react';
import { Award, BarChart3, CheckCircle2, ClipboardList, Target, TrendingUp } from 'lucide-react';
import { SectionHeader, StatCard } from './ui.jsx';

/**
 * Pure maths for the student statistics, from data the app already loads:
 *   categories → GET /api/categories   (published question counts)
 *   results    → GET /api/exams/mine   (submitted attempts: earned, total, percent, passed, category)
 */
export function computeStudentStats(results = [], categories = []) {
  const exams = categories.filter((c) => c.questions > 0);
  const completed = results.length;
  const sum = (key) => results.reduce((n, r) => n + (Number(r[key]) || 0), 0);
  const tried = new Set(results.map((r) => r.category));
  const explored = exams.filter((c) => tried.has(c.name)).length;
  return {
    totalExams: exams.length,
    totalQuestions: exams.reduce((n, c) => n + c.questions, 0),
    completed,
    passed: results.filter((r) => r.passed).length,
    points: sum('earned'),
    pointsPossible: sum('total'),
    average: completed ? Math.round(results.reduce((n, r) => n + (Number(r.percent) || 0), 0) / completed) : 0,
    best: completed ? Math.max(...results.map((r) => Number(r.percent) || 0)) : 0,
    explored,
    progress: exams.length ? Math.round((explored / exams.length) * 100) : 0,
  };
}

/**
 * Student statistics cards.
 *
 *   <StatisticsCards categories={categories} results={myResults} passMark={settings.passMark}
 *                    loading={!catsReady || !resultsReady} resultsFailed={!resultsOk} />
 */
export default function StatisticsCards({ categories = [], results = [], passMark = 50, loading = false, resultsFailed = false }) {
  const s = useMemo(() => computeStudentStats(results, categories), [results, categories]);
  const none = !s.completed;
  const dash = resultsFailed ? '—' : undefined; // results API failed → show a dash, not a fake zero

  return (
    <section aria-label="Your statistics">
      <SectionHeader icon={BarChart3} title="Your statistics" description="A live snapshot of your learning journey." />
      <div className="stats-cards">
        <StatCard
          loading={loading} index={0} icon={ClipboardList} tone="blue" label="Total examinations"
          value={s.totalExams}
          hint={`${s.totalQuestions} questions available`}
        />
        <StatCard
          loading={loading} index={1} icon={CheckCircle2} tone="green" label="Completed examinations"
          value={dash ?? s.completed}
          hint={resultsFailed ? 'Could not load your results' : none ? 'Finish an exam to see this grow' : `${s.passed} passed`}
        />
        <StatCard
          loading={loading} index={2} icon={Award} tone="yellow" label="Total points"
          value={dash ?? s.points}
          hint={resultsFailed ? undefined : none ? 'Earn points with every correct answer' : `out of ${s.pointsPossible} possible`}
        />
        <StatCard
          loading={loading} index={3} icon={TrendingUp} tone="purple" label="Average performance"
          value={dash ?? `${s.average}%`}
          progress={resultsFailed ? undefined : { value: s.average, tone: s.average >= passMark ? 'success' : 'warning', label: 'Average performance' }}
          hint={resultsFailed ? undefined : none ? `Pass mark is ${passMark}%` : `Pass mark ${passMark}% · Best score ${s.best}%`}
        />
        <StatCard
          loading={loading} index={4} icon={Target} tone="turquoise" label="Learning progress"
          value={dash ?? `${s.progress}%`}
          progress={resultsFailed ? undefined : { value: s.progress, label: 'Learning progress' }}
          hint={resultsFailed ? undefined : `${s.explored} of ${s.totalExams} examinations explored`}
        />
      </div>
    </section>
  );
}
