import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Tooltip,
  Cell,
} from "recharts";
import {
  Card,
  CardHeader,
  Select,
  SelectItem,
} from "@heroui/react";
import { useState } from "react";
import { SPEED_CATEGORIES, SPEED_RANGES, type SpeedRange } from "../logic/alg-stats";
import { useSpeedStats } from "../logic/use-alg-stats";

export default function StatDisplay() {
  const [timeRange, setTimeRange] = useState<SpeedRange>("all-time");

  const color = "success";

  const { hasData, chartData, average: minTimeAverage } = useSpeedStats(timeRange);

  if (!hasData) {
    return (
      <Card>
        <CardHeader>
          <h3 className="text-2xl font-bold">Speed</h3>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="shrink-0 justify-between">
        <h3 className="text-2xl font-bold">Speed</h3>
        <Select
          aria-label="Time range"
          className="w-24"
          selectedKeys={[timeRange]}
          onSelectionChange={(keys) => setTimeRange(SPEED_RANGES.find(range => range === keys.currentKey) ?? "all-time")}
          listboxProps={{
            itemClasses: {
              title: "text-tiny",
            },
          }}
          size="sm"
        >
          <SelectItem key="all-time">All</SelectItem>
          <SelectItem key="last-day">Day</SelectItem>
          <SelectItem key="last-month">Month</SelectItem>
        </Select>
      </CardHeader>
      <div className="flex min-h-0 h-full flex-wrap items-center justify-center gap-x-1 lg:flex-nowrap">
        <div className="h-[200px] w-0 min-w-[200px] shrink-0">
          <ResponsiveContainer
            className="[&_.recharts-surface]:outline-none"
            width="100%"
            height={200}
          >
          <PieChart accessibilityLayer margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
            <Tooltip
              content={({label, payload}) => (
                <div className="flex h-8 min-w-[120px] items-center gap-x-2 rounded-medium bg-background px-1 text-tiny shadow-small">
                  <span className="font-medium text-foreground">{label}</span>
                  {payload?.map((p, index) => {
                    const name = p.name;
                    const value = p.value;
                    const category = SPEED_CATEGORIES.find((c) => c.toLowerCase() === name) ?? name;

                    return (
                      <div key={`${index}-${name}`} className="flex w-full items-center gap-x-2">
                        <div
                          className="h-2 w-2 flex-none rounded-full"
                          style={{
                            backgroundColor: `hsl(var(--heroui-${color}-${(index + 1) * 200}))`,
                          }}
                        />
                        <div className="flex w-full items-center justify-between gap-x-2 pr-1 text-xs text-default-700">
                          <span className="text-default-500">{category}</span>
                          <span className="font-mono font-medium text-default-700">
                            {value}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              cursor={false}
            />
            <Pie
              animationDuration={1000}
              animationEasing="ease"
              data={chartData}
              dataKey="value"
              innerRadius="68%"
              nameKey="name"
              paddingAngle={0}
              strokeWidth={0}
            >
              {chartData.map((_, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={index === SPEED_CATEGORIES.length - 1 
                    ? "hsl(var(--heroui-default-300))" 
                    : `hsl(var(--heroui-${color}-${(index + 1) * 200}))`
                  }
                />
              ))}
            </Pie>
            <g>
              <text dominantBaseline="auto" textAnchor="middle" x="50%" y="50%">
                <tspan fill="hsl(var(--heroui-default-700))" fontSize="20" fontWeight="600" x="50%" y="50%">{minTimeAverage.toFixed(2)}s</tspan>
                <tspan fill="hsl(var(--heroui-default-500))" fontSize="12" fontWeight="500" x="50%" y="60%">Average</tspan>
              </text>
            </g>
          </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-col justify-center gap-0.5 py-1 text-medium text-default-500 lg:py-0">
          {SPEED_CATEGORIES.map((category, index) => (
            <div key={index} className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: index === SPEED_CATEGORIES.length - 1 
                    ? "hsl(var(--heroui-default-300))" 
                    : `hsl(var(--heroui-${color}-${(index + 1) * 200}))`,
                }}
              />
              <span className="capitalize">{category}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
