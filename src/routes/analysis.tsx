import { timerDb } from '@/timer/logic/timer-db';
import { createFileRoute } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks';
import { Tooltip, Card, CardBody, CardHeader, Tabs, Tab, Chip, Button } from '@heroui/react';
import type { ReactNode } from 'react';
import { useReanalyseAll } from '@/timer/logic/solve-actions';
import DrawScramble from '@/components/shared/draw-scramble';
import { algDb } from '@/algs/logic/alg-db';
import { useAlgLookup } from '@/algs/logic/use-alg-lookup';
import { useLetters } from '@/lib/cube/letter-scheme-store';
import { keyLabel } from '@/sheets/model/cases';
import { analyseAlgSet, dnfAlgIssues, dnfReasonCounts, overviewStats, type SetAnalysis } from '@/analysis/compute';
import { layoutSwitch } from '@/lib/layout-switch';
import InsightsScreen from '@/mobile/screens/insights-screen';
import MemoExecPanel from '@/analysis/memo-exec-panel';

export const Route = createFileRoute('/analysis')({
  component: layoutSwitch(InsightsScreen, DesktopAnalysis),
})

const SET_SECTIONS = [
  { set: 'UF Edges', name: 'Edge', id: 'edge', dot: 'bg-blue-500', border: 'hover:border-blue-200', text: 'hover:text-blue-600' },
  { set: 'UFR Corners', name: 'Corner', id: 'corner', dot: 'bg-orange-500', border: 'hover:border-orange-200', text: 'hover:text-orange-600' },
] as const;

type SetSection = (typeof SET_SECTIONS)[number];

function CaseTooltip({ alg, children }: { alg: string | undefined; children: ReactNode }) {
  return (
    <Tooltip
      placement="left"
      isDisabled={!alg}
      content={alg && <DrawScramble reverse scramble={alg} className="w-36 h-36" />}
      shouldCloseOnBlur={false}
    >
      {children}
    </Tooltip>
  );
}

function CaseRow({ section, caseKey, alg, detail, trailing }: {
  section: SetSection;
  caseKey: string;
  alg: string | undefined;
  detail?: ReactNode;
  trailing: ReactNode;
}) {
  const letters = useLetters();
  return (
    <Card className={`border ${section.border} transition-colors`}>
      <CardBody>
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <CaseTooltip alg={alg}>
              <div className={`font-mono cursor-pointer ${section.text} transition-colors`}>{keyLabel(section.set, letters, caseKey)}</div>
            </CaseTooltip>
            {detail && <div className="text-sm text-default-500 mt-1">{detail}</div>}
          </div>
          {trailing}
        </div>
      </CardBody>
    </Card>
  );
}

function AlgSetCard({ section, analysis }: { section: SetSection; analysis: SetAnalysis }) {
  const lookup = useAlgLookup(section.set);
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className={`w-4 h-4 ${section.dot} rounded-full`}></div>
          <h3 className="text-xl font-bold">{section.name} Cases</h3>
        </div>
      </CardHeader>
      <CardBody>
        <Tabs aria-label={`${section.name} analysis`} size="sm">
          <Tab key={`${section.id}-slowest`} title="Slowest">
            <div className="space-y-3">
              {analysis.slowestCases.map(c => (
                <CaseRow
                  key={c.case}
                  section={section}
                  caseKey={c.case}
                  alg={lookup?.get(c.case)}
                  detail={`${c.attemptCount} attempts`}
                  trailing={
                    <div className="text-right">
                      <div className="text-lg font-bold">{(c.medianTime / 1000).toFixed(2)}s</div>
                      <div className="text-xs text-default-500">median</div>
                      <div className="text-sm text-default-400">{(c.avgTime / 1000).toFixed(2)}s avg</div>
                    </div>
                  }
                />
              ))}
            </div>
          </Tab>
          <Tab key={`${section.id}-retries`} title="Most Retries">
            <div className="space-y-3">
              {analysis.mostRetries.map(c => (
                <CaseRow
                  key={c.case}
                  section={section}
                  caseKey={c.case}
                  alg={lookup?.get(c.case)}
                  trailing={<Chip color="warning" variant="flat">{c.retries} retries</Chip>}
                />
              ))}
            </div>
          </Tab>
          <Tab key={`${section.id}-inverses`} title="Most Inverses">
            <div className="space-y-3">
              {analysis.mostInverses.map(c => (
                <CaseRow
                  key={c.case}
                  section={section}
                  caseKey={c.case}
                  alg={lookup?.get(c.case)}
                  trailing={<Chip color="secondary" variant="flat">{c.count} inverses</Chip>}
                />
              ))}
            </div>
          </Tab>
        </Tabs>
      </CardBody>
    </Card>
  );
}

