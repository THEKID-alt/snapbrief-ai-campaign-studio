import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_BUDGET_CHANNELS,
  rebalanceBudget,
  suggestBudgetSplit,
} from "@/lib/budget/budget";

export function BudgetPlannerPanel() {
  const [total, setTotal] = useState<number>(1000);
  const [channels, setChannels] = useState<string[]>(DEFAULT_BUDGET_CHANNELS);
  const [allocations, setAllocations] = useState(() =>
    suggestBudgetSplit(1000, DEFAULT_BUDGET_CHANNELS),
  );

  const handleTotalChange = (value: string) => {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return;
    setTotal(num);
    setAllocations(suggestBudgetSplit(num, channels));
  };

  const handleToggleChannel = (channel: string) => {
    const next = channels.includes(channel)
      ? channels.filter((c) => c !== channel)
      : [...channels, channel];
    setChannels(next);
    setAllocations(suggestBudgetSplit(total, next));
  };

  const handleAmountChange = (index: number, value: string) => {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return;
    const next = allocations.map((a, i) =>
      i === index ? { ...a, amount: num } : a,
    );
    setAllocations(rebalanceBudget(next, total));
  };

  const sum = allocations.reduce((s, a) => s + a.amount, 0);

  return (
    <section className="card-surface p-5" aria-labelledby="budget-heading">
      <h2 id="budget-heading" className="text-sm font-semibold">
        Budget planner (suggestion)
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        A suggested split for planning purposes only. Not a performance prediction. Nothing is saved.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="text-sm text-muted-foreground" htmlFor="budget-total">
          Total budget
        </label>
        <Input
          id="budget-total"
          type="number"
          min={0}
          value={total}
          onChange={(e) => handleTotalChange(e.target.value)}
          className="w-32"
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {DEFAULT_BUDGET_CHANNELS.map((channel) => (
          <Button
            key={channel}
            size="sm"
            variant={channels.includes(channel) ? "default" : "outline"}
            onClick={() => handleToggleChannel(channel)}
          >
            {channel}
          </Button>
        ))}
      </div>
      {allocations.length > 0 && (
        <div className="mt-4 space-y-2">
          {allocations.map((a, index) => (
            <div key={a.channel} className="flex items-center gap-3">
              <span className="w-32 text-sm">{a.channel}</span>
              <Input
                type="number"
                min={0}
                value={a.amount}
                onChange={(e) => handleAmountChange(index, e.target.value)}
                className="w-24"
              />
              <span className="text-xs text-muted-foreground">{a.percent}%</span>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Sum: {sum} / {total}
          </p>
        </div>
      )}
    </section>
  );
}
