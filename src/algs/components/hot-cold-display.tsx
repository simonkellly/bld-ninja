import { Card, CardHeader, CardBody, Button } from "@heroui/react";
import { trainSlowCases } from "../logic/alg-store";
import { useRankedCases } from "../logic/use-alg-stats";
import { useKeyLabel } from "../logic/use-trainer-letters";

// Development flag: true for median, false for fastest time
const USE_MEDIAN = true;

export default function HotColdDisplay() {
  const sortedCases = useRankedCases(USE_MEDIAN);
  const label = useKeyLabel();

  if (sortedCases.length === 0) {
    return <Card><CardBody>No data yet</CardBody></Card>;
  }

  const hottest = sortedCases.slice(0, 4);
  const coldest = sortedCases.slice(-4).reverse();

  return (
    <Card className="w-full">
      <CardHeader className="grid grid-cols-2 gap-4 text-2xl font-bold">
        <h3 className="mr-auto">Fast</h3>
        <div className="flex flex-row gap-4">
          <Button size="md" variant="bordered" onPress={() => trainSlowCases(sortedCases)} className="font-bold">
            Train Slow
          </Button>
        </div>
      </CardHeader>
      <CardBody className="flex flex-row gap-4 mx-auto pt-0">
        <div className="flex-1">
          <ul className="space-y-2">
            {hottest.map(([cas, time], idx) => (
              <li key={idx} className="flex justify-between items-center p-1.75 bg-success-50 rounded-lg">
                <span className="font-medium">{label(cas)}</span>
                <span className="text-success-700">{time.toFixed(2)}s</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex-1">
          <ul className="space-y-2">
            {coldest.map(([cas, time], idx) => (
              <li key={idx} className="flex justify-between items-center p-1.75 bg-danger-50 rounded-lg">
                <span className="font-medium">{label(cas)}</span>
                <span className="text-danger-700">{time.toFixed(2)}s</span>
              </li>
            ))}
          </ul>
        </div>
      </CardBody>
    </Card>
  );
}
