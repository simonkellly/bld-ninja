import ResultsStats from "./results-stats";
import ResultsTable from "./results-table";
import SessionManager from "./session-manager";
import { useSessionResults } from "../logic/use-session-results";

export default function Sidebar() {
  useSessionResults();

  return (
    <div className="w-[22rem] flex-none flex flex-col rounded-large p-4 border-small border-default-200 rounded-r-none">
      <SessionManager />
      <ResultsStats />
      <ResultsTable />
    </div>
  );
}
