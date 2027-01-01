import { App } from "@/components/App";
import cases from "@/public/cases/index.json";
import type { CaseCard } from "@/components/types";

export default function Page() {
  return <App cases={cases as CaseCard[]} />;
}
