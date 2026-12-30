import { test } from "node:test";
import assert from "node:assert/strict";
import {
  budgetSumsToTotal,
  DEFAULT_BUDGET_CHANNELS,
  rebalanceBudget,
  suggestBudgetSplit,
} from "./budget";

test("suggestBudgetSplit splits evenly", () => {
  const alloc = suggestBudgetSplit(100, ["A", "B", "C", "D"]);
  assert.equal(alloc.length, 4);
  assert.equal(alloc.reduce((s, a) => s + a.amount, 0), 100);
  assert.equal(alloc[0]!.amount, 25);
  assert.equal(alloc[0]!.percent, 25);
});

test("suggestBudgetSplit handles remainder", () => {
  const alloc = suggestBudgetSplit(100, ["A", "B", "C"]);
  assert.equal(alloc.reduce((s, a) => s + a.amount, 0), 100);
  assert.equal(alloc[0]!.amount, 34);
  assert.equal(alloc[1]!.amount, 33);
  assert.equal(alloc[2]!.amount, 33);
});

test("suggestBudgetSplit handles zero channels", () => {
  assert.deepEqual(suggestBudgetSplit(100, []), []);
});

test("suggestBudgetSplit handles zero total", () => {
  const alloc = suggestBudgetSplit(0, ["A", "B"]);
  assert.equal(alloc.reduce((s, a) => s + a.amount, 0), 0);
});

test("suggestBudgetSplit handles non-finite total", () => {
  const alloc = suggestBudgetSplit(NaN, ["A", "B"]);
  assert.equal(alloc.reduce((s, a) => s + a.amount, 0), 0);
});

test("rebalanceBudget adjusts last entry to sum to total", () => {
  const alloc = [
    { channel: "A", amount: 30, percent: 30 },
    { channel: "B", amount: 30, percent: 30 },
  ];
  const rebalanced = rebalanceBudget(alloc, 100);
  assert.equal(rebalanced.reduce((s, a) => s + a.amount, 0), 100);
  assert.equal(rebalanced[1]!.amount, 70);
});

test("rebalanceBudget handles empty allocations", () => {
  assert.deepEqual(rebalanceBudget([], 100), []);
});

test("budgetSumsToTotal checks sum", () => {
  const alloc = [
    { channel: "A", amount: 50, percent: 50 },
    { channel: "B", amount: 50, percent: 50 },
  ];
  assert.equal(budgetSumsToTotal(alloc, 100), true);
  assert.equal(budgetSumsToTotal(alloc, 99), false);
});

test("DEFAULT_BUDGET_CHANNELS has 5 channels", () => {
  assert.equal(DEFAULT_BUDGET_CHANNELS.length, 5);
});