const OVERVIEW_CARDS = [
  { key: 'totalSolves', label: 'Total Solves', card: 'bg-primary-50 border-primary-200', value: 'text-primary', caption: 'text-primary-600' },
  { key: 'dnfRate', label: 'DNF Rate', card: 'bg-danger-50 border-danger-200', value: 'text-danger', caption: 'text-danger-600' },
  { key: 'totalAlgAttempts', label: 'Alg Attempts', card: 'bg-success-50 border-success-200', value: 'text-success', caption: 'text-success-600' },
  { key: 'totalInverses', label: 'Inverses Performed', card: 'bg-warning-50 border-warning-200', value: 'text-warning', caption: 'text-warning-600' },
] as const;

function DesktopAnalysis() {
  const solves = useLiveQuery(() => timerDb.solves.toArray());
  const algAttempts = useLiveQuery(() => algDb.algAttempts.toArray());
  const inversePerformed = useLiveQuery(() => algDb.inversePerformed.toArray());
  const reanalyse = useReanalyseAll();

  const algIssues = dnfAlgIssues(solves);
  const reasons = dnfReasonCounts(solves);
  const overview = overviewStats(solves, algAttempts, inversePerformed);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-4xl font-bold text-foreground">Analysis Dashboard</h1>
        <p className="text-default-500">Comprehensive insights into your solving performance</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {OVERVIEW_CARDS.map(({ key, label, card, value, caption }) => (
          <Card key={key} className={card}>
            <CardBody className="text-center">
              <div className={`text-2xl font-bold ${value}`}>{overview[key]}{key === 'dnfRate' && '%'}</div>
              <div className={`text-sm ${caption}`}>{label}</div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Tabs aria-label="Analysis sections" className="w-full">
        <Tab key="dnf-analysis" title="DNF Analysis">
          <Card>
            <CardHeader className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold">DNF Algorithm Issues</h2>
                <p className="text-default-500">Algorithms that caused DNFs in your solves</p>
              </div>
              <Button variant="flat" isLoading={reanalyse.running} onPress={() => void reanalyse.run()}>
                {reanalyse.label}
              </Button>
            </CardHeader>
            <CardBody>
              {reasons.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-4" aria-label="DNF reasons">
                  {reasons.map(({ reason, count }) => (
                    <Chip key={reason} variant="flat" endContent={<span className="font-mono text-danger px-1">{count}</span>}>
                      {reason}
                    </Chip>
                  ))}
                </div>
              )}
              {algIssues.length > 0 ? (
                <div className="space-y-4">
                  {algIssues.map(group => (
                    <Card key={group.alg} className="border-2 hover:border-primary-200 transition-colors">
                      <CardBody>
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <CaseTooltip alg={group.alg}>
                              <div className="font-mono text-lg cursor-pointer hover:text-primary transition-colors">
                                {group.alg}
                              </div>
                            </CaseTooltip>
                            <div className="flex gap-2 mt-2">
                              {group.issues.map((issue, idx) => (
                                <Chip key={idx} color="danger" variant="flat" size="sm">
                                  {issue}
                                </Chip>
                              ))}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-bold text-danger">{group.issueCount}</div>
                            <div className="text-sm text-default-500">issues</div>
                          </div>
                        </div>
                      </CardBody>
                    </Card>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-default-500">
                  <p>No DNF algorithm issues found</p>
                </div>
              )}
            </CardBody>
          </Card>
        </Tab>

        <Tab key="memo-exec" title="Memo & Exec">
          <Card>
            <CardHeader>
              <div>
                <h2 className="text-2xl font-bold">Memo & Exec Speed</h2>
                <p className="text-default-500">How your time splits between memorising and solving, and how it grows with alg count</p>
              </div>
            </CardHeader>
            <CardBody>
              <MemoExecPanel solves={solves} surface="bg-default-100" />
            </CardBody>
          </Card>
        </Tab>

        <Tab key="alg-trainer" title="Alg Trainer">
          {algAttempts ? (
            <div className="space-y-6">
              {SET_SECTIONS.map(section => (
                <AlgSetCard key={section.set} section={section} analysis={analyseAlgSet(section.set, algAttempts, inversePerformed)} />
              ))}
            </div>
          ) : (
            <Card>
              <CardBody className="text-center py-8 text-default-500">
                <p>No alg trainer data available</p>
              </CardBody>
            </Card>
          )}
        </Tab>
      </Tabs>
    </div>
  );
}
