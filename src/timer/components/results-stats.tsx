import { Card } from "@heroui/react";
import { ResultsStore } from "../logic/result-store";
import { useStore } from "@tanstack/react-store";
import { useMemo } from "react";
import { computeSessionStats, formatStat } from "../logic/stats";

function BigCard({ title, time }: { title: string, time: string }) {
  return (
    <Card className="row-span-2">
      <div className="text-xs pt-2 pl-3">{title}</div>
      <div className="absolute top-0 left-0 w-full h-full flex">
        <h1 className="m-auto text-4xl font-bold text-center p-0">
          {time}
        </h1>
      </div>
    </Card>
  );
}

function SmallCard({ title, time }: { title: string, time: string }) {
  return (
    <Card className="h-16">
      <div className="text-xs pt-2 pl-3">{title}</div>
      <div className="">
        <h1 className="m-auto text-xl font-bold text-center p-0">
          {time}
        </h1>
      </div>
    </Card>
  );
}

export default function ResultsStats() {
  const results = useStore(ResultsStore, state => state.results);

  const stats = useMemo(() => computeSessionStats(results), [results]);

  return (
    <div className="my-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="grid grid-rows-4 gap-2">
          <BigCard title="Best" time={formatStat(stats.bestTime)} />
          <SmallCard title="PB Mo3" time={formatStat(stats.pbMo3)} />
          <SmallCard title="PB Ao5" time={formatStat(stats.pbAo5)} />
        </div>
        <div className="grid grid-rows-4 gap-2">
          <SmallCard title="Now" time={formatStat(stats.currentTime)} />
          <SmallCard title="Mo3" time={formatStat(stats.currentMo3)} />
          <SmallCard title="Ao5" time={formatStat(stats.currentAo5)} />
          <SmallCard title="All" time={formatStat(stats.allTimeAverage)} />
        </div>
      </div>
    </div>
  );
}