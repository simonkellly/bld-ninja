import { algDb } from "@/algs/logic/alg-db";
import { useSetAttempts } from "@/algs/logic/use-alg-stats";
import { useKeyLabel } from "@/algs/logic/use-trainer-letters";
import { Button, Card, CardBody, CardHeader, Chip, ScrollShadow } from "@heroui/react";
import { Trash } from "lucide-react";

const TIME_COLORS: [maxSeconds: number, className: string][] = [
  [0.5, 'text-green-500 dark:text-green-400'],
  [0.7, 'text-green-700 dark:text-green-300'],
  [0.9, 'text-green-900 dark:text-green-200'],
  [1.0, 'text-green-950 dark:text-green-100'],
  [1.1, 'text-orange-950 dark:text-orange-200'],
  [1.2, 'text-orange-900 dark:text-orange-300'],
  [1.5, 'text-red-600 dark:text-red-600'],
];

function getTimeColor(seconds: number) {
  const [, className] = TIME_COLORS.find(([maxSeconds]) => seconds < maxSeconds) ?? TIME_COLORS[TIME_COLORS.length - 1];
  return className;
}

function ResultsList() {
  const results = useSetAttempts();
  const label = useKeyLabel();

  return (
    <>
      <ScrollShadow hideScrollBar size={20}>
        <div className="flex flex-col gap-2 font-medium font-mono">
          {results?.slice(-20)?.map((result) => {
            const timeInSeconds = result.time / 1000;
            
            return (
              <div key={result.id} className="flex items-center justify-between">
                <Chip
                  className={getTimeColor(timeInSeconds)}
                  variant="faded"
                  size="md"
                >
                  {label(result.case)}: {timeInSeconds.toFixed(2)}s
                </Chip>
                <Button
                  variant="bordered"
                  size="sm"
                  isIconOnly
                  onPress={() => {
                    algDb.algAttempts?.delete(result.id);
                  }}
                >
                  <Trash className="h-4 w-4" />
                </Button>
              </div>
            );
          }).reverse()}
        </div>
      </ScrollShadow>
      {results && results.length > 0 && (
        <div className="mt-2 text-sm text-default-500">
          Showing {Math.min(results.length, 20)} of {results.length} results
        </div>
      )}
    </>
  );
}

export default function ResultsDisplay() {  
  const results = useSetAttempts();

  return (
    <Card>
      <CardHeader className="justify-between">
        <h3 className="text-2xl font-bold">Results</h3>
        {results && results.length > 0 && (
          <Chip variant="flat" color="primary" size="sm">
            {results.length}
          </Chip>
        )}
      </CardHeader>
      <CardBody className="pt-0">
        <ResultsList />
      </CardBody>
    </Card>
  );
}